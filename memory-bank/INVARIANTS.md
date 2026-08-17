# Invariants

The rules that constrain **any** change to this app, on one page. Read this first.

This is a summary, not the argument. Every rule cites the section of
`plan_v2_snapshot.md` that justifies it — go there when you need to know *why*,
or when you think a rule is wrong. Do not overturn one of these from a summary;
read the section first, and if you still disagree, say so instead of quietly
doing it differently.

## The product

The app answers exactly three questions: **who is working on what**, **when will
it be done**, **what are the top priorities**. A feature that serves none of them
is out of scope no matter how cheap it is (§1).

Everyone signed in sees everything. That transparency is the product, which is
why there are no watchers, no sharing, and no per-row visibility (§6).

## Shape of the data

- **Three tiers: Initiative → Task → Subtask.** Subtasks hang off
  `tasks.parent_task_id`. Depth stops at two — there is no sub-subtask (§1).
- A subtask insert sends `parent_task_id` and **must not send
  `initiative_id`** — `enforce_task_depth()` overwrites it from the parent, so
  passing one looks like a mangled insert (`mutations.ts`, `useCreateTask`).
- **Exactly four statuses, hardcoded: `todo`, `doing`, `blocked`, `done`.** No
  status table, no fifth value. Enforced by `tasks_status_check` (§1).
- **A task has exactly one date**, `due_date`. Re-affirming it is its own verb
  (`due_confirmed_at` via `useConfirmDueDate`), never a date edit — that friction
  is why dates rot in the tool this replaces (§4).
- Archived means `archived_at is not null`. It is the reversible delete members
  reach for, and archived tasks leave the progress denominator (§6).
- Initiatives order by `position`, ties broken by `name`. `position` has no
  unique constraint on purpose, so writing a clean `1..n` sequence is legal (§4).

## Fields that must never come back

`stage`, `view`, `percentDone`, `dependencies`, `linkedPRD`,
`linkedDocId`, `tags`, and `startDate` **on tasks** (§3).

Two clarifications that trip people up:

- `initiatives.start_date` **is** allowed and exists — the `startDate` deletion
  was partly reversed for initiatives only, because the maintenance argument
  doesn't reach seven admin-owned rows the way it reaches twenty-two tasks.
  **Tasks still get none** (§11.1).
- A Gantt chart exists on `/` and still gets **no dependency arrows**. Real ones
  need a `task_dependencies` table, not a text column (§11.1).

**`team` is revised, not restored.** The Technical Operations extension (PRD §6)
overturns the `team` ban for one narrow case: a lens has to show work by
organisational area *independent of the current owner*, which a derivation from
`owner_id` cannot do. What exists is `tasks.work_area` — a controlled four-value
column (`backend`, `visionaries`, `project_managers`, `operations`), not a
free-form team label, which is the part of the original objection that still
stands. Any member may change it and doing so never touches `owner_id`. The
account-level half, `profiles.default_work_area`, is admin-managed and rides
`enforce_profiles_is_admin_guard` alongside `is_admin` and `can_ship`. A lens is
a filter, not a permission: no SELECT policy mentions `work_area`, and adding
one would break the signed-in transparency the product is. Handoff *states*
(`sent`, `accepted`, `needs_clarification`, `completed`) live on `handoffs` and
are deliberately **not** task statuses — "waiting for UK" is exactly the fifth
status the four-status rule exists to prevent.

**No percentage is ever typed.** Progress is always derived: `done / total` over
non-archived **top-level** tasks. Subtasks do not count toward it (§2).

## Permissions

- **Every write to `initiatives` is admin-only** — create, rename, reorder,
  reassign lead, set dates, delete. Admin status is `profiles.is_admin` (§4).
- **Members may edit any task, including reassigning `owner_id` to someone
  else.** Confirmed intended: handoff shouldn't wait on an admin (§6).
- **`task_notes` are author-scoped.** Anyone may read and insert; update and
  delete only your own. `author_id` comes from the session and the database
  checks it — it is a claim the database refuses if false, not the app deciding
  who wrote something (§4).
- **`is_admin` is protected by a trigger, not a policy**, because RLS is
  row-scoped and cannot guard a single column. `authenticated` genuinely holds a
  column-level UPDATE grant on it; `enforce_profiles_is_admin_guard` is the only
  thing standing there. Do not drop it (§6).
- **`can_ship` is a capability, not a second role.** It is the flag that spends
  money without asking — every run it starts is an unbounded bill on a machine
  nobody is watching — so it rides the same trigger as `is_admin` and only an
  admin may grant it. Admin remains the only *role* distinction; do not grow this
  into a role table. See `docs/agent-shipping.md`.
- **Agent runs are server-written.** `feature_request_runs` grants
  `authenticated` nothing but `select`. A run's status is a claim about a remote
  machine, and the browser has no standing to make it. Both endpoints that move
  one — `/api/agents/launch` and `/api/agents/sync` — check `can_ship`
  server-side, because advancing a run costs as much as starting one.
- **An agent run ends at an open pull request.** Nothing in this app merges to
  main; the verdict that would gate it is the agent's own and nothing re-checks
  it. `awaiting_review` is the terminal success, and a human does the rest.
- **Refusals have two shapes.** `UPDATE`/`DELETE` come back `200` with **zero
  rows**; `INSERT` raises a real `42501`. Every mutation must route through
  `requireRows`, which turns both into a visible `PermissionError`. A write that
  skips it reports success on a refusal (`mutations.ts` header, §6).
- Hiding a button is not a permission. `scripts/verify-rls.mjs` attacks every
  write with a real member token, the anon key with no session at all, and the
  signup boundary itself; keep all three passing.
- **A human gets in through Google and no other way.** The boundary is
  `enforce_verified_google_signup`, a BEFORE INSERT trigger on `auth.users` that
  admits a new user only when the provider is Google *and* the address is
  `@bright.blue`. It is a trigger and not a client check, not a config flag and
  not a Supabase hook, because it has to bind the admin API too — and it does,
  which is why `create-qa-user.mjs` can no longer create anything. The two
  exceptions are named, not implied: `will@secretlab.com` (break-glass, wrong
  domain for Google) and `agent-qa@bright.blue` (headless, no browser to
  redirect). Both hold unique passwords. Do not add a third.
- `hd=bright.blue` on the Google request is an account-picker hint. It travels in
  a URL the browser controls and is never authorization.
- **No `anon` policies.** `[auth] enable_signup = true` is *not* the access
  boundary and reads like one — the trigger above is. Leave both alone.

## Logic that lives in exactly one place

Never reimplement these inline; import them.

- **`src/data/freshness.ts`** — all date reasoning: `freshnessOf`,
  `daysUntilDue`, `formatDue`, `shortAge`, `freshnessLabel`,
  `freshnessDotClass`, and the `FRESH_DAYS` / `AGING_DAYS` thresholds.
- **`src/data/derive.ts`** — all risk, progress and ordering: `isAtRisk`,
  `isTopLevelAtRisk`, `riskCount`, `progressOf`, `initiativeSpan`, `byDueDate`.

## Gotchas that cost real time

- **`tasks` references `profiles` twice** (`owner_id` and `created_by`), so an
  owner embed must name its constraint — `owner:profiles!tasks_owner_id_fkey` —
  or PostgREST fails on an ambiguous relationship.
- **The `tasks → tasks` self-join is the exception, and it fails silently.** To
  embed a subtask's parent, go through the foreign-key *column*:

  ```
  parent:parent_task_id(id, title)              ✅ the parent row, to-one
  parent:tasks!parent_task_id(id, title)        ❌ returns `[]` — the CHILDREN
  parent:tasks!tasks_parent_task_id_fkey(...)   ❌ PGRST200, no such relationship
  ```

  The middle spelling is the dangerous one: it is not an error, so the rows still
  render and every `parent.title` is quietly `undefined`. If you change any embed,
  assert on a **value** you expect back, not merely on the absence of an error.
- **`.env` holds two commented pairs** (cloud and local). Only one may be
  uncommented, and a naive `grep` for `VITE_SUPABASE_URL` matches both and
  concatenates them. Anchor to start-of-line and take the first match.
- Development is **cloud-first**. Do not run `supabase start` or spin up Docker
  for day-to-day work (§1).

## UI

- **shadcn/ui first** for any primitive; `components.json` is configured, so
  `npx shadcn@latest add <name>`. Sixteen are already installed — check before
  adding.
- **Tailwind design tokens only**: `bg-background`, `border-border`,
  `text-primary`, slate scales with `dark:`. **Every surface must work in light
  and dark mode.**
- Brand blue is reserved for links, primary actions, active nav and focus rings.
  Row dividers only — no zebra striping. Dense uppercase column headers,
  tabular numerics for figures.
- **Animation is the hand-written `connect-*` keyframes in
  `src/styles/index.css`**, easing `cubic-bezier(0.22, 1, 0.36, 1)`, all
  disabled under `prefers-reduced-motion`. No animation library.
- A modal or slide-over restores focus to whatever opened it, and Escape closes
  the innermost layer only.

## Comments

Comments justify non-obvious decisions, constraints and trade-offs. They never
narrate what the code does, and they never explain that you changed something —
that is a note to a reviewer, and it is noise the moment the branch merges.
