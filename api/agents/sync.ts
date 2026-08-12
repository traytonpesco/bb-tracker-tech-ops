import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { config } from '../_lib/env.js'
import { accessTokenFrom, callerFrom, serviceClient } from '../_lib/db.js'
import { followUp, getRun, type RunView } from '../_lib/cursor.js'
import { mergePullRequest } from '../_lib/github.js'
import { buildRetryPrompt, parseVerdict } from '../_lib/prompt.js'

/**
 * Advance every open run: read its status from Cursor, and act on the terminal ones.
 * This is the only place a feature request becomes `shipped`.
 *
 * Polling rather than webhooks because v1 does not have them yet, and because a
 * poll that misses a tick self-heals while a missed webhook is a run stuck forever.
 * Cheap at this volume: the query is indexed on exactly the open statuses.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const db = serviceClient()

  // Either the cron calls this, or a browser watching a card does. Both are fine;
  // an anonymous caller is not, because a run's status is worth money to move.
  const cronSecret = config.cronSecret()
  const cronAuth = req.headers.authorization
  const authorized =
    (cronSecret && cronAuth === `Bearer ${cronSecret}`) ||
    (await callerFrom(db, accessTokenFrom(req)).then(
      () => true,
      () => false
    ))

  if (!authorized) return res.status(401).json({ error: 'Not authorized' })

  const { data: runs, error } = await db
    .from('feature_request_runs')
    .select('id, feature_request_id, status, attempt, cursor_agent_id, cursor_run_id, created_at, feature_requests(title)')
    .in('status', ['queued', 'running'])

  if (error) return res.status(500).json({ error: error.message })

  const results: Array<{ id: string; status: string }> = []
  for (const run of runs ?? []) {
    try {
      if (!(await claim(db, run.id))) {
        results.push({ id: run.id, status: 'throttled' })
        continue
      }
      results.push({ id: run.id, status: await advance(db, run as OpenRun) })
    } catch (err) {
      // One broken run must not stop the others; record it and move on.
      const message = err instanceof Error ? err.message : String(err)
      await db.from('feature_request_runs').update({ error: message }).eq('id', run.id)
      results.push({ id: run.id, status: 'error-while-syncing' })
    }
  }

  return res.status(200).json({ checked: results.length, results })
}

interface OpenRun {
  id: string
  feature_request_id: string
  status: string
  attempt: number
  cursor_agent_id: string | null
  cursor_run_id: string | null
  created_at: string
  feature_requests: { title: string } | { title: string }[] | null
}

/** How long a run may sit `queued` with no Cursor ids before it is called dead. */
const QUEUED_GRACE_MS = 5 * 60 * 1000

/**
 * How long one caller owns a run after claiming it. Comfortably under the page's
 * 20-second poll, so a single watcher never throttles itself, and short enough that
 * a caller that dies mid-tick costs one skipped cycle rather than a stuck run.
 */
const CLAIM_WINDOW = '15 seconds'

/**
 * The gate in front of every Cursor and GitHub call below. It is a conditional
 * UPDATE in the database rather than a check here because two things depend on it
 * being one indivisible step: the bound on outbound traffic (any number of browsers
 * polling any number of times still moves a run once per window — we have already
 * had Cursor answer with a GitHub 429), and the fact that `retryOrPark` may send
 * exactly one follow-up. Read the timestamp and write it back from here and two
 * overlapping calls both read a stale one and both buy a retry.
 */
async function claim(db: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await db.rpc('claim_run_for_sync', { run_id: id, min_interval: CLAIM_WINDOW })
  if (error) throw new Error(error.message)
  return data === true
}

async function advance(db: SupabaseClient, run: OpenRun): Promise<string> {
  if (!run.cursor_agent_id || !run.cursor_run_id) {
    // The launch handler crashed between claiming the row and getting ids back. The
    // row holds the one-open-run lock, so it has to be released rather than left.
    if (Date.now() - new Date(run.created_at).getTime() < QUEUED_GRACE_MS) return 'queued'
    await finish(db, run.id, {
      status: 'failed',
      error: 'The launch never reached Cursor. Nothing is running; accept the request again.'
    })
    return 'failed'
  }

  const view = await getRun(run.cursor_agent_id, run.cursor_run_id)

  if (view.status === 'CREATING' || view.status === 'RUNNING') {
    await db
      .from('feature_request_runs')
      .update({ status: 'running', branch: view.branch ?? null, pr_url: view.prUrl ?? null })
      .eq('id', run.id)
    return 'running'
  }

  if (view.status === 'CANCELLED') {
    await finish(db, run.id, { status: 'cancelled', branch: view.branch, pr_url: view.prUrl })
    return 'cancelled'
  }

  if (view.status === 'ERROR' || view.status === 'EXPIRED') {
    const detail = `The run ended as ${view.status}${view.result ? `: ${view.result.slice(-1000)}` : '.'}`
    return retryOrPark(db, run, view, detail)
  }

  // FINISHED. Cursor only means the process exited — whether the feature works is
  // the agent's own claim, and an unreadable claim is a failure.
  const verdict = parseVerdict(view.result)

  if (verdict.verdict === 'FAIL') {
    return retryOrPark(db, run, view, verdict.qa || verdict.summary || 'QA did not pass.')
  }

  if (!view.prUrl) {
    await finish(db, run.id, {
      status: 'needs_attention',
      branch: view.branch,
      summary: verdict.summary,
      qa_notes: verdict.qa,
      model: verdict.model,
      error: 'The agent reported PASS but opened no pull request, so there is nothing to merge.'
    })
    return 'needs_attention'
  }

  const title = titleOf(run)
  const merge = await mergePullRequest(view.prUrl, title)

  if (!merge.merged) {
    // GitHub has not finished working out whether the branch merges. Not a failure —
    // leave the run open and ask again next tick.
    if (merge.reason === 'pending-mergeability') {
      await db
        .from('feature_request_runs')
        .update({ status: 'running', branch: view.branch ?? null, pr_url: view.prUrl })
        .eq('id', run.id)
      return 'running'
    }
    await finish(db, run.id, {
      status: 'needs_attention',
      branch: view.branch,
      pr_url: view.prUrl,
      summary: verdict.summary,
      qa_notes: verdict.qa,
      model: verdict.model,
      error: `QA passed but the merge did not: ${merge.reason}`
    })
    return 'needs_attention'
  }

  await finish(db, run.id, {
    status: 'shipped',
    branch: view.branch,
    pr_url: view.prUrl,
    summary: verdict.summary,
    qa_notes: verdict.qa,
    model: verdict.model
  })

  // The queue is what the team looks at, so it learns the outcome too.
  await db
    .from('feature_requests')
    .update({ resolution: 'shipped', resolved_at: new Date().toISOString() })
    .eq('id', run.feature_request_id)

  return 'shipped'
}

/**
 * One retry, then a human. The budget is enforced by the `attempt between 1 and 2`
 * check on the table as well as here — an unbounded loop is how an agent spends a
 * weekend and a month of credits on a task it was never going to finish.
 */
async function retryOrPark(db: SupabaseClient, run: OpenRun, view: RunView, finding: string): Promise<string> {
  if (run.attempt >= 2) {
    await finish(db, run.id, {
      status: 'needs_attention',
      branch: view.branch,
      pr_url: view.prUrl,
      qa_notes: finding,
      error: 'Two attempts, no verified pass.'
    })
    return 'needs_attention'
  }

  // The retry is spent before it is bought. `attempt = 1` in the filter is what
  // makes that safe: the sync claim already keeps two callers a window apart, but
  // the window is fifteen seconds and `followUp` is a network call that could
  // outlast it, and the cost of losing that footrace is a second paid agent. A
  // caller that does not get the row back has been beaten to the retry and stops.
  const { data: spent, error: spendErr } = await db
    .from('feature_request_runs')
    .update({
      status: 'running',
      attempt: 2,
      branch: view.branch ?? null,
      pr_url: view.prUrl ?? null,
      qa_notes: finding
    })
    .eq('id', run.id)
    .eq('attempt', 1)
    .select('id')

  if (spendErr) throw new Error(spendErr.message)
  if (!spent || spent.length === 0) return 'retrying'

  // A crash between here and the id coming back leaves the row on attempt 2 with
  // the finished run's id, so the next tick reads that run again and parks. One
  // wasted agent and a card asking for a human beats two agents on the same repo.
  const next = await followUp(run.cursor_agent_id!, buildRetryPrompt(finding))
  await db.from('feature_request_runs').update({ cursor_run_id: next.id }).eq('id', run.id)
  return 'retrying'
}

function titleOf(run: OpenRun): string {
  const request = Array.isArray(run.feature_requests) ? run.feature_requests[0] : run.feature_requests
  return request?.title ?? 'Ship accepted feature request'
}

interface FinishPatch {
  status: 'shipped' | 'needs_attention' | 'failed' | 'cancelled'
  branch?: string | null
  pr_url?: string | null
  summary?: string | null
  qa_notes?: string | null
  model?: string | null
  error?: string | null
}

async function finish(db: SupabaseClient, id: string, patch: FinishPatch) {
  await db
    .from('feature_request_runs')
    .update({ ...patch, finished_at: new Date().toISOString() })
    .eq('id', id)
}
