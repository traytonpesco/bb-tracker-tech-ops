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

/**
 * Vercel Authentication on `*.vercel.app` claims the `Authorization` header, so
 * the browser sends the Supabase JWT as `X-Supabase-Authorization` instead.
 * `Authorization` remains a fallback for cron and for local `vercel dev`.
 */
export function bearerFrom(headers: {
  authorization?: string | string[] | undefined
  'x-supabase-authorization'?: string | string[] | undefined
}): string | undefined {
  const pick = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
  return pick(headers['x-supabase-authorization']) || pick(headers.authorization)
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
  if (userErr || !userRes?.user) throw new AuthError('Session is not valid', 401)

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
