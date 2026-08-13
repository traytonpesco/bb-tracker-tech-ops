# Plan v2 — The Snapshot

_Written 2026-08-03, revised three times the same day. Supersedes the direction in
`plan_updates_1-4.md` (which is complete and shipped). Audience: whoever executes
the build._

> **If you only need the rules, read `INVARIANTS.md` instead.** It is one page and
> it summarises every constraint this document imposes. This file is the
> *argument*, kept because the reasoning is what stops a future change from
> undoing a decision on purpose-looking grounds. Come here when you need to know
> why, or when you think a rule is wrong.
>
> **Read §8 first.** It holds the five customer journeys and an ASCII wireframe per
> screen, taken from the customer's own walkthrough, and it is the source of truth
> for what gets built. The sections before it are the reasoning that got us there
> and each carries a note where the walkthrough overruled it. §9's phase order is
> superseded by "Next steps" in `activeContext.md`.
>
> **Then read §11.** Three things were added on 2026-08-04, after the MVP screens
> were under way: a **timeline view on `/`**, a **per-person lens** for filtering
> work by who owns it, and **the ability to assign an initiative's lead** — which
> §2 and §8 between them specified an empty state for and never gave a control.
> The first two each reverse something locked earlier — §3's deletion of `startDate`
> and §2's "no toggle" respectively — and §11 argues both reversals and records what
> they cost. `/my-work` is deleted there, not deferred.
>
> **Terminology.** This document is named for "the Snapshot," which was the working
> name for a single screen answering all three questions. That screen no longer
> exists — it split into `/` (**Priorities**, ranked initiatives) and `/i/:id`
> (tasks inside one initiative). Where an older section says "the Snapshot," read
> "`/`" if it is talking about the ranked overview and "`/i/:id`" if it is talking
> about task rows. The filename is kept so links and git history do not break.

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
| Auth | ~~Supabase Auth, **email magic link**. No passwords.~~ **Superseded 2026-08-13: Google OAuth, `@bright.blue` only, enforced by a trigger on `auth.users`.** See `INVARIANTS.md` and §Google in `activeContext.md`. |
| Data | **Real Postgres tables** with RLS. No more JSON blobs. |
| Roles | Two: `member` and `admin`. Admin is a `boolean`, not an enum. |
| Admin's one power | **Ranking initiatives.** That is the only privileged verb. |
| Priority model | An **admin ordering of every initiative**, uncapped, not a label. |
| Notifications | Email, wired last. Real SMTP only at go-live. |
| Development | **Cloud-first.** Migrations in git, `supabase db push` to the linked project. **Do not run `supabase start` or Docker** unless you explicitly need an offline sandbox — see §5. |
| Deletion | Aggressive — see §3. Snapshot, kanban, calendar, documents. |
| Documents per task | **Many.** Stacked chips on the row. |
| Hierarchy | **Three tiers: Initiative → Task → Subtask.** The Board tier is deleted; the subtask tier was added by §8 and is capped in the database by `enforce_task_depth()`. A fourth tier fails to insert. |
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
is High. We replace it with an ordered list the admin drags into shape. There is
exactly one #1.

**Revised 2026-08-03: the admin ranks _initiatives_, not tasks.** §4 and §6 have
since been brought in line. §8 and §9 have not — they are being rewritten around
the user-flow walkthrough and should be read as stale.

**Confirmed 2026-08-03 (second session): the ten-slot task rank is deleted, not
relocated.** It was considered for reuse as the task order inside `/i/:id` and
rejected — an initiative holds about three tasks, and §2 already argues that
dragging three things into order is theater. The built components (`TheTen`,
`EverythingElse`, `PromoteDialog`, `useScope`) are deleted with it. They are
recoverable from `f498055`.

Ranking tasks put the CEO in the to-do list. The thing being traded off is the
bet, not the errand, and a task rank churns every time a task closes. Ranking
initiatives is the same argument one tier up — and it is a truer version of "the
rank is global across initiatives," because now the initiatives are the things
being weighed against each other directly.

What changes:

- **The `priorities` table is deleted.** `initiatives.position` already is an
  ordering of every initiative. With no cap there is no 1-10 check and no
  deferred unique constraint to protect, so a second table holding an order for
  rows that already carry one buys nothing. This also dissolves, rather than
  fixes, the `ON DELETE RESTRICT` two-step in §6 and the cascade-delete hole
  that the third migration was written to close.
- **Admin-only moves from a table to `initiatives`.** §4 argues `priorities`
  earns its own table because RLS gates rows, not columns, so "only an admin may
  rank" is one policy instead of a column guard. That argument now applies to
  `initiatives.position`. Rather than a second guard trigger in the shape of
  `enforce_profiles_is_admin_guard`, make **all writes to `initiatives`
  admin-only** — creating, renaming, recolouring and reordering an initiative
  are all things only an admin should do. One policy, no trigger.
- **No cap, so no enforced scarcity.** This is the real cost. The ten slots made
  the rank mean something by forcing removal; an ordering of all seven
  initiatives excludes nothing, and #7 still reads as "on the list." Today
  scarcity comes from there only being seven. If initiatives ever proliferate
  past a dozen, this needs either a cap or an explicit cut line.
- `set_by` / `set_at` are lost with the table. Nobody has asked who last
  reordered; add `position_set_by` / `position_set_at` to `initiatives` if that
  changes.

### Dates must carry confidence

A due date nobody has touched in a month is not information, but it renders
identically to one confirmed this morning. Every task stores `due_date` **and**
`due_confirmed_at`. The UI shows freshness. Without this, question 2 degrades to
noise in about six weeks. This is the highest-leverage small feature in the plan.

---

## 2. The Snapshot

**Revised 2026-08-03 (second pass).** Earlier drafts of this section put tasks on
the front page — first as a flat top-ten, then nested under their initiative.
Both are superseded. The front page is **initiatives only**; tasks live one click
in. Ignore any ASCII layout elsewhere in this document showing task rows on `/`.

> **The wireframes in §8 are authoritative.** The two sketches below predate the
> customer walkthrough and are missing the DUE and DOCS columns, the subtask tier,
> and the sidebar. They are kept because the *reasoning* in this section — why
> progress is derived, why initiatives have a lead, what the altitude costs — is
> still the argument. Build from §8.

### Two screens, and only two

Leadership cares about three things, and they are all properties of an
initiative: **which ones matter most**, **how far along it is**, and **who is in
charge of it**. Not the task list. The task list is what you open when you want
to know how the sausage is made, and that is a different moment.

So the app is two screens.

**`/` — the overview.** Every initiative, in the admin's order.

```
PRIORITIES

 #   Initiative                Lead        Progress            Open
 1   Exclusive Storefront      ● WL        ██████░░░░  6/10    1 at risk
 2   Retail Media              ● CM        ███░░░░░░░  2/7
 3   Long-Term Listings        ● WL        ████████░░  8/10    2 at risk
 4   Boost My Listing          ● JD        ░░░░░░░░░░  0/4
 5   Media Only                ● CM        ██████████  5/5     done
 6   Local & Small Business    ● —         ░░░░░░░░░░  0/2     no lead
 7   Platform & Infra          ● JD        ████░░░░░░  3/8     1 at risk
```

That is the whole page. Seven rows, four columns, no tasks, no toggle, no
filter bar. It should be readable from across a room.

**Amended 2026-08-04 by §11.1: there is now one toggle.** A `Table | Timeline`
segmented control switches `/` between this table and a Gantt over the same rows
in the same order. The sentence above was written against a *Mine / Everyone*
scope toggle, which would have split the data; this splits only the rendering. It
is still an exception to the line, and §11.1 says so plainly. What survives is the
stricter rule: `/` shows every initiative in rank order and nothing else, and how
it draws them is a view choice.

**`/i/:id` — inside an initiative.** The tasks, which is where _who is working on
what_ and _when is it done_ get answered.

```
◂ Exclusive Storefront                        Lead ● WL      6/10 done

 Task                          Owner    By when                 Docs
 Storefront checkout flow      ● WL     Aug 12  ● confirmed 2d   📄
 Payment provider swap         ● JD     BLOCKED                  📄
 Returns copy review           ● CM     Sep 4   ● confirmed 1d   —
```

### Initiatives have a lead

Reversing what an earlier draft of this section claimed. It argued initiatives
should carry no owner because it would duplicate the task owners underneath —
that was wrong, because the two are different roles. A task owner is the person
doing that piece of work. An initiative lead is the person **accountable for the
initiative**, the one leadership asks when it slips. Those are not the same
person and the lead is not derivable from the tasks.

So: `initiatives.owner_id` references `profiles`, nullable, rendered as `— no
lead` when unset. An initiative with no lead is a real and useful thing to be
able to see, which is why it is nullable rather than required.

### Progress is derived, never typed

`Progress` is **tasks done ÷ tasks total**, counting non-archived tasks, computed
on read. There is no percentage field anywhere and there must never be one.

This is the single most important rule in this section. v1 had `percentDone` as a
number a human typed, and it is exactly the Odoo failure mode: a field nobody
updates, which is worse than no field at all because it is confidently wrong.
Derived progress cannot lie — it moves when work actually moves, and if it looks
stuck that is information rather than neglect. The demolition deleted
`percentDone` and the progress rings that read it; this brings progress back one
tier up and computed, not the field back.

`Open` is the count of tasks that are blocked, past due, or whose date has gone
stale — the same freshness rule the task rows use, rolled up. Quiet when zero.

### What this costs, recorded honestly

The founding premise in §0 was **one snapshot answering all three questions**.
That is no longer literally true: `/` answers _what are the priorities_ and _who
is in charge_, and defers _who is working on what_ and _when_ to one click in.
That is a deliberate trade — leadership asked for the initiative altitude — but
it is a change to the premise, not an implementation detail, and §0 should be
read with this paragraph next to it.

The concrete casualty is the **individual contributor's view**. Under the old
design an IC opened the app and saw their own tasks in priority order. Now they
land on a list of initiatives and have to go hunting through them for their own
work. The `Mine / Everyone` toggle described in earlier drafts no longer has a
sensible home on `/`, because initiatives are not "mine" in any useful sense.

**Superseded twice on 2026-08-03, and again on 2026-08-04.** A `/my-work` route
was settled here, then §8's walkthrough produced five customer journeys and none
of them needed it, and what replaced it was a **landing rule**: if you lead exactly
one initiative you land on it, otherwise you land on `/`. That answers "how does a
working person find their work" for the dev lead directly, and for an engineer via
one click in the sidebar tree.

**Current, as of §11.2: the IC's view is fully restored, and generalised.**
`/who/:personId` gives any member one person's work across every initiative, and
`/who/me` is the IC view this section said was the concrete casualty. The landing
rule stays as it is. The casualty recorded above is therefore paid back — not by
reinstating a *Mine / Everyone* toggle on `/`, which still has no sensible home
there, but by making the person the thing you can navigate to.

So the MVP is **two screens plus a slide-over**: `/` for the altitude, `/i/:id` for
the detail, and the task slide-over for the conversation. The §0 premise — one
screen, three questions — is formally retired. What survives is the stricter
version: **each screen answers its questions completely and holds nothing else.**

### Row anatomy

Overview rows — six columns, and §8 Journey 1 draws them:

- **RK** — position in the admin's ordering. Admin sees a drag handle, members see
  a number. No cap; every initiative is on the list.
- **INITIATIVE** — name, preceded by its colour bar, and the only brand-blue link
  in the row. Click opens `/i/:id`.
- **LEAD** — avatar + short name from `profiles` via `initiatives.owner_id`.
  `— no lead` when unset.
- **TASKS** — derived bar plus `done/total`, counting **top-level tasks only**.
  Never a typed number.
- **DUE** — `initiatives.due_date` plus a freshness dot on `due_confirmed_at`,
  same thresholds as tasks. Em dash when unset.
- **DOCS** — chips for the initiative's documents, up to three then `+N`. Quiet
  when there are none.
- **RISK** — roll-up count of at-risk tasks. Blank when there are none.

A top-level task is at risk when it is blocked, past due, stale-dated, **or has a
subtask that is**. Rolling a subtask's problem up to its parent is the point: Bob
should see `!1` on the initiative row without expanding anything, and then find the
bug two clicks later.

Task rows, inside an initiative:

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

### Ordering tasks within an initiative

By `due_date` ascending, undated last — **for now**. A second, inner rank is
agreed in principle and explicitly deferred:

- **Who holds it: the task owner or an admin.** Decided. Not the CEO alone —
  that would put leadership back in the to-do list, maintaining twenty-odd
  positions and re-ranking every time something closes. It costs the §1 rule
  that ranking is the admin's *one* privileged verb, so `tasks` will need its
  own reorder policy alongside the admin-only one on `initiatives`.
- **When: later.** Twenty-two tasks across seven initiatives is about three
  each, and dragging three things into order is theater. Revisit when a single
  initiative passes roughly eight or ten open tasks.

**Overridden 2026-08-03 by §8: there is a third tier.** This paragraph used to
read "not up for debate: arbitrary depth — Initiative → task → subtask is how Odoo
became Odoo." The customer asked for subtasks by name and supplied the flow that
needs them (§8 Journey 2: the holdup is a bug *inside* the sign-in task, and
without a third tier that bug is either invisible or it is a peer of the feature
it belongs to).

What survives is the reason the rule existed, which is why the override is bounded
rather than a surrender:

- **Exactly three tiers of object.** Initiative → task → subtask. A fourth fails
  to insert — `enforce_task_depth()` in §4 makes it a database error rather than a
  convention someone can forget.
- **The third tier gets no route.** Subtasks expand inline under their parent and
  edit in the parent's slide-over. Nobody navigates into one.
- **Still at most two tiers of ranking, and currently one.** The admin orders
  initiatives. Tasks and subtasks order by due date. Nothing below the initiative
  is hand-ranked.
- **Progress ignores subtasks.** The initiative bar counts top-level tasks only, so
  a task with nine subtasks cannot drown out eight sibling tasks.

Arbitrary depth is still refused. Three fixed tiers with a hard stop is a different
thing from a tree that grows.

---

## 3. The kill list

### Task fields removed

| Field | Why |
|---|---|
| `stage` | Second lifecycle concept overlapping `status`. One is enough. |
| `view` (Admin/Customer-facing) | Serves none of the three questions. |
| `percentDone` | Self-reported percentages are always 90%. |
| `dependencies` | Free text, so it is a note, not a dependency. Still refused — §11.1 wants Gantt arrows and does not get them, because real ones need a `task_dependencies` table, not a text column. |
| `team` | Derivable from the person. Still true after §11.2: the person lens is per person, so no team field comes back. |
| `startDate` | Nobody maintains it, and one date per task is what makes both the Snapshot and the calendar legible. **Partly reversed 2026-08-04 — see §11.1: `initiatives` gets a `start_date`, tasks still do not.** The reason above is about maintenance load, and that load does not reach seven admin-owned initiatives the way it reaches twenty-two tasks. |
| `linkedPRD` | Legacy URL field, superseded by proper document links. |
| `linkedDocId` | Held exactly one document. Replaced by `task_documents`, which allows many. |
| `tags` | Freeform task labels (`q3`, `backend`). A filing system, and the filter bar that consumed them is being deleted. |
| `project` | The board reference. The tier is gone; tasks point at an initiative. |

**`tags` means task labels, not people.** Assigning a person to a task
(`owner_id`) is the core of question 1 and is untouched.

Task goes from 17 fields to 9: `title`, `notes`, `owner_id`, `status`,
`due_date`, `due_confirmed_at`, `initiative_id`, `parent_task_id`, `archived_at`.

`parent_task_id` is the subtask tier added by §8 and is the only field that came
back after the kill list was written. `notes` survives as the task's description —
the attributed note *thread* is `task_notes`, a separate table, and the two are not
interchangeable.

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

**Six tables**, reconciled 2026-08-03 with the initiatives-first revision and then
with §8's walkthrough. Every soft delete is `archived_at timestamptz`.

The three migrations already applied still contain `public.priorities`, an
`initiatives` table with no `owner_id` and no dates, a `tasks` table with no
parent, and no note thread. The SQL below is the **target state**; two further
migrations get us there (see the end of this section). Migrations are append-only
— do not edit the first three.

```sql
-- 1. People. Mirrors auth.users; created by trigger on signup.
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null unique,
  name       text not null default '',
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Initiatives. `position` IS the admin's ranking — there is no second table.
--    `owner_id` is the lead: accountable for the initiative, not doing the work.
--    Nullable on purpose, because "this bet has nobody in charge of it" is a
--    thing leadership needs to be able to see on the overview.
create table public.initiatives (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  color            text not null default '#4b5563',
  position         int  not null default 0,
  owner_id         uuid references public.profiles(id) on delete set null,
  -- The commitment date shown on the overview row. Typed, not derived — an
  -- initiative deadline is a promise leadership makes, not a roll-up of tasks.
  -- Paired with a confirmation timestamp so a date nobody has revisited reads
  -- as stale instead of reading as fact. Same rule as tasks; see §1.
  due_date         date,
  due_confirmed_at timestamptz,
  archived_at      timestamptz
);

-- 3. Tasks, and subtasks. Point straight at an initiative; there is no middle
--    tier. A subtask is a task with a parent — same table, same fields, same
--    editor. Depth stops at two levels of task and it stops in the database:
--    see `enforce_task_depth()` below.
create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  initiative_id    uuid not null references public.initiatives(id) on delete cascade,
  parent_task_id   uuid references public.tasks(id) on delete cascade,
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

-- The depth stop. A CHECK constraint cannot do this — it cannot see other rows —
-- so it is a trigger. Two rules, and together they make a third tier of task
-- impossible to insert rather than merely discouraged:
--   a) a subtask may not itself have children
--   b) a subtask's parent may not itself have a parent
-- Also forces a subtask into its parent's initiative, so a subtask can never be
-- filed under a different initiative than the task it belongs to.
create function public.enforce_task_depth() returns trigger
  language plpgsql as $$
declare parent_parent uuid; parent_initiative uuid;
begin
  if new.parent_task_id is null then
    return new;
  end if;
  if new.parent_task_id = new.id then
    raise exception 'A task cannot be its own parent';
  end if;
  select parent_task_id, initiative_id into parent_parent, parent_initiative
    from public.tasks where id = new.parent_task_id;
  if parent_parent is not null then
    raise exception 'Tasks nest one level deep. Attach this to % instead.', parent_parent
      using hint = 'Initiative -> task -> subtask is the whole hierarchy.';
  end if;
  if exists (select 1 from public.tasks where parent_task_id = new.id) then
    raise exception 'This task has subtasks, so it cannot become one itself';
  end if;
  new.initiative_id := parent_initiative;
  return new;
end $$;

-- (The `priorities` table that stood here is deleted. `initiatives.position`
--  already orders every initiative, so a second table holding an order for rows
--  that carry one buys nothing. See §1.)

-- 4. Documents.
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

-- 5. Task <-> document links (references, never copies).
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

-- 6. Note threads on tasks. `tasks.notes` stays as the task's description — one
--    field, overwritable, nobody's opinion. This is the conversation, and it is
--    attributed: every note carries who wrote it and when. That attribution is
--    the whole point (§8, Journey 4) and is why this is a table and not more text.
--    Append-only in the UI; a note is editable and deletable only by its author.
create table public.task_notes (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.task_notes (task_id, created_at);
```

### How admin-only ranking is enforced without a `priorities` table

The old argument for a separate table was that RLS gates rows, not columns, so
"only an admin may rank" is one policy instead of a column guard. That still
holds — it just resolves differently now that the ranked thing is an initiative.

**Every write to `initiatives` is admin-only.** Creating, renaming, recolouring,
reordering and assigning a lead are all things only an admin should do, so there
is nothing on the table a member is allowed to touch and no need to single out
`position`. One policy, no trigger, no second table.

Note what this does *not* cover: `initiatives.position` has no unique constraint,
so two initiatives can share a position. That is deliberate. There is no cap and
therefore no scarcity to protect, ties break by name, and a reorder that writes a
clean 1..n sequence in one request never produces one anyway. Adding a deferred
unique constraint would buy correctness nobody can perceive at the cost of the
swap dance §2 had to describe for the ten slots.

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
- `insert/update/delete` to `authenticated` on `tasks`, `documents`,
  `task_documents`. Members do the work, so members edit the work.
  - **This includes reassigning `tasks.owner_id` to somebody else** — confirmed
    2026-08-04 as intended, not an oversight. One member can therefore move work
    onto a teammate's `/who/:personId` lens without being an admin. That is the
    handoff the tool is for: the alternative makes every "you take this" wait on
    the one person with the admin flag, which is the coordination tax §1 set out
    to remove. The lens is a window on the truth, not an ownership claim, and
    every reassignment is visible to everyone the moment it happens (§6's
    everyone-sees-everything read policy is what makes this safe rather than
    merely convenient). Admin-only reassignment was considered and rejected.
- **`task_notes`: anyone authenticated may read and insert; `update` and `delete`
  only `using (author_id = auth.uid())`.** Attribution is worthless if someone can
  rewrite your note under your name, so this is the one place where a member's
  own row is the boundary. `author_id` also needs a guard on INSERT —
  `with check (author_id = auth.uid())` — or a member can post as somebody else.
- **`initiatives`: `select` for all authenticated, every write gated on
  `is_admin()`.** This is the one privileged verb from §1, and it covers the
  ranking without a column guard.
- `profiles`: a member may update their own row. **`is_admin` needs a trigger,
  not a policy** — RLS is row-scoped and cannot protect a single column, so add a
  `BEFORE UPDATE` trigger that raises when `new.is_admin is distinct from
  old.is_admin` and `not is_admin()`. `initiatives` sidesteps this problem by
  having no member-writable columns at all; `profiles` cannot, because the flag
  has to live on the person's own row.
- **No `anon` policies at all.** Drop the existing `"anon full access"` grant;
  it is the opposite of what we want now.

Plus `handle_new_user()` on `auth.users` to insert the matching `profiles` row,
and a `touch_updated_at()` trigger on `tasks` and `documents`.

**Verified against a real member token, not against a hidden button.**
`scripts/verify-rls.mjs` mints genuine sessions for an admin and a member through
the admin API's magic-link generator, then attacks every write above. 21/21 as of
2026-08-04, including the escalation path — a member cannot set their own
`is_admin`, and the post-condition is asserted rather than inferred from the
rejected call, because a partially-applied write would leave a member permanently
admin. It also pins the fact that **refusals come in two shapes**: `UPDATE` and
`DELETE` return `200` with zero rows, `INSERT` returns a real `42501`.
`requireRows` handles both, and the harness exists so a future policy change
cannot silently swap one for the other. Run it with `SUPABASE_URL`,
`SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the environment; it creates
no accounts and sets no passwords, because `enable_signup = false` is part of the
threat model and a test that weakens it is not a test of the shipped system.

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

### The fourth migration

Getting from what is applied to what is above. Read
`20260803212830_security_fixes.sql` first — it is the security pass, and parts of
it are written *about* `priorities`, so check nothing unrelated is lost when the
references go.

1. `drop table public.priorities;` — this also retires the `ON DELETE RESTRICT`
   on `priorities.task_id` and the cascade-delete hole the third migration was
   written to close. Both were properties of a table that stops existing, so §6's
   two-step delete and its wrong-table error message dissolve rather than get
   fixed.
2. `alter table public.initiatives add column owner_id uuid references
   public.profiles(id) on delete set null;` plus an index on it.
3. Replace the `authenticated` write policies on `initiatives` with `is_admin()`
   ones.
4. Seed updates: drop the `priorities` insert, set a lead on most initiatives,
   leave at least one without a lead. On cloud-first, put these `UPDATE`/`INSERT`
   statements **in the migration file** — `db push` does not re-run `seed.sql`.

### The fifth migration — what §8's walkthrough adds

Kept separate from the fourth because they answer to different things: the fourth
finishes the initiatives-first revision, this one implements the customer
journeys. Neither is applied yet, so they land together.

1. `alter table public.tasks add column parent_task_id uuid references
   public.tasks(id) on delete cascade;` plus an index on it. Cascade is correct
   here — deleting a task should take its subtasks, and there is nothing else
   sensible to do with an orphaned subtask.
2. `create function public.enforce_task_depth()` as above, and a
   `before insert or update on public.tasks for each row` trigger that calls it.
3. `alter table public.initiatives add column due_date date, add column
   due_confirmed_at timestamptz;`
4. `create table public.task_notes` as above, with RLS, the grants, and a
   `touch_updated_at()` trigger.
5. Grants: **new tables are not auto-exposed** (see above), so `task_notes` needs
   its own explicit revoke-then-grant block or PostgREST returns permission
   denied no matter how right the policies are.
6. Seed: give a few tasks subtasks, put a couple of notes from different authors
   on the blocked one so attribution renders, set `due_date` on most initiatives
   and leave one null. The seed should reproduce §8's wireframes closely enough
   that `db push` applies cleanly and the dev server reads the new shape. Put seed
   data that must exist on cloud inside the migration files themselves — `db push`
   does not re-run `seed.sql`.

### The sixth migration — `initiatives.start_date`

Added 2026-08-04 by §11.1, and it is one column: `alter table public.initiatives
add column start_date date;`. No trigger, no policy work — every write to
`initiatives` is already admin-only, so the new column inherits exactly the gate
it should have.

Nullable on purpose, and the timeline derives a span when it is null (earliest task
due date → `initiative.due_date`), so nothing is gated on somebody filling it in.
**Do not add the matching column to `tasks`.** §3 deleted `startDate` because it
rots, and the reason it rots is per-row maintenance load; seven admin-owned
initiatives do not carry that load and twenty-two tasks do. §11.1 argues this at
length.

### Applying both (cloud-first)

Write the fourth and fifth migration files, review each diff, then:

```bash
supabase db push
```

No local `db reset`, no Docker. The linked cloud project (`bb-tracker`) is the
database the dev server uses — anything you push is what you are building against.
Check the diff `db push` prints before accepting it every time.

One ordering trap: the depth trigger fires `before insert or update` on `tasks`
and rewrites `initiative_id` from the parent. If the seed inserts subtasks with an
explicit `initiative_id`, the trigger overwrites it — silently and correctly, but
it will look like the seed was ignored. Seed parents first, then children.

### Who can sign up

**Disable public signup. Invite users from the Supabase dashboard.** Zero code,
correct default, and adding a teammate should be a privileged action. If it
becomes annoying, the upgrade path is an `allowed_emails` table checked by a
trigger on `auth.users`.

---

## 5. Cloud-first development

**Revised 2026-08-04: develop against the cloud project directly.** The original
plan required a full local Supabase stack in Docker (`supabase start`, ten
containers) and forbade touching cloud until Phase 7. Phase 7 ran early — the
cloud project exists, `.env` already points at it, and local/remote migration
history is reconciled. **Do not start local Supabase or deploy Docker containers
for day-to-day work.** They are not needed and they waste machine resources.

What you need instead:

- The **Supabase CLI** installed (`brew install supabase/tap/supabase`) — for
  `migration new`, `db push`, and `link`. Not for `supabase start`.
- The project **linked** to cloud: `supabase link --project-ref agrllejcrhkppakblsww`
  (already done).
- **`.env` pointing at cloud** — `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
  for the `bb-tracker` project. Local URLs stay commented out in `.env`; do not
  uncomment them unless you are deliberately spinning up a sandbox.

Every dev session: `npm run dev`. Schema changes: write a migration, review the
`db push` diff, push. No Docker, no `supabase start`, no Mailpit.

### Why not SQLite

SQLite was considered and rejected. It has **no row-level security**, and RLS is
the entire enforcement mechanism for "only the CEO can rank" — building the app
on SQLite would defer the single most important security property to the very end
and ship it untested. It also has no `auth.users` (so magic-link auth could not
be exercised at all), no realtime, and different types: no `uuid`, no
`timestamptz`, no `gen_random_uuid()`. The schema would be written twice and the
move would be a translation, not a migration.

### Migrations are the deliverable

Every schema change is a timestamped SQL file in `supabase/migrations/`, created
with `supabase migration new <name>`. Never edit the database by hand in the
Supabase dashboard — if it is not in a migration file, it does not exist.

**Applying to cloud:**

```bash
supabase migration new my_change    # creates the file
# edit supabase/migrations/<timestamp>_my_change.sql
supabase db push                    # applies to the linked cloud project
```

Always read the diff `db push` prints before accepting it. **`db push` applies
migrations only** — it does not re-run `supabase/seed.sql`. Seed data for a fresh
database lives in `seed.sql` for documentation and for the rare case someone
*does* run `db reset` locally; on cloud-first day-to-day, put any seed changes
that must land with a migration **inside the migration file** (or run them once
via the Supabase SQL editor when bootstrapping).

`supabase/seed.sql` still holds the seven initiatives and sample tasks so the
schema + data story is complete in git. It is not part of the normal cloud
workflow.

The old `supabase/schema.sql` (single `workspace` table) is deleted and replaced
by the migration chain.

### Auth and email on cloud

Magic-link auth runs against the cloud GoTrue instance. The built-in Supabase
mailer is rate-limited (~2/hour) and only delivers to org members — **Resend is
still required before real teammates can log in.** Public signup stays disabled;
invite from the dashboard.

Before Vercel deploy: set `site_url` and `additional_redirect_urls` in
`config.toml`, then `supabase config push` (read the diff — it sends the whole
file). Set `VITE_SUPABASE_*` in Vercel env vars.

### Optional: local sandbox (explicit opt-in only)

Run local Supabase **only** when you need to blow away bad seed or test migrations
without touching shared cloud data — e.g. iterating on migrations 4 and 5 before
pushing. That means Docker Desktop, `supabase start`, and temporarily pointing
`.env` at `http://127.0.0.1:54321`. When done, `supabase stop`, point `.env` back
at cloud, and `db push` the final migration.

If you are the only developer and the cloud project has no real user data yet,
**skip the sandbox** and push directly. That is the default.

Historical note: a local stack was brought up once during Phase 0 (CLI 2.111.0,
Postgres 17). It is not required to stay running. If you ever do start it:
`[analytics] enabled = false` in `config.toml` (Logflare/vector health checks can
roll the whole stack back), mail catcher at `:54324`.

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

This applies to the whole initiative overview, not just the drag handle: a member
who somehow reaches a rename or a lead reassignment gets the same silent `200 []`,
because §4 gates *every* write to `initiatives` rather than only `position`.

**A member cannot create an initiative.** Only INSERT returns a clean `403`, so
this is the one place RLS is loud. The UI should not show the affordance to a
member at all, and the error path exists for the API, not for the button.

**Deleting an initiative cascades to its tasks and documents.** `tasks` and
`documents` are both `on delete cascade` from `initiatives`, and no `RESTRICT`
survives the fourth migration, so a delete is silent and total. Two consequences:
the confirmation has to state the task and document counts it is about to take
with it, and archive-then-delete is the path anyone should actually use. The
earlier two-step unrank dance described here is gone with the `priorities` table.

**Archiving is what members reach for.** A member can archive any task, which
removes it from the overview's progress denominator — derived progress counts
non-archived tasks only. So archiving a task silently moves an initiative's
progress bar. That is correct behaviour and worth knowing when a bar jumps.

---

## 7. Screens

**MVP is the top five rows.** Everything below the rule is real but deferred —
§8's journeys are served by four routes plus the slide-over, and §11.2 adds the
fifth.

| Route | Screen | MVP | Notes |
|---|---|---|---|
| `/login` | Magic link | yes | Email field, "check your inbox" state |
| `/` | **Priorities** | yes | Ranked initiatives. Rank, lead, tasks, due, docs, risk. §8 Journey 1. Plus the `Table \| Timeline` toggle — §11.1. |
| `/i/:initiativeId` | **Inside an initiative** | yes | Task **table** with inline subtasks. §8 Journey 2. Accepts a transient `?owner=<id>` scope — §11.2. |
| `/who/:personId` | **One person's work** | yes | Everything they own across every initiative, subtasks included, grouped by initiative. `/who/me` aliases the signed-in user. §11.2. |
| `/docs` | Documents | yes | Flat searchable list + viewer |
| — | — | — | — |
| `/calendar` | Calendar | no | Month grid, tasks on their due date, owner + freshness on each chip |
| `/archive` | Archive | no | `archived_at is not null`, restore or purge |
| `/people` | People (admin) | no | Team list, toggle admin, invite. Distinct from `/who/:personId`, which is any member's read of one person's work. |

**`/my-work` is deleted from this table, not deferred.** It used to sit below the
rule as "my open tasks across every initiative." `/who/me` is that screen and also
answers "what is my teammate on," so shipping both would be shipping the same
query twice. See §11.2.

Task detail is a slide-over over any route, holding the 8 fields plus subtasks,
documents and the note thread. §8 Journey 4 is the wireframe. **A subtask opens
the same slide-over** — it has no route and no separate editor.

**The landing route depends on what you lead.** Lead exactly one initiative and
you land on `/i/:thatId`; otherwise you land on `/`. Derived from
`initiatives.owner_id`, so it needs no schema and no preference. §8 Journey 3.

**Routing is mandatory and does not exist yet.** Navigation is currently a
`useState` in `App.jsx`, so nothing is linkable. "Click an initiative to open it"
cannot be built until this is solved, which makes the router part of the
demolition rather than something that follows it. No router dependency is
installed.

**Resolved by §8: `/i/:id` is a table, not a kanban.** §2's drawing was right and
this table's "4 fixed columns, drag to change status" was wrong. The reasoning is
in §8 Journey 2 — Bob arrives at that screen asking what the holdup is, and a
kanban cannot show subtasks without becoming unreadable. Status changes from the
row and from the slide-over. A board view can return later as a toggle on this
route; it is not the default and it is not MVP.

### The shell

Two things the route table does not capture, both from §8 Wireframe 0.

**The sidebar is a tree, and it collapses to a tab.** 248px expanded, 36px
collapsed, `transition-[width] duration-300 ease-out`, with the content area's
left padding transitioning in step — this is exactly cloud's `SideNav` behaviour
and the mechanism ports directly. Collapsed state persists in `localStorage`.
What differs from cloud is the content: three tiers of hierarchy plus a
`Documents (n)` node per initiative, not a flat nav list. The tree is what makes
the drill-down navigable rather than a maze, so it is MVP, not polish.

**Transitions between `/` and `/i/:id` should feel continuous.** The walkthrough
asked for a "smooth little transition." Cloud has no animation library — it uses
hand-written keyframes in `index.css` prefixed `connect-*`, with
`cubic-bezier(0.22, 1, 0.36, 1)` easing at 220–600ms, and disables all of them
under `prefers-reduced-motion`. Copy that approach rather than adding
framer-motion; the pattern is already proven in the design system we are matching.

Use shadcn primitives throughout. The `components/ui` set in this repo already
matches cloud's — `table.tsx` is byte-identical — so the ranked table needs no new
primitive. Likely additions: `tooltip`, `command` for doc search, `sonner` for
toasts, `checkbox` for the subtask list. Add them with `npx shadcn@latest add ...`;
`components.json` is already configured.

---

## 8. Customer journeys

_Rewritten 2026-08-03 from the user's walkthrough. **This section is now the
source of truth for what gets built.** Where §2 or §7 disagrees with a wireframe
here, the wireframe wins and the earlier section is wrong._

The wireframes are deliberately ASCII. They are a reference for whoever builds
the screen, not an asset to convert — nobody exports these to HTML. Build the real
thing with the bright.blue component set (§7) using these for structure, column
order, and information density.

### The cast

**Bob** runs a large project at a startup: automating the company's revenue
streams. He has a sales team and a dev team working under it. He is the admin. He
needs three things and nothing else — who is doing what, what the priorities are,
and when it will be done.

**The dev lead** reports to the head of engineering and oversees several
engineers. He owns one initiative, third in Bob's ranking. He lives inside that
initiative rather than above it.

**An engineer** works on tasks and subtasks inside one initiative, usually
alongside one teammate on the same piece of work.

### Notation used in every wireframe below

```
  |            initiative colour bar (left edge of the name)
  (WL) Will    avatar + short name, from profiles
  [######----] derived progress bar — done / total, NEVER a typed number
  6/10         the same figure in text, because a bar alone is unreadable
  o            date freshness dot: green <7d, amber 8-21d, red >21d/never/overdue
  v            confirmed / complete
  D            document chip. Up to three inline, then +N
  !2           2 items at risk (blocked, overdue, or stale-dated)
  -            deliberately empty — em dash, so the column stays quiet
  > / v        collapsed / expanded disclosure
```

---

### Wireframe 0 — the shell

The sidebar is a persistent tree of the whole hierarchy, and it collapses to a
tab on the left edge. It exists so the structure is reachable without navigating,
which is what keeps the drill-down from feeling like a maze.

```
  EXPANDED (248px, default)                     COLLAPSED (36px tab)
  +--------------------------------+            +---+
  |  bright.blue            [ < ]  |            | > |  <- click to reopen
  |  ----------------------------  |            |   |
  |  Priorities                    |            | P |  icon rail, no labels
  |  Calendar                      |            | C |
  |  Documents                     |            | D |
  |  ----------------------------  |            |   |
  |  INITIATIVES                   |            | | |  colour bars only
  |  v | Automated Sales Platform  |            | | |
  |      > Customer onboarding     |            | | |
  |      v Sign-in                 |            |   |
  |          Fix OAuth redirect    |            +---+
  |          Add password reset    |
  |          Session expiry copy   |
  |      > Payment provider swap   |
  |      D Documents (2)           |
  |  > | Revenue Ops Rollout       |
  |  > | Onboarding Automation     |
  |  ----------------------------  |
  |  Archive                       |
  |  (WL) Will Leifker      [ o ]  |   <- light/dark toggle
  +--------------------------------+
```

Three tiers are visible in the tree — initiative, task, subtask — plus a
`Documents` node per initiative. The collapsed state is a 36px rail, not zero
width, so the colour bars still show which initiatives exist and one click
restores the tree. Width transition is 300ms; the content area's left padding
transitions with it.

---

### Journey 1 — Bob's daily read

Bob opens the app. He does not navigate. He gets the ranked list of initiatives
with everything he needs to decide whether to dig in anywhere.

**Route: `/`**

```
  Priorities                                          Mon Aug 3   [ + Initiative ]
  -------------------------------------------------------------------------------------
   RK  INITIATIVE                  LEAD         TASKS              DUE       DOCS  RISK
  -------------------------------------------------------------------------------------
   1   | Automated Sales Platform  (WL) Will    [######----] 6/10  Aug 12 o  DD    !1
   2   | Revenue Ops Rollout       (CM) Chas    [###-------] 2/7   Aug 29 o  D     -
   3   | Onboarding Automation     (JD) Jess    [########--] 8/10  Aug 8  o  DDD   !2
   4   | Billing & Invoicing       -  no lead   [----------] 0/4   -         -     -
   5   | Partner API               (JD) Jess    [##########] 5/5   Jul 30 v  D     done
  -------------------------------------------------------------------------------------
```

Seven-ish rows, six columns, no filter bar, no toggle, no tasks. Readable across
a room. (**Amended by §11.1:** one toggle now sits top right, `Table | Timeline`.
Still no filter bar and still no tasks on this screen.) The column mapping to
Bob's three questions is exact: **RISK plus DUE**
answer _when will it be done_, **LEAD** answers _who is accountable_, **RK**
answers _what are the priorities_, and **DOCS** is the fourth thing he asked for
sitting right on the row.

Visually this is the ranked-table pattern from the reference screenshot Bob
supplied: a muted rank number, the name as the only brand-blue link in the row,
dense uppercase headers with wide letter-spacing, right-aligned tabular numerics,
and a single colour-carrying column on the right. Row dividers only — **no zebra
striping**, which the reference has and the bright.blue system does not.

Admin sees a drag handle in the RK column. A member sees the number.

Clicking an initiative name transitions into Journey 2.

### Journey 2 — Bob diagnosing a holdup

This is the flow Bob described concretely, and it is the one that justifies the
whole drill-down. He wants to know why customer onboarding is stuck.

He clicks **Automated Sales Platform**, scans for the onboarding work, expands
**Sign-in**, and finds a bug assigned to Charles due today. It is `BLOCKED`, so
the date is replaced by the block and the notes tell him what is actually wrong.
Three clicks from opening the app to knowing who to ask and what to ask about.

**Route: `/i/:initiativeId`**

```
  < Priorities
  -------------------------------------------------------------------------------------
  | Automated Sales Platform                                             [ + Task ]
    Lead (WL) Will   6 of 10 done   due Aug 12 o   DD 2 docs   !1 at risk
  -------------------------------------------------------------------------------------
   TASK                              OWNER        SUB    DUE        DOCS  STATUS
  -------------------------------------------------------------------------------------
   > Customer onboarding flow        (JD) Jess    3/5    Aug 12 o   D     DOING
   v Sign-in                         (CM) Chas    1/3    BLOCKED    DD    BLOCKED
       - Fix OAuth redirect bug      (CM) Chas           Aug 3  o         BLOCKED
       - Add password reset          (JD) Jess           Aug 7  o         TODO
       v Session expiry copy         (WL) Will           Aug 9  o         DONE
   > Payment provider swap           (WL) Will    0/2    Aug 20 o   -     TODO
   > Returns copy review             (CM) Chas    -      Sep 4  o   -     TODO
  -------------------------------------------------------------------------------------
```

**Settling the §7 conflict: this is a table, not a kanban.** Bob's flow is
diagnostic — he arrives asking "what is the holdup," and a table sorted by date
with a status column answers that in one scan. A kanban answers "let me move work
along," which is the dev lead's verb, not Bob's, and it cannot show subtasks
without becoming unreadable. Status changes from the row's status cell and from
the slide-over. If drag-between-columns is wanted later it is a view toggle on
this route, not the default.

**Subtasks expand inline. There is no third page.** The `SUB` column shows
`done/total` and the disclosure arrow expands the children in place, indented
under the parent. This is how the "fractal" feel gets delivered without a third
route, and it is the compromise that keeps the depth rule in §2 meaningful — see
"Decisions this forces" below.

### Journey 3 — the dev lead's day

He does not want the altitude. He owns initiative #3 and that is where his day
happens, so **the app opens him directly into it.**

The rule: **on login, if you lead exactly one initiative, you land on
`/i/:thatId`. Otherwise you land on `/`.** Bob leads none directly and is admin,
so he gets the overview. The dev lead gets his initiative. An engineer who leads
nothing gets the overview and clicks in, which is acceptable because the sidebar
tree makes it one click.

No new screen — this is Journey 2's route entered by default rather than by
clicking. He reads owners and dates, expands the task he cares about, and moves
something to `doing`.

### Journey 4 — two people collaborating on one task

The dev lead and a teammate are both on one piece of work. They need to attach
documents to it, leave notes, and see who said what. This is the slide-over, and
it is the only screen that holds a conversation.

**Task detail slide-over — opens over any route, ~480px**

```
  +----------------------------------------------------+
  |  Sign-in                                      [x]  |
  |  | Automated Sales Platform                        |
  |  ------------------------------------------------  |
  |  Owner    (CM) Charles McCarty              v      |
  |  Status   BLOCKED                           v      |
  |  Due      Aug 3   confirmed today   [ Confirm ]    |
  |  ------------------------------------------------  |
  |  SUBTASKS                                  1 of 3  |
  |   [x] Session expiry copy      (WL)  Aug 9         |
  |   [ ] Fix OAuth redirect bug   (CM)  Aug 3  o      |
  |   [ ] Add password reset       (JD)  Aug 7  o      |
  |   + Add subtask                                    |
  |  ------------------------------------------------  |
  |  DOCUMENTS                                         |
  |   D Onboarding wireframe.html               ...    |
  |   D Auth spec.md                            ...    |
  |   + Attach                                         |
  |  ------------------------------------------------  |
  |  NOTES                                             |
  |   (CM) Charles  2h ago                             |
  |   Redirect fails on Safari only. Looks like the    |
  |   cookie SameSite setting.                         |
  |                                                    |
  |   (JD) Jess  yesterday                             |
  |   Hit this too, repro on 17.4.                     |
  |                                                    |
  |   [ Write a note...                    ]  [ Post ] |
  +----------------------------------------------------+
```

**Notes are attributed and append-only in the UI.** Every note carries its author
and timestamp. This is a real addition — today a task has one `notes` text field
that anyone can silently overwrite, which cannot answer "who added what." The
description field stays; the thread is new. This is also the answer to Bob's "now
he has reason to know what's wrong": the block reason lives in the notes, not in a
status enum.

Attaching a document from here reuses the existing picker. Documents belong to the
initiative and are *referenced* by tasks, so attaching never copies and the same
document can hang off several tasks. Rendering does not change: HTML in the
opaque-origin sandboxed frame, markdown sanitized inline, both downloadable.

**Sharing is in-app only.** No public links, no external sharing — confirm this
reading, it came from an ambiguous line in the walkthrough.

### Journey 5 — documents, from either direction

Two entry points, both one click, which is why documents never need a hunt:

- **From a row.** Doc chips sit on the initiative row on `/` and on the task row
  inside an initiative. Clicking a chip previews inline.
- **From the tree.** Each initiative has a `Documents (n)` node in the sidebar,
  expanded in place.

`/docs` remains as the flat searchable list for when you know the document's name
and not its home.

---

### What these flows require that the plan did not have

Five additions. Each is a direct consequence of the walkthrough, not a
nice-to-have.

| # | Addition | Because |
|---|---|---|
| 1 | **Subtasks** — a third tier under task | Bob's "fractal model"; the diagnosis flow bottoms out at a bug inside a task |
| 2 | **`initiatives.due_date`** + `due_confirmed_at` | The overview row shows when the initiative is due; §4 had no date on initiatives at all |
| 3 | **Attributed note threads** on tasks | "Add notes, see who added what notes" — one overwritable text field cannot do this |
| 4 | **Doc chips on the initiative row** | Bob wants documents visible at the overview altitude, not just on tasks |
| 5 | **Collapsible sidebar tree** | Explicitly asked for: collapses to a tab, still shows task and document structure |

The DDL for 1, 2 and 3 is in §4 under "The fifth migration". 4 needs no schema —
`documents.initiative_id` already exists. 5 is frontend only.

### How this stays dumb simple

The risk in adding a third tier and a note thread is that we rebuild the thing we
deleted. Four rules keep it contained:

1. **The overview never gains a column.** Six columns answer three questions plus
   documents. Anything else earns its place by displacing one.
2. **Depth stops at three, enforced in the database.** Not by convention, not by
   code review — by a constraint that makes a fourth tier fail to insert.
3. **Subtasks are tasks, not a new object.** Same table, same eight fields, same
   slide-over. No second editor, no second query, no separate archive.
4. **Progress counts top-level tasks only.** A task with nine subtasks must not
   outweigh eight other tasks in the initiative's bar. Subtask completion shows in
   the `SUB` column on its parent's row and nowhere else.

### Decisions this forces, recorded honestly

**§2's "not up for debate: arbitrary depth" is overridden.** That paragraph argued
Initiative → task → subtask is how Odoo became Odoo, and it was written before
this walkthrough. Bob asked for the third tier by name and gave the flow that
needs it. What survives from the original concern is the reason behind it, so the
override is bounded: **exactly three tiers, a hard stop in the schema, and the
third tier gets no route of its own.** A subtask expands inline and edits in the
same slide-over. If a fourth tier is ever requested, that is the conversation
where the answer is no.

**`/my-work` is not in any of these flows.** It was settled earlier the same day
and every journey here routes people through an initiative instead — the dev lead
by the landing rule, the engineer by one click from the tree. It stays in §7 as a
post-MVP route and comes off the MVP list. Flagged rather than deleted because
the argument for it was good and nothing here contradicts it; it just is not what
Bob described.

**Resolved 2026-08-04 by §11.2: deleted outright, and replaced by something
better.** The customer then asked to see what any teammate is working on, not just
themselves. `/who/:personId` answers both — `/who/me` is the `/my-work` screen and
`/who/:someoneElse` is the new ask — so `/my-work` is off §7 entirely rather than
waiting below the rule. The argument for it was good and is now served.

**Teams are still not modelled.** The walkthrough mentions a sales team and a dev
team. §3 deleted `team` as derivable from the person, and nothing in these flows
needs it — grouping happens by initiative. Left out on purpose; revisit if a
"show me the sales team's work" request appears.

---

## 9. Phases

> **PARTLY STALE (2026-08-03).** Phases 0, 2 and 4 describe the ten-slot task
> rank and Phase 2's `EVERYTHING ELSE` section no longer exists. Phase 0 is done.
> Phases 2 and 4 were built and then superseded by the initiatives revision.
> Phase 7 already ran, out of order — the cloud project exists.
>
> The re-sequenced plan lives in `activeContext.md` under "Next steps" and is the
> one to work from: flows and wireframes, then the fourth migration, then a router
> and a building `App.jsx`, then the overview, `/i/:id` and the archive. This
> section is kept for the phases that did not change (5, 6, 8) and as the record of
> what was attempted.
>
> **Fully stale as of 2026-08-04.** Everything through the overview, `/i/:id`, the
> slide-over, the sidebar tree and `/docs` is built and the build is green. The
> remaining work is §11's timeline and person lens, then `/calendar`, `/archive` and
> `/people`. `activeContext.md` has the current list.

Each phase ends shippable.

**Phase 0 — Foundation.** **Done 2026-08-03** — cloud project linked, three
migrations applied, auth wired, `.env` on cloud. See §5. ~~Local Docker stack~~
**Not required going forward** — develop against cloud; do not run `supabase start`
unless explicitly opting into the §5 sandbox.

**Phase 7 — Go live (partially done).** Cloud project exists and is the dev
database. Remaining: set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in
**Vercel**, update `site_url` + redirect URLs, configure **Resend** for magic
links, invite the real team. _Done when: two people log in on two machines and
see the same data in production._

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
- `/` answers _which bets matter_, _how far along_, and _who is accountable_ for
  every initiative, above the fold, with no navigation and no filtering.
- `/who/:personId` answers _what is this person working on_ for anybody on the
  team, in one screen, without opening a single initiative — and `/who/me` is how
  the person looking at it answers _what should I work on_. (Replaces the
  `/my-work` bullet; see §11.2.)
- A non-admin cannot reorder, rename, recolour, create or reassign an initiative —
  verified by calling the REST API directly with their own token, not just by the
  button being hidden.
- **No percentage is ever typed.** Progress is `done ÷ total` computed on read,
  and `grep` finds no percent field in the schema or the types.
- Every date shows how recently it was confirmed — on tasks **and** on initiatives.
- **Bob's diagnosis flow works in three clicks.** From a cold open: the overview
  shows `!1` on an initiative, one click opens it, one click expands the task, and
  the blocked subtask is there with its owner, its date, and a note saying what is
  wrong. Walk this exact path before calling the MVP done.
- **A fourth tier cannot be created.** Verified by trying to insert a subtask under
  a subtask over the REST API and getting a Postgres exception, not by the UI
  hiding the button.
- **Notes are attributed and cannot be forged.** Verified by calling the API with
  one user's token and another user's `author_id`, and by trying to edit someone
  else's note.
- A task can carry several documents; they stack as chips on its row.
- Documents open in one click from a task row **and from an initiative row**; HTML
  wireframes render faithfully; scripts stay sandboxed in an opaque origin;
  markdown unchanged.
- **The sidebar collapses to a tab and still shows the tree when expanded** —
  initiative, task, subtask, and a documents node per initiative.
- The calendar shows each task once, on its due date, with owner and freshness.
- Migrations in `supabase/migrations/` apply to the linked cloud project via
  `supabase db push` with no manual steps and no local Docker required.
- `.env` and Vercel both carry the Supabase vars, and `SyncStatus` reads
  "Synced" in production.
- `memory-bank/` updated: `projectbrief`, `productContext`, `systemPatterns`,
  `activeContext`, `progress`. Retire the JSON-blob and NOT-NULL-sentinel
  patterns; document the ranking model, the freshness rule, and the RLS matrix.

---

## 11. Additions requested 2026-08-04

Two features asked for after §8's walkthrough, while the MVP screens were being
built. Both are wanted; both collide with something this document already locked,
and the collisions are written out rather than glossed, because each one is a
reversal that whoever reads §2 and §3 next needs to know about.

### 11.1 A timeline on `/` — the Gantt

A reference image was supplied. What it shows: hierarchical rows down the left
with a progress column, a day-column timeline on the right with weekend shading,
group bars spanning their children, task bars carrying an owner avatar and a
duration label, elbow dependency arrows between bars, milestone diamonds, and a
zoom control.

**The problem it runs into immediately: a Gantt needs spans, and §3 deleted
`startDate`.**

That deletion was right and its stated reason still holds — "nobody maintains it,
and one date per task is what makes both the Snapshot and the calendar legible."
Twenty-two task start dates rot in a fortnight, and a Gantt drawn from rotten
spans is *worse* than no Gantt, because it looks authoritative while being wrong.

But that reason is about maintenance load, and maintenance load is a function of
how many rows there are and who owns them. There are seven initiatives, every
write to `initiatives` is already admin-only, and the admin is the one person with
a reason to care when a bet starts. §3's argument does not reach that far up the
hierarchy. So:

- **`initiatives.start_date date`, nullable, admin-only like every other
  initiative column.** This is a deliberate reversal of §3 for exactly one table.
  **Tasks do not get one and must not** — that is where the field rots.
- **When `start_date` is null the bar is derived**: it spans the earliest due date
  among the initiative's tasks to `initiative.due_date`. The view therefore works
  before anybody types anything, and typing a start date is a correction rather
  than a prerequisite. Nothing is gated on data entry.
- **Tasks are single-day markers, not bars.** A task has one date by design. Draw
  it the way the reference draws its *milestones* — a diamond on the day it is due
  — not as a bar with an invented width. This keeps the timeline telling the same
  story the calendar tells (§3: due dates only, each task appears exactly once),
  which means the Gantt cannot become a second, contradictory account of when work
  lands.
- **No dependency arrows.** §3 deleted `dependencies` as "free text, so it is a
  note, not a dependency," and that was correct. Real arrows need a real
  `task_dependencies` join table with cycle detection — a schema feature, not a
  rendering one. Left out on purpose. If it is ever wanted, that table is the
  upgrade path, and the conversation should open with which two tasks anybody has
  actually been blocked by.
- **The fill inside a bar is the derived progress**, the same `done / total` the
  table's TASKS column shows. The reference's left-hand `%` column is precisely
  the `percentDone` field this rewrite deleted; the resemblance is superficial and
  must never become a resemblance in the schema.

**Where it lives:** a `Table | Timeline` segmented control at the top right of
`/`, defaulting to Table, remembered in `localStorage`. Same seven initiatives,
same rank order, same rows in both views — so the ranking carries across and
neither view is quietly a different dataset. Rows expand to reveal their task
markers, matching the disclosure behaviour used everywhere else. Week / month /
quarter zoom is enough; the reference's percentage zoom is more control than seven
rows need.

**What it costs.** §2 says of `/`: "no tasks, no toggle, no filter bar," and §8
Journey 1 repeats it. **The toggle is now a real exception to that line** and §2
should be read with this paragraph beside it. It is defensible — that sentence was
written against a *Mine / Everyone* scope toggle, which would have split the
data, whereas this splits only the rendering — but it is an exception, not a
technicality. The rule that survives is the stricter one: **`/` shows every
initiative in rank order and nothing else; how it draws them is a view choice.**
The first time somebody asks for a third view, the answer is no.

### 11.2 Filtering by person — the avatar is the control

The ask: "as any user I can see exactly what my team members are working on, and
I can also filter by my tasks."

This is question 1 — _who is working on what_ — asked from the other end. The app
answers it per initiative today: open one, read the OWNER column. It cannot answer
it **per person**, and a person is how the question actually gets asked out loud.

**Why this is not a filter bar.** §3 deleted the saved-filter bar and it stays
deleted. A filter bar is somewhere to build a filing system, and it puts the work
of finding your work onto you. The better mechanism is already on every screen:
**the avatar.** Owner avatars sit on task rows, lead avatars on initiative rows,
an owner field sits in the slide-over. Making every one of them a link costs no
new chrome and turns question 1 from something the app *displays* into something
you can *traverse*.

Four parts:

1. **A new route, `/who/:personId`** — one person, everything they own, across
   every initiative. Grouped by initiative in rank order, due-date ordered within
   a group, carrying the same DUE / freshness / DOCS / STATUS treatment the
   initiative table uses so it is not a new dialect. **Subtasks are included**,
   because a subtask is frequently where an assignment actually lands and a person
   lens that hid them would be wrong about what somebody is doing.
2. **`/who/me`** resolves to the signed-in user, so "my tasks" is one stable,
   bookmarkable link rather than a second screen.
3. **Every avatar in the app links to that person's lens** — the lead on `/`, the
   owner on a task row, the owner in the slide-over.
4. **A `PEOPLE` section in the sidebar tree**, each teammate with their open-task
   count, each linking to their lens. This is the browse entry point for "who is
   on what" when you do not already have a row in front of you.

And inside one initiative: **a transient owner scope on `/i/:id`.** A row of the
owner avatars appearing in that initiative, in the header; click one and the table
scopes to that person, click again to clear. Reflected in the URL as
`?owner=<id>` so it is linkable, and **deliberately not persisted** — it is a
scope you pick up and put down, not a filter you save. That distinction is the
whole difference between this and the thing §3 deleted.

**This deletes `/my-work` rather than deferring it.** §7 keeps `/my-work` as a
post-MVP route: "my open tasks across every initiative." `/who/me` **is** that
screen, and it is strictly better, because one route serves both "what am I on"
and "what is my teammate on" instead of shipping the first and later discovering
the second. The `/my-work` row comes out of §7 and its bullet comes out of §10 —
not because the argument for it was wrong, but because it is now served.

**Teams are still not modelled.** §8 says so and this does not change it. The lens
is per person, so no `team` field comes back and no group-by-team appears. "Show
me the sales team's work" remains unserved and still waiting for somebody to ask
for it twice.

**Cost, recorded.** MVP goes from four routes to five. `/` gains nothing, so §8's
rule 1 — "the overview never gains a column" — is intact. The real risk is that
the person lens becomes the screen everybody lives on and the initiative altitude
stops being read, which would quietly undo §2. Watch for it. The landing rule
still puts a lead inside their initiative and everybody else on `/`, and that
should stay true.

### 11.3 Assigning a lead — the affordance §2 forgot

Noticed 2026-08-04 while looking at the built app: **there is no way to set an
initiative's lead.** The column is rendered in two places and editable in neither.

This is a gap in this document, not just in the code. §2 argues at length that
initiatives have a lead and that `owner_id` is nullable *on purpose* so that "this
bet has nobody in charge of it" is visible; §4 adds the column; §8's Journey 1
wireframe draws `- no lead` on row 4. **An empty state was specified without the
control that resolves it.** Nothing in the five journeys ever assigns a lead,
because Bob's walkthrough was about reading the board rather than setting it up,
and the plan inherited that blind spot wholesale.

The data layer is already there — `useUpdateInitiative` takes `owner_id` and every
write to `initiatives` is admin-only, which is exactly the right gate: deciding who
is accountable for a bet is the same class of act as deciding how the bets rank.
So this is a UI-only addition plus one trivial extension.

**Where it goes.** Three places, in order of importance:

1. **The LEAD cell on `/`.** This is the primary home, because it is where the
   absence is visible and where an admin is already at work ranking. For an admin
   the cell becomes editable in place; for a member it stays exactly as it reads
   now.
2. **The `/i/:id` header.** The same control, because a reassignment usually occurs
   to somebody while they are looking at the initiative rather than at the list.
3. **The create dialog.** An optional lead at creation, so a new initiative does
   not have to start leadless and then get fixed in a second pass.

**The gesture collision with §11.2, and how it resolves.** §11.2 makes *every
avatar in the app* a link to that person's lens. A lead avatar therefore already
has a click meaning, and it cannot also open a picker. One target, one gesture:

- **The avatar and the name navigate** to `/who/:personId`. Same as every other
  avatar in the app, for everybody, admin or not.
- **An admin gets a separate, adjacent control** — a small chevron revealed on
  hover and always present on keyboard focus — which opens the person picker. It is
  a distinct hit target, so neither gesture can be triggered by accident.
- **When there is no lead there is nothing to navigate to**, so the empty state
  carries the whole affordance: an admin sees `+ Assign lead` where a member sees
  the quiet `- no lead`. This is the case that matters most and it is the one with
  no ambiguity to resolve.

**Unassigning has to be possible.** The column is nullable because leadless is a
real state, so the picker needs a "no lead" option rather than only ever moving the
role from one person to another. Otherwise the empty state becomes unreachable
after the first assignment, which would quietly make §2's argument untrue.

**A refused write is silent.** As everywhere else on `initiatives`, a member's
attempt returns `200 []` rather than a 403, so the picker goes through
`requireRows` and surfaces `PermissionError`. The affordance should not be rendered
for a member at all; the error path exists for the API.

Note also that `owner_id` is `on delete set null`, so deleting a profile silently
returns their initiatives to leadless. That is the designed behaviour and the empty
state already covers it — but it is a second route into a state that was previously
only reachable at seed time, which is one more reason the assign control has to
exist.

### 11.4 What all of these need built

| # | Work | Where |
|---|---|---|
| 1 | Sixth migration: `initiatives.start_date date`, admin-only like every other initiative column | `supabase/migrations/` |
| 2 | Span derivation (typed `start_date`, else earliest task due date) and the task markers | `src/data/derive.ts`, `src/data/queries.ts` |
| 3 | The `Table \| Timeline` toggle and the timeline itself | `src/routes/Priorities.tsx`, new `src/components/priorities/Timeline.tsx` |
| 4 | `usePersonWork(personId)` — one person's tasks and subtasks, grouped by initiative | `src/data/queries.ts` |
| 5 | `/who/:personId` and the `/who/me` alias | new `src/routes/Who.tsx`, `src/App.tsx` |
| 6 | Avatars become links to the lens | `src/routes/cells.tsx` (`PersonCell`), the slide-over |
| 7 | The `PEOPLE` section | `src/components/layout/SidebarTree.tsx` |
| 8 | The `?owner=` scope | `src/components/initiative/InitiativeHeader.tsx`, `TaskTable.tsx` |
| 9 | Lead picker in the LEAD cell, admin-only, with a "no lead" option | `src/components/priorities/PrioritiesTable.tsx` |
| 10 | The same picker in the initiative header | `src/components/initiative/InitiativeHeader.tsx` |
| 11 | Optional lead at creation — `useCreateInitiative` gains `owner_id` | `src/data/mutations.ts`, `src/components/priorities/CreateInitiativeDialog.tsx` |

Items 6, 9 and 10 touch the same cells and answer the same question about what a
click on an avatar means, so they want building together rather than by separate
hands (§11.3).

No new dependency. The timeline is a CSS grid over a day axis, and `@dnd-kit` is
already present if bars should ever become draggable — which they should not until
somebody asks, because a draggable bar implies a writable start date on things
that do not have one.

### 11.5 Definition of done, for all three

- **The timeline and the table never disagree.** Same initiatives, same order,
  same derived progress. Verified by reading both with the same data.
- **No task has a start date.** `grep` finds `start_date` on `initiatives` and
  nowhere else, and no percent field appears anywhere in the schema or the types.
- **A timeline row with no typed `start_date` still draws**, spanning from its
  earliest task due date. Verified on the initiative deliberately left without
  dates.
- **Clicking any avatar anywhere reaches that person's work** — from `/`, from a
  task row, from a subtask row, and from the slide-over.
- **`/who/me` and `/who/:myId` render the same screen.**
- **The `?owner=` scope on `/i/:id` is linkable and does not survive a reload of
  the bare route** — paste the URL and it scopes; open `/i/:id` clean and it does
  not.
- **A person lens shows subtasks**, and a subtask opens the same slide-over from
  there as it does from `/i/:id`.
- **An admin can give an initiative a lead, change it, and take it away again** —
  from `/` and from `/i/:id`. Verified by returning an initiative to `- no lead`
  after assigning one, because that is the state §2 says must stay reachable.
- **A member sees no lead-editing affordance anywhere**, and the LEAD cell still
  reads exactly as it does today for them. Verified with a member token against the
  REST API too, not just by the control being hidden.
- **Clicking a lead avatar navigates and does not edit**, and the admin's picker is
  a separate hit target that cannot be triggered by aiming at the avatar.
