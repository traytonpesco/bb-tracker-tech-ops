# bb-connect-tracker

An internal tracker that answers exactly three questions: **who is working on
what**, **when will it be done**, **what are the top priorities**.

React 18 + Vite + TypeScript, Tailwind 3.4, shadcn/ui (Radix), DM Sans,
lucide-react, TanStack Query, Supabase (Postgres + RLS + magic-link auth).

## Read this before you change anything

**`memory-bank/INVARIANTS.md`** — one page, the rules that constrain any change:
the three-tier hierarchy, the four hardcoded statuses, the fields that must never
come back, who may write what, the two shapes an RLS refusal takes, and the two
modules that own all date and risk logic. Start there.

Then, only as deep as your task needs:

- **`memory-bank/activeContext.md`** — current state and next steps. The
  authoritative "where are we".
- **`memory-bank/plan_v2_snapshot.md`** — the full spec and, more importantly,
  the *arguments*. §8 holds the five customer journeys with an ASCII wireframe
  per screen and is the source of truth for what gets built. §11 holds the three
  later additions (timeline, person lens, lead assignment). It is 1,600+ lines —
  read the sections you need, not the whole thing.

`INVARIANTS.md` summarises; the plan justifies. **Do not overturn a rule based on
the summary alone** — read the cited section, and if you still disagree, say so
rather than quietly doing it differently.

## Commands

```bash
npm run dev                             # dev server on :5173 (check it isn't already running)
npx tsc --noEmit -p tsconfig.app.json   # typecheck — must be clean
npm run build                           # must be clean
node scripts/verify-rls.mjs             # attacks every write with a real member token
npx shadcn@latest add <name>            # UI primitives: shadcn first, always
```

`verify-rls.mjs` needs `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` in the environment. It creates no accounts and sets
no passwords — `enable_signup = false` is deliberate, so never weaken auth to
make a test pass.

**Feature requests:** users submit via the bottom-right widget; rows land in
`public.feature_requests`. The team reads and votes on the queue at `/features`;
admins review and set resolution (`shipped` / `declined`) in the Supabase dashboard.
Migration: `20260804141728_feature_requests.sql`.

**Documents:** create from the sidebar Documents **+**, `/docs`, or the task
panel; **Add file** in the create dialog loads a local `.md`/`.html` file.
Drag a sidebar doc onto a task (tree or initiative table) to attach —
`application/x-bbct-doc` in `src/components/documents/docDrag.ts`.

## Working style

- Development is **cloud-first**. Do not run `supabase start` or spin up Docker.
- Verify against the running app, not against your own reasoning. A clean build
  is necessary and nowhere near sufficient.
- Comments justify non-obvious decisions. They never narrate what the code does,
  and never explain that you changed something.
