import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { config } from '../_lib/env.js'
import { AuthError, accessTokenFrom, callerFrom, requireCanShip, serviceClient } from '../_lib/db.js'
import { followUp, getRun, type RunView } from '../_lib/cursor.js'
import { buildRetryPrompt, parseVerdict } from '../_lib/prompt.js'

/**
 * Advance every open run: read its status from Cursor, and act on the terminal ones.
 * A run ends at an open pull request; merging it is a human's job, so nothing here
 * touches main or resolves the feature request.
 *
 * Polling rather than webhooks because v1 does not have them yet, and because a
 * poll that misses a tick self-heals while a missed webhook is a run stuck forever.
 * Cheap at this volume: the query is indexed on exactly the open statuses.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const db = serviceClient()

  // Advancing a run buys Cursor calls and can send the one paid retry, so this is a
  // spend endpoint wearing a poll's clothes. `can_ship` is already the capability to
  // spend on this pipeline and `/api/agents/launch` checks it the same way; letting
  // any signed-in session drive it meant the cheapest account on the team could run
  // up the bill. The cron is the other legitimate caller and carries its own secret.
  const cronSecret = config.cronSecret()
  const cronAuth = req.headers.authorization
  if (!cronSecret || cronAuth !== `Bearer ${cronSecret}`) {
    try {
      requireCanShip(await callerFrom(db, accessTokenFrom(req)))
    } catch (err) {
      // Every failure here is a refusal, including the ones that are our fault: a
      // profiles read that errors tells us nothing about the caller, and the open
      // reading of "we could not check" is how an endpoint stops being checked.
      const status = err instanceof AuthError ? err.status : 401
      return res.status(status).json({ error: err instanceof Error ? err.message : 'Not authorized' })
    }
  }

  const { data: runs, error } = await db
    .from('feature_request_runs')
    .select('id, status, attempt, cursor_agent_id, cursor_run_id, created_at')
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
  status: string
  attempt: number
  cursor_agent_id: string | null
  cursor_run_id: string | null
  created_at: string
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
 * The gate in front of every Cursor call below. It is a conditional UPDATE in the
 * database rather than a check here because two things depend on it being one
 * indivisible step: the bound on outbound traffic (any number of browsers polling
 * any number of times still moves a run once per window — we have already had
 * Cursor answer with a GitHub 429), and the fact that `retryOrPark` may send exactly
 * one follow-up. Read the timestamp and write it back from here and two overlapping
 * calls both read a stale one and both buy a retry.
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
      error: 'The agent reported PASS but opened no pull request, so there is nothing to review.'
    })
    return 'needs_attention'
  }

  // The end of the machine's part. The verdict is the agent's own claim and nothing
  // downstream re-checks it, so the diff is the last place a person can catch a
  // confident mistake — which is worth more than the minutes it costs.
  await finish(db, run.id, {
    status: 'awaiting_review',
    branch: view.branch,
    pr_url: view.prUrl,
    summary: verdict.summary,
    qa_notes: verdict.qa,
    model: verdict.model
  })

  return 'awaiting_review'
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

interface FinishPatch {
  status: 'awaiting_review' | 'needs_attention' | 'failed' | 'cancelled'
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
