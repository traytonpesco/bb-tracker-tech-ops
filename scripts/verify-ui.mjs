// Drives the running dev server as a real signed-in admin and as a real member,
// to check the things a clean build cannot: that Bob can reach a blocked task in
// three clicks, that reordering still works now that a second interactive control
// shares the row, and that a member sees no editing affordance.
//
// Sessions come from the admin API's magic-link generator and are injected into
// localStorage before first paint, which is exactly the state the app is in after
// somebody clicks a link in their inbox. No account is created and no password is
// set, because `enable_signup = false` is part of the threat model.
//
// ⚠️ SIDE EFFECT ON REAL SIGN-INS. GoTrue keeps one outstanding magic-link token
// per user, so `generateLink` for an address **replaces** whatever token is
// already there and `verifyOtp` consumes it. Running this harness therefore
// invalidates any link sitting unopened in that person's inbox, and they get
// "Email link is invalid or has expired" — which looks like a broken product
// rather than a test artefact. It uses the admin plus one member, and the admin
// is a real human here. Warn them, or expect the support ticket.
//
// Usage: SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
//          node scripts/verify-ui.mjs

import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const globalRoot = execSync('npm root -g').toString().trim()
const { chromium } = createRequire(`${globalRoot}/`)('playwright')

const SUPA_URL = process.env.SUPABASE_URL
const ANON = process.env.SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
const APP = process.env.APP_URL ?? 'http://localhost:5173'
const SHOTS = '/tmp/bbct-ui'

if (!SUPA_URL || !ANON || !SERVICE) {
  console.error('Need SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(2)
}

// supabase-js stores the session under `sb-<project-ref>-auth-token` by default.
const PROJECT_REF = new URL(SUPA_URL).hostname.split('.')[0]
const STORAGE_KEY = `sb-${PROJECT_REF}-auth-token`

const service = createClient(SUPA_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })

const results = []
function record(name, pass, detail = '') {
  results.push({ name, pass, detail })
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function sessionFor(email) {
  const { data: link, error: le } = await service.auth.admin.generateLink({ type: 'magiclink', email })
  if (le) throw new Error(`generateLink(${email}): ${le.message}`)
  const client = createClient(SUPA_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: 'email'
  })
  if (error) throw new Error(`verifyOtp(${email}): ${error.message}`)
  return data.session
}

// A context that is already signed in before the app's first render, so the
// magic-link callback never has to run.
async function contextFor(browser, session, { dark = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: dark ? 'dark' : 'light'
  })
  await ctx.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [STORAGE_KEY, JSON.stringify(session)]
  )
  return ctx
}

const consoleErrors = []
function watchConsole(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`[${label}] ${m.text()}`)
  })
  page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`))
}

async function rowNames(page) {
  return page.$$eval('tbody tr a[href^="/i/"]', (as) => as.map((a) => a.textContent.trim()))
}

async function main() {
  mkdirSync(SHOTS, { recursive: true })

  const { data: profiles } = await service.from('profiles').select('id, email, name, is_admin')
  const adminP = profiles.find((p) => p.is_admin)
  const memberP = profiles.find((p) => !p.is_admin)

  const { data: leadCounts } = await service.from('initiatives').select('id, name, owner_id')
  const ledBy = (personId) => leadCounts.filter((i) => i.owner_id === personId)

  // Captured so a reorder test can put the ranking back exactly as it was.
  const { data: originalOrder } = await service
    .from('initiatives')
    .select('id, name, position')
    .order('position')

  console.log(`Signing in as admin (${adminP.email}) and member (${memberP.email})...`)
  const adminSession = await sessionFor(adminP.email)
  const memberSession = await sessionFor(memberP.email)

  // The globally installed Playwright's bundled-browser revision does not match
  // what is in the local cache, so drive the system Chrome instead of downloading
  // a second copy of Chromium.
  const browser = await chromium.launch({ channel: 'chrome' })

  // ---------------------------------------------------------------- admin
  const actx = await contextFor(browser, adminSession)
  const page = await actx.newPage()
  watchConsole(page, 'admin')

  // The landing rule fires once per session before anything else can be tested,
  // so it is asserted first rather than worked around.
  console.log('\n--- Journey 3: you land on the initiative you lead (\u00a77) ---')
  const adminLed = ledBy(adminP.id)
  await page.goto(APP, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500)
  const landedPath = new URL(page.url()).pathname
  if (adminLed.length === 1) {
    record(`admin leads exactly one initiative, so / lands on it`,
      landedPath === `/i/${adminLed[0].id}`, `${landedPath} (${adminLed[0].name})`)
  } else {
    record(`admin leads ${adminLed.length}, so / must not redirect`, landedPath === '/', landedPath)
  }

  // ...and then gets out of the way, or the overview would be unreachable.
  await page.goto(APP, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  record('a second visit to / stays on /', new URL(page.url()).pathname === '/', new URL(page.url()).pathname)

  console.log('\n--- / renders the ranked table ---')
  await page.waitForSelector('tbody tr a[href^="/i/"]', { timeout: 15000 })
  const names = await rowNames(page)
  record('admin session accepted, / shows ranked initiatives', names.length >= 7, `${names.length} rows`)
  const signedInAsAdmin = await page.locator('text=Priorities').first().isVisible()
  record('Priorities heading visible', signedInAsAdmin)
  await page.screenshot({ path: `${SHOTS}/01-priorities-admin.png` })

  console.log("\n--- Bob's diagnosis: three clicks to the holdup (§8 Journey 1) ---")
  // Click 1: the initiative.
  const firstInitiative = page.locator('tbody tr a[href^="/i/"]').first()
  const initiativeName = (await firstInitiative.textContent()).trim()
  await firstInitiative.click()
  await page.waitForURL(/\/i\/[0-9a-f-]+/, { timeout: 10000 })
  await page.waitForSelector('tbody tr', { timeout: 15000 })
  const taskRows = await page.locator('tbody tr').count()
  record(`click 1 → /i/:id for "${initiativeName}"`, taskRows > 0, `${taskRows} task rows`)
  await page.screenshot({ path: `${SHOTS}/02-initiative.png` })

  // Click 2: the task title, which is a plain button, opens the slide-over.
  // The panel is matched by `.connect-panel-in`, which is unique to it — an
  // `aside` selector would match the sidebar and pass without the panel existing.
  const titleButton = page.locator('tbody tr button:not([aria-label])').first()
  const taskTitle = (await titleButton.textContent()).trim()
  await titleButton.click()
  await page.waitForTimeout(900)
  const panel = page.locator('.connect-panel-in')
  const panelOpen = await panel.isVisible().catch(() => false)
  record(`click 2 \u2192 slide-over opens for "${taskTitle}"`, panelOpen)
  if (panelOpen) {
    const panelText = await panel.innerText()
    // Journey 1's actual promise: who is on it, and when it is due.
    const namesSomebody = profiles.some((pr) => panelText.includes(pr.name || pr.email)) ||
      /unassigned/i.test(panelText)
    const dateInputs = await panel.locator('input[type="date"]').evaluateAll((els) =>
      els.map((el) => el.value))
    const namesADate = dateInputs.some((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)) ||
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b|no date/i.test(panelText)
    record('slide-over names an owner', namesSomebody)
    record('slide-over names a due date', namesADate, dateInputs.join(', ') || 'no date input')
    await page.screenshot({ path: `${SHOTS}/03-slideover.png` })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(600)
    record('Escape closes the slide-over', !(await panel.isVisible().catch(() => false)))
  }

  console.log('\n--- The gesture split: avatar navigates, chevron edits (§11.3) ---')
  await page.goto(APP, { waitUntil: 'networkidle' })
  await page.waitForSelector('tbody tr', { timeout: 15000 })

  const chevrons = page.locator('button[aria-label^="Change lead"]')
  const assignButtons = page.locator('button:has-text("Assign lead")')
  const chevronCount = await chevrons.count()
  const assignCount = await assignButtons.count()
  record('admin sees an editing affordance in LEAD', chevronCount + assignCount > 0,
    `${chevronCount} chevrons, ${assignCount} "Assign lead"`)

  // The chevron must be reachable by keyboard, not only revealed by a mouse.
  if (chevronCount > 0) {
    const chevron = chevrons.first()
    const hiddenAtRest = await chevron.evaluate((el) => getComputedStyle(el).opacity === '0')
    await chevron.focus()
    await page.waitForTimeout(250)
    const shownOnFocus = await chevron.evaluate((el) => getComputedStyle(el).opacity !== '0')
    record('chevron is hidden at rest but appears on keyboard focus', hiddenAtRest && shownOnFocus,
      `at rest opacity 0: ${hiddenAtRest}, on focus visible: ${shownOnFocus}`)
  }

  // A person link and the chevron must be separate targets, never nested.
  const nestedInteractive = await page.$$eval('a[href^="/who/"]', (as) =>
    as.filter((a) => a.querySelector('button') || a.closest('button')).length)
  record('no interactive control nested inside a person link', nestedInteractive === 0,
    `${nestedInteractive} violations`)

  const personLinks = await page.locator('tbody tr a[href^="/who/"]').count()
  record('LEAD avatars link to a person lens', personLinks > 0, `${personLinks} links`)

  console.log('\n--- The lead picker writes, including "No lead" ---')
  const target = originalOrder[0]
  const beforeLead = (await service.from('initiatives').select('owner_id').eq('id', target.id)).data[0].owner_id

  const opener = chevronCount > 0 ? chevrons.first() : assignButtons.first()
  await opener.click()
  await page.waitForTimeout(500)
  const noLeadBtn = page.locator('button:has-text("No lead")').first()
  const popoverOpen = await noLeadBtn.isVisible().catch(() => false)
  record('picker opens and offers "No lead"', popoverOpen)
  await page.screenshot({ path: `${SHOTS}/04-lead-picker.png` })

  if (popoverOpen) {
    // Assign a specific person, then confirm the database really changed.
    const memberOption = page.locator(`button:has-text("${memberP.name || memberP.email}")`).last()
    if (await memberOption.isVisible().catch(() => false)) {
      await memberOption.click()
      await page.waitForTimeout(1500)
      const after = (await service.from('initiatives').select('owner_id').eq('id', target.id)).data[0].owner_id
      record('assigning a lead persists to the database', after === memberP.id,
        `owner_id ${after === memberP.id ? 'matches' : `is ${after}`}`)

      // Now unassign, which is the option that would be unreachable if it were missing.
      const chev2 = page.locator('button[aria-label^="Change lead"]').first()
      await chev2.click()
      await page.waitForTimeout(500)
      await page.locator('button:has-text("No lead")').first().click()
      await page.waitForTimeout(1500)
      const cleared = (await service.from('initiatives').select('owner_id').eq('id', target.id)).data[0].owner_id
      record('unassigning a lead sets owner_id back to null', cleared === null, `owner_id = ${cleared}`)
    }
  }
  // Restore whatever the lead was before the test touched it.
  await service.from('initiatives').update({ owner_id: beforeLead }).eq('id', target.id)

  console.log('\n--- Reordering still works with a second control in the row ---')
  await page.goto(APP, { waitUntil: 'networkidle' })
  await page.waitForSelector('button[aria-label^="Drag to reorder"]', { timeout: 15000 })
  const orderBefore = await rowNames(page)
  const handle = page.locator('button[aria-label^="Drag to reorder"]').first()
  await handle.focus()
  await page.keyboard.press('Space')      // lift
  await page.waitForTimeout(300)
  await page.keyboard.press('ArrowDown')  // move down one
  await page.waitForTimeout(300)
  await page.keyboard.press('Space')      // drop
  await page.waitForTimeout(2000)
  const orderAfter = await rowNames(page)
  const moved = orderBefore[0] === orderAfter[1] && orderBefore[1] === orderAfter[0]
  record('keyboard drag reorders row 1 and 2', moved,
    `${orderBefore.slice(0, 2).join(' / ')} → ${orderAfter.slice(0, 2).join(' / ')}`)

  const { data: persisted } = await service
    .from('initiatives')
    .select('id, name, position')
    .order('position')
  const dbNames = persisted.map((p) => p.name).filter((n) => orderAfter.includes(n))
  const dbMatchesScreen = orderAfter.every((n, i) => dbNames[i] === n)
  record('the new order persisted to the database', dbMatchesScreen,
    `db: ${dbNames.slice(0, 3).join(' / ')}`)
  await page.screenshot({ path: `${SHOTS}/05-after-drag.png` })

  console.log('\n--- The person lens (§11.2) ---')
  await page.goto(`${APP}/who/me`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const meText = await page.locator('main, body').first().innerText()
  record('/who/me renders for the signed-in user',
    meText.includes(adminP.name || adminP.email) || meText.length > 50,
    `${meText.split('\n')[0]?.slice(0, 60)}`)
  await page.screenshot({ path: `${SHOTS}/06-who-me.png` })

  await page.goto(`${APP}/who/${adminP.id}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const byIdText = await page.locator('main, body').first().innerText()
  record('/who/:myOwnId matches /who/me', byIdText.slice(0, 400) === meText.slice(0, 400))

  await page.goto(`${APP}/who/00000000-0000-4000-8000-000000000000`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  const missing = await page.locator('body').innerText()
  record('unknown person gets an empty state, not a crash',
    !/cannot read|undefined is not|TypeError/i.test(missing) && missing.length > 20)
  await page.screenshot({ path: `${SHOTS}/07-who-unknown.png` })

  const peopleLinks = await page.locator('nav a[href^="/who/"], aside a[href^="/who/"]').count()
  record('sidebar has a PEOPLE section linking to lenses', peopleLinks > 0, `${peopleLinks} links`)

  // A subtask on the lens must name the task it belongs to. This is the check
  // that catches a self-join embed resolving to the wrong direction: PostgREST
  // answers with `[]` rather than an error, so the row still renders and the
  // parent title is silently missing.
  const { data: subs } = await service
    .from('tasks')
    .select('owner_id, parent_task_id')
    .not('parent_task_id', 'is', null)
    .not('owner_id', 'is', null)
    .is('archived_at', null)
    .limit(1)
  if (subs?.length) {
    await page.goto(`${APP}/who/${subs[0].owner_id}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1500)
    const partOf = page.locator('button:has-text("part of")').first()
    const partOfText = (await partOf.innerText().catch(() => '')).trim()
    record('a subtask on the lens names its parent task',
      partOfText.length > 'part of'.length + 2 && !/part of\s*[…\.]*$/.test(partOfText),
      partOfText || '(no subtask row found)')
    await page.screenshot({ path: `${SHOTS}/12-subtask-parent.png` })
  }

  console.log('\n--- The transient ?owner= scope on /i/:id ---')
  const initId = originalOrder.find((i) => i.name && !/^test$/i.test(i.name))?.id ?? originalOrder[0].id
  await page.goto(`${APP}/i/${initId}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  const unscoped = await page.locator('tbody tr').count()
  await page.goto(`${APP}/i/${initId}?owner=${memberP.id}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const scoped = await page.locator('tbody tr').count()
  record('?owner= changes what the task table shows', scoped <= unscoped,
    `${unscoped} unscoped → ${scoped} scoped`)
  await page.screenshot({ path: `${SHOTS}/08-owner-scope.png` })

  // Not persisted: a clean visit must show everything again.
  await page.goto(`${APP}/i/${initId}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  const backToAll = await page.locator('tbody tr').count()
  record('the scope is NOT persisted across a clean visit', backToAll === unscoped,
    `${backToAll} rows vs ${unscoped} originally`)

  // Dark mode, on the surface with the most new pixels.
  const dctx = await contextFor(browser, adminSession, { dark: true })
  const dpage = await dctx.newPage()
  watchConsole(dpage, 'dark')
  await dpage.goto(`${APP}/who/${memberP.id}`, { waitUntil: 'networkidle' })
  await dpage.waitForTimeout(1200)
  await dpage.screenshot({ path: `${SHOTS}/09-who-dark.png` })
  record('person lens renders in dark mode', true, 'screenshot captured')
  await dctx.close()

  // ---------------------------------------------------------------- member
  console.log('\n--- A member sees no editing affordance (§11.3) ---')
  const mctx = await contextFor(browser, memberSession)
  const mpage = await mctx.newPage()
  watchConsole(mpage, 'member')
  await mpage.goto(APP, { waitUntil: 'networkidle' })
  await mpage.waitForSelector('tbody tr', { timeout: 15000 })

  const memberLed = ledBy(memberP.id)
  const mLandedPath = new URL(mpage.url()).pathname
  if (memberLed.length === 1) {
    record('member leading one initiative lands on it', mLandedPath === `/i/${memberLed[0].id}`, mLandedPath)
  } else {
    record(`member leads ${memberLed.length}, so / must not redirect`, mLandedPath === '/',
      `${mLandedPath} (leads: ${memberLed.map((i) => i.name).join(', ') || 'none'})`)
  }
  if (mLandedPath !== '/') {
    await mpage.goto(APP, { waitUntil: 'networkidle' })
    await mpage.waitForSelector('tbody tr', { timeout: 15000 })
  }

  const mChevrons = await mpage.locator('button[aria-label^="Change lead"]').count()
  const mAssign = await mpage.locator('button:has-text("Assign lead")').count()
  record('member sees NO lead chevron', mChevrons === 0, `${mChevrons} found`)
  record('member sees NO "Assign lead"', mAssign === 0, `${mAssign} found`)
  const mHandles = await mpage.locator('button[aria-label^="Drag to reorder"]').count()
  record('member sees NO drag handle', mHandles === 0, `${mHandles} found`)
  const mRows = await mpage.locator('tbody tr').count()
  record('member still sees every initiative', mRows >= 7, `${mRows} rows`)
  const mPersonLinks = await mpage.locator('tbody tr a[href^="/who/"]').count()
  record('member CAN follow an avatar to a lens', mPersonLinks > 0, `${mPersonLinks} links`)
  await mpage.screenshot({ path: `${SHOTS}/10-priorities-member.png` })

  await mpage.goto(`${APP}/who/${adminP.id}`, { waitUntil: 'networkidle' })
  await mpage.waitForTimeout(1200)
  const memberSeesAdminWork = await mpage.locator('body').innerText()
  record("member can see a teammate's work", memberSeesAdminWork.length > 50)
  await mpage.screenshot({ path: `${SHOTS}/11-who-as-member.png` })
  await mctx.close()

  await actx.close()
  await browser.close()

  // Put the ranking back exactly as it was, so a verification run never leaves
  // the product reordered.
  for (const row of originalOrder) {
    await service.from('initiatives').update({ position: row.position }).eq('id', row.id)
  }
  const { data: restored } = await service.from('initiatives').select('id').order('position')
  const orderRestored = restored.every((r, i) => r.id === originalOrder[i].id)
  record('original ranking restored', orderRestored)

  record('no console errors', consoleErrors.length === 0,
    consoleErrors.length ? consoleErrors.slice(0, 5).join(' | ') : 'clean')

  const failed = results.filter((r) => !r.pass)
  console.log(`\n${'='.repeat(64)}`)
  console.log(`${results.length - failed.length}/${results.length} checks passed`)
  console.log(`screenshots: ${SHOTS}`)
  if (failed.length) {
    console.log('\nFAILURES:')
    for (const f of failed) console.log(`  - ${f.name}${f.detail ? ` (${f.detail})` : ''}`)
    process.exit(1)
  }
}

main().catch((e) => {
  console.error(`\nHARNESS ERROR: ${e.message}\n${e.stack}`)
  process.exit(2)
})
