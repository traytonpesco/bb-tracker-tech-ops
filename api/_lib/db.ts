import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { config } from './env.js'

/**
 * The service client bypasses RLS entirely. Every query through it is written as if
 * the policies were not there, because they are not.
 */
export function serviceClient(): SupabaseClient {
  return createClient(config.supabaseUrl(), config.supabaseServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}

export interface Caller {
  id: string
  email: string
  name: string
  is_admin: boolean
  can_ship: boolean
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const value = headers[name]
  return Array.isArray(value) ? value[0] : value
}

export function parseJsonBody(body: unknown): Record<string, unknown> {
  if (typeof body === 'string' && body) {
    try {
      body = JSON.parse(body) as unknown
    } catch {
      return {}
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  return body as Record<string, unknown>
}

/**
 * Vercel Authentication on `*.vercel.app` writes its own JWT into `Authorization`,
 * so a fallback to that header verifies the Vercel session and fails as
 * "Session is not valid". The browser sends the Supabase JWT in the JSON body
 * (and as `X-Supabase-Authorization`); cron still uses `Authorization` separately.
 */
export function accessTokenFrom(req: {
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}): string | undefined {
  const body = parseJsonBody(req.body)
  const fromBody = typeof body.accessToken === 'string' ? body.accessToken : undefined
  return (
    fromBody ||
    headerValue(req.headers, 'x-supabase-authorization') ||
    headerValue(req.headers, 'x-supabase-access-token')
  )
}

/**
 * Identifies the browser that made the request from its Supabase access token, then
 * reads the capability out of the database rather than trusting anything the client
 * said about itself. The token proves who; `profiles` decides what.
 */
export async function callerFrom(
  db: SupabaseClient,
  authorization: string | undefined
): Promise<Caller> {
  const token = authorization?.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new AuthError('Not signed in', 401)

  const { data: userRes, error: userErr } = await db.auth.getUser(token)
  if (userErr || !userRes?.user) {
    throw new AuthError(userErr?.message || 'Session is not valid', 401)
  }

  const { data, error } = await db
    .from('profiles')
    .select('id, email, name, is_admin, can_ship')
    .eq('id', userRes.user.id)
    .maybeSingle()

  if (error) throw new AuthError(error.message, 500)
  if (!data) throw new AuthError('No profile for this account', 403)
  return data as Caller
}

export function requireCanShip(caller: Caller): void {
  if (!caller.can_ship) {
    throw new AuthError('You do not have permission to ship feature requests', 403)
  }
}
