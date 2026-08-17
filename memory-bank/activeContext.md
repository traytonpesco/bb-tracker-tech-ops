# Active Context

_Last updated: 2026-08-13, after the auth session that made Google the only way in
and shipped it to production. **Start with `INVARIANTS.md`** — one page, every
rule that constrains a change. Then **`plan_v2_snapshot.md` §8** for the five
customer journeys and their wireframes (the spec) and **§11** for the timeline,
the person lens and the lead picker. This file is the status and the decision
log._

## Current focus

**Live and in use.** v2 is deployed and the team signs in with Google; the work
below is the reset that got it here, kept because it is the argument for the shape
the product has. New work starts from the deferred list in §Next steps.

**Technical Operations extension: parked 2026-08-17.** Built in full on the
`tech-ops-extension` branch — four work-area lenses, handoffs, the routing org
chart, the team-update page, the campaign template, the component-failure log
and drag-ordered personal queues — then deliberately **not merged**. The
tracker's users are software and sales, whose initiatives and automations flow
across the company; hardware operations is hands-on and manual and does not
flow that way yet. The reasoning and the resume point live at the top of
`memory-bank/tech_ops_extension_prd.md`.

**Product reset.** The app reproduced Odoo's clunk (two overlapping lifecycles,
five views, 17-field tasks) instead of replacing it. v2 answers three questions —
who is working on what, when it will be done, what the priorities are — plus fast
document access, and deletes everything else.

"One screen" is retired. The MVP is **two screens and a slide-over**: `/` for the
ranked initiatives, `/i/:id` for the tasks inside one, and the task slide-over for
subtasks, documents and the note thread. Each screen answers its questions
completely and holds nothing else. See §8.

## Where the build actually is

**Rewritten 2026-08-04.** The demolition is finished, seven migrations exist (six
core + `feature_requests`), and the MVP routes are on screen with a green build.
Phase 7 ran early: the cloud project is the dev database and `.env` points at it.
**Do not run `supabase start` or Docker** — see §5 in the plan (cloud-first, locked
2026-08-04).

| Phase | State |
|---|---|
| 0 Foundation | Done (cloud-linked; local Docker not required) |
| 1 Demolition | **Done** — `snapshot/` deleted, `App.jsx`/`main.jsx` replaced |
| 2 Snapshot | Superseded and deleted; replaced by `/` on the initiative model |
| 3 Editing | Slide-over with subtasks and the note thread — audited, Escape fixed |
| 4 Ranking | Rebuilt against initiatives: admin drag on `/`, no cap, no `priorities` |
| 5 Documents | Attach, chips, viewer, `/docs`, sidebar folder, drag-to-link, create-from-folder — **done** |
| 6 Dates | Freshness done on tasks **and** initiatives; calendar still unwired |
| 7 Go live | **Done 2026-08-13** — deployed to `bb-tracker-alpha.vercel.app`, Google sign-in live |
| 8 Email | **Dropped.** Google sends no mail, so there is nothing left for SMTP to deliver |
| 11 Additions | **Done** — timeline on `/`, person lens, lead picker; browser-verified |

Routing exists now (`react-router-dom`), so everything is linkable. §11 is built:
the `Table | Timeline` toggle on `/`, `/who/:personId` (+ `/who/me`), the `PEOPLE`
sidebar section, the transient `?owner=` scope, and the admin `LeadPicker` in
three places. Still not built: `/archive`, `/people`, `/calendar` (the component
exists but is wired to no route), and phase 8.

## Verification (added 2026-08-04)

Two harnesses, both re-runnable, wired up as `npm run verify:rls`,
`npm run verify:ui`, and `npm run verify` for everything including typecheck and
build. Both need `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY`; **neither creates an account or sets a password.**
That restraint used to be about tidiness and is now half the point: since
2026-08-13 proving that signup is closed is something the harness tests, so an
account it had to mint in order to run would be the bug it is looking for.

Both harnesses still mint their sessions with the admin API's magic-link generator
and inject them into `localStorage` before first paint. That mechanism outlived the
login it was named after, and deliberately: it produces a real session for any
account without knowing or setting a credential, and its one old hazard — quietly
superseding an unopened link in somebody's inbox — cannot happen now that no link
is ever sent. A **browser** QA agent is the exception and should sign in with the
QA account's password instead; see `.cursor/agents/browser-qa.md`.

- **`scripts/verify-rls.mjs`** — 63 checks. The admin gate holds against a real
  member token, including the escalation path (see §6 in the plan). Includes
  `feature_requests` submit + forgery block. Since 2026-08-13 it also attacks the
  bare anon key that ships in the production bundle, and the signup boundary
  itself — password signup at every shape of address, and the service role's
  attempt to create a non-Google user, all of which must fail.
- **`scripts/verify-ui.mjs`** — 35 checks in headless Chrome: Bob's three-click
  diagnosis, the landing rule in both directions, the avatar-navigates /
  chevron-edits split, lead assign **and** unassign asserted against the
  database, keyboard reordering, the person lens, the `?owner=` scope's
  non-persistence, dark mode, and a member seeing no editing affordance. It
  restores the original ranking afterwards, so a run never leaves the product
  reordered.

**Two real defects were only visible in the browser**, and both are the kind a
clean build cannot catch:

1. **Escape did not close the task slide-over.** The panel calls
   `preventDefault()` in Radix's `onEscapeKeyDown` so a non-modal dialog is not
   dismissed out from under the DocumentViewer — and its own window listener then
   skipped `onClose()` because `defaultPrevented` was true, not knowing the
   preventer was itself. Fixed by comparing event *identity*, not the flag. The
   close button always worked, which is why it survived review.
2. **A subtask on the person lens showed `part of …`** — the self-join embed
   `parent:tasks!parent_task_id(...)` resolves to the *children* direction and
   returns `[]` instead of erroring. See the gotcha in `INVARIANTS.md`.

The lesson worth keeping: both bugs sat behind assertions that only checked for
the absence of an error. **Assert on a value you expect back.** An early version
of the UI harness also "passed" a slide-over check against `aside`, which matched
the sidebar — a test that passes for the wrong reason is worse than one that
fails.

## Cloud project (added 2026-08-03)

`bb-tracker`, ref `agrllejcrhkppakblsww`, us-east-1, Postgres 17.

- Schema and seed were verified against local once during setup; **cloud is now
  the source of truth.** Migration history is reconciled (`supabase migration
  repair`). Apply new migrations with `supabase db push` only — no Docker.
- **Public signup is closed and was verified by attacking it** — `/signup`
  returns 422 `signup_disabled`, and `anon` gets `permission denied` on both
  `tasks` and `is_admin()` over HTTP.
- `supabase config push` sends *the whole file*, including CLI local-dev
  defaults. It silently loosened cloud's `otp_length` (8→6) and `max_frequency`
  (60s→1s); both are pinned back in `config.toml` with comments. Check the diff
  it prints before accepting it, every time.
- `site_url` is the Vercel production URL, with `http://localhost:5173` kept in
  `additional_redirect_urls` so the OAuth round trip works in dev.
- **Email delivery was the go-live blocker until 2026-08-13, and then stopped
  existing.** The argument below is kept because it is still the reason not to
  reintroduce mail casually, but the blocker itself is gone: Google carries the
  sign-in, so the product sends no mail at all and nothing in `api/`, `src/` or
  `scripts/` calls a mail provider. Resend survives only as a commented-out
  `[auth.email.smtp]` block in `config.toml`. **If a future feature needs to send
  mail, custom SMTP is still the only real path** — the built-in Supabase sender
  [refuses](https://supabase.com/docs/guides/auth/auth-smtp) any address outside
  the project team and is not for production.
  - Adding teammates to the Supabase **org** would make the built-in sender reach
    them, and it is tempting because it needs no code. **Do not do this.** Org
    membership grants dashboard access to the project — keys, logs, the SQL
    editor — so it would hand every tracker user the crown jewels in exchange for
    a login email, and the hourly cap is a handful of messages project-wide
    anyway. The gate this whole app builds on is `profiles.is_admin`; org
    membership routes straight around it.
- The admin is `will@secretlab.com` — the seeded `will@bright.blue` was a
  fabricated address at a domain whose mailboxes do not exist. `charles@bright.blue`
  is the second admin. The seeded placeholder identities are gone; the four real
  accounts are the roster.
- `.env` points at **cloud**. Local Supabase URLs are commented out — leave them
  that way. **`supabase start` is not part of the workflow.**

## Google is the only way in (2026-08-13, shipped to production)

The shared password is retired and humans authenticate to Google. The rules live
in `INVARIANTS.md`; what belongs here is why the shape is what it is.

- **The boundary is a database trigger, not a client check.**
  `enforce_verified_google_signup` fires `BEFORE INSERT ON auth.users` and admits a
  new account only when the provider is Google *and* the address is `@bright.blue`.
  It was put there rather than in the app because the admin API is a signup path
  too — a check the client owns is a check the service role walks past.
  `enforce_email_change_domain` closes the obvious follow-up, which is signing up
  legitimately and then moving the address.
- **`hd=bright.blue` is a hint and nothing else.** It pre-filters Google's account
  chooser, which is a real kindness on a laptop signed into three Googles, but it
  rides in a URL the browser controls. Strip it and you still meet the trigger.
- **Two identities keep passwords on purpose.** `will@secretlab.com` is break-glass
  and *cannot* use Google — wrong domain, by design, so it still works on the day
  the OAuth app is the thing that broke. `agent-qa@bright.blue` is headless and has
  no browser to redirect. Both reach the app through the folded-away password form
  on the login screen. Everyone else has a random password nobody kept.
- **The password form is one click down, not absent.** Visible enough to save the
  day the OAuth app breaks, quiet enough that nobody reaches for it by habit.
- **Agent runs now stop at an open pull request.** `/api/agents/sync` no longer
  merges; a run that passes its own QA parks as `awaiting_review` and waits for a
  human to read the diff. The endpoint needs `can_ship` or the cron secret, because
  every tick spends money. With no `CRON_SECRET` set the code falls through to
  requiring `can_ship`, which is the right direction to fail.
- **Consequence worth remembering:** rotating the shared password off an account
  whose only remaining route is Google locks it out if that Google does not exist.
  Check for a `google` identity on the user before rotating the next one.

## The demolition is finished (closed out 2026-08-04)

`main` (`f498055`) is the last complete pre-v2 commit and is where deleted
components are recoverable from. `feat/v2-demolition` no longer holds a broken
tree: `docFile.ts` owns its own download implementation, `App.jsx` and `main.jsx`
are replaced by `App.tsx`/`main.tsx` on a real router, and the old sidebar is
replaced by `layout/Sidebar.tsx` plus `layout/SidebarTree.tsx`.

Two items from the old demolition list are still open and are **not** blockers:

- **`CalendarView.tsx` is still wired to no route.** `/calendar` is deferred in
  §7. Its two references to the deleted task rank were fixed minimally so the file
  typechecks; it has not been ported.
- **`/archive` does not exist.** The slide-over can archive *and* restore, but an
  archived task vanishes from `/i/:id`, so archiving is still a one-way trap from
  the UI's point of view. `useArchivedTasks()` already exists for whoever builds it.

`Board.jsx` and `TaskCard.jsx` were deleted rather than kept as §3 said, because
both depended on `optionsStore`/`constants` and the fields v2 removed. §8 then
settled that `/i/:id` is a table rather than a kanban, so nothing is waiting on
them; they stay recoverable from `f498055` if a board view ever returns as a
toggle.

## Decided 2026-08-03: the product is initiatives-first

Two revisions in one session, both written up in `plan_v2_snapshot.md` §2, which
was rewritten twice and now carries a "second pass" banner. Anything elsewhere
in that document describing a ten-slot **task** rank, an `EVERYTHING ELSE`
section, or task rows on `/` is superseded — §4's SQL and §9's phases in
particular still describe the old model.

The shape:

- **`/` shows initiatives only.** Rank, lead, progress, at-risk count. No tasks,
  no filter, no toggle. Leadership wants which bets matter, how far along, and
  who is accountable — nothing else.
- **`/i/:id` shows the tasks** in one initiative, with owner, date, freshness and
  doc chips.
- **Ranking is an admin ordering of all initiatives, uncapped.**
  `initiatives.position` already exists and the seed sets 1-7.
- **Initiatives get a lead** — `initiatives.owner_id`, nullable. Distinct role
  from task owner: accountable for the initiative, not doing the work.
- **Progress is derived**, tasks done ÷ total. There must never be a typed
  percentage field; that is the `percentDone` mistake the demolition removed.
- **Inner task rank: agreed, deferred.** Owner-or-admin holds it, build it when
  an initiative passes ~8-10 open tasks. Until then, due-date order.

This lands **after** the demolition. It rewrites the Snapshot and the branch has
to build again first.

Work it implies:

- A fourth migration: **drop `public.priorities`**, add `initiatives.owner_id`,
  make all writes to `initiatives` admin-only. Dropping the table also retires
  the `ON DELETE RESTRICT` on `priorities.task_id` and the cascade-delete hole
  it guarded — both were properties of a table that stops existing. Re-read
  `20260803212830_security_fixes.sql` first so nothing else in there is lost.
- Seed: drop the `priorities` insert, set a lead on each initiative, and leave
  at least one without a lead so the empty state is exercised.
- Frontend: the ranking module (`useRankedTasks`, the drag handler, the ten-slot
  cap, the forced-removal interaction) is rewritten against initiatives.
- **Routing is now mandatory, not optional.** "Click an initiative" requires a
  real route, and navigation is still a `useState`. This has to be solved as
  part of the demolition rather than after it.

## Settled 2026-08-03 (second session)

Three things that were open this morning are now decided.

- **The IC gets a `/my-work` route.** _(Superseded twice — §8's landing rule, then
  §11.2's `/who/me`. Kept as the decision log.)_ Their open tasks across every initiative,
  in one flat list. Not a strip under the overview and not an accepted extra
  click. This is the answer to the §2 cost — `/` went up an altitude to serve
  leadership, and `/my-work` is what gives that altitude back to the person
  doing the work. Three screens now, not two: `/`, `/my-work`, `/i/:id`.
- **The ten-slot task rank is deleted, code and all.** Not moved inside an
  initiative, not kept alongside the overview. `TheTen`, `EverythingElse`,
  `PromoteDialog`, `useScope`, `rankedTasks`, `useReorderRank`, `useUnrank` and
  the `priorities` table all go. This throws away working code from Phases 2
  and 4 — recorded plainly because it is the real cost of the revision, and
  because the components are recoverable from `f498055` if the call is reversed.
- **Re-plan before repairing the build.** The branch does not build either way,
  so repairing it against a model that is about to change would be paid for
  twice. The plan is reconciled first, then `App.jsx` is rewritten once, against
  the final shape.

## The walkthrough landed — `plan_v2_snapshot.md` §8 is now the spec

The customer walkthrough arrived the same session and **§8 is rewritten as five
customer journeys with an ASCII wireframe per screen.** Read that section first;
where §2 or §7 disagrees with a §8 wireframe, §8 wins and the other section is
marked as superseded. The wireframes are a reference for building, not an asset to
convert — nobody exports them.

The cast: **Bob**, admin, runs a revenue-automation project with a sales team and a
dev team under it. **A dev lead** who owns initiative #3 and lives inside it. **An
engineer** working a task alongside one teammate.

Five things the walkthrough added that the plan did not have:

1. **Subtasks — a third tier.** This overrides §2's "not up for debate: arbitrary
   depth." Bounded: exactly three tiers, `enforce_task_depth()` makes a fourth a
   Postgres error, and the third tier gets **no route** — subtasks expand inline
   and edit in the parent's slide-over.
2. **`initiatives.due_date` + `due_confirmed_at`.** The overview row shows when the
   initiative is due. Typed, not derived, because a deadline is a commitment — but
   paired with a freshness dot so a stale one reads as stale.
3. **Attributed note threads.** New `task_notes` table. `tasks.notes` stays as the
   description; the thread is separate, because "see who added what notes" cannot
   be answered by one overwritable field. Authors can edit only their own.
4. **Doc chips on the initiative row**, not just on tasks. No schema change —
   `documents.initiative_id` already exists.
5. **The collapsible sidebar tree.** 248px expanded to a 36px tab, showing
   initiative → task → subtask plus a documents node. Cloud's `SideNav` collapse
   mechanism ports directly. MVP, not polish — the tree is what keeps the
   drill-down from being a maze.

Decisions the walkthrough settled:

- **`/i/:id` is a table, not a kanban.** Bob arrives asking what the holdup is, and
  a kanban cannot show subtasks legibly. A board can come back later as a toggle.
- **Landing depends on what you lead.** Lead exactly one initiative and you land on
  it; otherwise you land on `/`. Derived from `owner_id`, no preference needed.
- **`/my-work` is off the MVP.** Settled that morning, then no journey needed it.
  Kept in §7 as post-MVP rather than deleted. **Superseded 2026-08-04: deleted
  outright, replaced by `/who/me` — see §11.2 and the section at the foot of this
  file.**
- **MVP is four routes**: `/login`, `/`, `/i/:id`, `/docs`, plus the slide-over.
  `/calendar`, `/archive`, `/my-work` and `/people` are deferred. **Now five —
  §11.2 adds `/who/:personId`, and `/my-work` is gone rather than deferred.**
- **Progress counts top-level tasks only**, so a task with nine subtasks cannot
  drown out eight sibling tasks.

One ambiguity to confirm with the user: the walkthrough said documents should be
shareable between teammates but "I don't think we need to share with it though."
Read as **in-app sharing only, no public links**. §8 Journey 4 records it as
needing confirmation.

Locked: Supabase Auth magic link, real Postgres tables with RLS (no more JSON
blobs), admin/member with **ranking initiatives** as the sole privileged verb,
three tiers (Initiative → Task → Subtask — the Board tier is deleted and the
subtask tier is capped in the database), exactly one owner per
task (no watchers), **many documents per task**, email notifications last,
aggressive deletion of everything not serving the three questions.

**Develop against cloud.** Schema lives in `supabase/migrations/`. Write a
migration, `supabase db push`, `npm run dev`. No Docker, no `supabase start`.
Optional local sandbox only if you explicitly need to iterate without touching
cloud — see plan §5. SQLite was rejected: no RLS.

**Kept, against the first draft:** the calendar view. Ported to due-dates-only
(no `startDate`), with owner avatars and freshness dots so it speaks the same
visual language as the Snapshot.

## Blocking discovery (2026-08-03)
**The app has never been multi-user.** `vercel env ls` reports no environment
variables on the production project, no `bb-connect-tracker` project exists in
the Supabase account, and `.env.local` holds only a Vercel OIDC token. Since
`remoteEnabled = Boolean(VITE_SUPABASE_URL && VITE_SUPABASE_ANON_KEY)`, every
user has always had a private localStorage board — the "Local only" pill was
accurate for everyone, in production, since launch.

Implications: there is **no data to migrate** (clean slate, no back-compat), and
the notes below about verifying sync "against real Supabase data" are moot — that
data never existed. Phase 0 of the new plan creates the backend for the first
time.

## Historical note — the July session (`plan_updates_1-4.md`)
Updates 1–4 shipped: the cloud design system, faithful HTML docs, General as a
real board, and the Documents folder with reference linking. Much of that UI work
survives into v2; the data layer and most views do not. See `progress.md`.

## What the July session shipped
1. **Design system (Update 1)** — the app now builds on Tailwind 3.4 + shadcn/ui
   (Radix) + DM Sans + lucide-react, copied from `~/src/bright.blue/cloud`.
   Brand primary `hsl(230 93% 53%)`, `--radius: 0.75rem`, dark mode via `.dark`
   with cloud's radial mesh background and a light/dark toggle in the sidebar
   (device preference in `localStorage` `bbct.theme.v1`). Every component was
   restyled surface by surface (shell → sidebar → headers → board → task detail
   → dashboards → list/calendar/PRD → modals/gate); `src/styles/index.css`
   shrank from ~2000 bespoke lines to the token stack + rendered-markdown
   internals. Data-viz stays greyscale (with `dark:invert` on greyscale markers
   so the darker-is-more scale still reads in dark mode); initiative colors kept.
   TypeScript toolchain added (`allowJs`), new layout/ui files are `.tsx`,
   existing app components remain `.jsx` per the locked decision.
2. **Faithful HTML docs (Update 2)** — HTML-format docs preview in a sandboxed
   iframe (`HtmlDocFrame` in `PrdView.jsx`); markdown stays sanitized inline.
3. **General is a real board (Update 3)** — General materializes from
   `projectsStore` with its legacy `${init}::general` id, is renamable and
   deletable, with a ≥1-board invariant and tombstone semantics (see
   `systemPatterns.md`).
4. **Documents folder + reference linking (Update 4)** — collapsible Documents
   node per initiative in the sidebar; `task.linkedDocId` references (never
   copies); attach from the task panel (pick/upload/external URL) or drag a doc
   onto a card (`application/x-bbct-doc` mime); Preview/Open/Download/Unlink in
   `TaskDetail`; delete only from Documents, which archives the doc and
   auto-unlinks every task; `downloadDoc` helper in `utils/format.js`.
5. **UX fixes en route** — single confirm on kanban delete (was double);
   sync pill moved bottom-right; paperclip indicator on linked cards.

`npm run build` + `tsc` were clean and Playwright E2E passed for all of it. The
open item from that session — "verify sync against real Supabase data" — turned
out to be unverifiable rather than unverified: there was no Supabase project.

## Conventions that survive into v2
- Tailwind token classes only (`bg-background`, `border-border`, `text-primary`,
  slate scales with `dark:`). Legacy `--canvas`/`--surface` tokens are gone.
- Data-viz stays greyscale with `dark:invert`; brand blue is reserved for primary
  actions, links, active nav, and focus.
- `HtmlDocFrame`'s opaque-origin sandbox: **never** pair `allow-same-origin` with
  `allow-scripts`.

## Conventions being retired in v2
- The NOT-NULL-sentinel rule (`''` for empty, `hidden: true` tombstones) was an
  artifact of `workspace.data jsonb not null`. Real tables use real nulls.
- `useSharedState` / the whole `remote.js` cache-and-debounce layer, replaced by
  TanStack Query over typed tables.
- The `2345` access gate, replaced by magic-link auth.
- The Board tier and everything propping it up: the ≥1-board invariant, the
  `${init}::general` id migration, and the `hidden: true` tombstone rows. All of
  July's Update 3, deliberately discarded along with the tier itself.

## Built 2026-08-04 — the MVP is on screen and the build is green

The whole "Next steps" list below this heading in the previous revision is done.
`npm run build` and `npx tsc --noEmit -p tsconfig.app.json` are both clean, and
`npm run dev` serves the app on `:5173`.

What landed, in the order it landed:

- **Fourth migration** `20260804113821_initiatives_first.sql` — dropped
  `priorities`, added `initiatives.owner_id` (the lead) with an index, made every
  write to `initiatives` admin-only. Seeded leads on six of seven initiatives and
  left one deliberately without.
- **Fifth migration** `20260804113831_subtasks_notes_and_initiative_dates.sql` —
  `tasks.parent_task_id` with `enforce_task_depth()`, `initiatives.due_date` /
  `due_confirmed_at`, and `task_notes` with author-only update/delete plus its own
  explicit revoke-then-grant block. **The depth stop was proven, not assumed**: a
  rolled-back probe confirmed a subtask under a subtask raises, demoting a parent
  with children raises, self-parenting raises, and a legal subtask inserts with its
  `initiative_id` rewritten from the parent.
- Both pushed to cloud with `supabase db push`; `src/lib/database.types.ts`
  regenerated from the linked project. Two deviations from the plan's DDL, both
  argued in the migration files: `enforce_task_depth()` got `set search_path =
  public` to match every other function here, and `task_notes_update_own` got a
  `WITH CHECK` as well as its `USING`, because `USING` alone lets an author hand a
  note to a colleague by rewriting `author_id`.
- **The superseded rank code is gone** — the whole `src/components/snapshot/`
  directory, plus `rankedTasks`, `useSetRank`, `useUnrank`, `useReorderRank` and
  `RankedTaskError`. Recoverable from `f498055`.
- **Router, data layer and shell rewritten.** `App.jsx` and `main.jsx` are gone,
  replaced by `App.tsx` / `main.tsx` on `react-router-dom`. `queries.ts` is
  initiatives-first; `derive.ts` is new and holds `isAtRisk` / `progressOf` so `/`,
  `/i/:id` and the sidebar cannot drift apart. The landing rule is a
  **once-per-session** redirect keyed to the user id, not a rule on `/`, so an
  admin can navigate to the overview and stay there.
- **`/` and `/i/:id` built** to §8 Journeys 1 and 2 — the seven-column ranked table
  with admin drag-to-rank, and the task table with inline subtask expansion.
- **The slide-over, the sidebar tree and `/docs`** were built by three agents that
  were interrupted before reporting. Their files are on disk and typecheck clean;
  an audit pass against §8 Journeys 4, 5 and Wireframe 0 is the open item.

## Shipped 2026-08-04 — production polish (this session)

Features added after §11 browser verification. Build is green; several were
exercised manually on `:5173`.

### Feature requests (user feedback inbox)

- **UI:** fixed bottom-right **Feature request** button → dialog on every
  authenticated screen (`FeatureRequestWidget` in `App.tsx`).
- **Fields:** title (required), description (required), use case (optional),
  `page_path` (auto-captured from the router), `author_id` + `created_at`.
- **Backend:** migrations `20260804141728_feature_requests.sql` and
  `20260804155343_feature_request_votes.sql` — members insert and read the full
  queue; resolution (`shipped` / `declined`) is written from the Supabase Table
  Editor (service_role), surfaced read-only on `/features`.
- **Out of product scope** (does not answer the three core questions) but
  intentionally shipped as a lightweight feedback pipe.

### Documents — create and link

- **`NewDocumentDialog`** — shared create form used from the sidebar Documents
  **+** button, `/docs` **New document**, and the task panel **New**. Fields:
  title, format (md/html), initiative, body. **Add file** opens the system file
  picker and loads `.md`, `.html`, or plain text (format and title inferred from
  the filename when empty).
- **Sidebar Documents folder** — always visible per initiative (even when empty).
- **Drag to link** — sidebar doc rows are draggable; drop onto a task in the
  sidebar tree or an initiative table row to attach (`application/x-bbct-doc`,
  payload `{ docId, initiativeId }`). Cross-initiative drops refused.
  Code: `docDrag.ts`, `useDocDropTarget.ts`.
- **Drag a file in from the OS** — dropping a `.md`/`.markdown`/`.html`/`.htm`/
  `.txt` file (or any `text/markdown`, `text/html`, `text/plain`) on `/docs`, a
  sidebar Documents folder, the task panel's Documents section or the open
  dialog fills `NewDocumentDialog` — it never writes on its own, so there is
  still one create path. Anything else is refused in that surface's own error
  slot; several files load the first and say how many were ignored. The two
  drags are told apart by `Files` versus `application/x-bbct-doc`, and each
  ignores the other's without preventing its default. A window-level guard
  swallows the misses so a stray drop cannot navigate the tab to `file://`.
  Code: `docFileDrop.ts`, `useFileDropTarget.ts`.

### Timeline header polish (§11.1)

- **Month zoom:** second row shows week-start labels, not every day number; today's
  week highlighted in primary.
- **Quarter zoom:** second row is sparse — only the month containing today shows the
  date; no truncated week labels.
- **Week zoom:** per-day columns with weekday + date (unchanged).
- **Bar avatar:** lead avatar vertically centered inside the initiative bar.

## Next steps

**MVP feature work and go-live are both done.** The app is deployed, the team signs
in with Google, and every item that used to sit here as a production blocker is
closed. What is left is deferred routes and operational chores.

### Before production — all closed 2026-08-13

Kept as a record of what "ready" meant, because the answers are the reasons:

- [x] All migrations applied on cloud
- [x] ~~Resend SMTP~~ — dropped; Google sends the mail, so the product sends none
- [x] `site_url` + redirect URLs updated for the production domain
- [x] Vercel env vars set; production build succeeds
- [x] `npm run verify` green — 63/63 on `verify:rls`
- [x] Real roster — four real accounts, two admins, no seeded placeholders
- [x] Deployed to `bb-tracker-alpha.vercel.app` from `main`

### Deferred (not required for first production cut)

- **`/archive`** — archive works in the slide-over; no list/restore route yet.
- **`/calendar`** — component exists, no route.
- **Document archive** — no soft-delete mutation from the UI yet.

### Operational, carried forward

- **Offboarding is manual and explicit**: revoke the Supabase sessions and disable
  the user. Session timeboxes are a Pro-plan feature and this org is on Free, so a
  laptop that keeps its session keeps it until someone acts.
- **Two-factor on the admins' Google accounts is now load-bearing.** `is_admin` can
  grant `can_ship` to anyone including itself, so a compromised Google is a
  compromised budget. Nothing in this repo can enforce that.
- **Leaked-password protection is off** in the Supabase dashboard. It is one toggle
  and only reaches the two password identities, but there is no reason not to.

## Next steps (superseded 2026-08-04)

1. ~~Finish audit of slide-over, sidebar tree, `/docs`~~ — done.
2. ~~Sixth migration (`initiatives.start_date`)~~ — `20260804124727_…sql`.
3. ~~Timeline on `/`~~ — shipped §11.1; header polish this session.
4. ~~Person lens + lead picker~~ — shipped §11.2–11.3.
5. Deferred routes: `/calendar`, `/archive`, `/people`.
6. Phase 7: Vercel, `site_url`, Resend, real roster.

## Requested 2026-08-04 — two additions, both written up in §11

- **A timeline (Gantt) on `/`**, from a supplied reference image. It reverses §3's
  deletion of `startDate` for **`initiatives` only** — the reason that field was
  killed is per-row maintenance load, which does not reach seven admin-owned
  initiatives the way it reaches twenty-two tasks. Tasks stay single-date markers,
  drawn the way the reference draws milestones. **No dependency arrows** — those
  need a real `task_dependencies` table, not the free-text column §3 deleted. The
  bar's fill is derived progress; the reference's `%` column is the `percentDone`
  field this rewrite removed and must not come back.
- **Filtering work by person.** The answer is that **the avatar is the control**,
  not a filter bar — §3 deleted the filter bar and it stays deleted. Every avatar
  in the app links to `/who/:personId`, a lens on one person's work across every
  initiative with subtasks included; `/who/me` is the stable "my tasks" link; the
  sidebar gains a `PEOPLE` section; and `/i/:id` accepts a transient, linkable but
  unpersisted `?owner=` scope.
- **This deletes `/my-work` rather than deferring it.** `/who/me` is that screen
  and also answers "what is my teammate on", so shipping both would ship the same
  query twice.
- **The cost, recorded:** MVP goes from four routes to five, and `/` now has one
  toggle where §2 and §8 both said it had none. The risk to watch is the person
  lens becoming the only screen anybody reads, which would quietly undo §2's
  initiative altitude.

### And a gap the built app exposed: no way to assign a lead (§11.3)

Spotted by the user in the running app. `initiatives.owner_id` exists, the LEAD
column renders in two places, `useUpdateInitiative` already accepts `owner_id` — and
**nothing anywhere can set it.** This is a hole in the plan, not only in the code:
§2 argues initiatives have a lead and makes the column nullable *so that leadless is
visible*, §8's Journey 1 wireframe draws `- no lead` on row 4, and no journey ever
assigns one. The walkthrough was about reading the board, not setting it up, and the
plan inherited that blind spot.

Resolved in §11.3. Admin-only, in the LEAD cell on `/`, in the `/i/:id` header, and
optionally at creation. The interesting part is that it **collided with §11.2**,
written the same hour: if every avatar links to a person's lens, a lead avatar
already has a click meaning and cannot also open a picker. Settled as one gesture
per target — the avatar navigates for everybody, an admin gets a separate adjacent
chevron for the picker, and the empty state (`+ Assign lead`) carries the whole
affordance because there is nothing to navigate to. **The picker must offer "no
lead"**, or the empty state becomes unreachable after the first assignment and §2's
argument quietly stops being true.
