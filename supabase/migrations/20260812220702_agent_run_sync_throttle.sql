-- Throttling the poll that advances agent runs.
--
-- `/api/agents/sync` is callable by anyone signed in, deliberately: the browser
-- drives it every 20 seconds while a run is live. Every call spent one Cursor
-- `getRun` per open run plus GitHub reads, with nothing between a tight loop and
-- our rate limit at Cursor - we have already watched Cursor answer with a GitHub
-- 429. Worse, two overlapping calls could both read the same run in a terminal
-- failed state and both send the one permitted retry, buying two agents.
--
-- Both problems are one problem: nothing owned a run for the length of a tick.
-- `last_synced_at` plus a conditional UPDATE is that ownership. Whoever moves the
-- column wins the run for the window; everyone else is told the run is throttled
-- and does not talk to Cursor at all.

alter table public.feature_request_runs
  add column last_synced_at timestamptz;

comment on column public.feature_request_runs.last_synced_at is
  'When a sync caller last claimed this run. Nullable with no default so a fresh run is claimable immediately. Moved only through claim_run_for_sync().';

-- The claim has to be one statement. Read-then-write from the API would leave the
-- same window it is meant to close: under READ COMMITTED the second caller blocks
-- on the row lock, re-evaluates the predicate against the row the first one just
-- wrote, and comes back with nothing - which is the whole guarantee.
--
-- `now()` is read here rather than passed in because the callers are however many
-- serverless instances in however many regions, and a window compared against
-- their clocks is a window with no single meaning.
create function public.claim_run_for_sync(run_id uuid, min_interval interval)
  returns boolean
  language sql
  volatile
  set search_path = public
as $$
  with claimed as (
    update public.feature_request_runs
       set last_synced_at = now()
     where id = claim_run_for_sync.run_id
       and (last_synced_at is null
            or last_synced_at < now() - claim_run_for_sync.min_interval)
    returning id
  )
  select exists (select 1 from claimed);
$$;

comment on function public.claim_run_for_sync(uuid, interval) is
  'Atomically claims a run for one sync tick. True means the caller owns it and may spend Cursor and GitHub calls on it; false means someone else holds it for the rest of the window. Server-only.';

-- SECURITY INVOKER on purpose. Only the service key calls this, and that role
-- already holds the write it performs, so a definer here would hand out an update
-- to `feature_request_runs` that RLS could no longer constrain - and holding this
-- column forward is how you stop a run being advanced at all. EXECUTE defaults to
-- PUBLIC, so the revoke is the part that matters.
revoke all on function public.claim_run_for_sync(uuid, interval) from public, anon, authenticated;
grant execute on function public.claim_run_for_sync(uuid, interval) to service_role;
