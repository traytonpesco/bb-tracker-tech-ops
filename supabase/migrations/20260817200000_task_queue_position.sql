-- Personal queue order (PRD §7.1, plan §11.2). The person lens numbers a
-- teammate's open work 1..n, and dragging a row is how that order is set.
--
-- Null means "nobody has ordered this yet" and the lens falls back to its
-- implicit rule (urgent first, then due date). A drag writes a clean 1..n
-- snapshot across the person's open queue, so positioned rows never need
-- fractional indexing and the order has exactly one source of truth.
--
-- This is not a fifth status and not a second date: it answers "what should
-- this person do first" and nothing else.

alter table public.tasks
  add column queue_position int;

comment on column public.tasks.queue_position is
  '1-based position in the owner''s personal queue, set by dragging on /who. Null until first ordered; the lens falls back to urgent-then-due-date for unordered rows.';

-- Reassigning a task makes it a new arrival in somebody else's queue: its old
-- position said something about the previous owner's priorities, not the new
-- one's, so it goes back to the implicit rule until somebody drags it.
create or replace function public.clear_queue_position_on_owner_change()
returns trigger
language plpgsql
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    new.queue_position := null;
  end if;
  return new;
end;
$$;

create trigger tasks_clear_queue_position_on_owner_change
  before update on public.tasks
  for each row execute function public.clear_queue_position_on_owner_change();
