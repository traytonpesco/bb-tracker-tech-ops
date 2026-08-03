# Active Context

_Last updated: 2026-08-03, end of the first build session. See
`memory-bank/plan_v2_snapshot.md` for the spec being executed._

## Current focus
**Product reset.** The app reproduced Odoo's clunk (two overlapping lifecycles,
five views, 17-field tasks) instead of replacing it. v2 narrows it to three
questions answered on one screen: who is working on what, when it will be done,
and what the top priorities are. Direction is set in `plan_v2_snapshot.md`.

## Where the build actually is

Phases 0, 2, 4, 5 are done, 3 and 6 are partial, and **Phase 1 (demolition) was
skipped and is now half-finished on a branch.** Phase 7 ran early and out of
order: the cloud project exists because it was the cheapest way to answer "can
we just put the mock data somewhere shared", so the plan's "no cloud until
Phase 7" rule is spent. That is fine, but it means the local stack is no longer
the only source of truth and the two can drift.

| Phase | State |
|---|---|
| 0 Local foundation | Done |
| 1 Demolition | **Half done, uncommitted branch — see below** |
| 2 Snapshot | Done |
| 3 Editing | Slide-over done; initiative board on the new model not built |
| 4 Ranking | Done |
| 5 Documents | Attach, chips, viewer done; no docs index or search |
| 6 Dates | Freshness done; calendar ported but **not wired into the app** |
| 7 Go live | Cloud DB, auth config done; Vercel env, Resend, real roster left |
| 8 Email | Not started |

Not built at all, and all of §7 assumes them: **routing** (navigation is a
`useState`, so nothing is linkable), `/archive`, `/docs`, `/people`, and the
per-initiative board.

## Cloud project (added 2026-08-03)

`bb-tracker`, ref `agrllejcrhkppakblsww`, us-east-1, Postgres 17.

- Schema and seed are byte-identical to local, verified by digesting columns,
  constraints, policies, triggers, function bodies, grants and the realtime
  publication on both sides. The only difference is that cloud's default
  privileges grant `service_role` EXECUTE on the trigger functions; it is inert
  and was deliberately left alone.
- Migration history is reconciled. The three migrations were first applied
  through the Supabase MCP, which recorded them under the timestamps they *ran*
  rather than the filenames, so `db push` would have replayed them. Repaired
  with `supabase migration repair`; local and remote now list identically.
- **Public signup is closed and was verified by attacking it** — `/signup`
  returns 422 `signup_disabled`, and `anon` gets `permission denied` on both
  `tasks` and `is_admin()` over HTTP.
- `supabase config push` sends *the whole file*, including CLI local-dev
  defaults. It silently loosened cloud's `otp_length` (8→6) and `max_frequency`
  (60s→1s); both are pinned back in `config.toml` with comments. Check the diff
  it prints before accepting it, every time.
- `site_url` is `http://localhost:5173`. **This must change before Vercel**, with
  the production URL added to `additional_redirect_urls`.
- The admin is `will@secretlab.com` — the seeded `will@bright.blue` was a
  fabricated address at a domain whose mailboxes do not exist. The remaining
  four seeded users are still fake `@bright.blue` identities and are placeholders
  until the real roster arrives.
- Email delivery is unproven. A magic link was accepted and dispatched by
  Supabase's built-in sender, which only delivers to members of the Supabase
  org and caps at a couple per hour. Resend is still required before anyone
  else can log in.
- `.env` points at **cloud**, not local; local values are commented out in the
  same file. Anything done in the dev server now edits shared data.

## Picking up the demolition

`main` (`f498055`) is complete and runnable. The branch `feat/v2-demolition`
holds a **deliberately broken** commit: the 27 deletions landed, the rewrites
did not, and `App.jsx` still imports files that no longer exist. It will not
build. Remaining, in order:

1. Finish `docFile.ts` — it still imports `downloadDoc` from `utils/format`,
   which was trimmed to just `initials`/`avatarColor` for `Avatar`. Move the
   download implementation into `docFile.ts` and drop the old-shape adapter.
2. Rewrite `App.jsx` (627 lines, mostly dead) around Snapshot + calendar +
   slide-over + doc viewer.
3. Replace `Sidebar.jsx` with a simplified version — the initiative/project/PRD
   tree it renders is gone.
4. Wire `components/calendar/CalendarView.tsx`, which has never been rendered.
5. Add a minimal `/archive`. The slide-over can archive *and* restore, but an
   archived task vanishes from the Snapshot, so today archiving is a one-way
   trap. `useArchivedTasks()` already exists.

`Board.jsx` and `TaskCard.jsx` were deleted rather than kept as §3 says: both
depend on `optionsStore`/`constants` and the fields v2 removed, so keeping them
would have meant rewriting them for a screen nobody has built. They are
recoverable from `f498055` when the initiative board gets built.

UI polish is the user's own work, on a branch off the finished demolition.

Locked: Supabase Auth magic link, real Postgres tables with RLS (no more JSON
blobs), admin/member with ranking as the sole privileged verb, priority as a
10-slot stack rank rather than a label, two tiers (Initiative → Task — the Board
tier is deleted), exactly one owner per task (no watchers), **many documents per
task**, email notifications last, aggressive deletion of everything not serving
the three questions.

**Build locally first.** The whole app is developed against a local Supabase
stack in Docker (`supabase start`, with Inbucket catching magic-link emails).
Schema lives in `supabase/migrations/`. No cloud project exists until Phase 7,
which is `supabase link && supabase db push` — the same SQL, unmodified. SQLite
was considered and rejected: no RLS, and RLS is what enforces admin-only ranking.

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

## Next steps
Execute `plan_v2_snapshot.md` starting at Phase 0 (create the Supabase project,
apply the schema, wire auth, set the Vercel env vars). Nothing else can be
verified until the backend exists.
