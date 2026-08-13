// Gives one account a password nobody knows.
//
// It was written to rescue individual accounts from a login that accepted one
// shared password for every allowed-domain address. That login is gone — humans
// authenticate to Google now — but the job survives it, because the shared
// password did not stop working when the client stopped offering it. Every human
// @bright.blue account has to be run through this once, so that the retired
// password opens nothing, and after that the account's only way in is Google.
//
// Run it again to rotate. Pass a password explicitly only for the two identities
// that genuinely sign in with one: `will@secretlab.com`, which is break-glass and
// cannot use Google because it is not an @bright.blue address, and
// `agent-qa@bright.blue`, which is headless. For everyone else the point is that
// the generated password is discarded unread.
//
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/protect-account.mjs <email> [password]

import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const SUPA_URL = process.env.SUPABASE_URL
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
const [email, given] = process.argv.slice(2)

if (!SUPA_URL || !SERVICE) {
  console.error('Need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(2)
}
if (!email) {
  console.error('Usage: node scripts/protect-account.mjs <email> [password]')
  process.exit(2)
}

const service = createClient(SUPA_URL, SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false }
})

const { data: list, error: listError } = await service.auth.admin.listUsers()
if (listError) {
  console.error(`Could not list users: ${listError.message}`)
  process.exit(1)
}

const user = list?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())
if (!user) {
  console.error(`No account for ${email}. It has to sign in once before it can be protected.`)
  process.exit(1)
}

const password = given || randomBytes(18).toString('base64url')

const { error } = await service.auth.admin.updateUserById(user.id, { password })
if (error) {
  console.error(`Could not set the password: ${error.message}`)
  process.exit(1)
}

const { data: profile } = await service
  .from('profiles')
  .select('name, is_admin, can_ship')
  .eq('id', user.id)
  .maybeSingle()

console.log(`${email}${profile?.name ? ` (${profile.name})` : ''} now signs in with its own password.`)
console.log(`  is_admin: ${profile?.is_admin ?? false}   can_ship: ${profile?.can_ship ?? false}`)

if (!given) {
  console.log('\nStore this in a password manager. It is shown once:\n')
  console.log(`  ${password}\n`)
}

// An admin can grant can_ship to anyone including itself (profiles_update_admin
// plus enforce_profiles_is_admin_guard), so an unprotected admin account is an
// unprotected can_ship account one write later.
const { data: exposed } = await service
  .from('profiles')
  .select('email')
  .or('is_admin.eq.true,can_ship.eq.true')
  .neq('id', user.id)

if (exposed?.length) {
  // Nothing readable says which of these still answer to the retired shared
  // password — GoTrue will not verify a password for you — so this lists them all
  // rather than claiming to know. scripts/verify-rls.mjs settles it by trying.
  console.log('\nOther accounts carrying is_admin or can_ship:')
  for (const row of exposed) console.log(`  ${row.email}`)
  console.log('\nAny of these still on the retired shared password is a way back to the flag it carries.')
}
