// Rotates the password on the account `browser-qa` signs in as.
//
// Humans reach this app through Google, which needs a browser to redirect and a
// consent screen to click, and QA has neither. So this one account authenticates
// with a password and the *anon* key, and injects the session — the same shape as
// scripts/verify-ui.mjs, minus the service-role key, which never leaves this
// machine.
//
// It no longer lives up to its name on a cold start, and that is deliberate.
// `enforce_verified_google_signup` is a BEFORE INSERT trigger on auth.users, so it
// binds the admin API exactly as it binds the browser: this script can rotate the
// existing account's password all day and cannot bring a new one into being. If
// the QA account is ever actually lost, recreating it is a deliberate, visible
// operation against the database rather than something a script does quietly:
//
//   alter table auth.users disable trigger enforce_verified_google_signup;
//   -- run this script
//   alter table auth.users enable trigger enforce_verified_google_signup;
//
// Re-enabling it is not optional. Leaving that trigger off is the same as leaving
// the front door open, because it is the front door.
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

// A local copy of the boundary's domain rule, so the common typo fails with the
// real reason instead of an opaque signup error from Postgres. It is not the
// check that matters — enforce_verified_google_signup is, and it will refuse this
// address for not being a Google identity regardless of what this says.
const domain = EMAIL.split('@')[1]?.toLowerCase()
if (domain !== 'bright.blue') {
  console.error(`${EMAIL} is not an @bright.blue address. Set BBCT_QA_EMAIL to one.`)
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
    console.error('\nIf that reads as a database error saving the user, it is the signup boundary')
    console.error('refusing a non-Google identity. See the note at the top of this file.')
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
