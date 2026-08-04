-- Plan v2 §4 and §8 — subtasks, attributed note threads, initiative dates.
--
-- Kept separate from 20260804113821_initiatives_first.sql because the two answer
-- to different things: that one finishes the initiatives-first revision, this one
-- implements the customer journeys in §8. Neither was applied before now, so they
-- land together.
--
-- Three additions, one per journey:
--
--   * A task can have a parent (§8 Journey 2). A subtask is a task with a parent
--     - same table, same fields, same editor - and depth stops at two levels of
--     task. The stop is in the database, not in the UI.
--   * A task can hold a note thread (§8 Journey 4). `tasks.notes` stays as the
--     description: one field, overwritable, nobody's opinion. The thread is
--     attributed, and that attribution is the entire reason it is a table.
--   * An initiative can have a commitment date (§8 Journey 1). Typed, not derived
--     from its tasks - an initiative deadline is a promise leadership makes, not
--     a roll-up.


-- ---------------------------------------------------------------------------
-- Subtasks.
--
-- CASCADE is correct here, and it is the one place in this schema where deleting
-- rows out from under something is the right answer: a subtask has no meaning
-- apart from its parent, so an orphan would be unreachable in every view. Note
-- that hard DELETE on tasks is already admin-only (security-fixes migration), so
-- this cascade cannot be reached by a member. Members archive.
-- ---------------------------------------------------------------------------

alter table public.tasks
  add column parent_task_id uuid references public.tasks (id) on delete cascade;

comment on column public.tasks.parent_task_id is
  'Null for a top-level task. Depth is capped at one level of nesting by the enforce_task_depth trigger.';

create index tasks_parent_task_id_idx on public.tasks (parent_task_id);


-- ---------------------------------------------------------------------------
-- The depth stop.
--
-- A CHECK constraint cannot express this - it cannot see other rows - so it is a
-- trigger. Two rules, and together they make a third tier impossible to insert
-- rather than merely discouraged: a subtask may not have children, and a
-- subtask's parent may not itself have a parent. Enforcing only one of the two
-- would leave the other direction open (re-parenting an existing parent under a
-- subtask reaches the same illegal shape from the other side).
--
-- It also forces a subtask into its parent's initiative, so a subtask can never
-- be filed under a different initiative than the task it belongs to. That
-- assignment is silent and correct, and it is the reason the seed below inserts
-- parents before children.
--
-- Deliberately NOT security definer: it reads and writes only public.tasks, which
-- the caller already has rights on, and RLS on tasks should apply as the caller.
-- ---------------------------------------------------------------------------

create function public.enforce_task_depth() returns trigger
  language plpgsql
  set search_path = public
as $$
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
end;
$$;

comment on function public.enforce_task_depth() is
  'Caps task nesting at one level and forces a subtask into its parent initiative. A trigger rather than a CHECK because it has to read other rows.';

create trigger enforce_task_depth
  before insert or update on public.tasks
  for each row execute function public.enforce_task_depth();

-- Same treatment as the other trigger functions in 20260803212830_security_fixes.sql.
-- EXECUTE on a new function IS granted to PUBLIC by default. This one returns
-- `trigger`, so PostgREST will not expose it and Postgres refuses a direct call,
-- but a grant nobody needs is not worth leaving lying around. Trigger functions
-- do not need EXECUTE at fire time - PostgreSQL checks that once, against the
-- creator, at CREATE TRIGGER - so revoking after the trigger exists is safe.
revoke all on function public.enforce_task_depth() from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- The initiative's commitment date.
--
-- Paired with a confirmation timestamp for the same reason tasks are (§1): a date
-- nobody has revisited in a month should read as stale rather than as fact. Two
-- columns, because "when is it due" and "when did a human last stand behind that"
-- are different questions and only the second one decays.
-- ---------------------------------------------------------------------------

alter table public.initiatives
  add column due_date date,
  add column due_confirmed_at timestamptz;

comment on column public.initiatives.due_confirmed_at is
  'When a human last affirmed due_date. Drives the freshness dot on the overview: green <=7d, amber 8-21d, red >21d or never.';


-- ---------------------------------------------------------------------------
-- Note threads on tasks.
--
-- Every note carries who wrote it and when, which is what `tasks.notes` cannot
-- do: one text field that anyone can silently overwrite has no answer to "who
-- said that." The block reason lives here, not in the status enum.
--
-- Both foreign keys CASCADE. task_id because a note about a deleted task is
-- unreachable; author_id because a note is the author's own words and does not
-- survive them being removed from the system - and because the alternative,
-- SET NULL, would make author_id nullable and put an unattributed note on a
-- thread whose only job is attribution.
-- ---------------------------------------------------------------------------

create table public.task_notes (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  -- Not just NOT NULL: an empty or whitespace-only note is a mis-click, and the
  -- thread is append-only in the UI so there is no draft state to represent.
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.task_notes is
  'Attributed conversation on a task. tasks.notes remains the description; this is who said what, and when.';

-- The thread is always read as "this task, oldest first", so the index carries
-- both columns and the read never sorts.
create index task_notes_task_id_created_at_idx on public.task_notes (task_id, created_at);

-- Indexed for the author cascade above, and to keep the unindexed-FK advisor quiet.
create index task_notes_author_id_idx on public.task_notes (author_id);

create trigger task_notes_touch_updated_at
  before update on public.task_notes
  for each row execute function public.touch_updated_at();


-- ---------------------------------------------------------------------------
-- Grants for task_notes.
--
-- Load-bearing, not decorative. This project leaves `auto_expose_new_tables`
-- unset, matching the current cloud default, so a new table in `public` is NOT
-- auto-granted to the API roles - without this block PostgREST returns
-- "permission denied" no matter how correct the policies below are.
--
-- Revoke first because the default grant set hands anon and authenticated
-- TRUNCATE among other things, and TRUNCATE is not subject to row level
-- security: it would empty the table straight through the author-only policies.
-- ---------------------------------------------------------------------------

revoke all on table public.task_notes from anon, authenticated;

grant select, insert, update, delete on table public.task_notes to authenticated;

grant all on table public.task_notes to service_role;


-- ---------------------------------------------------------------------------
-- Row level security on task_notes.
--
-- This is the one table in the schema where a member's own row is the boundary.
-- Everywhere else transparency is the product and members write freely; here,
-- attribution is worthless if someone can rewrite your note under your name.
--
-- auth.uid() is wrapped in a scalar subquery so the planner evaluates it once per
-- statement instead of once per row, matching the other policies in this project.
-- ---------------------------------------------------------------------------

alter table public.task_notes enable row level security;

-- Everyone reads the whole thread. A conversation only half the team can see is
-- worse than no conversation.
create policy task_notes_select_authenticated on public.task_notes
  for select to authenticated
  using (true);

-- Anyone may post, but only as themselves. Without this WITH CHECK a member
-- could file a note under a colleague's name, which is the one thing this table
-- exists to prevent.
create policy task_notes_insert_own on public.task_notes
  for insert to authenticated
  with check (author_id = (select auth.uid()));

-- WITH CHECK as well as USING: USING alone would let an author hand the note to
-- somebody else by rewriting author_id, arriving at forged attribution by a
-- longer route.
create policy task_notes_update_own on public.task_notes
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

-- No admin override on either verb, deliberately. An admin who needs a note gone
-- can delete the task or reach for SQL; a standing power to edit what a
-- colleague said is not a feature this product wants.
create policy task_notes_delete_own on public.task_notes
  for delete to authenticated
  using (author_id = (select auth.uid()));

-- Realtime, so a note posted by one person appears in the other's open
-- slide-over (§8 Journey 4 is two people on one task). Realtime applies the
-- policies above per subscriber, so this exposes nothing a plain select would not.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.task_notes;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- Seed: enough of §8's walkthrough to look at.
--
-- In the migration rather than in supabase/seed.sql because we develop
-- cloud-first (§5) and `supabase db push` does not re-run the seed. seed.sql is
-- updated to match so a from-scratch reset produces the same shape.
--
-- Joined to public.profiles on the deterministic seed uuid, with LEFT JOINs on
-- the nullable people columns and an inner join on the parent task, so an
-- unseeded database gets no rows rather than a foreign key violation.
--
-- Parents before children, and children in one statement whose FROM already
-- contains the parents: the depth trigger reads the parent row to copy its
-- initiative, so a child inserted ahead of its parent fails outright.
-- initiative_id is taken from the parent for the same reason - the trigger would
-- overwrite anything else, silently and correctly, and it would look like the
-- seed had been ignored.
-- ---------------------------------------------------------------------------

-- Subtasks. Three parents, chosen to cover the three shapes the SUB column has
-- to render: partly done, mostly not done, and none done. Between them the
-- children repeat the top-level spread - all four statuses, overdue and undated,
-- owned and unowned - because a subtask row is the same row and gets the same
-- rendering.
with subtask (
  id, parent_task_id, title, notes, owner_id, status, due_date, due_confirmed_at, created_by
) as (
  values
    -- Under 'Storefront checkout flow' (doing): 3 of 5 done.
    ('20000000-0000-4000-8000-000000000023'::uuid, '20000000-0000-4000-8000-000000000001'::uuid,
     'Cart hold and release',
     'Ten minute hold, released on abandon. Decided 2026-07-28.',
     '00000000-0000-4000-8000-000000000001'::uuid, 'done',
     (current_date - 5)::date, (now() - interval '3 days')::timestamptz,
     '00000000-0000-4000-8000-000000000001'::uuid),

    ('20000000-0000-4000-8000-000000000024', '20000000-0000-4000-8000-000000000001',
     'Guest checkout decision',
     'Shipped as guest-first. Accounts are optional at the end of the flow.',
     '00000000-0000-4000-8000-000000000003', 'done',
     current_date - 2, now() - interval '6 days',
     '00000000-0000-4000-8000-000000000001'),

    ('20000000-0000-4000-8000-000000000025', '20000000-0000-4000-8000-000000000001',
     'Stripe webhook handling',
     'Idempotent handler for payment_intent.succeeded and .failed.',
     '00000000-0000-4000-8000-000000000001', 'done',
     current_date + 1, now() - interval '1 day',
     '00000000-0000-4000-8000-000000000001'),

    ('20000000-0000-4000-8000-000000000026', '20000000-0000-4000-8000-000000000001',
     'Apple Pay and Google Pay on mobile',
     'Wallet buttons above the card form on small screens.',
     '00000000-0000-4000-8000-000000000005', 'doing',
     current_date + 6, now() - interval '2 days',
     '00000000-0000-4000-8000-000000000001'),

    ('20000000-0000-4000-8000-000000000027', '20000000-0000-4000-8000-000000000001',
     'Delisted-mid-session copy',
     'What the cart says when a listing goes away underneath it. Nobody owns this yet.',
     null, 'todo',
     null, null,
     '00000000-0000-4000-8000-000000000001'),

    -- Under 'SSO handoff with identity provider' (blocked): 1 of 3 done. This is
    -- §8 Journey 2's blocked parent, and the note thread below hangs off it.
    ('20000000-0000-4000-8000-000000000028', '20000000-0000-4000-8000-000000000004',
     'Fix OAuth redirect bug',
     'Safari drops the session on the return leg.',
     '00000000-0000-4000-8000-000000000002', 'blocked',
     current_date, now() - interval '1 day',
     '00000000-0000-4000-8000-000000000003'),

    ('20000000-0000-4000-8000-000000000029', '20000000-0000-4000-8000-000000000004',
     'Add password reset fallback',
     'A way in for users whose IdP account is not provisioned yet.',
     '00000000-0000-4000-8000-000000000003', 'todo',
     current_date + 4, now() - interval '12 days',
     '00000000-0000-4000-8000-000000000003'),

    ('20000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000004',
     'Session expiry copy',
     'Wording for the timeout screen. Done and reviewed.',
     '00000000-0000-4000-8000-000000000001', 'done',
     current_date + 6, now() - interval '2 days',
     '00000000-0000-4000-8000-000000000003'),

    -- Under 'Bid pacing algorithm rewrite' (todo): 0 of 2. The empty progress bar.
    ('20000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000005',
     'Traffic curve backfill',
     'Trailing 28 days of hourly traffic share, per placement.',
     '00000000-0000-4000-8000-000000000004', 'todo',
     current_date + 8, now() - interval '20 days',
     '00000000-0000-4000-8000-000000000004'),

    ('20000000-0000-4000-8000-000000000032', '20000000-0000-4000-8000-000000000005',
     'Pacing simulator',
     'Replay a day of traffic against a candidate curve before shipping it.',
     null, 'todo',
     current_date + 15, null,
     '00000000-0000-4000-8000-000000000004')
)
insert into public.tasks (
  id, initiative_id, parent_task_id, title, notes, owner_id, status,
  due_date, due_confirmed_at, created_by
)
select s.id, parent.initiative_id, s.parent_task_id, s.title, s.notes,
       task_owner.id, s.status, s.due_date, s.due_confirmed_at, creator.id
  from subtask s
  join public.tasks parent           on parent.id = s.parent_task_id
  left join public.profiles task_owner on task_owner.id = s.owner_id
  left join public.profiles creator    on creator.id = s.created_by
on conflict (id) do nothing;

-- Two notes from two people on the blocked task, which is the case worth seeding:
-- with one author the thread renders correctly whether or not attribution works.
insert into public.task_notes (id, task_id, author_id, body, created_at, updated_at)
select n.id, n.task_id, author.id, n.body, n.created_at, n.created_at
  from (values
    ('40000000-0000-4000-8000-000000000001'::uuid, '20000000-0000-4000-8000-000000000004'::uuid,
     '00000000-0000-4000-8000-000000000002'::uuid,
     'Redirect fails on Safari only. Looks like the cookie SameSite setting on the return leg.',
     (now() - interval '2 hours')::timestamptz),
    ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004',
     '00000000-0000-4000-8000-000000000003',
     'Hit this too, repro on 17.4. Separately: their IT team still has not published the IdP metadata, so we are blocked on them either way.',
     now() - interval '1 day')
  ) as n (id, task_id, author_id, body, created_at)
  join public.profiles author on author.id = n.author_id
 where exists (select 1 from public.tasks t where t.id = n.task_id)
on conflict (id) do nothing;

-- Initiative dates. Six of the seven get one; Platform & Infra keeps none, so it
-- is the row with no lead and no date - the same empty state the §8 overview
-- wireframe puts in the middle of the table. The confirmation timestamps are
-- spread across every freshness band, including one date that is overdue and has
-- never been confirmed at all.
update public.initiatives i
   set due_date         = d.due_date,
       due_confirmed_at = d.due_confirmed_at
  from (values
    ('10000000-0000-4000-8000-000000000001'::uuid, (current_date + 12)::date, (now() - interval '2 days')::timestamptz),
    ('10000000-0000-4000-8000-000000000002', current_date + 29, now() - interval '19 days'),
    ('10000000-0000-4000-8000-000000000003', current_date + 8,  now()),
    ('10000000-0000-4000-8000-000000000004', current_date + 40, now() - interval '30 days'),
    ('10000000-0000-4000-8000-000000000005', current_date - 4,  null),
    ('10000000-0000-4000-8000-000000000006', current_date + 21, now() - interval '10 days')
  ) as d (initiative_id, due_date, due_confirmed_at)
 where i.id = d.initiative_id;
