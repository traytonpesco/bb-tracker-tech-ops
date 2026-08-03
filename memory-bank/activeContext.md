# Active Context

_Last updated: 2026-08-03 — v2 planning session. See
`memory-bank/plan_v2_snapshot.md` for the spec being executed._

## Current focus
**Product reset.** The app reproduced Odoo's clunk (two overlapping lifecycles,
five views, 17-field tasks) instead of replacing it. v2 narrows it to three
questions answered on one screen: who is working on what, when it will be done,
and what the top priorities are. Direction is set in `plan_v2_snapshot.md`;
nothing is built yet.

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
