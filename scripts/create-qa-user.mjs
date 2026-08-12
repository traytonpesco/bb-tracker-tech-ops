// Creates the account `browser-qa` signs in as.
//
// The app is magic-link only and `enable_signup = false`, so QA cannot get itself a
// session and there is no sign-in form for an agent to fill in. This makes one
// account with a password, once, so the agent can authenticate with the *anon* key
// and inject the session — the same shape as scripts/verify-ui.mjs, minus the
// service-role key, which never leaves this machine.
//
// The account is a plain member and must stay one. It shows up in People like any
// teammate, which is why it is named so nobody wonders who joined.
//
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-qa-user.mjs

import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const SUPA_URL = process.env.SUPABASE_URL
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
const EMAIL = process.env.BBCT_QA_EMAIL ?? 'agent-qa@bright.blue'

if (!SUPA_URL || !SERVICE) {
  console.error('Need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(2)
}

// enforce_allowed_signup_domain is a BEFORE INSERT trigger on auth.users, so it
// fires for the admin API too. Fail here with the real reason rather than letting
// Postgres return it as an opaque signup error.
const ALLOWED = ['bright.blue', 'secretlab.com']
const domain = EMAIL.split('@')[1]?.toLowerCase()
if (!ALLOWED.includes(domain)) {
  console.error(`${EMAIL} is not on the signup allow-list (${ALLOWED.join(', ')}). Set BBCT_QA_EMAIL to an allowed domain.`)
  process.exit(2)
}

const service = createClient(SUPA_URL, SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false }
})

const password = randomBytes(24).toString('base64url')

const { data, error } = await service.auth.admin.createUser({
  email: EMAIL,
  password,
  email_confirm: true,
  user_metadata: { name: 'Agent QA' }
})

if (error) {
  // Already there is the common case on a re-run. Rotating the password is the
  // useful thing to do rather than erroring out, since the point of running this
  // twice is usually that the password was lost.
  if (/already/i.test(error.message)) {
    const { data: existing } = await service.auth.admin.listUsers()
    const found = existing?.users?.find((u) => u.email === EMAIL)
    if (!found) {
      console.error(`Supabase says ${EMAIL} exists but it is not in the user list: ${error.message}`)
      process.exit(1)
    }
    const { error: updateError } = await service.auth.admin.updateUserById(found.id, { password })
    if (updateError) {
      console.error(`Could not rotate the password: ${updateError.message}`)
      process.exit(1)
    }
    console.log(`${EMAIL} already existed — password rotated.`)
  } else {
    console.error(`Could not create ${EMAIL}: ${error.message}`)
    process.exit(1)
  }
} else {
  console.log(`Created ${EMAIL} (${data.user?.id}).`)
}

const { data: profile } = await service
  .from('profiles')
  .select('email, is_admin, can_ship')
  .eq('email', EMAIL)
  .maybeSingle()

if (profile?.is_admin || profile?.can_ship) {
  console.error('\nWARNING: the QA account holds is_admin or can_ship. It must be a plain member — a verifier with admin rights is not verifying what a member sees.')
}

console.log('\nAdd these to Vercel (server-side, no VITE_ prefix). The password is shown once:\n')
console.log(`  BBCT_QA_EMAIL=${EMAIL}`)
console.log(`  BBCT_QA_PASSWORD=${password}`)
