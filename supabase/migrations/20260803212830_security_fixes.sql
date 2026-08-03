-- Security review remediation.
--
-- The two migrations before this one are left as they were written, including
-- their mistakes, so the history stays reviewable. Everything here is a
-- correction on top of them.
--
-- The finding that reframed the rest: public signup was enabled, so "any
-- authenticated user" did not mean "a colleague" - it meant anyone on the
-- internet who could call /auth/v1/signup. Signup is turned off in
-- supabase/config.toml alongside this migration; the fixes below assume the
-- attacker could be a stranger holding a valid token, which is the assumption
-- the first pass should have made.


-- ---------------------------------------------------------------------------
-- CRITICAL: cascade deletes routed around the priorities policy.
--
-- Reviewer's exploit: a self-registered outsider called DELETE /rest/v1/tasks on
-- the position-1 task and its priorities row went with it, because a foreign key
-- cascade executes as the constraint owner and never consults RLS. Deleting an
-- initiative did the same thing one level further out (priorities 9 -> 7). The
-- CEO's rank was editable by anyone who could delete a row anywhere upstream of it.
--
-- Two independent changes, doing different jobs:
--
--   1. Hard DELETE on tasks and initiatives becomes admin-only. This is the
--      security fix: it means the only people who can reach priorities through a
--      cascade are the people already allowed to rewrite the rank directly. It
--      is also what the product describes - the app soft-deletes through
--      archived_at, which is an UPDATE and stays with members, and /archive's
--      purge is a privileged act.
--
--   2. priorities.task_id becomes ON DELETE RESTRICT. This is a safety rail
--      rather than a security control - an admin can still unrank and then
--      delete, they just cannot do it by accident in one step.
-- ---------------------------------------------------------------------------

drop policy tasks_delete_authenticated on public.tasks;
create policy tasks_delete_admin on public.tasks
  for delete to authenticated
  using (public.is_admin());

drop policy initiatives_delete_authenticated on public.initiatives;
create policy initiatives_delete_admin on public.initiatives
  for delete to authenticated
  using (public.is_admin());

-- documents: same treatment. Not for the cascade reason - documents have no
-- foreign key path to priorities, so there is no rank to protect here - but
-- because a hard delete destroys the body irrecoverably and cascades away every
-- task_documents link that referenced it, and because documents carry
-- archived_at for exactly this purpose. Purging is one privileged verb across
-- the whole app rather than a rule that holds for tasks and not for docs.
drop policy documents_delete_authenticated on public.documents;
create policy documents_delete_admin on public.documents
  for delete to authenticated
  using (public.is_admin());

-- task_documents deliberately keeps its member DELETE policy. Deleting a link
-- row is "detach this document from this task" - an ordinary edit, reversible by
-- re-inserting the same pair, destroying no content and reaching no other table.
-- Restricting it would make members unable to correct a mis-attached document
-- while still being able to attach one, which is over-restriction with nothing
-- bought for it.

-- The DELETE grants stay in place on all of these. Admins and members hold the
-- same database role (`authenticated`) and are told apart only by is_admin(), so
-- revoking the privilege would lock admins out too. The policy has to be the gate.

alter table public.priorities
  drop constraint priorities_task_id_fkey;

alter table public.priorities
  add constraint priorities_task_id_fkey
  foreign key (task_id) references public.tasks (id) on delete restrict;

comment on constraint priorities_task_id_fkey on public.priorities is
  'RESTRICT, not CASCADE: a ranked task cannot be deleted out from under the rank. Unrank first, then delete. Purging a ranked task therefore takes two statements.';


-- ---------------------------------------------------------------------------
-- MEDIUM: members could rewrite profiles.email and break the auth.users mirror.
--
-- RLS cannot express "every column except this one", but column-level grants
-- can. Blanket UPDATE comes off; name and is_admin go back on.
--
-- is_admin has to stay grantable at the column level or an admin could not
-- promote anyone through the API. The privilege only opens the door - the
-- enforce_profiles_is_admin_guard trigger from the previous migration is what
-- decides who may walk through it, and it is unchanged.
-- ---------------------------------------------------------------------------

revoke update on table public.profiles from authenticated;
grant update (name, is_admin) on table public.profiles to authenticated;

-- With profiles.email now unwritable from the API, the mirror can still drift if
-- someone changes their address in auth: nothing would carry the new value
-- across. Since profiles.email is UNIQUE NOT NULL, a stale row would also block
-- a future user from ever taking that address. Keep the two in step.
create function public.sync_profile_email() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if new.email is null then
    raise exception 'auth user % cannot drop its email: public.profiles.email is not null', new.id
      using errcode = '23502';
  end if;

  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (new.email is distinct from old.email)
  execute function public.sync_profile_email();


-- ---------------------------------------------------------------------------
-- INFORMATIONAL: handle_new_user skipped users with no email.
--
-- It returned early, which would have left an auth user with a valid session and
-- no profile row. That user would still read every task in the company, because
-- the SELECT policies key off `authenticated` and not off having a profile, while
-- being invisible in the People list and unable to own anything. Silent partial
-- state is the worst of the three options; fail closed instead and let the signup
-- itself fail, loudly, at the moment someone enables an email-optional provider.
--
-- This cannot fire today: signup is off, magic link is the only method, and the
-- one external provider in config.toml is disabled with email_optional = false.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if new.email is null then
    raise exception 'cannot mirror auth user % into public.profiles: no email address', new.id
      using errcode = '23502',
            hint = 'This app is email magic-link only. If an email-optional auth provider is ever enabled, decide what identity a profile row should carry before turning it on.';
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


-- ---------------------------------------------------------------------------
-- LOW: is_admin() was executable by PUBLIC, and the comment claiming otherwise.
--
-- Correcting the record, because the previous migration says the opposite and
-- that file is staying as written: EXECUTE on a new function IS granted to
-- PUBLIC by default. Granting it to authenticated and service_role, as that
-- migration did, materialised the ACL as {=X, postgres=X, authenticated=X,
-- service_role=X} - and the leading `=X` is PUBLIC. anon inherited it and could
-- call POST /rest/v1/rpc/is_admin for a 200. The comment reading "Function
-- execute is not granted to PUBLIC by this project's default privileges" was
-- describing ALTER DEFAULT PRIVILEGES for the postgres role, which is a
-- different thing and was misread.
--
-- What it leaked was small - is_admin() returns false with no JWT - but the
-- function is the linchpin of every admin policy and should not be part of the
-- public API surface.
--
-- The three trigger functions get the same treatment. They return `trigger`, so
-- PostgREST will not expose them and Postgres refuses a direct call, but the
-- grant is still not something to leave lying around. Trigger functions do not
-- need EXECUTE at fire time - PostgreSQL checks that once, against the creator,
-- at CREATE TRIGGER - which the tests after this migration confirm rather than
-- assume.
-- ---------------------------------------------------------------------------

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.enforce_profiles_is_admin_guard() from public, anon, authenticated;
revoke all on function public.sync_profile_email() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.handle_new_user() to supabase_auth_admin;
    grant execute on function public.sync_profile_email() to supabase_auth_admin;
  end if;
end;
$$;

comment on function public.is_admin() is
  'True when the calling user is an admin. SECURITY DEFINER to avoid recursive RLS on profiles. EXECUTE is deliberately revoked from PUBLIC and anon - only authenticated and service_role may call it.';
