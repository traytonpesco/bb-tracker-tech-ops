-- Who assigned the current owner. Set by trigger from auth.uid() whenever
-- owner_id is written — not a client-supplied claim (same pattern as task_notes
-- author_id, but automatic rather than form-scoped).

alter table public.tasks
  add column assigned_by uuid references public.profiles (id) on delete set null;

comment on column public.tasks.assigned_by is
  'Profile of whoever last set owner_id. Cleared when owner_id is cleared.';

create index tasks_assigned_by_idx on public.tasks (assigned_by);

create or replace function public.set_task_assigned_by()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if TG_OP = 'INSERT' then
    if NEW.owner_id is not null then
      NEW.assigned_by := (select auth.uid());
    end if;
  elsif TG_OP = 'UPDATE' then
    if NEW.owner_id is distinct from OLD.owner_id then
      NEW.assigned_by := case
        when NEW.owner_id is null then null
        else (select auth.uid())
      end;
    end if;
  end if;
  return NEW;
end;
$$;

comment on function public.set_task_assigned_by() is
  'Keeps assigned_by in sync with owner_id using the session, so reassignment is attributable.';

create trigger tasks_set_assigned_by
  before insert or update of owner_id on public.tasks
  for each row
  execute function public.set_task_assigned_by();
