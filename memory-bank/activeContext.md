# Active Context

_Last updated: 2026-07-02 — end of a feature session. App is ready for real use._

## Current focus
The app is now feature-complete for day-to-day use. The user is about to start
actively using it. No open tasks.

## Recent changes (this session)
1. **Custom dropdown options** — Assignee, View, Stage, Team dropdowns gained a
   "+" (`AddableSelect`) to add new options inline. Backed by new
   `src/data/optionsStore.js` (`useOptions`), which merges built-ins with custom
   additions and mirrors `stageMeta`/`viewName` at module scope.
2. **Removed default seed assignees** — `PEOPLE` in `constants.js` is now empty;
   the assignee list starts blank and grows via the "+".
3. **Assignee filtering** — `FilterBar` filters by assignee (avatar chips) in
   addition to tags; `clearFilters` resets both.
4. **Initiative deletion** — trash icon in `InitiativeHeader`; custom initiatives
   removed from the list, built-ins hidden via a `removed` set.
5. **Calendar view** — `CalendarView.jsx` shows tasks on a monthly grid by start/
   due date; added to the top-bar view switcher.
6. **Multiple PRDs per initiative** — `prdStore.js` refactored to an array of docs
   (id/title/markdown/html/format) with legacy migration (`prd-legacy`). PrdView
   gained a title field + delete; Sidebar lists all PRDs + "New PRD".
7. **Task Markdown notes** — `notes` field on tasks + `MarkdownNotes` editor
   (Write/Preview) in `TaskDetail`.
8. **Mobile sidebar fix** — selecting an initiative no longer collapses the mobile
   drawer; only sub-sections and "All Initiatives" close it.
9. **Delete safeguards** — confirm on PRD/kanban delete; typing the initiative
   name required to delete an initiative.
10. **Archive (recycle bin)** — `trashStore.js` + `TrashPanel.jsx`. Deletions of
    initiatives (with nested tasks/PRDs/kanbans), PRDs, kanbans, and tasks are
    snapshotted and can be Restored or Deleted forever. Entry point: sidebar
    footer "Archive" button (with count badge). Sync pill nudged above it.
11. **Top-priority persistence fix** — the shared DB column is NOT NULL, so
    clearing priority by writing `null` was silently rejected and reverted on
    refresh. Now "no priority" is stored as `''`.

## One-off data recovery
"Local Services" (custom initiative `custom-mr3k72ag`) had been accidentally
deleted before the Archive existed. Recovered manually by re-adding it to
`customInitiatives.v1` in Supabase (its surviving PRD reconnected automatically).
Its tasks had been hard-deleted and were not recoverable. The Archive now
prevents this class of loss going forward.

## Active decisions / conventions
- Never write `null` to a shared key (NOT NULL constraint). Use a sentinel.
- Restore uses original ids so nested data reconnects.
- `--canvas` is the hover background token (there is no `--hover`).

## Next steps
- None required. If revisiting: consider migrating remaining `window.confirm/prompt`
  guards to in-app modals for nicer UX, and consider auto-expiring old Archive
  entries.
