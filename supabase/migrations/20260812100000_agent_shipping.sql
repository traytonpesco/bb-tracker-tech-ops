-- Autonomous shipping. An accepted feature request hands itself to a Cursor cloud
-- agent, which implements it, verifies it in a real browser, and opens a PR that
-- merges itself when its own QA passes.
--
-- Two pieces here:
--   1. `profiles.can_ship` — the capability to spend money and put code in main.
--      Deliberately NOT a second role tier. INVARIANTS §4/§6 says admin is the only
--      role distinction, and this does not challenge that: it is a capability flag
--      on the same table, guarded by the same trigger, and it grants nothing an
--      admin can already do through the app.
--   2. `feature_request_runs` — one row per launch. The queue is everyone's, so the
--      runs are readable by everyone; nobody but the server writes them, because
--      status is a claim about a machine somewhere else and the browser has no
--      standing to make it.

-- ---------------------------------------------------------------------------
-- 1. The capability
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column can_ship boolean not null default false;

comment on column public.profiles.can_ship is
  'May accept a feature request and launch a cloud agent that ships it to main. A capability, not a role - see the migration header. Writes are gated by the enforce_profiles_is_admin_guard trigger, same as is_admin.';

create function public.can_ship() returns boolean
  language sql
  security definer
  stable
  set search_path = public
as $$
  select coalesce((select can_ship from public.profiles where id = auth.uid()), false)
$$;

comment on function public.can_ship() is
  'True when the calling user may launch shipping agents. SECURITY DEFINER to avoid recursive RLS on profiles, exactly like is_admin().';

grant execute on function public.can_ship() to authenticated, service_role;

-- The existing guard already owns "which columns of profiles may a caller move".
-- Extending it keeps that answer in one place; a second trigger on the same table
-- would mean two places to look when a write is refused. The name still says
-- is_admin because INVARIANTS names it and renaming would silently orphan that
-- reference - the comment carries the truth.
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

  return new;
end;
$$;

comment on function public.enforce_profiles_is_admin_guard() is
  'Blocks non-admin changes to profiles.is_admin and profiles.can_ship. Note this fires for service_role too - see the hint on the exception for the first-admin bootstrap.';

-- authenticated already holds UPDATE on the whole profiles table (see the grants in
-- 20260803210415); the trigger is what stands in front of both flags. Nothing to
-- grant here - noted so the absence does not read like an oversight.

-- ---------------------------------------------------------------------------
-- 2. The runs
-- ---------------------------------------------------------------------------

create table public.feature_request_runs (
  id                 uuid primary key default gen_random_uuid(),
  feature_request_id uuid not null references public.feature_requests (id) on delete cascade,
  launched_by        uuid references public.profiles (id) on delete set null,
  -- queued      accepted, not yet handed to Cursor
  -- running     the agent is planning, implementing or QAing - Cursor is the
  --             authority on which, and collapsing them here avoids inventing a
  --             state machine that has to track theirs
  -- needs_attention  the agent stopped without a green QA, or the retry burned
  -- shipped     QA passed, PR merged, main deploying
  -- failed      the launch or the API call itself broke
  -- cancelled   a human pulled it
  status             text not null default 'queued'
                       check (status in ('queued', 'running', 'needs_attention', 'shipped', 'failed', 'cancelled')),
  -- 1 on launch, 2 after the single QA-failure retry. There is no attempt 3:
  -- unbounded retry is how an agent spends a weekend on a task it cannot do.
  attempt            int not null default 1 check (attempt between 1 and 2),
  cursor_agent_id    text,
  cursor_run_id      text,
  -- Which model the orchestrator actually delegated to, as reported by the agent.
  -- Recorded rather than chosen here: the routing decision belongs to the agent
  -- that can see the diff, not to the button that launched it.
  model              text,
  branch             text,
  pr_url             text,
  -- The agent's own account of what it did and what its browser QA saw.
  summary            text,
  qa_notes           text,
  error              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  finished_at        timestamptz
);

comment on table public.feature_request_runs is
  'One cloud-agent run per accepted feature request. Written only by the server (service_role) - status is a claim about a remote machine, so the browser never asserts it.';

create index feature_request_runs_request_idx
  on public.feature_request_runs (feature_request_id, created_at desc);

-- The sync job asks "what is still moving" on every tick, and that is the only
-- hot read on this table.
create index feature_request_runs_open_idx
  on public.feature_request_runs (status)
  where status in ('queued', 'running');

-- One live run per request. Without this, a double-click on Accept buys two agents
-- editing the same repo and two PRs that conflict with each other.
create unique index feature_request_runs_one_open_per_request
  on public.feature_request_runs (feature_request_id)
  where status in ('queued', 'running');

create trigger feature_request_runs_touch_updated_at
  before update on public.feature_request_runs
  for each row execute function public.touch_updated_at();

revoke all on table public.feature_request_runs from anon, authenticated;

-- Read only. Launching goes through /api/agents/launch, which checks can_ship()
-- and writes with the service key - so there is no client-side insert to gate.
grant select on table public.feature_request_runs to authenticated;

grant all on table public.feature_request_runs to service_role;

alter table public.feature_request_runs enable row level security;

-- Everyone signed in watches the build, same as everyone signed in sees the queue.
create policy feature_request_runs_select on public.feature_request_runs
  for select to authenticated
  using (true);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.feature_request_runs;
  end if;
end;
$$;
