# Progress

_Last updated: 2026-07-03._

## Status
Feature-complete for daily use, now on the bright.blue/cloud design system.
Plan `plan_updates_1-4.md` fully executed (Updates 1–4). Deployed pattern:
static Vite build + Supabase. Awaiting a sync check against real Supabase data
before merge (this checkout has no `.env`).

## What works
- **Persistence & sync:** shared Supabase-backed state with localStorage cache,
  realtime updates, last-write-wins; local-only fallback when unconfigured.
- **Design system:** Tailwind 3.4 + shadcn/ui + DM Sans + lucide-react matching
  cloud; floating sidebar rail; light/dark toggle with mesh dark background;
  brand blue for primary/active/links; greyscale data-viz (dark:invert).
- **Initiatives:** built-in + custom, rename, color, top-priority pin, delete
  (with name-typing guard), and recovery via Archive.
- **Sub-structure:** each initiative has a Dashboard, a Documents folder, and
  boards. **General is a normal board** — renamable/deletable with a ≥1-board
  invariant; deleting reassigns tasks to the first remaining board.
- **Documents:** multiple per initiative, optional titles, Markdown + HTML.
  HTML docs render **faithfully** in a sandboxed iframe (scripts blocked);
  markdown sanitized inline. Download as .md/.html.
- **Reference linking:** `task.linkedDocId` — attach from the task panel
  (pick / upload / external URL) or drag a doc onto a card; Preview/Open/
  Download/Unlink on the task; delete only from Documents with auto-unlink +
  Archive; paperclip indicator on linked cards; legacy `linkedPRD` URLs intact.
- **Tasks:** full field set incl. tags and Markdown notes; slide-over editor;
  drag & drop on the board; blank-task creation defaulting to current board.
- **Options:** Assignee/View/Stage/Team are user-extendable via inline "+".
- **Views:** Board (default), List (by stage), Calendar (by start/due date).
- **Filtering:** by tag and by assignee; saved filters.
- **Dashboard:** overall completion, status donut, per-initiative bars, workload
  by person, overdue list.
- **Archive:** deleted initiatives (with nested tasks/docs/kanbans), documents,
  kanbans, and tasks are recoverable or purgeable from the sidebar footer.
- **Mobile:** off-canvas drawer that stays open when selecting an initiative.

## Known issues / limitations
- Supabase sync not exercised this session (no local `.env`); verify the
  "Synced" pill + hard-refresh survival on real data, especially the
  projects-store General migration.
- Concurrent edits to the *same* collection are last-write-wins (by design).
- Access gate (`2345`) is a convenience, not real auth.
- Delete confirmations use native `window.confirm/prompt` (functional, not styled).
- Archive has no auto-expiry; entries persist until restored or purged.
- A task whose board was deleted while its initiative had no General resolves
  via `resolveProjectId` to a possibly-missing board id; the Kanban select in
  TaskDetail lets you reassign (edge case kept by design — fallback preserved).

## Recently fixed
- Double confirm on kanban delete (now single, at the App level).
- Vite dep-cache staleness after mid-session installs (rm node_modules/.vite).
- Top-priority could not be unset (NOT NULL column rejected `null`; now uses `''`).

## Data-layer gotcha to remember
`workspace.data` is **NOT NULL** in Supabase. Any shared value that can be
"empty/none" must use a non-null sentinel, or the write is rejected (23502) and
silently reverts on the next load. New sentinels this session: `linkedDocId: ''`
and the `hidden: true` tombstone rows for deleted General boards.
