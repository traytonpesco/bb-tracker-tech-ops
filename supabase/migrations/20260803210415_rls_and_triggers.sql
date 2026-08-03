-- Plan v2 §4 — RLS, functions and triggers.
--
-- The permission model in one paragraph: this is an internal tool, so every
-- authenticated user can read everything and write tasks, initiatives and
-- documents. Exactly two things are privileged, and both are enforced here in
-- the database rather than in the UI:
--
--   1. Only an admin may write `priorities` (the CEO's stack rank). This is one
--      RLS policy set on one table, which is why the rank lives in its own table.
--   2. Only an admin may change `profiles.is_admin`. RLS is row-scoped and cannot
--      protect a single column, so that one is a BEFORE UPDATE trigger.
--
-- The `anon` role gets nothing: no policies, and its default table grants are
-- revoked below. The previous architecture shipped an "anon full access" policy;
-- that must not reappear.


-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Is the calling user an admin? SECURITY DEFINER so that policies on other
-- tables can ask this question without triggering RLS recursion on profiles
-- (a policy that selects from profiles would re-evaluate profiles' own policies).
create function public.is_admin() returns boolean
  language sql
  security definer
  stable
  set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

comment on function public.is_admin() is
  'True when the calling user is an admin. SECURITY DEFINER to avoid recursive RLS on profiles.';

-- Mirror a new auth user into public.profiles.
-- SECURITY DEFINER because the insert happens under supabase_auth_admin, which
-- has no rights on the public schema.
create function public.handle_new_user() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  -- Auth is email magic-link only, so this should never be null. Skip rather
  -- than abort the signup if some other provider is ever enabled: profiles.email
  -- is NOT NULL and a failure here would roll back the auth.users insert.
  if new.email is null then
    return new;
  end if;

  insert into public.profiles (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Keep updated_at honest without trusting the client to send it.
create function public.touch_updated_at() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Trap #1 from §4: RLS is row-scoped, so the policy that lets a user edit their
-- own profile would also let them set their own is_admin. A policy cannot
-- protect a single column; this trigger can.
--
-- Deliberately NOT security definer: it needs current_user to be the caller's
-- role (`authenticated` under PostgREST), not the function owner.
create function public.enforce_profiles_is_admin_guard() returns trigger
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

  return new;
end;
$$;

comment on function public.enforce_profiles_is_admin_guard() is
  'Blocks non-admin changes to profiles.is_admin. Note this fires for service_role too - see the hint on the exception for the first-admin bootstrap.';


-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger enforce_profiles_is_admin_guard
  before update on public.profiles
  for each row execute function public.enforce_profiles_is_admin_guard();

create trigger tasks_touch_updated_at
  before update on public.tasks
  for each row execute function public.touch_updated_at();

create trigger documents_touch_updated_at
  before update on public.documents
  for each row execute function public.touch_updated_at();


-- ---------------------------------------------------------------------------
-- Grants
--
-- This project's config.toml leaves `auto_expose_new_tables` unset, which is the
-- current cloud default: new tables in `public` are NOT auto-granted to the API
-- roles. So the grants below are load-bearing, not decorative - without them
-- PostgREST returns "permission denied" no matter what the policies say.
--
-- The default grant set still hands anon and authenticated TRUNCATE/REFERENCES/
-- TRIGGER/MAINTAIN, so revoke everything first and grant back only DML. TRUNCATE
-- in particular is not subject to row level security.
-- ---------------------------------------------------------------------------

revoke all on table
  public.profiles, public.initiatives, public.tasks,
  public.priorities, public.documents, public.task_documents
  from anon, authenticated;

grant select, insert, update, delete on table
  public.initiatives, public.tasks, public.documents, public.task_documents
  to authenticated;

-- Writes are additionally gated on is_admin() by the policies below; the grant
-- only opens the door far enough for the policy to be the thing that decides.
grant select, insert, update, delete on table public.priorities to authenticated;

-- No insert or delete on profiles for anyone: rows arrive via the auth trigger
-- and leave via the cascade from auth.users.
grant select, update on table public.profiles to authenticated;

grant all on table
  public.profiles, public.initiatives, public.tasks,
  public.priorities, public.documents, public.task_documents
  to service_role;

-- Function execute is not granted to PUBLIC by this project's default
-- privileges, so is_admin() has to be handed to the roles whose policies call it.
grant execute on function public.is_admin() to authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.handle_new_user() to supabase_auth_admin;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- Row level security
--
-- Every policy below names `to authenticated` explicitly. There is intentionally
-- no policy for `anon`, and none of these are `to public`: with RLS on and no
-- matching policy, anon reads and writes return zero rows / are rejected.
--
-- auth.uid() is wrapped in a scalar subquery so the planner evaluates it once
-- per statement instead of once per row.
-- ---------------------------------------------------------------------------

alter table public.profiles       enable row level security;
alter table public.initiatives    enable row level security;
alter table public.tasks          enable row level security;
alter table public.priorities     enable row level security;
alter table public.documents      enable row level security;
alter table public.task_documents enable row level security;

-- profiles: everyone reads (the Snapshot renders a face on every row).
create policy profiles_select_authenticated on public.profiles
  for select to authenticated
  using (true);

-- A user may edit their own row. The is_admin column is guarded by the trigger
-- above, not by this policy.
create policy profiles_update_self on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- An admin may edit anyone's row. Required by the /people screen (§7: "Team
-- list, toggle admin, invite") - without it no admin could ever promote a second
-- admin, and the is_admin() branch of the guard trigger would be unreachable.
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- initiatives / tasks / documents / task_documents: full read+write for any
-- authenticated user. Transparency is the product (§4).
create policy initiatives_select_authenticated on public.initiatives
  for select to authenticated using (true);
create policy initiatives_insert_authenticated on public.initiatives
  for insert to authenticated with check (true);
create policy initiatives_update_authenticated on public.initiatives
  for update to authenticated using (true) with check (true);
create policy initiatives_delete_authenticated on public.initiatives
  for delete to authenticated using (true);

create policy tasks_select_authenticated on public.tasks
  for select to authenticated using (true);
create policy tasks_insert_authenticated on public.tasks
  for insert to authenticated with check (true);
create policy tasks_update_authenticated on public.tasks
  for update to authenticated using (true) with check (true);
create policy tasks_delete_authenticated on public.tasks
  for delete to authenticated using (true);

create policy documents_select_authenticated on public.documents
  for select to authenticated using (true);
create policy documents_insert_authenticated on public.documents
  for insert to authenticated with check (true);
create policy documents_update_authenticated on public.documents
  for update to authenticated using (true) with check (true);
create policy documents_delete_authenticated on public.documents
  for delete to authenticated using (true);

create policy task_documents_select_authenticated on public.task_documents
  for select to authenticated using (true);
create policy task_documents_insert_authenticated on public.task_documents
  for insert to authenticated with check (true);
create policy task_documents_update_authenticated on public.task_documents
  for update to authenticated using (true) with check (true);
create policy task_documents_delete_authenticated on public.task_documents
  for delete to authenticated using (true);

-- priorities: THE central permission rule. Everyone sees the rank; only the CEO
-- sets it. Written as four separate policies rather than one `for all` so that
-- the read path cannot accidentally inherit the admin predicate and so that a
-- reviewer can see each verb's gate on its own line.
create policy priorities_select_authenticated on public.priorities
  for select to authenticated
  using (true);

create policy priorities_insert_admin on public.priorities
  for insert to authenticated
  with check (public.is_admin());

-- Both halves matter: USING decides which rows may be touched, WITH CHECK
-- decides what they may become. Omitting WITH CHECK on an UPDATE policy defaults
-- it to the USING expression, but stating it is cheaper than remembering that.
create policy priorities_update_admin on public.priorities
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy priorities_delete_admin on public.priorities
  for delete to authenticated
  using (public.is_admin());


-- ---------------------------------------------------------------------------
-- Realtime
--
-- §6: a subscription per table invalidates the TanStack Query cache. Realtime
-- applies the policies above per subscriber, so this exposes nothing that a
-- plain select would not.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.profiles, public.initiatives, public.tasks,
      public.priorities, public.documents, public.task_documents;
  end if;
end;
$$;
