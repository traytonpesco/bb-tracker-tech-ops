# Plan v2 — The Snapshot

_Written 2026-08-03. Supersedes the direction in `plan_updates_1-4.md` (which is
complete and shipped). Audience: whoever executes the build._

---

## 0. Why we are rewriting the product, not adding to it

The app currently reproduces Odoo: 3-tier hierarchy, kanban + list + calendar,
tags, saved filters, per-initiative dashboards, and a 17-field task with two
overlapping lifecycle concepts (`stage` and `status`). It is Odoo with a better
font, which is the complaint we are trying to fix.

**The app must answer exactly three questions, in one glance:**

1. Who is working on what
2. When is it going to be done
3. What are the top priorities

Plus: fast access to documents. Anything that does not serve those four things
is deleted.

### The discovery that reframes everything

`vercel env ls` reports **no environment variables** on the production project.
There is no `bb-connect-tracker` Supabase project in the account. `.env.local`
holds only a Vercel OIDC token. Since `remoteEnabled = Boolean(VITE_SUPABASE_URL
&& VITE_SUPABASE_ANON_KEY)`, the app has run **local-only in production since
launch** — every user has a private localStorage board and has never seen anyone
else's data.

Consequences:

- **There is no data to migrate.** No legacy shapes, no back-compat, no
  `prd-legacy` id preservation, no lost-update concurrency to design around.
- Question 1 was never answerable — there was no shared "who".
- We build the real backend once, correctly, with no migration tax.

We stay in this repo. The design system (Tailwind + shadcn + DM Sans), the
`Shell`, the shadcn primitives, `Avatar`, and especially the sandboxed HTML
document renderer are real work worth keeping. We delete ~1,500 LOC and rewrite
the data layer; that is not a rewrite-worthy situation.

---

## 1. Locked decisions

| Decision | Choice |
|---|---|
| Auth | Supabase Auth, **email magic link**. No passwords. |
| Data | **Real Postgres tables** with RLS. No more JSON blobs. |
| Roles | Two: `member` and `admin`. Admin is a `boolean`, not an enum. |
| Admin's one power | **Ranking priorities.** That is the only privileged verb. |
| Priority model | An **ordered stack rank capped at 10**, not a label. |
| Notifications | Email, wired last. Real SMTP only at go-live. |
| Development | **Local Supabase stack in Docker first.** No cloud project until §9 Phase 7. |
| Deletion | Aggressive — see §3. Snapshot, kanban, calendar, documents. |
| Documents per task | **Many.** Stacked chips on the row. |
| Hierarchy | **Two tiers: Initiative → Task.** The Board tier is deleted. |
| Ownership | **Exactly one owner per task.** No watchers, no multi-assign. |
| Guiding rule | _As much as necessary, as little as possible._ |

### Why the Board tier is gone

The middle tier (Initiative → Board → Task) was auto-creating a board called
"General" for every initiative and almost certainly holding everything in it. It
contributed nothing to the Snapshot, which is a single flat ranked list across
all work. Deleting it removes a whole navigation level plus `projectsStore.js`,
`KanbanToolbar.jsx`, the ≥1-board invariant, and the General tombstone semantics
— machinery that existed only to manage a level nobody asked for.

This discards the July "Update 3" work. That is the correct trade: that work made
a confusing tier less confusing, and removing the tier is the better fix. If an
initiative ever needs splitting, make it two initiatives — they are cheap.

### Why exactly one owner

Owner-only notifications are self-limiting: one task, one person, one message
that is genuinely yours. Watchers fan out, and the endpoint is everyone muting
the channel — which would kill the notification feature outright. One face per
row also keeps question 1 crisp: you can always tell who is accountable, not just
who is cc'd. Everyone can already see every task, so "make sure X sees this" is
satisfied by default; only "actively ping X" is unserved, and that is a one-off
event better handled by a mention later than a permanent subscription list.

Revisit only when someone can point at a concrete case this would have solved.

### Priority is a rank, not a label

`low | medium | high | urgent` is why Odoo is useless: within a month everything
is High. We replace it with an ordered list the admin drags into shape, **hard
capped at 10 slots**. There is exactly one #1. Adding an eleventh thing requires
removing something. Scarcity is enforced by the schema, not by discipline.

Ranking is **global across initiatives** — that is the point. It forces the
cross-initiative tradeoff that a "priority" actually is.

### Dates must carry confidence

A due date nobody has touched in a month is not information, but it renders
identically to one confirmed this morning. Every task stores `due_date` **and**
`due_confirmed_at`. The UI shows freshness. Without this, question 2 degrades to
noise in about six weeks. This is the highest-leverage small feature in the plan.

---

## 2. The Snapshot

The default route `/`. No initiative picker, no clicks to get here. The three
questions are not three widgets — they are three columns of one table.

```
THE TEN                                                    [ Mine | Everyone ]

 #   Task                          Owner      By when                Docs
 1   Storefront checkout flow      ● WL       Aug 12  ● confirmed 2d   📄
 2   Retail media reporting API    ● CM       Aug 20  ● stale 3wk      📄 📄
 3   Listing ingest v2             ● WL       Sep 1   ● confirmed 1d   —
 4   Blocked: SSO handoff          ● JD       BLOCKED                  📄
 ...

EVERYTHING ELSE                                    group by: [Person] Initiative

 ▸ Will Leifker (4)
 ▸ Charles McCarty (7)
 ▸ Unassigned (2)
```

Read left to right: rank answers _what are the priorities_, owner answers _who is
working on what_, the date column answers _when is it done_. One screen, one
glance, all three.

### Row anatomy

- **Rank** — number for the top ten; admin sees a drag handle, members don't.
- **Task** — title. Click opens the detail slide-over.
- **Owner** — avatar + name from `profiles`. Real identity, not a typed string.
- **By when** — `due_date` plus a freshness dot:
  - green: confirmed within 7 days
  - amber: confirmed 8–21 days ago
  - red: confirmed >21 days ago, never confirmed, or past due
  - a `BLOCKED` chip replaces the date entirely when `status = 'blocked'`
- **Docs** — one chip per linked document, **stacked horizontally**. A task can
  have any number (this is a change from today's single `linkedDocId`). Show up
  to three chips inline, then `+N` for the rest; hovering a chip reveals the
  title, clicking it previews inline. Empty state is an em dash, not an empty
  slot — the column should stay quiet when there is nothing attached.

### The only filter

One toggle in the top-right: **Mine / Everyone**.

- **Everyone** — every task in the company. The CEO view.
- **Mine** — only tasks where the signed-in user is the owner. Same table, same
  rank order, fewer rows.

Defaults to `Everyone` for admins and `Mine` for members, so an IC opens the app
and immediately sees their own work already sorted into the CEO's priority order
— "what should I work on today" is answered before they touch anything.

That is the entire filtering story. No tag filters, no saved filters, no filter
bar. The toggle is a stored device preference, not synced.

---

## 3. The kill list

### Task fields removed

| Field | Why |
|---|---|
| `stage` | Second lifecycle concept overlapping `status`. One is enough. |
| `view` (Admin/Customer-facing) | Serves none of the three questions. |
| `percentDone` | Self-reported percentages are always 90%. |
| `dependencies` | Free text, so it is a note, not a dependency. |
| `team` | Derivable from the person. |
| `startDate` | Nobody maintains it, and one date per task is what makes both the Snapshot and the calendar legible. |
| `linkedPRD` | Legacy URL field, superseded by proper document links. |
| `linkedDocId` | Held exactly one document. Replaced by `task_documents`, which allows many. |
| `tags` | Freeform task labels (`q3`, `backend`). A filing system, and the filter bar that consumed them is being deleted. |
| `project` | The board reference. The tier is gone; tasks point at an initiative. |

**`tags` means task labels, not people.** Assigning a person to a task
(`owner_id`) is the core of question 1 and is untouched.

Task goes from 17 fields to 8: `title`, `notes`, `owner_id`, `status`,
`due_date`, `due_confirmed_at`, `initiative_id`, `archived_at`.

### Statuses become fixed

User-editable columns are gone. Four statuses, hardcoded:
`todo | doing | blocked | done`.

`blocked` is new and earns its place — it is the answer to "why isn't this
moving," which feeds question 2 directly. Deleting editable columns removes
`columnsStore.js` entirely.

### Screens removed

List view, the saved-filter bar, `Dashboard`, and `InitiativeDashboard`. All four
are replaced by the Snapshot.

**Calendar view stays** (reversed from the first draft — it earns its keep as a
second read on question 2). Two changes when it is ported:

- **Due dates only.** It currently plots each task twice, once on `startDate` and
  once on `dueDate`. `startDate` is cut, so each task appears once, on the day it
  is due. This turns it from a Gantt-ish smear into a clean "what lands when"
  calendar, and halves the clutter in every cell.
- **Carry the same signals as the Snapshot.** Each chip shows the owner's avatar
  and the date-freshness dot, so the calendar answers questions 1 and 2 in the
  same visual language rather than being a separate dialect. Initiative color
  stays as the left border.

### Files to delete

```
src/components/ListView.jsx            src/data/filtersStore.js
src/components/Dashboard.jsx           src/data/columnsStore.js
src/components/InitiativeDashboard.jsx src/data/trashStore.js
src/components/FilterBar.jsx           src/data/projectsStore.js
src/components/ProgressRing.jsx        src/data/remote.js
src/components/KanbanToolbar.jsx       src/components/Gate.jsx
```

`Gate.jsx` (the `2345` code) is replaced by real login. `trashStore.js` is
replaced by an `archived_at` column — the Archive becomes
`where archived_at is not null`, which deletes the whole snapshot/restore
machinery described in `systemPatterns.md`. `projectsStore.js` and
`KanbanToolbar.jsx` go with the Board tier, taking the ≥1-board invariant and the
General tombstone logic with them.

### Files to keep

`Shell.tsx`, `components/ui/*`, `Avatar`, `TaskCard`, `Board`, `CalendarView`,
`TaskDetail`, `Sidebar` (simplified), `utils/format.js` (`downloadDoc`), and
`HtmlDocFrame` from `PrdView.jsx`.

**Document rendering does not change.** HTML wireframes keep rendering faithfully
in the opaque-origin sandboxed iframe; markdown stays DOMPurify-sanitized inline;
both stay downloadable. `HtmlDocFrame` ports verbatim. Preserve its invariant:
**never add `allow-same-origin` alongside `allow-scripts`.**

### Files rewritten as thin query hooks

`store.js`, `prdStore.js`, `initiativesStore.js`, `optionsStore.js`.

---

## 4. Schema

Six tables. Every soft delete is `archived_at timestamptz`.

```sql
-- 1. People. Mirrors auth.users; created by trigger on signup.
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null unique,
  name       text not null default '',
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Initiatives.
create table public.initiatives (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  color       text not null default '#4b5563',
  position    int  not null default 0,
  archived_at timestamptz
);

-- 3. Tasks. Point straight at an initiative; there is no middle tier.
create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  initiative_id    uuid not null references public.initiatives(id) on delete cascade,
  title            text not null,
  notes            text not null default '',
  owner_id         uuid references public.profiles(id) on delete set null,
  status           text not null default 'todo'
                     check (status in ('todo','doing','blocked','done')),
  due_date         date,
  due_confirmed_at timestamptz,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);

-- 4. The CEO's stack rank. Separate table so "admin only" is one RLS policy
--    on one table instead of a column-level rule. The cap lives in the schema.
create table public.priorities (
  task_id  uuid primary key references public.tasks(id) on delete cascade,
  position int  not null check (position between 1 and 10),
  set_by   uuid references public.profiles(id) on delete set null,
  set_at   timestamptz not null default now(),
  -- Deferred so a reorder can swap positions inside one transaction without
  -- tripping the constraint mid-statement.
  constraint priorities_position_key unique (position) deferrable initially deferred
);

-- 5. Documents.
create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  initiative_id uuid not null references public.initiatives(id) on delete cascade,
  title         text not null default 'Untitled',
  format        text not null default 'md' check (format in ('md','html')),
  body          text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz
);

-- 6. Task <-> document links (references, never copies).
--    Many-to-many by construction: a task can carry any number of documents,
--    and one document can be attached to many tasks. This is what the stacked
--    chips on a Snapshot row render.
create table public.task_documents (
  task_id     uuid references public.tasks(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  linked_at   timestamptz not null default now(),
  primary key (task_id, document_id)
);
create index on public.task_documents (task_id, linked_at);
```

### Why `priorities` is its own table

RLS is table-scoped, so "only the CEO can rank" becomes a single policy on a
single table rather than a trigger guarding one column of `tasks`. The 1–10
check constraint makes the hard cap structural. Reordering rewrites all ten rows
in one transaction — trivial at this size, and `deferrable initially deferred`
lets positions swap without tripping the unique constraint mid-transaction.

### RLS

```sql
-- Avoids recursive RLS when policies on other tables need to check admin status.
create function public.is_admin() returns boolean
  language sql security definer stable set search_path = public
as $$ select coalesce((select is_admin from public.profiles where id = auth.uid()), false) $$;
```

- All six tables: `enable row level security`.
- `select` to `authenticated` on everything — this is an internal tool; everyone
  sees everything. That transparency is the product, and it is why watchers are
  unnecessary.
- `insert/update/delete` to `authenticated` on `initiatives`, `tasks`,
  `documents`, `task_documents`.
- `profiles`: a member may update their own row. **`is_admin` needs a trigger,
  not a policy** — RLS is row-scoped and cannot protect a single column, so add a
  `BEFORE UPDATE` trigger that raises when `new.is_admin is distinct from
  old.is_admin` and `not is_admin()`. (This is exactly the wall that `priorities`
  avoids by being its own table; `profiles` can't use that trick because the flag
  has to live with the person.)
- `priorities`: `select` for all authenticated, all writes gated on
  `is_admin()`.
- **No `anon` policies at all.** Drop the existing `"anon full access"` grant;
  it is the opposite of what we want now.

Plus `handle_new_user()` on `auth.users` to insert the matching `profiles` row,
and a `touch_updated_at()` trigger on `tasks` and `documents`.

**Bootstrapping the first admin.** `is_admin()` returns false for everyone on a
fresh database, so nobody can promote anybody and the trigger above locks the
door from the inside.

An earlier draft of this document said to break the deadlock with a
`service_role` update, "which bypasses both RLS and the trigger." **That is
wrong and was corrected during implementation.** `service_role` bypasses RLS
only — a `BEFORE UPDATE` trigger fires for every role, superusers included. The
actual procedure is to disable the trigger for the duration of the update, which
requires table ownership:

```sql
alter table public.profiles disable trigger <guard>;
update public.profiles set is_admin = true where email = '...';
alter table public.profiles enable trigger <guard>;
```

This is deliberately awkward. The alternative — a standing `service_role`
exemption inside the trigger — would be a permanent hole in exchange for a
one-time privileged act. The exception the trigger raises carries this procedure
in its `HINT`, so whoever hits the wall is told how to get past it.

**Grants are load-bearing and easy to miss.** This project does not set
`auto_expose_new_tables`, matching the current cloud default, so new tables in
`public` are *not* automatically granted to the API roles. Without an explicit
grant block PostgREST returns "permission denied" no matter how correct the
policies are. The default grant set also includes `TRUNCATE`, which is **not**
subject to row-level security — so the migration revokes from `anon` and
`authenticated` first, then grants back only what is needed.

**A denied UPDATE or DELETE is a silent success, not a 403.** A `USING` clause
filters the rows out before anything is written, so PostgREST answers `200 []`.
Only INSERT returns a clean `403`. **The ranking UI must therefore send
`Prefer: return=representation` and treat an empty array as a failure** — a 2xx
here does not mean the write landed.

### Who can sign up

**Disable public signup. Invite users from the Supabase dashboard.** Zero code,
correct default, and adding a teammate should be a privileged action. If it
becomes annoying, the upgrade path is an `allowed_emails` table checked by a
trigger on `auth.users`.

---

## 5. Local-first development

**No cloud project is created until Phase 7.** Everything is built against a
full Supabase stack running locally in Docker, then pushed up in one command.

### Why not SQLite

SQLite was considered and rejected. It has **no row-level security**, and RLS is
the entire enforcement mechanism for "only the CEO can rank" — building the app
on SQLite would defer the single most important security property to the very end
and ship it untested. It also has no `auth.users` (so magic-link auth could not
be exercised at all), no realtime, and different types: no `uuid`, no
`timestamptz`, no `gen_random_uuid()`. The schema would be written twice and the
move would be a translation, not a migration.

### The local stack

```bash
brew install supabase/tap/supabase
supabase init
supabase start          # requires Docker Desktop running
```

`supabase start` boots Postgres, GoTrue (auth), PostgREST, Realtime, Storage,
Studio, and a **local mail catcher** that intercepts magic-link emails. That last
one matters: the entire login flow is testable locally with no email provider, no
domain setup, and no rate limits. **Resend is therefore not needed until
Phase 7.**

**Status as of 2026-08-03 — the stack is already running in this repo.** CLI
2.111.0, Postgres 17.6, ten healthy containers, `public` schema empty and waiting
for the first migration. Two things were learned bringing it up:

- **`[analytics]` must be `enabled = false` in `supabase/config.toml`.** The
  Logflare and vector containers fail their health check on this machine and the
  CLI rolls the *entire* stack back when they do — the first `supabase start`
  looked like a total failure but was only these two optional services. They power
  nothing but Studio's log explorer. Already set; do not re-enable.
- **The mail catcher is on <http://127.0.0.1:54324>.** Recent CLI versions serve
  Mailpit while still naming the container `supabase_inbucket`, and print both
  `MAILPIT_URL` and `INBUCKET_URL` for the same port. Either name refers to the
  same inbox.

Local endpoints: API `54321`, Postgres `54322`, Studio `54323`, mail `54324`.
Run `supabase status` to reprint the keys.

Point `.env` at the local stack:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<from `supabase status`>
```

**Do this only at the start of Phase 1**, not before. The moment those vars exist,
`remoteEnabled` flips true and the current app starts querying a `workspace` table
that does not exist locally — harmless, but it breaks today's working local-only
build before its replacement is ready.

Local keys are the fixed Supabase demo JWTs, identical on every developer's
machine and not secret. Cloud keys are, and still only live in `.env` and Vercel.

### Migrations are the deliverable

Every schema change is a timestamped SQL file in `supabase/migrations/`, created
with `supabase migration new <name>` and applied with `supabase db reset` (which
rebuilds from scratch and re-runs `supabase/seed.sql`). Never edit the database
by hand — if it is not in a migration file, it does not exist.

`supabase/seed.sql` holds the seven initiatives and a handful of fake tasks, so
`db reset` always produces a working app to look at.

The existing `supabase/schema.sql` (the single `workspace` table with its
`anon full access` policy) is deleted and replaced by this migration chain.

### Going live is two commands

```bash
supabase link --project-ref <ref>
supabase db push
```

The SQL that goes up is the exact SQL that has been running locally for weeks —
real Postgres, real RLS, real auth, already exercised. That is the "one shot
migration": no translation step, no schema written twice, and nothing about the
app changes except which URL the two env vars point at.

---

## 6. Data fetching

Replace the hand-rolled `remote.js` (cache map, listener sets, debounce timers,
echo suppression, tombstones) with **TanStack Query + supabase-js**. A Realtime
subscription on each table calls `queryClient.invalidateQueries`. This is one
dependency that deletes more code than it adds, which is the only justification
a dependency needs here.

The NOT-NULL-sentinel rule from `systemPatterns.md` **no longer applies** — that
was an artifact of `workspace.data jsonb not null`. Real columns are nullable
where nullable is correct (`owner_id`, `due_date`, `archived_at`).

### What RLS forces every mutation to handle

These are consequences of the Phase 0 policies, verified over HTTP. Each one is a
place where the obvious frontend code is wrong.

**A denied write succeeds-looking.** RLS filters rows rather than rejecting the
statement, so a member's blocked UPDATE or DELETE returns `200 []`, not `403`.
This cannot be made loud: admins and members share the `authenticated` database
role and are told apart only by `is_admin()`, so revoking the privilege would
lock out admins too — the policy has to be the gate. **Every mutation must send
`Prefer: return=representation` and treat an empty array as failure.** A 2xx does
not mean it happened.

**Deleting a ranked task is a two-step.** `priorities.task_id` is `ON DELETE
RESTRICT`, so purging a task that holds a rank fails with `409`, SQLSTATE
`23503`, constraint `priorities_task_id_fkey`. Unrank first, then delete. Make
this a confirmation rather than a silent two-request chain — "this is #3 in the
top ten; remove it from the rank and delete?" — because forcing the choice is
exactly what the rail is for.

**Deleting an initiative reports the wrong table.** The same restrict fires two
levels down when an initiative contains a ranked task, but the error names
`tasks` and `priorities`, never `initiatives`. Pre-check for ranked descendants
and name them; a raw error toast here will read as a bug.

**Archiving is not ranking.** A member can archive a ranked task, since that is
an UPDATE, which pulls a #1 out of the Snapshot without unranking it. The
Snapshot query must filter `archived_at is null` on its own. Open question for
Phase 4: whether archiving should auto-unrank. It is the last member-reachable
way to disturb how the rank presents.

---

## 7. Screens

| Route | Screen | Notes |
|---|---|---|
| `/login` | Magic link | Email field, "check your inbox" state |
| `/` | **Snapshot** | The default. The product. |
| `/i/:initiativeId` | Initiative board | That initiative's tasks in 4 fixed columns, drag to change status |
| `/calendar` | Calendar | Month grid, tasks on their due date, owner + freshness on each chip |
| `/docs` | Documents | Flat searchable list + viewer |
| `/archive` | Archive | `archived_at is not null`, restore or purge |
| `/people` | People (admin) | Team list, toggle admin, invite |

Task detail stays a slide-over, reachable from anywhere, reduced to the 8 fields.

Use shadcn primitives throughout (`npx shadcn@latest add ...`; `components.json`
is already configured). Likely additions: `dialog`, `avatar`, `tooltip`,
`command` for doc search, `sonner` for toasts.

---

## 8. Customer journeys

**CEO, Monday 8am.** Opens the app, lands on the Snapshot. Sees the top ten,
each with a face and a date. Two rows are amber, one is `BLOCKED`. Drags #4 above
#2 because a client call changed things. Ninety seconds, zero navigation.

**IC, any morning.** Opens the app. Same screen, defaulted to `Mine`, already in
the CEO's rank order — so "what should I work on" is answered before they ask.
Moves one task to `doing`, bumps a date and confirms it.

**Assigning work.** A lead assigns a task. The owner gets an email with the task,
its rank, its due date, and a link. They did not have to be watching the app.
_(Phase 8.)_

**Finding a document.** Doc chips stack on the Snapshot row — a task with a
wireframe and a spec shows both. Click either, preview inline in the sandboxed
frame. No hunting through a sidebar tree. _(Phase 5.)_

**Planning the month.** Open the calendar. Every task sits once on the day it is
due, colored by initiative, with the owner's face and a freshness dot. Three
things land the same Thursday, which is the problem you needed to see.
_(Phase 6.)_

**Friday re-commit.** Everyone with an open task gets one email: "still Aug 12?"
One click confirms and resets `due_confirmed_at`. This is the loop that keeps
column three honest. _(Phases 6 and 8.)_

---

## 9. Phases

Each phase ends shippable.

**Phase 0 — Local foundation.** ~~Install the Supabase CLI, `supabase init`,
`supabase start`.~~ **Done 2026-08-03** — stack is up, see §5. Remaining: write
the schema, RLS, triggers, and `seed.sql` as migrations. Wire magic-link auth and
a session provider against the local stack, testing login end to end through the
mail catcher on `:54324`. Promote the first admin with a direct SQL update
(see §4). Delete the old `supabase/schema.sql`, which is now inert — `supabase
start` only applies `migrations/` and `seed.sql`, so it is dead weight. _Done
when: `supabase db reset` rebuilds the whole database from migrations, you can
log in through the mail catcher, and a non-admin's attempt to write `priorities`
is rejected by Postgres._

**Phase 1 — Demolition.** Delete everything in §3. The app will be broken
mid-phase; that is fine and expected.

**Phase 2 — Snapshot, read-only.** The table, `EVERYTHING ELSE` grouped by
person, the Mine/Everyone toggle, the freshness dot. Answers questions 1 and 2.

**Phase 3 — Editing.** Task detail slide-over and the kanban on the new model.
Create, assign, set status, set dates.

**Phase 4 — Ranking.** The `priorities` table, admin-only drag, the ten-slot cap
with its "something has to come off" interaction. **Question 3 is now answered
and the product thesis is complete.**

**Phase 5 — Documents.** Port docs to the new tables. `HtmlDocFrame` verbatim.
Multi-document attach, stacked chips on Snapshot rows, search.

**Phase 6 — Dates.** Both halves of question 2: the confirm affordance with its
staleness thresholds and in-app nudge, plus the calendar ported to due-dates-only
with owner avatars and freshness dots on the chips.

**Phase 7 — Go live.** _First time anything touches the cloud._ Create the
Supabase project, `supabase link`, `supabase db push`. Set `VITE_SUPABASE_URL` /
`VITE_SUPABASE_ANON_KEY` in **Vercel** — the step that was never done and the
reason the app was never multiplayer. Configure Resend as custom SMTP; the
built-in Supabase mailer is rate-limited to a couple of messages an hour and will
fail on magic links. Disable public signup, invite the team, promote the real
admin. _Done when: two people log in on two machines and see the same data._

**Phase 8 — Email.** Assignment notifications and the Friday re-commit, via a
Supabase Edge Function on a database webhook. Build it behind a driver interface
so WhatsApp can be added as a second driver without touching call sites.

### On WhatsApp

Deliberately deferred past Phase 8. The Business API needs a Meta Business
account, a dedicated number, a provider, and — the part that surprises people —
**pre-approved message templates**, because you cannot send free-form text to
someone who has not messaged you in the previous 24 hours. That is days of
approvals. Email ships in an afternoon and reuses the Resend setup from Phase 7.
The driver interface is the whole reason WhatsApp stays cheap to add later.

---

## 10. Definition of done

- Two people on two machines see the same data, live. _(Never once true before.)_
- The Snapshot answers all three questions above the fold with no navigation.
- A non-admin cannot change the rank — verified by calling the REST API
  directly with their own token, not just by the button being hidden.
- Exactly ten ranked slots; the eleventh forces a removal.
- Every date shows how recently it was confirmed.
- A task can carry several documents; they stack as chips on its Snapshot row.
- Documents open in one click from a Snapshot row; HTML wireframes render
  faithfully; scripts stay sandboxed in an opaque origin; markdown unchanged.
- The calendar shows each task once, on its due date, with owner and freshness.
- `supabase db reset` rebuilds the entire database from `supabase/migrations/`
  with no manual steps, and `db push` puts the identical schema in the cloud.
- `.env` and Vercel both carry the Supabase vars, and `SyncStatus` reads
  "Synced" in production.
- `memory-bank/` updated: `projectbrief`, `productContext`, `systemPatterns`,
  `activeContext`, `progress`. Retire the JSON-blob and NOT-NULL-sentinel
  patterns; document the ranking model, the freshness rule, and the RLS matrix.
