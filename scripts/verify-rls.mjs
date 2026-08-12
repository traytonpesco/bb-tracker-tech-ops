// Proves the admin gate holds against a real member JWT rather than against a
// hidden button. Every check here is aimed at a write the UI refuses to offer a
// member; the point is that the database refuses it too, so a hand-rolled fetch
// from the console gets nowhere.
//
// Sessions are minted with the admin API's magic-link generator and consumed
// immediately. Nothing is created and no password is ever set, because
// `enable_signup = false` is a deliberate part of the threat model and a test
// that weakens it to run is not a test of the shipped system.
//
// ⚠️ Running this invalidates any unopened magic link in the inbox of the accounts
// it uses — GoTrue keeps one outstanding token per user, so minting a new one
// supersedes it. See the longer note in verify-ui.mjs.
//
// Usage: SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
//          node scripts/verify-rls.mjs

import { createClient } from '@supabase/supabase-js'

const URL = process.env.SUPABASE_URL
const ANON = process.env.SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!URL || !ANON || !SERVICE) {
  console.error('Need SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in the environment.')
  process.exit(2)
}

const ADMIN_EMAIL = 'will@secretlab.com'
const MEMBER_EMAIL = 'sam@bright.blue'

const service = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })

// A real session for a seeded user, without touching their credentials: the
// admin API mints a magic-link token, and verifying it is exactly what clicking
// the emailed link does. The token is single-use and dies here.
async function sessionFor(email) {
  const { data: link, error: linkError } = await service.auth.admin.generateLink({ type: 'magiclink', email })
  if (linkError) throw new Error(`generateLink(${email}): ${linkError.message}`)

  const client = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: 'email'
  })
  if (error) throw new Error(`verifyOtp(${email}): ${error.message}`)
  if (!data.session) throw new Error(`no session for ${email}`)
  return { client, userId: data.user.id }
}

const results = []

// Outcomes are distinguished rather than collapsed into pass/fail, because the
// shape of a refusal is load-bearing for the client: `requireRows` in
// src/data/mutations.ts converts a zero-row write into a thrown PermissionError,
// and it can only do that if the write really does come back empty instead of
// erroring, or vice versa.
function classify({ data, error }) {
  if (error) return { kind: 'error', detail: `${error.code ?? '?'} ${error.message}` }
  if (Array.isArray(data)) {
    return data.length === 0
      ? { kind: 'silent-refusal', detail: '200 with 0 rows' }
      : { kind: 'allowed', detail: `${data.length} row(s)` }
  }
  return { kind: 'allowed', detail: 'no rows requested' }
}

async function check(name, expected, run) {
  let outcome
  try {
    outcome = classify(await run())
  } catch (e) {
    outcome = { kind: 'threw', detail: e.message }
  }
  const pass = Array.isArray(expected) ? expected.includes(outcome.kind) : outcome.kind === expected
  results.push({ name, expected: String(expected), got: outcome.kind, detail: outcome.detail, pass })
  const mark = pass ? 'PASS' : 'FAIL'
  console.log(`  ${mark}  ${name}\n        expected ${expected}, got ${outcome.kind} (${outcome.detail})`)
}

async function main() {
  console.log('Minting sessions...')
  const admin = await sessionFor(ADMIN_EMAIL)
  const member = await sessionFor(MEMBER_EMAIL)

  // Confirm the fixtures are what the test assumes. A member who is quietly an
  // admin would make every check below pass for the wrong reason.
  const { data: profiles } = await service.from('profiles').select('id, email, is_admin')
  const adminProfile = profiles.find(p => p.id === admin.userId)
  const memberProfile = profiles.find(p => p.id === member.userId)
  console.log(`  admin  ${ADMIN_EMAIL} is_admin=${adminProfile?.is_admin}`)
  console.log(`  member ${MEMBER_EMAIL} is_admin=${memberProfile?.is_admin}`)
  if (adminProfile?.is_admin !== true) throw new Error('fixture: expected admin to be admin')
  if (memberProfile?.is_admin !== false) throw new Error('fixture: expected member to NOT be admin')

  // A scratch initiative so the seven real ones are never the test subject.
  const scratchId = '99999999-0000-4000-8000-00000000dead'
  await service.from('initiatives').delete().eq('id', scratchId)
  const { error: scratchError } = await service.from('initiatives').insert({
    id: scratchId,
    name: 'RLS scratch (delete me)',
    position: 9999
  })
  if (scratchError) throw new Error(`scratch insert: ${scratchError.message}`)

  const { data: scratchTask, error: taskError } = await service
    .from('tasks')
    .insert({ initiative_id: scratchId, title: 'RLS scratch task', status: 'todo' })
    .select('id')
  if (taskError) throw new Error(`scratch task insert: ${taskError.message}`)
  if (!scratchTask?.length) throw new Error('scratch task insert returned no rows')
  const scratchTaskId = scratchTask[0].id
  let scratchFeatureRequestId = null
  const scratchRunId = '99999999-0000-4000-8000-00000000beef'

  const m = member.client
  const a = admin.client

  console.log('\n--- MEMBER: writes the UI never offers ---')

  await check('member cannot create an initiative', 'error', () =>
    m.from('initiatives').insert({ name: 'member made this', position: 500 }).select('id'))

  await check('member cannot rename an initiative', 'silent-refusal', () =>
    m.from('initiatives').update({ name: 'renamed by member' }).eq('id', scratchId).select('id'))

  // The two columns the new features write. If a member can set these, the
  // lead picker's admin-only gate and the timeline's admin-only spans are
  // decoration.
  await check('member cannot assign an initiative lead (owner_id, §11.3)', 'silent-refusal', () =>
    m.from('initiatives').update({ owner_id: member.userId }).eq('id', scratchId).select('id'))

  await check('member cannot set initiative start_date (§11.1)', 'silent-refusal', () =>
    m.from('initiatives').update({ start_date: '2026-01-01' }).eq('id', scratchId).select('id'))

  await check('member cannot reorder initiatives (position)', 'silent-refusal', () =>
    m.from('initiatives').update({ position: 1 }).eq('id', scratchId).select('id'))

  await check('member cannot delete an initiative', 'silent-refusal', () =>
    m.from('initiatives').delete().eq('id', scratchId).select('id'))

  await check('member cannot delete a task', 'silent-refusal', () =>
    m.from('tasks').delete().eq('id', scratchTaskId).select('id'))

  const scratchDocId = '99999999-0000-4000-8000-00000000d0c5'
  await service.from('documents').delete().eq('id', scratchDocId)
  const { error: scratchDocError } = await service.from('documents').insert({
    id: scratchDocId,
    initiative_id: scratchId,
    title: 'RLS scratch doc',
    format: 'md',
    body: 'probe'
  })
  if (scratchDocError) throw new Error(`scratch doc insert: ${scratchDocError.message}`)

  await check('member cannot hard-delete a document', 'silent-refusal', () =>
    m.from('documents').delete().eq('id', scratchDocId).select('id'))

  console.log('\n--- MEMBER: privilege escalation ---')

  // The escalation path that the hidden-button audit cannot see. `authenticated`
  // holds a column-level UPDATE grant on is_admin and profiles_update_self
  // permits writing one's own row, so the only thing standing here is the
  // enforce_profiles_is_admin_guard trigger.
  await check('member cannot promote SELF to admin', 'error', () =>
    m.from('profiles').update({ is_admin: true }).eq('id', member.userId).select('id'))

  await check('member cannot promote SOMEONE ELSE to admin', ['error', 'silent-refusal'], () =>
    m.from('profiles').update({ is_admin: true }).eq('id', adminProfile.id).select('id'))

  // can_ship spends money and puts code in main without a human reading it, so it
  // is guarded by the same trigger as is_admin and gets the same attack.
  await check('member cannot grant SELF can_ship', 'error', () =>
    m.from('profiles').update({ can_ship: true }).eq('id', member.userId).select('id'))

  await check('member cannot grant SOMEONE ELSE can_ship', ['error', 'silent-refusal'], () =>
    m.from('profiles').update({ can_ship: true }).eq('id', adminProfile.id).select('id'))

  await check('member cannot forge a note as another author', 'error', () =>
    m.from('task_notes').insert({ task_id: scratchTaskId, author_id: admin.userId, body: 'forged' }).select('id'))

  console.log('\n--- MEMBER: writes that SHOULD work (the app must stay usable) ---')

  await check('member CAN rename themselves', 'allowed', () =>
    m.from('profiles').update({ name: memberProfile.name ?? 'Sam' }).eq('id', member.userId).select('id'))

  await check('member CAN update a task', 'allowed', () =>
    m.from('tasks').update({ status: 'doing' }).eq('id', scratchTaskId).select('id'))

  await check('member CAN create a task', 'allowed', () =>
    m.from('tasks').insert({ initiative_id: scratchId, title: 'member task', status: 'todo' }).select('id'))

  await check('member CAN add their own note', 'allowed', () =>
    m.from('task_notes').insert({ task_id: scratchTaskId, author_id: member.userId, body: 'mine' }).select('id'))

  await check('member CAN archive a document (soft delete)', 'allowed', () =>
    m.from('documents').update({ archived_at: new Date().toISOString() }).eq('id', scratchDocId).select('id'))

  await check('member CAN submit a feature request', 'allowed', async () => {
    const result = await m.from('feature_requests').insert({
      author_id: member.userId,
      title: 'RLS scratch request',
      description: 'Harness probe — safe to delete'
    }).select('id')
    if (result.data?.[0]?.id) scratchFeatureRequestId = result.data[0].id
    return result
  })

  await check('member CAN read every feature request', 'allowed', () =>
    m.from('feature_requests').select('id, title'))

  await check('member CAN upvote a feature request', 'allowed', () =>
    m.from('feature_request_votes').insert({
      feature_request_id: scratchFeatureRequestId,
      voter_id: member.userId,
      vote: 1
    }).select('feature_request_id'))

  await check('member cannot forge a vote as another member', 'error', () =>
    m.from('feature_request_votes').insert({
      feature_request_id: scratchFeatureRequestId,
      voter_id: admin.userId,
      vote: 1
    }).select('feature_request_id'))

  await check('member cannot forge a feature request as another author', 'error', () =>
    m.from('feature_requests').insert({
      author_id: admin.userId,
      title: 'forged',
      description: 'should not land'
    }).select('id'))

  await check('member cannot resolve a feature request', 'silent-refusal', () =>
    m.from('feature_requests')
      .update({ resolution: 'shipped', resolved_at: new Date().toISOString() })
      .eq('id', scratchFeatureRequestId)
      .select('id'))

  // Agent runs: readable by the whole team, writable only by the server. A member
  // who can write one can claim "shipped" on a request nobody built, or free the
  // one-open-run lock and buy a second agent on the same repo.
  const { error: scratchRunError } = await service.from('feature_request_runs').insert({
    id: scratchRunId,
    feature_request_id: scratchFeatureRequestId,
    status: 'running'
  })
  if (scratchRunError) throw new Error(`scratch run insert: ${scratchRunError.message}`)

  await check('member CAN watch an agent run', 'allowed', () =>
    m.from('feature_request_runs').select('id, status').eq('id', scratchRunId))

  await check('member cannot start an agent run directly', 'error', () =>
    m.from('feature_request_runs').insert({
      feature_request_id: scratchFeatureRequestId,
      status: 'queued'
    }).select('id'))

  await check('member cannot mark a run shipped', 'error', () =>
    m.from('feature_request_runs').update({ status: 'shipped' }).eq('id', scratchRunId).select('id'))

  await check('member cannot delete a run to unlock a second agent', 'error', () =>
    m.from('feature_request_runs').delete().eq('id', scratchRunId).select('id'))

  // last_synced_at is a spending control, not bookkeeping: held forward it stops a
  // run being advanced at all, and pushed back it buys Cursor calls at whatever
  // rate the caller likes. Both the column and the function that moves it are
  // server-only, and the function's EXECUTE would default to PUBLIC if the
  // migration had not revoked it.
  await check('member cannot stamp last_synced_at on a run', 'error', () =>
    m.from('feature_request_runs')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('id', scratchRunId)
      .select('id'))

  await check('member cannot claim a run for sync', 'error', () =>
    m.rpc('claim_run_for_sync', { run_id: scratchRunId, min_interval: '15 seconds' }))

  await check('the server CAN claim a run for sync (else nothing advances)', 'allowed', () =>
    service.rpc('claim_run_for_sync', { run_id: scratchRunId, min_interval: '15 seconds' }))

  await check('a second claim inside the window is refused', 'allowed', async () => {
    const { data, error } = await service.rpc('claim_run_for_sync', {
      run_id: scratchRunId,
      min_interval: '15 seconds'
    })
    if (error) return { data: null, error }
    // The claim is the only thing standing between two overlapping sync calls and
    // two paid retries, so `false` here is the pass.
    return data === false ? { data: 'refused', error: null } : { data: null, error: { code: 'RACE', message: 'a second claim inside the window succeeded' } }
  })

  await check('member CAN read every initiative', 'allowed', () =>
    m.from('initiatives').select('id, name'))

  console.log('\n--- ADMIN: the same writes must succeed ---')

  await check('admin CAN assign an initiative lead (§11.3)', 'allowed', () =>
    a.from('initiatives').update({ owner_id: member.userId }).eq('id', scratchId).select('id'))

  await check('admin CAN unassign an initiative lead (null)', 'allowed', () =>
    a.from('initiatives').update({ owner_id: null }).eq('id', scratchId).select('id'))

  await check('admin CAN set initiative start_date (§11.1)', 'allowed', () =>
    a.from('initiatives').update({ start_date: '2026-07-01' }).eq('id', scratchId).select('id'))

  await check('admin CAN hard-delete a document', 'allowed', () =>
    a.from('documents').delete().eq('id', scratchDocId).select('id'))

  await check('admin CAN delete an initiative', 'allowed', () =>
    a.from('initiatives').delete().eq('id', scratchId).select('id'))

  await check('admin CAN resolve a feature request', 'allowed', () =>
    a.from('feature_requests')
      .update({ resolution: 'shipped', resolved_at: new Date().toISOString() })
      .eq('id', scratchFeatureRequestId)
      .select('id'))

  // Escalation must be verified as *state*, not just as a rejected call: a
  // partially-applied write would leave a member permanently admin.
  const { data: after } = await service
    .from('profiles')
    .select('email, is_admin, can_ship')
    .eq('id', member.userId)
  const stillMember = after[0].is_admin === false && after[0].can_ship === false
  results.push({
    name: 'member is STILL not admin and STILL cannot ship after all attempts',
    expected: 'is_admin=false can_ship=false',
    got: `is_admin=${after[0].is_admin} can_ship=${after[0].can_ship}`,
    detail: 'post-condition',
    pass: stillMember
  })
  console.log(`\n  ${stillMember ? 'PASS' : 'FAIL'}  member is STILL not admin and STILL cannot ship (is_admin=${after[0].is_admin}, can_ship=${after[0].can_ship})`)

  // Cleanup via service role so a refused delete cannot leave debris behind.
  if (scratchFeatureRequestId) {
    await service.from('feature_request_votes').delete().eq('feature_request_id', scratchFeatureRequestId)
    // Cascades from the request too, but an explicit delete keeps the teardown
    // readable and survives the FK being loosened later.
    await service.from('feature_request_runs').delete().eq('feature_request_id', scratchFeatureRequestId)
  }
  await service.from('feature_requests').delete().eq('title', 'RLS scratch request')
  await service.from('initiatives').delete().eq('id', scratchId)
  const { data: debris } = await service.from('initiatives').select('id').eq('id', scratchId)
  const clean = (debris ?? []).length === 0
  console.log(`  ${clean ? 'PASS' : 'FAIL'}  scratch data removed`)
  results.push({ name: 'scratch data removed', expected: 'gone', got: clean ? 'gone' : 'present', detail: '', pass: clean })

  const failed = results.filter(r => !r.pass)
  console.log(`\n${'='.repeat(60)}`)
  console.log(`${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length) {
    console.log('\nFAILURES:')
    for (const f of failed) console.log(`  - ${f.name}: expected ${f.expected}, got ${f.got} (${f.detail})`)
    process.exit(1)
  }
  console.log('The admin gate holds against a real member token.')
}

main().catch(e => {
  console.error(`\nHARNESS ERROR: ${e.message}`)
  process.exit(2)
})
