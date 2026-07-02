# System Patterns

## Architecture overview
Single-page React app. `App.jsx` is the shell: it owns screen/view/navigation
state and wires together data-store hooks and presentational components. All
persistence flows through one shared-state layer (`remote.js`).

```
App.jsx
 ├─ data/ (hooks, one storage key each) ──► remote.js ──► localStorage + Supabase
 └─ components/ (presentational)
```

## Shared-state pattern
- Each domain has a hook in `src/data/*Store.js` backed by `useSharedState(KEY, fallback)`.
- Keys (all `bbct.*.vN`):
  - `tasks.v2` — tasks array (`store.js`)
  - `customInitiatives.v1`, `initiativeNames.v1`, `priorityInitiative.v1`,
    `removedInitiatives.v1` — initiatives (`initiativesStore.js`)
  - `projects.v1` — kanban boards per initiative (`projectsStore.js`)
  - `prds.v1` — PRD docs per initiative (`prdStore.js`)
  - `columns.v1` — board columns (`columnsStore.js`)
  - `options` keys — custom people/views/stages/teams (`optionsStore.js`)
  - `savedFilters` (`filtersStore.js`)
  - `trash.v1` — the Archive (`trashStore.js`)

## Built-in + custom merge
Constants in `constants.js` (INITIATIVES, STAGES, VIEWS, TEAMS, PEOPLE — PEOPLE is
now empty). Stores merge built-ins with user additions:
- Initiatives: `[...INITIATIVES, ...custom]` minus a `removed` set, with `names`
  overrides applied. Custom initiatives carry their own color.
- Options (`optionsStore.js`): built-in lists + custom lists, deduped. Also mirrors
  `stageMeta`/`viewName` at module scope so `TaskCard`/`ListView` resolve custom
  values without the hook.

## AddableSelect pattern
A reusable inline "select + `+` button" (defined in `TaskDetail.jsx`) lets users
add a new option to a dropdown on the fly; the new value is persisted via the
matching `optionsStore` `add*` function and immediately selected.

## PRDs: multi-doc with migration
`prdStore.js` stores an **array** of docs per initiative, each
`{ id, title, markdown, html, format }`. `listFor` migrates legacy shapes (bare
string / single object) to an array, assigning the stable id `prd-legacy` so
navigation stays consistent across renders. Hook exposes
`getDocs/addDoc/updateDoc/removeDoc/restoreDoc`.

## Soft delete / Archive pattern
- `trashStore.js` holds snapshot entries `{ id, type, label, context, deletedAt, payload }`.
- On delete, `App.jsx` handlers snapshot the item **before** removing it:
  - initiative → payload includes the initiative, its tasks, its PRDs, its custom
    kanbans, `isBuiltIn`, and `wasPriority`.
  - prd → `{ initiativeId, doc }`; kanban → `{ project, taskIds }`; task → `{ task }`.
- Restore rebuilds via `restoreInitiative` / `restoreProject` / `restorePrdDoc` /
  `upsertTask` (using original ids so nested data reconnects), then removes the
  trash entry. Purge just removes the entry (after a confirm).
- UI: `TrashPanel.jsx` modal opened from the sidebar footer "Archive" button.

## Deletion safeguards
- PRDs and kanbans: `window.confirm`. Whole initiatives: `window.prompt` requiring
  the exact initiative name typed back. All mention recovery from the Archive.

## Null-safety with Supabase
Because `workspace.data` is NOT NULL, "empty/none" states must use a non-null
sentinel. Priority uses `''` for "no priority" internally, surfaced as `null` to
consumers via `validPriorityId`.

## Navigation state (App.jsx)
`screen` ('workspace' | 'dashboard'), `selectedInitiative` ('all' | id),
`initiativeSection` ('dashboard' | prdDocId | projectId), `view` ('board' | 'list'
| 'calendar'), plus `mobileNavOpen`, `trashOpen`, and filter state
(`activeTags`, `activePeople`). `clearFilters()` resets both filter kinds and is
called on navigation.
