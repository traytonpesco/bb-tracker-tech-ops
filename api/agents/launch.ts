import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ConfigError, config } from '../_lib/env.js'
import { AuthError, accessTokenFrom, callerFrom, parseJsonBody, requireCanShip, serviceClient } from '../_lib/db.js'
import { CursorError, launchAgent, modelExists } from '../_lib/cursor.js'
import { buildLaunchPrompt } from '../_lib/prompt.js'

/**
 * Accept a feature request and hand it to a cloud agent.
 *
 * The browser never talks to Cursor: the API key would be in the bundle, and the
 * capability check would be a hidden button. Both live here.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const db = serviceClient()
  let runId: string | null = null

  try {
    const caller = await callerFrom(db, accessTokenFrom(req))
    requireCanShip(caller)

    const featureRequestId = readFeatureRequestId(req.body)
    if (!featureRequestId) return res.status(400).json({ error: 'featureRequestId is required' })

    const { data: request, error: requestErr } = await db
      .from('feature_requests')
      .select('id, title, description, use_case, page_path, resolution, author:profiles!feature_requests_author_id_fkey(name, email)')
      .eq('id', featureRequestId)
      .maybeSingle()

    if (requestErr) return res.status(500).json({ error: requestErr.message })
    if (!request) return res.status(404).json({ error: 'No such feature request' })
    if (request.resolution) return res.status(409).json({ error: `This request is already ${request.resolution}` })

    // Before the row, before Cursor, before anything that costs. The one-open-run
    // index caps a request, not a person: accepting ten requests bought ten agents.
    const refusal = await overBudget(db, caller.id)
    if (refusal) {
      res.setHeader('Retry-After', String(refusal.retryAfterSeconds))
      return res.status(429).json({ error: refusal.message })
    }

    const { count: upCount } = await db
      .from('feature_request_votes')
      .select('*', { count: 'exact', head: true })
      .eq('feature_request_id', featureRequestId)
      .eq('vote', 1)
    const { count: downCount } = await db
      .from('feature_request_votes')
      .select('*', { count: 'exact', head: true })
      .eq('feature_request_id', featureRequestId)
      .eq('vote', -1)

    // Claim the request before spending money on it. The partial unique index on
    // (feature_request_id) where status is open turns a double-click — or two people
    // hitting Accept at once — into a 23505 here rather than two agents editing the
    // same repo into two conflicting PRs.
    const { data: run, error: runErr } = await db
      .from('feature_request_runs')
      .insert({ feature_request_id: featureRequestId, launched_by: caller.id, status: 'queued' })
      .select('id')
      .single()

    if (runErr) {
      if (runErr.code === '23505') return res.status(409).json({ error: 'An agent is already working on this request' })
      return res.status(500).json({ error: runErr.message })
    }
    runId = run.id

    const model = config.orchestratorModel()
    if (!(await modelExists(model))) {
      throw new CursorError(`Cursor does not know the model "${model}" — check AGENT_ORCHESTRATOR_MODEL against GET /v1/models`)
    }

    const author = Array.isArray(request.author) ? request.author[0] : request.author
    const prompt = buildLaunchPrompt({
      id: request.id,
      title: request.title,
      description: request.description,
      use_case: request.use_case,
      page_path: request.page_path,
      authorName: author?.name || author?.email || 'a teammate',
      upCount: upCount ?? 0,
      downCount: downCount ?? 0,
      acceptedBy: caller.name || caller.email
    })

    const launched = await launchAgent({
      name: request.title,
      prompt,
      model,
      envVars: agentEnv()
    })

    await db
      .from('feature_request_runs')
      .update({
        status: 'running',
        cursor_agent_id: launched.agentId,
        cursor_run_id: launched.runId,
        model
      })
      .eq('id', runId)

    return res.status(202).json({ runId, agentUrl: launched.agentUrl })
  } catch (err) {
    // A run row that exists but never reached Cursor would sit "queued" forever and
    // hold the one-open-run lock, so failures are recorded on the row rather than
    // only returned to the caller.
    const message = err instanceof Error ? err.message : String(err)
    if (runId) {
      await db
        .from('feature_request_runs')
        .update({ status: 'failed', error: message, finished_at: new Date().toISOString() })
        .eq('id', runId)
    }
    if (err instanceof AuthError) return res.status(err.status).json({ error: err.message })
    if (err instanceof ConfigError) return res.status(500).json({ error: message })
    if (err instanceof CursorError) return res.status(502).json({ error: message })
    return res.status(500).json({ error: message })
  }
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

interface Refusal {
  message: string
  retryAfterSeconds: number
}

/**
 * The launch budget, counted from `feature_request_runs` because that table is
 * already the ledger of every launch there has ever been. A counter table would be
 * a second version of the same truth, and the one that drifts is always the one
 * money is checked against.
 *
 * The message is what a non-engineer reads on a card, so it names the cap and says
 * when to come back rather than saying "rate limited".
 */
async function overBudget(db: SupabaseClient, callerId: string): Promise<Refusal | null> {
  const concurrent = config.maxConcurrentRuns()
  const perHour = config.maxLaunchesPerHourPerCaller()
  const perDay = config.maxLaunchesPerDay()

  if (concurrent === 0 || perHour === 0 || perDay === 0) {
    return { message: 'Building from a feature request is switched off right now.', retryAfterSeconds: 3600 }
  }

  const { count: open, error: openErr } = await db
    .from('feature_request_runs')
    .select('id', { count: 'exact', head: true })
    .in('status', ['queued', 'running'])
  if (openErr) throw new Error(openErr.message)

  if ((open ?? 0) >= concurrent) {
    return {
      message: `${concurrent} ${concurrent === 1 ? 'build is' : 'builds are'} already running, which is the limit. Wait for one to finish, then accept this again.`,
      // Nothing here knows when an agent finishes, and a run can be minutes or an
      // hour, so this is a polling hint rather than a promise.
      retryAfterSeconds: 300
    }
  }

  const { data: recent, error: recentErr } = await db
    .from('feature_request_runs')
    .select('created_at, launched_by')
    .gte('created_at', new Date(Date.now() - DAY_MS).toISOString())
    .order('created_at', { ascending: true })
  if (recentErr) throw new Error(recentErr.message)

  const day = (recent ?? []) as Launched[]
  const hourAgo = Date.now() - HOUR_MS
  const mine = day.filter(
    (row) => row.launched_by === callerId && new Date(row.created_at).getTime() >= hourAgo
  )

  if (mine.length >= perHour) {
    return refusalAt(
      freesAt(mine, perHour, HOUR_MS),
      `You have started ${mine.length} builds in the last hour, and the limit is ${perHour} an hour.`
    )
  }

  if (day.length >= perDay) {
    return refusalAt(
      freesAt(day, perDay, DAY_MS),
      `${day.length} builds have been started in the last day, and the limit is ${perDay} a day.`
    )
  }

  return null
}

interface Launched {
  created_at: string
  launched_by: string | null
}

/**
 * When enough of the window has aged out to allow one more. The launch that has to
 * expire is the one `limit` back from the newest, not the oldest of the whole set.
 */
function freesAt(rows: Launched[], limit: number, windowMs: number): number {
  return new Date(rows[rows.length - limit].created_at).getTime() + windowMs
}

function refusalAt(freeAt: number, cause: string): Refusal {
  const wait = Math.max(freeAt - Date.now(), 60_000)
  return {
    message: `${cause} Try again in about ${inWords(wait)}.`,
    retryAfterSeconds: Math.ceil(wait / 1000)
  }
}

function inWords(ms: number): string {
  const minutes = Math.ceil(ms / 60_000)
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`
  const hours = Math.round(minutes / 60)
  return `${hours} hour${hours === 1 ? '' : 's'}`
}

function readFeatureRequestId(body: unknown): string {
  const id = parseJsonBody(body).featureRequestId
  return typeof id === 'string' ? id : ''
}

/**
 * What the agent's VM needs to run the app and let browser-qa sign in. The anon key
 * is already in the client bundle, so it is not a secret; the QA password is one,
 * and it belongs to an account that is a plain member. The service-role key is
 * deliberately absent — nothing a verification pass does needs to bypass RLS.
 */
function agentEnv(): Record<string, string> {
  const env: Record<string, string> = {
    VITE_SUPABASE_URL: config.supabaseUrl(),
    VITE_SUPABASE_ANON_KEY: config.supabaseAnonKey()
  }
  const qaEmail = config.qaEmail()
  const qaPassword = config.qaPassword()
  if (qaEmail && qaPassword) {
    env.BBCT_QA_EMAIL = qaEmail
    env.BBCT_QA_PASSWORD = qaPassword
  }
  return env
}
