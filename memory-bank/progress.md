# Progress

_Last updated: 2026-07-02._

## Status
Feature-complete for daily use. Deployed pattern: static Vite build + Supabase.
Being put into real use now.

## What works
- **Persistence & sync:** shared Supabase-backed state with localStorage cache,
  realtime updates, last-write-wins; local-only fallback when unconfigured.
- **Initiatives:** built-in + custom, rename, color, top-priority pin, delete
  (with name-typing guard), and recovery via Archive.
- **Sub-structure:** each initiative has a Dashboard, multiple PRDs, and multiple
  kanban boards; all addable/removable from the sidebar tree.
- **PRDs:** multiple per initiative, optional titles, Markdown + HTML, delete with
  confirm, legacy migration to stable ids.
- **Tasks:** full field set incl. tags and Markdown notes; slide-over editor;
  drag & drop on the board; blank-task creation defaulting to current initiative.
- **Options:** Assignee/View/Stage/Team are user-extendable via inline "+".
  Assignee list starts empty.
- **Views:** Board (default), List (by stage), Calendar (by start/due date).
- **Filtering:** by tag and by assignee; saved filters.
- **Dashboard:** overall completion, status donut, per-initiative bars, workload
  by person, overdue list.
- **Archive:** deleted initiatives (with nested tasks/PRDs/kanbans), PRDs,
  kanbans, and tasks are recoverable or purgeable from the sidebar footer.
- **Mobile:** off-canvas drawer that stays open when selecting an initiative.

## Known issues / limitations
- Concurrent edits to the *same* collection are last-write-wins (by design).
- Access gate (`2345`) is a convenience, not real auth.
- Delete confirmations use native `window.confirm/prompt` (functional, not styled).
- Archive has no auto-expiry; entries persist until restored or purged.
- Tasks hard-deleted *before* the Archive existed are not recoverable.

## Recently fixed
- Top-priority could not be unset (NOT NULL column rejected `null`; now uses `''`).
- Mobile drawer collapsed immediately on initiative selection.
- Legacy single-PRD navigation instability (stable `prd-legacy` id).

## Data-layer gotcha to remember
`workspace.data` is **NOT NULL** in Supabase. Any shared value that can be
"empty/none" must use a non-null sentinel, or the write is rejected (23502) and
silently reverts on the next load.
