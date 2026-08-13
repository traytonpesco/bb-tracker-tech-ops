# bb-connect-tracker

An internal tracker that answers exactly three questions: **who is working on
what**, **when will it be done**, **what are the top priorities**.

React 18 + Vite + TypeScript, Tailwind 3.4, shadcn/ui (Radix), DM Sans,
lucide-react, TanStack Query, Supabase (Postgres + RLS + Google OAuth).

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
`SUPABASE_SERVICE_ROLE_KEY` in the environment. It attacks three things: the
admin gate with a real member token, every table and RPC with the bare anon key
that ships in the production bundle, and the signup boundary itself. It creates
no accounts and sets no passwords, and the reason is not tidiness — proving that
signup is closed is half of what it is for, so an account it had to mint to run
would be the bug. Never weaken auth to make a check pass.

**Signing in.** Humans use **Continue with Google** and there is no other way in
for them. `enforce_verified_google_signup` (a BEFORE INSERT trigger on
`auth.users`, migration `20260813150000_google_only_signup_boundary.sql`) admits
a new user only when the provider is Google *and* the address is `@bright.blue`;
`enforce_email_change_domain` stops an existing account moving off the domain
afterwards. Both bind the admin API too, which is why `create-qa-user.mjs` can
rotate the QA password but can no longer create anything. Two identities keep
passwords on purpose — `will@secretlab.com` (break-glass, wrong domain for
Google) and `agent-qa@bright.blue` (headless) — reachable from the login screen's
folded-away password form. Offboarding is explicit: revoke the Supabase sessions
and disable the user, because session timeboxes are a Pro-plan feature and this
organization is on Free.

**Feature requests:** users submit via the bottom-right widget; rows land in
`public.feature_requests`. The team reads and votes on the queue at `/features`.
Migration: `20260804141728_feature_requests.sql`.

**Accepting one builds it.** A profile with `can_ship` sees **Accept & build** on an
open request. That calls `/api/agents/launch`, which hands the request to a Cursor
cloud agent; the agent routes the work to a subagent in `.cursor/agents/`, verifies
it in a real browser, and opens a PR. `/api/agents/sync` polls the run and, when the
agent's own QA reports PASS, parks it as `awaiting_review` — **the pull request waits
for a human to read and merge it.** Nothing here writes to main. `can_ship` is still
the flag that spends money without asking, so it is guarded by
`enforce_profiles_is_admin_guard` alongside `is_admin`, and `/api/agents/sync`
requires it too. One run at a time per request, one retry on a failed QA, then it
parks as `needs_attention`. Setup and the failure modes: `docs/agent-shipping.md`.
Migrations: `20260812100000_agent_shipping.sql`,
`20260812231500_agent_run_awaiting_review.sql`.

**Documents:** create from the sidebar Documents **+**, `/docs`, or the task
panel; **Add file** in the create dialog loads a local `.md`/`.html` file.
Drag a sidebar doc onto a task (tree or initiative table) to attach —
`application/x-bbct-doc` in `src/components/documents/docDrag.ts`. Dragging a
`.md`/`.html`/`.txt` file in from the OS onto any of those surfaces prefills the
create dialog instead of writing — `docFileDrop.ts` / `useFileDropTarget.ts`,
which tells the two drags apart by `Files` vs `application/x-bbct-doc`.

## Working style

- Development is **cloud-first**. Do not run `supabase start` or spin up Docker.
- Verify against the running app, not against your own reasoning. A clean build
  is necessary and nowhere near sufficient.
- Comments justify non-obvious decisions. They never narrate what the code does,
  and never explain that you changed something.
