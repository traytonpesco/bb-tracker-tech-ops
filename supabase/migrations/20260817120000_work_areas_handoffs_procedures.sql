-- The Technical Operations extension (memory-bank/tech_ops_extension_prd.md).
--
-- Five pieces, in dependency order:
--
--   1. `tasks.work_area` and `profiles.default_work_area` — the controlled
--      vocabulary the sidebar lenses navigate by.
--   2. The urgent/physical columns on `tasks`, so a hardware problem is an
--      ordinary Operations task with a flag rather than a second lifecycle.
--   3. `procedures` — a name, a purpose and a link to a document that already
--      exists. No checklist engine, no version history (PRD §8.6).
--   4. `work_area_routes` — the org chart Visionaries maintain, which proposes
--      the handoff destination for an issue category (PRD §8.4).
--   5. `handoffs` — context transfer with four states of its own, deliberately
--      NOT four more task statuses (PRD §8.2, INVARIANTS "four statuses").
--
-- THE INVARIANT THIS REVISES. INVARIANTS.md lists `team` among the fields that
-- must never come back, on the argument that a team is derivable from the owner.
-- PRD §6 overturns that for one narrow case and says so explicitly: the whole
-- point of a lens is to show work by organisational area *independent of the
-- current owner*, which a derivation from `owner_id` cannot do. `work_area` is a
-- controlled four-value column and not a free-form team label, which is the part
-- of the original objection that still stands.
--
-- What does NOT change: everyone signed in still reads everything. A lens is a
-- filter, not a permission — there is no `work_area` term in any SELECT policy
-- below, and adding one later would be the thing that breaks the product.

-- ---------------------------------------------------------------------------
-- 1. The vocabulary
-- ---------------------------------------------------------------------------

-- Hardcoded like `tasks.status`, and for the same reason: four values the
-- product argues about by name, not rows in a lookup table somebody can grow a
-- fifth workflow into (INVARIANTS "Exactly four statuses").
alter table public.tasks
  add column work_area text
    check (work_area in ('backend', 'visionaries', 'project_managers', 'operations'));

comment on column public.tasks.work_area is
  'Which organisational area owns the next action. Any member may change it (PRD §15.3); changing it does not change owner_id. Filled on insert by enforce_task_depth from the creator''s default, or inherited from the parent on a subtask.';

-- Existing rows predate the vocabulary. Project Managers is the coordination
-- bucket and therefore the least wrong guess for work that was filed before
-- anyone was asked; a member can move any task in one click and every lens shows
-- the same shared data, so the cost of a wrong guess here is a click.
update public.tasks set work_area = 'project_managers' where work_area is null;

alter table public.profiles
  add column default_work_area text
    check (default_work_area in ('backend', 'visionaries', 'project_managers', 'operations'));

comment on column public.profiles.default_work_area is
  'The area this account enters first and creates into. Admin-managed (PRD §6), enforced by enforce_profiles_is_admin_guard rather than by RLS, because RLS is row-scoped and cannot guard one column. Null means nobody has said yet, and the app shows that as unknown rather than guessing.';

-- The guard already owns "which columns of profiles may a caller move", so this
-- extends it rather than adding a second trigger to the same table. Column-level
-- UPDATE is granted below so an *admin* can set this from the app; the trigger is
-- the only thing that stops a member setting it for themselves.
create or replace function public.enforce_profiles_is_admin_guard() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if new.is_admin is distinct from old.is_admin and not public.is_admin() then
    raise exception 'only an admin may change profiles.is_admin'
      using errcode = '42501',
            hint = 'Bootstrap the first admin as the table owner: '
                   'alter table public.profiles disable trigger enforce_profiles_is_admin_guard; '
                   'update public.profiles set is_admin = true where email = ...; '
                   'alter table public.profiles enable trigger enforce_profiles_is_admin_guard;';
  end if;

  if new.can_ship is distinct from old.can_ship and not public.is_admin() then
    raise exception 'only an admin may change profiles.can_ship'
      using errcode = '42501',
            hint = 'Same bootstrap as is_admin: disable the trigger, set the flag, enable it again.';
  end if;

  if new.default_work_area is distinct from old.default_work_area and not public.is_admin() then
    raise exception 'only an admin may change profiles.default_work_area'
      using errcode = '42501',
            hint = 'The default area is an account permission, not a preference (PRD §6). Ask an admin.';
  end if;

  return new;
end;
$$;

comment on function public.enforce_profiles_is_admin_guard() is
  'Blocks non-admin changes to profiles.is_admin, profiles.can_ship and profiles.default_work_area. Note this fires for service_role too - see the hint on the exception for the first-admin bootstrap.';

-- 20260803212830 revoked whole-table UPDATE and granted only (name, is_admin);
-- can_ship deliberately has no grant because only the server ever reads it. This
-- one does need one: an admin sets a teammate's area from the app, and the
-- trigger above is what makes "admin" true in the database rather than in the UI.
grant update (default_work_area) on table public.profiles to authenticated;

-- Whether a Visionary may write the org chart. Same shape as is_admin(): SECURITY
-- DEFINER so a policy on another table can ask about profiles without recursing
-- into profiles' own RLS.
create function public.is_visionary() returns boolean
  language sql
  security definer
  stable
  set search_path = public
as $$
  select coalesce(
    (select default_work_area = 'visionaries' from public.profiles where id = auth.uid()),
    false
  )
$$;

comment on function public.is_visionary() is
  'True when the calling account sits in the Visionaries work area. Referenced by the work_area_routes policies, so authenticated keeps EXECUTE - a policy is evaluated as the caller.';

revoke all on function public.is_visionary() from public, anon;
grant execute on function public.is_visionary() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Urgent physical issues (PRD §8.3, §9)
--
-- Columns on `tasks` rather than a side table, because PRD §8.3 is explicit that
-- a physical issue *is* an ordinary Operations task and the flag has to be
-- sortable in the same query that reads the task. A 1:1 table would buy tidiness
-- and cost a second write path for one dialog.
-- ---------------------------------------------------------------------------

alter table public.tasks
  add column urgent          boolean not null default false,
  add column urgent_reason   text,
  add column urgent_at       timestamptz,
  add column unit_id         text,
  add column location        text,
  add column model_type      text,
  add column routine_name    text,
  add column routine_document_id uuid references public.documents (id) on delete set null,
  add column issue_category  text
    check (issue_category in ('hardware_troubleshooting', 'pcb_power_electrical', 'commercial_decision', 'other')),
  -- "Require a reason when the flag is set" (PRD §8.3) is a rule about the row,
  -- so it belongs in the row and not in the dialog that happens to set it today.
  add constraint tasks_urgent_needs_reason
    check (not urgent or (urgent_reason is not null and length(trim(urgent_reason)) > 0));

comment on column public.tasks.urgent is
  'Raises a physical issue above normal Operations work. Cleared once the situation is stable even when follow-up work continues - there is deliberately no separate incident lifecycle (PRD §8.3).';

comment on column public.tasks.urgent_at is
  'When the flag was last raised, so the lens can show age. Stamped by trigger, not by the client.';

comment on column public.tasks.routine_document_id is
  'The existing procedure document to follow. The MVP stores the name and this link and runs no checklist (PRD §8.4).';

create index tasks_urgent_idx on public.tasks (urgent) where urgent;
create index tasks_work_area_idx on public.tasks (work_area);

create function public.stamp_task_urgency() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if TG_OP = 'INSERT' then
    if new.urgent then new.urgent_at := now(); end if;
  elsif new.urgent is distinct from old.urgent then
    new.urgent_at := case when new.urgent then now() else null end;
  end if;
  return new;
end;
$$;

comment on function public.stamp_task_urgency() is
  'Keeps urgent_at honest: age is the first thing the Operations lens sorts on, and a client-supplied timestamp is a client-supplied age.';

create trigger tasks_stamp_urgency
  before insert or update of urgent on public.tasks
  for each row execute function public.stamp_task_urgency();

revoke all on function public.stamp_task_urgency() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Procedures (PRD §8.6)
-- ---------------------------------------------------------------------------

create table public.procedures (
  id               uuid primary key default gen_random_uuid(),
  work_area        text not null
                     check (work_area in ('backend', 'visionaries', 'project_managers', 'operations')),
  name             text not null check (length(trim(name)) > 0),
  purpose          text not null default '',
  owner_id         uuid references public.profiles (id) on delete set null,
  -- Nullable on purpose: PRD §15.4 leaves "confirm the existing document links"
  -- open, and a procedure whose document nobody has found yet must be able to
  -- exist and say so (principle 9, unknown stays visibly unknown).
  document_id      uuid references public.documents (id) on delete set null,
  last_reviewed_at date,
  position         int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.procedures is
  'One work area''s procedure library: a name, a purpose, an owner and a link to a document that already exists. No checklist execution and no version history (PRD §8.6, "Not in the MVP").';

create index procedures_work_area_idx on public.procedures (work_area, position);

create trigger procedures_touch_updated_at
  before update on public.procedures
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. The org chart (PRD §8.4)
-- ---------------------------------------------------------------------------

create table public.work_area_routes (
  id               uuid primary key default gen_random_uuid(),
  issue_category   text not null
                     check (issue_category in ('hardware_troubleshooting', 'pcb_power_electrical', 'commercial_decision', 'other')),
  role_label       text not null check (length(trim(role_label)) > 0),
  work_area        text not null default 'operations'
                     check (work_area in ('backend', 'visionaries', 'project_managers', 'operations')),
  primary_owner_id uuid references public.profiles (id) on delete set null,
  backup_owner_id  uuid references public.profiles (id) on delete set null,
  active           boolean not null default true,
  -- No unique constraint on (issue_category, position), for the same reason
  -- initiatives.position has none (INVARIANTS "Shape of the data"): writing a
  -- clean 1..n sequence has to be legal, and a tie is resolved by role_label.
  position         int not null default 0,
  notes            text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.work_area_routes is
  'Organisational routing, not diagnosis: an issue category maps to a role with a primary and a backup owner, and the app proposes a handoff the sender can correct before sending (PRD §8.4).';

create index work_area_routes_category_idx
  on public.work_area_routes (issue_category, position);

create trigger work_area_routes_touch_updated_at
  before update on public.work_area_routes
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Handoffs (PRD §8.2)
-- ---------------------------------------------------------------------------

create table public.handoffs (
  id               uuid primary key default gen_random_uuid(),
  task_id          uuid not null references public.tasks (id) on delete cascade,
  from_profile_id  uuid not null references public.profiles (id) on delete cascade,
  to_profile_id    uuid references public.profiles (id) on delete set null,
  from_work_area   text not null
                     check (from_work_area in ('backend', 'visionaries', 'project_managers', 'operations')),
  to_work_area     text not null
                     check (to_work_area in ('backend', 'visionaries', 'project_managers', 'operations')),
  from_region      text not null default 'us' check (from_region in ('uk', 'us')),
  to_region        text not null default 'uk' check (to_region in ('uk', 'us')),
  -- Handoff states, NOT task statuses. PRD §6 forbids "waiting for UK" and
  -- friends as statuses precisely because this column is where that lives.
  state            text not null default 'sent'
                     check (state in ('sent', 'accepted', 'needs_clarification', 'completed')),
  context          text not null default '',
  requested_action text not null default '',
  open_questions   text not null default '',
  links            text not null default '',
  procedure_id     uuid references public.procedures (id) on delete set null,
  route_id         uuid references public.work_area_routes (id) on delete set null,
  route_reason     text not null default '',
  issue_category   text
                     check (issue_category in ('hardware_troubleshooting', 'pcb_power_electrical', 'commercial_decision', 'other')),
  -- timestamptz, not date: "due time shown in both regions" (PRD §8.2) is the
  -- requirement, and an overnight gap must not read as somebody being late.
  due_at           timestamptz,
  apply_owner      boolean not null default true,
  apply_work_area  boolean not null default true,
  response_note    text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  responded_at     timestamptz,
  completed_at     timestamptz
);

comment on table public.handoffs is
  'Context transfer between people, work areas and regions. Accepting applies the owner/work-area change the sender asked for; the app performs that as a second write to tasks, which every member may already make (INVARIANTS "Members may edit any task").';

comment on column public.handoffs.from_profile_id is
  'The sender, checked against auth.uid() by the insert policy. A claim the database refuses when false, exactly like task_notes.author_id.';

create index handoffs_task_id_idx on public.handoffs (task_id);
create index handoffs_to_profile_idx on public.handoffs (to_profile_id);
create index handoffs_open_idx on public.handoffs (state) where state in ('sent', 'needs_clarification');

create trigger handoffs_touch_updated_at
  before update on public.handoffs
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. RLS
--
-- Reads are open to every signed-in account on all three tables, because a lens
-- is a filter and not a permission. Writes differ per table and each difference
-- is attacked by scripts/verify-rls.mjs:
--
--   procedures       — any member, like initiative_phases. A procedure library
--                      nobody but an admin can correct is a stale library.
--   work_area_routes — Visionaries or admins only (PRD §16, "Visionaries manage
--                      org-chart routing"). This one really is a permission: the
--                      route decides who gets interrupted at 2am.
--   handoffs         — the sender may create and withdraw their own; only the two
--                      named parties may move the state. Anyone else accepting on
--                      your behalf is the failure this prevents.
-- ---------------------------------------------------------------------------

revoke all on table public.procedures from anon, authenticated;
revoke all on table public.work_area_routes from anon, authenticated;
revoke all on table public.handoffs from anon, authenticated;

grant select, insert, update, delete on table public.procedures to authenticated;
grant select, insert, update, delete on table public.work_area_routes to authenticated;
grant select, insert, update, delete on table public.handoffs to authenticated;

grant all on table public.procedures to service_role;
grant all on table public.work_area_routes to service_role;
grant all on table public.handoffs to service_role;

alter table public.procedures enable row level security;
alter table public.work_area_routes enable row level security;
alter table public.handoffs enable row level security;

create policy procedures_select_authenticated on public.procedures
  for select to authenticated using (true);

create policy procedures_insert_authenticated on public.procedures
  for insert to authenticated with check (true);

create policy procedures_update_authenticated on public.procedures
  for update to authenticated using (true) with check (true);

create policy procedures_delete_authenticated on public.procedures
  for delete to authenticated using (true);

create policy work_area_routes_select_authenticated on public.work_area_routes
  for select to authenticated using (true);

create policy work_area_routes_insert_visionary on public.work_area_routes
  for insert to authenticated
  with check (public.is_visionary() or public.is_admin());

create policy work_area_routes_update_visionary on public.work_area_routes
  for update to authenticated
  using (public.is_visionary() or public.is_admin())
  with check (public.is_visionary() or public.is_admin());

create policy work_area_routes_delete_visionary on public.work_area_routes
  for delete to authenticated
  using (public.is_visionary() or public.is_admin());

create policy handoffs_select_authenticated on public.handoffs
  for select to authenticated using (true);

create policy handoffs_insert_own on public.handoffs
  for insert to authenticated
  with check (from_profile_id = (select auth.uid()));

create policy handoffs_update_parties on public.handoffs
  for update to authenticated
  using (
    from_profile_id = (select auth.uid())
    or to_profile_id = (select auth.uid())
  )
  with check (
    from_profile_id = (select auth.uid())
    or to_profile_id = (select auth.uid())
  );

create policy handoffs_delete_sender on public.handoffs
  for delete to authenticated
  using (from_profile_id = (select auth.uid()) or public.is_admin());

-- ---------------------------------------------------------------------------
-- 7. Insert defaults for work_area
--
-- Extends enforce_task_depth rather than adding a trigger, because that function
-- already answers "which columns does a task insert derive": it forces a
-- subtask's initiative and phase, and now its area too.
--
-- Only on INSERT. Filling a null on UPDATE would turn "clear the area" into
-- "silently set it to mine"; leaving it alone lets the NOT NULL below refuse the
-- write out loud, which is the behaviour a caller can act on.
-- ---------------------------------------------------------------------------

create or replace function public.enforce_task_depth() returns trigger
  language plpgsql
  set search_path = public
as $$
declare parent_parent uuid; parent_initiative uuid; parent_work_area text;
begin
  if new.parent_task_id is not null then
    if new.parent_task_id = new.id then
      raise exception 'A task cannot be its own parent';
    end if;

    select parent_task_id, initiative_id, work_area
      into parent_parent, parent_initiative, parent_work_area
      from public.tasks where id = new.parent_task_id;

    if parent_parent is not null then
      raise exception 'Tasks nest one level deep. Attach this to % instead.', parent_parent
        using hint = 'Initiative -> task -> subtask is the whole hierarchy.';
    end if;

    if exists (select 1 from public.tasks where parent_task_id = new.id) then
      raise exception 'This task has subtasks, so it cannot become one itself';
    end if;

    new.initiative_id := parent_initiative;
    new.phase_id := null;
    -- A subtask may be handed to another area (that is most of the point of a
    -- handoff), so the parent's area is a default and not a rule.
    if TG_OP = 'INSERT' and new.work_area is null then
      new.work_area := parent_work_area;
    end if;
    return new;
  end if;

  if new.phase_id is null then
    select id into new.phase_id
      from public.initiative_phases
     where initiative_id = new.initiative_id
     order by position asc, name asc
     limit 1;
  end if;

  if TG_OP = 'INSERT' and new.work_area is null then
    new.work_area := coalesce(
      (select default_work_area from public.profiles where id = (select auth.uid())),
      'project_managers'
    );
  end if;

  return new;
end;
$$;

-- After the trigger exists, so an insert that omits the column still lands.
alter table public.tasks alter column work_area set not null;

-- ---------------------------------------------------------------------------
-- 8. Realtime and seeds
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.procedures;
    alter publication supabase_realtime add table public.work_area_routes;
    alter publication supabase_realtime add table public.handoffs;
  end if;
end;
$$;

-- The four routes PRD §8.4 names, with owners left null: §15.5 still lists
-- "add org-chart backup owners" as an open decision, and a seeded guess at who
-- gets woken up would be read as a decision somebody made.
insert into public.work_area_routes (issue_category, role_label, work_area, position, notes)
values
  ('hardware_troubleshooting', 'Hardware troubleshooting', 'operations', 1,
   'Routine physical checks did not resolve it. Primary owner is Cam per PRD §8.4 — set the profile here.'),
  ('pcb_power_electrical', 'PCB, power, electrical or embedded', 'backend', 2,
   'Board, power or embedded fault. Primary owner is Serg per PRD §8.4 — set the profile here.'),
  ('commercial_decision', 'Commercial, venue, schedule or cost', 'visionaries', 3,
   'Needs a business decision rather than a repair. Primary owner is the COO per PRD §8.4.'),
  ('other', 'Technical Operations Lead', 'operations', 4,
   'The fallback when no category matches, so an unresolved issue always has a destination.');

-- The Operations library PRD §8.6 lists. Names are confirmed; the document links
-- are §15.4's open decision, so they start empty and the directory says so.
insert into public.procedures (work_area, name, purpose, position)
values
  ('operations', 'Routine physical issue check', 'The first pass on a reported hardware problem, before a specialist is interrupted.', 1),
  ('operations', 'UK/US handoff', 'What the receiving region needs to continue without asking.', 2),
  ('operations', 'Campaign setup', 'Standing up a campaign: venue, dates, lead and unit needs.', 3),
  ('operations', 'Planogram brief', 'The questions a planogram has to answer before Design starts.', 4),
  ('operations', 'Design handoff', 'Requesting assets: formats, sizes, constraints and the deadline.', 5),
  ('operations', 'Machine/unit preparation', 'Getting a unit ready to travel and run.', 6),
  ('operations', 'Venue readiness', 'What must be true at the venue before installation day.', 7),
  ('operations', 'Installation', 'On-site build and the checks that sign it off.', 8),
  ('operations', 'Project handover', 'Handing a finished campaign back to the owning team.', 9);
