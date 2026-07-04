# Refactor Plan — Feature Requests 1–4 (execution spec)

_Source: `memory-bank/rough_updates.md` items 1–4. Written 2026-07-03._
_Audience: this is an execution-ready plan to be **followed and completed by Fable
5**. Decisions below are locked unless Will says otherwise. Items 5–7 are out of
scope._

---

## 0. Locked decisions (do not re-litigate)

- **Design system:** match `/Users/willleifker/src/bright.blue/cloud` exactly —
  Tailwind 3.4 + shadcn/ui (Radix) + **DM Sans** + lucide-react. Brand primary
  `hsl(230 93% 53%)`, `--radius: 0.75rem`, dark mode via `.dark`.
- **TypeScript:** **adopt TS for new UI/layout/lib code.** Copy cloud's `.tsx`
  components verbatim. Existing `.jsx` app code stays and interops via Vite
  `allowJs` (no forced full rewrite to TS). New shadcn/layout files are `.tsx`;
  gradually convert existing components to `.tsx` only as they are restyled.
- **Documents = references, not copies.** A task stores `linkedDocId`; there is
  one copy of each document (in the per-initiative doc store).
- **Docs can be created/attached from both** the initiative Documents folder and
  the task panel; **deleted only** from the Documents folder; from a task you can
  only **unlink**.
- **Doc format is dynamic** (markdown or HTML), no forced up-front choice.
- **Doc viewing = option A:** Preview (inline) + Open (full view) + Download.
- **Hierarchy stays exactly 3 tiers:** Initiative → Board → Task. "General" becomes
  a normal, deletable board (with the invariant that ≥1 board always remains).
- **HTML docs render faithfully** via a sandboxed iframe.

---

## 1. Architecture recap (what we build on)

- **Data layer:** each domain is one key in `useSharedState(KEY, fallback)`
  (`src/data/remote.js`) → localStorage + Supabase (`workspace` table, one JSON
  row per key). `workspace.data` is **NOT NULL** — never persist `null`; use a
  sentinel (existing convention).
- **Hierarchy today:** Initiative → { Dashboard | PRDs[] | boards (`projects`) } →
  tasks. `task.project` resolves to the implicit default `${initiative}::general`
  when unset (`projectsStore.js`, `resolveProjectId`).
- **PRDs today:** `prdStore.js` = array of `{ id, title, markdown, html, format }`
  per initiative, with legacy migration to stable ids (`listFor`). Rendered in
  `PrdView.jsx`; HTML currently sanitized inline (loses fidelity).
- **Task↔doc link today:** `task.linkedPRD` = free URL string ("Open linked PRD"
  in `TaskDetail.jsx`).
- **Drag & drop today:** native HTML5. `TaskCard` is `draggable`, sets
  `dataTransfer` `text/plain` = task id; board columns are drop targets → change
  status (`Board.jsx`).
- **Entry:** `index.html` → `src/main.jsx` → `<Gate><App/></Gate>`. Single
  stylesheet `src/styles/index.css` (vanilla, `:root` tokens, `body` uses `--mono`
  = the "font to fix").
- **Ports:** tracker dev server 5173 (`vite.config.js`). Cloud uses 5175.

---

## 2. Global conventions for this refactor

- Any new shared value bumps a versioned key (`bbct.*.vN`) and migrates legacy
  shapes on read (mirror `prdStore.listFor`).
- Preserve original ids across any migration so Archive/restore keeps working.
- No automated tests — verify with `npm run dev` + the acceptance checks per step.
- Keep **data-viz greyscale** (columns, stage tags, priority dots, progress rings)
  so color keeps meaning; brand blue is for primary actions/links/active nav/focus.
- Land the toolchain first behind an unchanged app, then restyle surface by
  surface so every step is reviewable and the app never fully breaks.

### 2.1 Data persistence (Supabase) — mandatory

- **Source of truth is Supabase.** `localStorage` is only a cache + offline
  fallback under it; there is **no SQLite**. Do **not** introduce direct
  `localStorage` writes or persistent React state for any stored data.
- **All persistent data must flow through `useSharedState(KEY)`** in a
  `src/data/*Store.js` hook. That is what mirrors to `localStorage` and syncs to
  the Supabase `workspace` table. New data added this refactor already fits:
  `task.linkedDocId` (in `bbct.tasks.v2`), documents (`bbct.prds.v1`), the
  materialized General board (`bbct.projects.v1`).
- **No schema migration needed.** Every collection is one JSON row in the single
  `workspace` table keyed by its storage key; a new store just becomes a new row.
  `supabase/schema.sql` remains the only setup step.
- **Env placeholders already exist** and must stay blank in git: `.env.example`
  ships `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` empty; real keys live in
  `.env` (gitignored) locally and in Vercel env vars for deploys. Never commit
  real keys.
- **NOT NULL rule:** `workspace.data` is NOT NULL — never persist `null` for an
  "empty/none" state; use a sentinel (existing convention; caused the prior
  priority bug).
- **Verify sync after each data change:** with env vars set, an edit shows the
  corner pill as "Synced" and the change survives a hard refresh (proving it read
  back from Supabase, not just local cache).

---

## Update 1 — Adopt the bright.blue/cloud design system

Split into **1a Foundation** (tooling, invisible) and **1b Restyle** (visible,
incremental).

### Source of truth — copy from these exact cloud paths

The design system lives at **`/Users/willleifker/src/bright.blue/cloud`**. Copy /
reference these files directly (do not reinvent them):

| Purpose | Source (cloud, absolute path) | Destination (tracker) |
|---|---|---|
| Design tokens + DM Sans + animations | `/Users/willleifker/src/bright.blue/cloud/src/index.css` | `src/styles/index.css` (token block + `@tailwind` + `body`) |
| Tailwind config | `/Users/willleifker/src/bright.blue/cloud/tailwind.config.js` | `tailwind.config.js` (adjust `content` globs) |
| PostCSS config | `/Users/willleifker/src/bright.blue/cloud/postcss.config.js` | `postcss.config.js` |
| `cn` util | `/Users/willleifker/src/bright.blue/cloud/src/lib/utils.ts` | `src/lib/utils.ts` |
| shadcn UI primitives | `/Users/willleifker/src/bright.blue/cloud/src/components/ui/*` (accordion, badge, button, card, dropdown-menu, select, StatusBadge, table, tabs) | `src/components/ui/*` |
| Status badge helpers | `/Users/willleifker/src/bright.blue/cloud/src/lib/status-badges.ts` | `src/lib/status-badges.ts` (if StatusBadge used) |
| Shell layout (mesh bg + nav offset) | `/Users/willleifker/src/bright.blue/cloud/src/components/layout/Shell.tsx` | `src/components/layout/Shell.tsx` |
| Sidebar rail pattern | `/Users/willleifker/src/bright.blue/cloud/src/components/layout/SideNav.tsx` | reference for `Sidebar` restyle |
| Top nav pattern | `/Users/willleifker/src/bright.blue/cloud/src/components/layout/TopNav.tsx` | reference for header restyle |
| TS config (alias, allowJs) | `/Users/willleifker/src/bright.blue/cloud/tsconfig*.json` | `tsconfig*.json` (add `allowJs`) |

Verified facts to preserve: font **DM Sans**; primary **`hsl(230 93% 53%)`**;
`--radius: 0.75rem`; dark mode via `.dark`; alias `@/ → ./src`. Cloud has **no
`components.json`** (shadcn files hand-authored), so create one here to enable
`npx shadcn@latest add`.

### 1a. Foundation setup (one pass, app behavior unchanged)

1. **Install deps:**
   ```
   npm i -D tailwindcss@3.4 postcss autoprefixer tailwindcss-animate typescript \
     @types/react @types/react-dom @types/node
   npm i class-variance-authority clsx tailwind-merge lucide-react \
     @radix-ui/react-slot @radix-ui/react-select @radix-ui/react-dropdown-menu \
     @radix-ui/react-accordion @radix-ui/react-tabs
   ```
   (Add other `@radix-ui/*` packages as components are pulled in.)
2. **Tailwind/PostCSS config:** copy from the Source-of-truth table
   (`…/cloud/tailwind.config.js`, `…/cloud/postcss.config.js`). In
   `tailwind.config.js` set
   `content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"]` (our files are mixed).
   Keep cloud's theme extend (DM Sans, HSL color tokens, radius, animate plugin).
3. **CSS tokens:** replace `src/styles/index.css` head with the cloud stack from
   `…/cloud/src/index.css` — `@tailwind base/components/utilities` + the `:root`
   and `.dark` HSL token blocks + the `body { font-family: "DM Sans", … }` rule
   (plus the `connect-*` keyframes/utilities if any restyled surface uses them).
   Keep existing bespoke rules below for now; delete them incrementally as
   components move to Tailwind.
4. **Font:** add DM Sans to `index.html` via Google Fonts `<link>` (preconnect +
   `family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700`).
5. **TypeScript:** add `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
   (copy from `…/cloud/tsconfig*.json`, then set `"allowJs": true`,
   `"checkJs": false` in `tsconfig.app.json`; keep `strict: true`,
   `jsx: "react-jsx"`, `paths` `@/*`). Vite (esbuild) won't typecheck at dev time
   — that's fine.
6. **Alias:** rename `vite.config.js` → `vite.config.ts`, add
   `resolve.alias { "@": path.resolve(__dirname, "./src") }` (needs `@types/node`);
   preserve `server.port: 5173, open: true`.
7. **`cn` util:** add `src/lib/utils.ts` (copy from
   `…/cloud/src/lib/utils.ts`).
8. **shadcn wiring:** create `components.json` (style `default`, `rsc: false`,
   `tsx: true`, base color `slate`, `cssVariables: true`, aliases
   `@/components`, `@/lib/utils`, css `src/styles/index.css`, tailwind config
   `tailwind.config.js`). Then either `npx shadcn@latest add button card select
   dropdown-menu accordion badge tabs table` **or** copy verbatim from
   `…/cloud/src/components/ui/*`. Copy `StatusBadge.tsx` +
   `…/cloud/src/lib/status-badges.ts` if used.
9. **Verify foundation:** `npm run dev` still boots the current UI; a throwaway
   `<Button>` renders in DM Sans with brand-blue background; Supabase sync +
   localStorage still work. Commit before restyling.

### 1b. Restyle roadmap (surface by surface, each a reviewable step)

Mirror cloud's `Shell.tsx` (dark radial mesh bg, `--nav-left` offset) and
`SideNav.tsx` (floating rounded rail, `rounded-[28px]`, collapsible). Replace
inline SVGs with `lucide-react`. Convert each file to `.tsx` as it's restyled.

| Order | Surface | Files | Cloud reference (absolute) / shadcn parts |
|---|---|---|---|
| 1 | App shell / background | `App.jsx`→`.tsx`, new `components/layout/Shell.tsx` | `…/cloud/src/components/layout/Shell.tsx` (mesh + offset) |
| 2 | Sidebar (initiative tree) | `Sidebar.jsx` | `…/cloud/src/components/layout/SideNav.tsx`; tree → `Accordion` |
| 3 | Top bars / headers | `TopBar`, `InitiativeHeader`, `KanbanToolbar` | `…/cloud/src/components/layout/TopNav.tsx`; `Button`, `Tabs` |
| 4 | Board + cards | `Board`, `TaskCard`, `FilterBar` | `Card`, `Badge`, `Button` |
| 5 | Task detail slide-over | `TaskDetail` | `Select`, `Button`, `Badge` |
| 6 | Dashboards | `Dashboard`, `InitiativeDashboard`, `ProgressRing` | `Card`; charts optional (recharts) |
| 7 | Misc modals | `TrashPanel`, `Paywall`, `SyncStatus`, `Gate`, `Avatar` | `Button`, `DropdownMenu` |

**Constraints:** keep behavior identical during restyle (sync, drag, archive,
filters, mobile drawer). Keep data-viz greyscale. Optionally add cloud's
light/dark toggle.

**Acceptance (Update 1):** builds on Tailwind + shadcn; renders in DM Sans; shell
+ sidebar visually match cloud; primary/active/links use brand blue; data-viz
greyscale; all existing behavior intact on desktop + mobile.

---

## Update 2 — Render HTML documents faithfully

**Problem:** `PrdView` preview does `DOMPurify.sanitize(html)` + inline inject,
stripping `<head>/<style>/scripts` and colliding with app CSS — HTML docs don't
look as authored.

**Approach:**
1. In `PrdView`, when `format === 'html'`, render preview in a sandboxed iframe:
   `<iframe srcDoc={html} sandbox="allow-same-origin" />` (**no** `allow-scripts`
   — sandbox is the security boundary, replacing DOMPurify for this path).
2. Keep the Markdown path sanitized-inline (correct for md).
3. Size the iframe to content (measure `onLoad`, or min-height + internal scroll);
   style a clean framed container (Tailwind).

**Files:** `PrdView` (iframe branch), CSS/Tailwind for the frame.
**Note for docs:** record the sandbox-vs-DOMPurify tradeoff in `systemPatterns.md`.
**Acceptance:** an HTML doc with its own `<style>` renders as authored; scripts do
not execute; markdown docs unchanged.

---

## Update 3 — True 3-tier hierarchy + deletable "General"

**Problem:** the middle "board" tier exists (`projects`), but **General** is
implicit (`isDefault: true`, id `${init}::general`) and cannot be deleted.

**Approach (materialize General as a real board):**
1. `projectsStore.js`: seed a real stored "General" project per initiative instead
   of deriving it; drop `isDefault` special-casing. **Migrate on read:** if an
   initiative has no stored General, synthesize one **using the existing
   `${init}::general` id** so current `task.project` values keep resolving. Keep
   `resolveProjectId` fallback for safety.
2. **Invariant:** ≥1 board must remain per initiative. Any board (General included)
   is deletable while another exists; deleting the last board is blocked (or
   offers to create a fresh empty board).
3. On board delete, reassign its tasks to the first remaining board (generalize
   today's "fall back to General"); keep the Archive snapshot + `restoreProject`.
4. Show `KanbanToolbar` (rename/delete) for General too; update `App.jsx`
   `handleDeleteKanban` to allow General.
5. Keep 3 tiers. Documents/PRDs are a **sibling facet** of an initiative, **not** a
   4th task layer — do not nest tasks under docs. Optionally standardize the
   middle-tier label to "Board".

**Files:** `projectsStore.js` (seed/migrate, drop `isDefault`, invariant),
`App.jsx` (`handleDeleteKanban`, toolbar gating, `newTask`/`resolveProjectId`),
`Sidebar.jsx`, `KanbanToolbar.jsx`, labels.
**Risk:** the default-id migration must not orphan tasks with unset/legacy
`project`. Test against real Supabase data before shipping.
**Acceptance:** every initiative shows General as a normal, renamable/deletable
board; deleting it reassigns tasks + is restorable; the last board can't be
deleted; existing tasks keep their board.

---

## Update 4 — Documents folder + reference linking

**Confirmed rules:** references not copies; add from task panel or Documents
folder; dynamic format; delete only from Documents (task = unlink only); deleting a
doc auto-unlinks it everywhere + Archives it; viewing = Preview + Open + Download;
editing happens only in the main Documents view.

**Approach:**
1. **Documents folder (sidebar):** group each initiative's docs under a
   collapsible **Documents** node (shadcn `Accordion`), listing every doc (md or
   HTML). Create + delete live here (keep confirm + Archive snapshot).
2. **Reference model:** add `task.linkedDocId` (doc id resolved within
   `task.initiative`). **Additive migration:** keep `task.linkedPRD` working as an
   external-URL fallback. Bump `tasks.vN` only if the shape truly changes.
3. **Attach from task panel (`TaskDetail`):** the "Linked PRD" section becomes
   "＋ Attach" → pick an existing doc in this initiative, **upload a file** (creates
   a doc in the folder, then links it), or paste an external URL. Anything created
   here also shows in the Documents folder.
4. **Drag to link (desktop):** sidebar doc items `draggable` with a distinct mime
   `application/x-bbct-doc` = docId; `TaskCard` accepts that mime → `onLinkDoc(
   taskId, docId)`. **Disambiguate** from task-move drags (`text/plain` = task id).
   Thread `onLinkDoc` through `Board.jsx` → `App.jsx`. The picker (step 3) is the
   non-drag fallback (mobile).
5. **Viewing (option A) in `TaskDetail`:** linked-doc row with **Preview** (inline
   read-only; iframe for HTML), **Open** (navigate to the doc in Documents view),
   **Download**, **Unlink** (pointer only).
6. **Download helper** (`utils/format.js`): `Blob` → `.md`/`.html` download; reused
   by task panel + `PrdView` toolbar.
7. **Auto-unlink on delete (`App.jsx`):** when a doc is deleted, sweep all tasks and
   clear any `linkedDocId` pointing at it.

**Files:** `prdStore.js` (keep migration), `store.js` (`linkedDocId` + additive
migration), `Sidebar.jsx` (Documents folder + draggable items + delete),
`TaskCard.jsx` (accept doc drop), `Board.jsx` (thread `onLinkDoc`), `App.jsx`
(`handleLinkDoc`, auto-unlink, doc resolver), `TaskDetail.jsx` (attach/preview/
open/download/unlink), `PrdView.jsx` (download), `utils/format.js` (download).
**Risks:** drag-type disambiguation; resolve doc within its own initiative (no
cross-initiative linking); auto-unlink must sweep all tasks.
**Acceptance:** docs appear under a Documents folder; attach via panel or drag;
linked doc previews inline, opens full, downloads; deleting a doc (only from
Documents) auto-unlinks everywhere + Archives; unlink from a task leaves the doc
intact; old `linkedPRD` URLs still work; status drag unchanged.

---

## 3. Execution order

1. **1a Foundation** — Tailwind + shadcn + TS + DM Sans + tokens + `cn` + alias,
   behind the unchanged app. Verify build + sync. **Commit.**
2. **1b Restyle** — surfaces in the table order; commit per surface.
3. **Update 2** — iframe render (small, in the new system).
4. **Update 3** — hierarchy/General migration; verify against real Supabase data.
5. **Update 4** — Documents folder + reference linking.

Rationale: the toolchain lands first so Updates 2–4 are built once in the new UI
system rather than styled twice.

## 4. Definition of done (whole refactor)

- App builds (`npm run build`) and runs; Supabase sync + localStorage intact.
- UI matches cloud (DM Sans, brand blue, shell + floating sidebar, shadcn parts).
- HTML docs render faithfully; markdown unchanged.
- General is a normal deletable board; ≥1-board invariant holds; no orphaned tasks.
- Documents folder present; reference linking (attach/drag/preview/open/download/
  unlink) works; delete-only-from-Documents + auto-unlink verified.
- `memory-bank/activeContext.md`, `progress.md`, `systemPatterns.md` updated with
  new invariants (iframe sandbox, ≥1-board rule, doc-drag mime, reference model).
