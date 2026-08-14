-- Initiative phases: ordered buckets within one initiative. Each initiative
-- starts with a single default phase; members add and reorder phases as work
-- unfolds. Top-level tasks carry a phase_id; subtasks inherit their parent's
-- phase on read and must not store one.

create table public.initiative_phases (
  id            uuid primary key default gen_random_uuid(),
  initiative_id uuid not null references public.initiatives (id) on delete cascade,
  name          text not null check (length(trim(name)) > 0),
  position      int not null default 0,
  created_at    timestamptz not null default now()
);

comment on table public.initiative_phases is
  'Ordered phases within an initiative. Tasks (top-level only) reference one phase.';

create index initiative_phases_initiative_id_idx
  on public.initiative_phases (initiative_id);

create index initiative_phases_initiative_position_idx
  on public.initiative_phases (initiative_id, position);

alter table public.tasks
  add column phase_id uuid references public.initiative_phases (id) on delete set null;

create index tasks_phase_id_idx on public.tasks (phase_id);

-- ---------------------------------------------------------------------------
-- Backfill: one default phase per initiative, then attach existing top-level
-- tasks. Subtasks stay phaseless in the database.
-- ---------------------------------------------------------------------------

insert into public.initiative_phases (initiative_id, name, position)
select i.id, 'Phase 1', 1
  from public.initiatives i
 where not exists (
   select 1 from public.initiative_phases p where p.initiative_id = i.id
 );

update public.tasks t
   set phase_id = p.id
  from (
    select distinct on (initiative_id) id, initiative_id
      from public.initiative_phases
     order by initiative_id, position asc, name asc
  ) p
 where t.initiative_id = p.initiative_id
   and t.parent_task_id is null
   and t.phase_id is null;

-- ---------------------------------------------------------------------------
-- Default phase on every new initiative.
-- ---------------------------------------------------------------------------

create function public.seed_initiative_default_phase() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  insert into public.initiative_phases (initiative_id, name, position)
  values (new.id, 'Phase 1', 1);
  return new;
end;
$$;

comment on function public.seed_initiative_default_phase() is
  'Every initiative begins with one named phase so the phase bar is never empty.';

create trigger initiatives_seed_default_phase
  after insert on public.initiatives
  for each row execute function public.seed_initiative_default_phase();

revoke all on function public.seed_initiative_default_phase() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Extend enforce_task_depth: subtasks drop phase_id; top-level tasks without
-- one land in the initiative''s first phase.
-- ---------------------------------------------------------------------------

create or replace function public.enforce_task_depth() returns trigger
  language plpgsql
  set search_path = public
as $$
declare parent_parent uuid; parent_initiative uuid;
begin
  if new.parent_task_id is not null then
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
    new.phase_id := null;
    return new;
  end if;

  if new.phase_id is null then
    select id into new.phase_id
      from public.initiative_phases
     where initiative_id = new.initiative_id
     order by position asc, name asc
     limit 1;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: same transparency model as tasks — everyone signed in may read and
-- write phases within an initiative they can already see.
-- ---------------------------------------------------------------------------

revoke all on table public.initiative_phases from anon, authenticated;

grant select, insert, update, delete on table public.initiative_phases to authenticated;

grant all on table public.initiative_phases to service_role;

alter table public.initiative_phases enable row level security;

create policy initiative_phases_select_authenticated on public.initiative_phases
  for select to authenticated using (true);

create policy initiative_phases_insert_authenticated on public.initiative_phases
  for insert to authenticated with check (true);

create policy initiative_phases_update_authenticated on public.initiative_phases
  for update to authenticated using (true) with check (true);

create policy initiative_phases_delete_authenticated on public.initiative_phases
  for delete to authenticated using (true);
