# System Patterns

## Architecture overview
Single-page React app. `App.jsx` is the shell: it owns screen/view/navigation
state and wires together data-store hooks and presentational components. All
persistence flows through one shared-state layer (`remote.js`).

```
App.jsx (wrapped in components/layout/Shell.tsx)
 ├─ data/ (hooks, one storage key each) ──► remote.js ──► localStorage + Supabase
 └─ components/ (presentational, Tailwind) + components/ui/ (shadcn primitives)
```

## Design system (mirrors bright.blue/cloud)
- Tailwind 3.4 + shadcn/ui (Radix) + DM Sans + lucide-react. Tokens in
  `src/styles/index.css` (`:root` + `.dark` HSL blocks); brand primary
  `hsl(230 93% 53%)`; `--radius: 0.75rem`; `@/` → `src/` alias.
- Dark mode via `.dark` on `<html>`, toggled in the sidebar and persisted as a
  device preference (`localStorage` `bbct.theme.v1` — deliberately NOT synced).
- `Shell.tsx` provides the canvas (slate light / mesh-glow dark); the sidebar is
  a fixed floating `rounded-[28px]` rail; content clears it with `md:pl-[280px]`.
- Data-viz stays greyscale; greyscale inline colors (stage tags, priority/status
  dots, donut) get `dark:invert` so darker-is-more still reads on dark. Brand
  blue is reserved for primary actions/links/active nav/focus.
- New layout/ui files are `.tsx` (strict TS, `allowJs` for the `.jsx` app code).
  `.notes-preview` / `.prd-preview` markdown internals are the only bespoke CSS.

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

## PRDs / Documents: multi-doc with migration
`prdStore.js` stores an **array** of docs per initiative, each
`{ id, title, markdown, html, format }`. `listFor` migrates legacy shapes (bare
string / single object) to an array, assigning the stable id `prd-legacy` so
navigation stays consistent across renders. Hook exposes
`getDocs/addDoc/updateDoc/removeDoc/restoreDoc`. Docs surface in the sidebar
under a collapsible **Documents** folder per initiative.

## HTML docs: opaque-origin sandbox (scripts on, no same-origin)
HTML-format docs render in `<iframe srcDoc sandbox="allow-scripts">`
(`HtmlDocFrame` in `PrdView.jsx`, reused by `TaskDetail`). Uploaded docs are
often interactive apps whose content (form fields, side cards) is built by
their **own JavaScript**, so scripts must run — but `allow-same-origin` is
deliberately **omitted**, so the frame is an opaque origin that cannot reach the
tracker's DOM, cookies, or storage. **NEVER add `allow-same-origin` alongside
`allow-scripts`** (that combo lets framed script escape the sandbox). The source
is intentionally NOT DOMPurify-sanitized — the sandbox is the boundary, and
sanitizing would break the doc's own scripts/CSS. Since the frame is now
cross-origin we can't measure its content (and these docs are usually fixed
`100vh` single screens, for which `scrollHeight` always read back the iframe's
own height, leaving them clipped), so the iframe gets a tall fixed viewport
(`h-[80vh]`, capped by callers e.g. the task panel's `max-h`) and scrolls
internally instead of auto-sizing. **Note:** enabling scripts means uploaded
HTML can run JS inside its sandbox — acceptable for this internal, semi-trusted
tool. Markdown docs are unaffected (still DOMPurify-sanitized inline HTML).

## Boards: materialized General + ≥1-board invariant
`projectsStore.js` treats General as a normal stored board with the legacy id
`${initiative}::general` (so old `task.project` values and the
`resolveProjectId` fallback keep working):
- **Migration on read:** an initiative with no row for its General id gets one
  synthesized; renaming/deleting materializes the row.
- **Tombstone:** deleting General marks its row `hidden: true` instead of
  removing it — that's what distinguishes "deleted" from "not yet materialized"
  so the on-read migration can't resurrect it. Restore unhides.
- **Invariant:** every initiative keeps ≥1 board. The toolbar hides Delete on
  the last board and `App.handleDeleteKanban` guards it again; deleting a board
  reassigns its tasks to the first remaining board (Archive snapshot as before).

## Documents are references, not copies
- `task.linkedDocId` (additive on `tasks.v2`; `''` = none per the NOT NULL
  sentinel rule) resolves within `task.initiative` only — cross-initiative links
  are rejected in `App.handleLinkDoc`.
- Attach from `TaskDetail` (pick existing / upload → creates a doc in the
  folder first / external URL via legacy `linkedPRD`, which still works), or
  drag a sidebar doc onto a `TaskCard`.
- **Doc-drag mime:** sidebar docs set `application/x-bbct-doc` = docId; task
  moves keep `text/plain` = taskId. Cards only accept the doc mime (and
  stopPropagation); columns ignore doc drags — that's the disambiguation.
- Delete lives **only** in the Documents folder / doc view; it archives the doc
  and sweeps every task's `linkedDocId`. Tasks can only Unlink.
- `downloadDoc` (`utils/format.js`) is the shared Blob download helper.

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
