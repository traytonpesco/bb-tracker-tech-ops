# Active Context

_Last updated: 2026-07-03 — end of the "Updates 1–4" refactor session
(`memory-bank/plan_updates_1-4.md` executed in full)._

## Current focus
The four planned updates are implemented, verified end-to-end (Playwright against
the dev server), and committed in reviewable steps on `ui_test_will`. No open
tasks from the plan. Items 5–7 of `rough_updates.md` remain future work.

## Recent changes (this session)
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

## Verification notes
- `npm run build` + `tsc` clean. Playwright E2E passes: theme toggle, mobile
  drawer, HTML-doc iframe (styles apply, scripts blocked), General
  rename/delete/restore/invariant/persistence, attach/drag-link/auto-unlink/
  download, and status-drag regression.
- Supabase sync could **not** be exercised locally (no `.env` with real keys in
  this checkout — the pill shows "Local only"). All persistence still flows
  through `useSharedState`, so sync should work unchanged, but verify the
  "Synced" pill + hard-refresh survival against real Supabase data before
  merging (the projects-store migration especially).

## Active decisions / conventions
- Never write `null` to a shared key (NOT NULL constraint). Use a sentinel
  (`''` for "no linked doc", hidden-row tombstones for deleted General boards).
- Restore uses original ids so nested data reconnects.
- Legacy `--canvas`/`--surface` tokens are gone; use Tailwind token classes
  (`bg-background`, `border-border`, `text-primary`, slate scales with `dark:`).

## Next steps
- Verify against real Supabase data (see above), then merge.
- Rough-updates items 5–7 (out of scope this session).
- Optional polish: in-app modals instead of `window.confirm/prompt`;
  standardize the middle-tier label ("kanban" → "Board").
