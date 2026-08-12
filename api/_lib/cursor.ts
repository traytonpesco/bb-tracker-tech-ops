/**
 * Thin client over the Cursor Cloud Agents API (v1).
 *
 * Deliberately not a full SDK: four calls, each returning only the fields this
 * pipeline acts on. Everything else in the payload is left alone rather than
 * mirrored into types that would need maintaining every time Cursor ships.
 */

import { config } from './env.js'

const BASE = 'https://api.cursor.com'

export class CursorError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${config.cursorApiKey()}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  })

  const text = await res.text()
  if (!res.ok) {
    // The body is usually the only thing that says which field was wrong, so it
    // travels into the run row instead of being flattened to the status code.
    throw new CursorError(`Cursor ${init?.method ?? 'GET'} ${path} -> ${res.status}: ${text}`, res.status)
  }
  return (text ? JSON.parse(text) : {}) as T
}

/** CREATING and RUNNING are live; the rest are terminal. */
export type RunStatus = 'CREATING' | 'RUNNING' | 'FINISHED' | 'ERROR' | 'CANCELLED' | 'EXPIRED'

export interface RunView {
  id: string
  agentId: string
  status: RunStatus
  /** The agent's closing message. The result contract is parsed out of this. */
  result?: string
  branch?: string
  prUrl?: string
}

interface RawRun {
  id: string
  agentId?: string
  status?: string
  result?: string
  git?: { branches?: Array<{ branch?: string; prUrl?: string; repoUrl?: string }> }
}

function toRunView(raw: RawRun, agentId: string): RunView {
  const branch = raw.git?.branches?.[0]
  return {
    id: raw.id,
    agentId: raw.agentId ?? agentId,
    // An unrecognised status is treated as live rather than terminal: waiting one
    // more tick on a status we do not know is cheap, and calling a run finished
    // when it is not merges an unfinished branch.
    status: (raw.status as RunStatus) ?? 'RUNNING',
    result: raw.result,
    branch: branch?.branch,
    prUrl: branch?.prUrl
  }
}

export interface LaunchInput {
  name: string
  prompt: string
  model: string
  envVars?: Record<string, string>
}

export interface LaunchResult {
  agentId: string
  runId: string
  agentUrl?: string
}

export async function launchAgent(input: LaunchInput): Promise<LaunchResult> {
  const body = {
    name: input.name.slice(0, 100),
    prompt: { text: input.prompt },
    model: { id: input.model },
    repos: [{ url: config.repoUrl(), startingRef: config.repoRef() }],
    // Always a PR, never a push to the starting ref. The merge is automatic when
    // QA passes, so this costs no clicks — it buys a diff to read afterwards and a
    // single button to revert by, which pushing to main does not.
    autoCreatePR: true,
    workOnCurrentBranch: false,
    mode: 'agent',
    ...(input.envVars ? { envVars: input.envVars } : {})
  }

  const res = await call<{ agent?: { id: string; url?: string; latestRunId?: string }; run?: { id: string } }>(
    '/v1/agents',
    { method: 'POST', body: JSON.stringify(body) }
  )

  const agentId = res.agent?.id
  const runId = res.run?.id ?? res.agent?.latestRunId
  if (!agentId || !runId) {
    throw new CursorError(`Cursor accepted the launch but returned no ids: ${JSON.stringify(res)}`)
  }
  return { agentId, runId, agentUrl: res.agent?.url }
}

export async function getRun(agentId: string, runId: string): Promise<RunView> {
  const raw = await call<RawRun>(`/v1/agents/${agentId}/runs/${runId}`)
  return toRunView(raw, agentId)
}

/** A follow-up run continues on the same repository state — same branch, same PR. */
export async function followUp(agentId: string, prompt: string): Promise<RunView> {
  const raw = await call<RawRun>(`/v1/agents/${agentId}/runs`, {
    method: 'POST',
    body: JSON.stringify({ prompt: { text: prompt }, mode: 'agent' })
  })
  return toRunView(raw, agentId)
}

/**
 * Model ids move. Checking before launch turns a typo into a message on the card
 * instead of an agent that starts, fails on an unknown model, and bills for it.
 */
export async function modelExists(id: string): Promise<boolean> {
  try {
    const res = await call<{ models?: Array<{ id?: string } | string> }>('/v1/models')
    const ids = (res.models ?? []).map((m) => (typeof m === 'string' ? m : m.id)).filter(Boolean)
    // An empty or unexpected list means the check itself is broken; do not block a
    // launch on a validator that cannot see anything.
    if (ids.length === 0) return true
    return ids.some((known) => known === id || id.startsWith(`${known}[`))
  } catch {
    return true
  }
}
