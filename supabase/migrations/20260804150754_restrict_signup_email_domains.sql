-- Domain allow-list for self-service signup.
--
-- `[auth] enable_signup = true` (pushed 2026-08-04) opened signup to any email in
-- order to get a Vercel-independent deploy working without manual invites. Fully
-- open was a stopgap: every RLS policy grants `authenticated` read of the entire
-- company (INVARIANTS.md, "Everyone signed in sees everything"), so an arbitrary
-- stranger who finds the URL could self-register and see it all. This closes that
-- gap without going back to invite-only: anyone at an allowed company domain can
-- still sign up with no admin action, everyone else is rejected.
--
-- Enforced with a BEFORE INSERT trigger on auth.users, not in application code or
-- in handle_new_user's AFTER INSERT trigger, so that a rejection prevents the
-- auth.users row from ever being created at all (an exception raised from an
-- AFTER trigger would still roll the insert back, but leaving the check on the
-- earliest possible trigger keeps the intent obvious from the trigger's name).
--
-- The allow-list lives in this function body, not a table, because it changes
-- rarely and a table would need its own RLS story for who may edit it. If it
-- needs to grow past a couple of domains, promote it to a table then.

create function public.enforce_allowed_signup_domain() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  allowed_domains text[] := array['bright.blue', 'secretlab.com'];
  domain text;
begin
  if new.email is null then
    return new;
  end if;

  domain := lower(split_part(new.email, '@', 2));

  if domain = any (allowed_domains) then
    return new;
  end if;

  raise exception 'signups are restricted to % addresses', array_to_string(allowed_domains, ', ')
    using errcode = '42501',
          hint = 'Only @bright.blue and @secretlab.com addresses may self-register. Add other users manually via the Supabase dashboard (Authentication -> Users -> Add user).';
end;
$$;

comment on function public.enforce_allowed_signup_domain() is
  'Blocks auth.users inserts whose email domain is not on the allow-list. SECURITY DEFINER because it runs during signup, before the new user has any privileges of its own.';

create trigger enforce_allowed_signup_domain
  before insert on auth.users
  for each row execute function public.enforce_allowed_signup_domain();
