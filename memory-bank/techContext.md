# Tech Context

## Stack
- **React 18** + **Vite 6** (`@vitejs/plugin-react`). ESM (`"type": "module"`).
- **TypeScript** toolchain (`tsconfig.json` / `.app` / `.node`, strict,
  `allowJs: true`): new layout/ui code is `.tsx`, existing app components stay
  `.jsx`. `@/` aliases `src/` (vite.config.ts + tsconfig paths).
- **Tailwind CSS 3.4 + shadcn/ui (Radix) + DM Sans + lucide-react**, copied from
  `~/src/bright.blue/cloud` (see systemPatterns.md "Design system"). Tokens live
  in `src/styles/index.css` (`:root`/`.dark` HSL blocks + `--bbct-*` vars for
  the rendered-markdown internals, the only remaining bespoke CSS).
  `components.json` enables `npx shadcn@latest add`.
- **Supabase** (`@supabase/supabase-js`) for shared persistence + realtime.
- **marked** + **dompurify** for Markdown rendering (docs and task notes),
  sanitized before injection. HTML-format docs bypass DOMPurify and render in a
  sandboxed iframe instead (see systemPatterns.md).

## Scripts
- `npm run dev` — Vite dev server (defaults to http://localhost:5173).
- `npm run build` / `npm run preview`.

## Environment
- `.env` (gitignored) provides `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
  When absent, the app runs local-only (status pill reads "Local only").
- `.env.example` documents the variables. Real `.env` is never committed.

## Supabase schema (important constraint!)
- Single table `workspace(key text pk, data jsonb NOT NULL, updated_at timestamptz)`.
  Every collection is one row keyed by its storage key; the value is in `data`.
- **`data` is NOT NULL.** Writing SQL `null` is rejected (error 23502). Therefore
  no top-level shared value may be `null` — use a sentinel (e.g. empty string).
  This bit us on the "top priority" setting (see progress.md / activeContext.md).
- Schema lives in `supabase/schema.sql`.

## Persistence layer (`src/data/remote.js`)
- `useSharedState(key, fallback, opts?)` — drop-in `useState` that keeps a shared
  in-memory cache, mirrors to `localStorage`, and (when configured) debounced-
  upserts to Supabase and subscribes to realtime changes.
- Ignores self-echoes and stale broadcasts via `updated_at` (last-write-wins).
- `bootRemote()` loads all rows once on startup and opens the realtime channel.
- Local edits win over incoming broadcasts until they flush (`pendingKeys`).

## Deploy
- Static build to `dist/`. Vercel auto-detects Vite. Set the two env vars in the
  host. Access code (`2345`) gates the UI (soft gate, remembered per browser).

## Conventions
- Comments explain intent/constraints, not narration.
- Store hooks live in `src/data/*Store.js`; each owns one storage key (or a few).
- Built-in constants in `src/data/constants.js`; user additions merge on top.
