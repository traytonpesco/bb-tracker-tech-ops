-- The access boundary, moved from "which domain did you type" to "which domain
-- did Google vouch for".
--
-- What it replaces (20260804150754_restrict_signup_email_domains.sql) checked
-- only the string in new.email. That was the right check for the login flow of
-- the day, where the client sent an address and a password everyone shared: the
-- domain was the only fact anyone had. It is the wrong check now, because the
-- address is no longer a claim the client makes. Google asserts it, having
-- already proven the user can sign in to it, and an assertion that survives the
-- OAuth exchange is worth something the typed string never was.
--
-- So the rule tightens on both axes at once. `secretlab.com` leaves the
-- allow-list, since the one account on it is named explicitly below instead of
-- letting the whole domain through. And a new user must arrive via Google —
-- @bright.blue alone is no longer enough, because without a provider check
-- anyone could still POST a password signup for a colleague's address and be
-- them.
--
-- This is the entire boundary, not a second opinion on one. The External Google
-- app proves control of an address; it cannot prove the address is still a live
-- bright.blue directory account, because proving that would need an Internal
-- Workspace app and Workspace administration we do not have. Nothing upstream of
-- this trigger enforces the domain. Removing it opens the app to any Google
-- account on earth, and every RLS policy grants `authenticated` read of the
-- entire company (INVARIANTS.md, "Everyone signed in sees everything").
--
-- It lives in a BEFORE INSERT trigger, not in the client and not in a Supabase
-- Before-User-Created hook, because a trigger is the only layer that cannot be
-- gone around. It fires for the admin API and the service role too — that is
-- deliberate, and it is why scripts/create-qa-user.mjs has to explain itself.

-- The break-glass administrator. Not on @bright.blue, therefore permanently
-- unable to use Google, therefore the one address that has to survive this rule
-- to exist at all. It is spelled out here rather than left as a domain so that
-- the exception is one account and not one company.
--
-- In practice this branch is unreachable: the account already exists, and the
-- unique constraint on auth.users.email refuses a second one. It is here so that
-- recreating break-glass after a catastrophe is a signup rather than a
-- drop-the-trigger operation. The residual risk is honest and worth naming — if
-- that account is ever deleted, this address becomes registerable by whoever
-- reaches it first, and they would land as an ordinary member with read access
-- to everything. Delete the account and you should delete this line with it.
create function public.break_glass_email() returns text
  language sql
  immutable
  set search_path = ''
as $$
  select 'will@secretlab.com'::text
$$;

comment on function public.break_glass_email() is
  'The single address exempt from the Google-only signup boundary. A function rather than a literal so the signup and email-change guards cannot drift apart.';

revoke all on function public.break_glass_email() from public, anon, authenticated;

create function public.enforce_verified_google_signup() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  -- GoTrue stamps the provider onto the user row in the same insert, before any
  -- auth.identities row exists. Reading identities from a BEFORE INSERT trigger
  -- on auth.users would find nothing and pass everyone.
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', '');
  email_domain text := lower(split_part(coalesce(new.email, ''), '@', 2));
begin
  if lower(coalesce(new.email, '')) = public.break_glass_email() then
    return new;
  end if;

  if provider = 'google' and email_domain = 'bright.blue' then
    return new;
  end if;

  raise exception 'new accounts must be @bright.blue Google identities (got provider %, domain %)', quote_literal(provider), quote_literal(email_domain)
    using errcode = '42501',
          hint = 'Sign in with Continue with Google using an @bright.blue work account. Password signup is closed.';
end;
$$;

comment on function public.enforce_verified_google_signup() is
  'Blocks auth.users inserts that are not a Google identity at @bright.blue. SECURITY DEFINER because it runs during signup, before the new user has any privileges of its own.';

-- An account whose address can be moved is an account whose recovery can be
-- redirected: point the email at a mailbox you control, then take the password
-- reset. It is also the way around the insert guard above, since a user created
-- inside the boundary could otherwise walk out of it. Both endpoints of the move
-- have to stay inside.
--
-- Guarding new.email alone would be too late. `double_confirm_changes = true`
-- parks the requested address in email_change and only promotes it to email once
-- confirmed, so the request would be accepted, the confirmation sent, and the
-- refusal delivered at the last step — a confusing failure, and one that has
-- already put the target address in front of the user.
create function public.enforce_email_change_domain() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  requested text := lower(coalesce(nullif(new.email_change, ''), new.email, ''));
  email_domain text := lower(split_part(requested, '@', 2));
begin
  if requested = lower(coalesce(old.email, '')) and new.email_change is not distinct from old.email_change then
    return new;
  end if;

  if requested = public.break_glass_email() or email_domain = 'bright.blue' then
    return new;
  end if;

  raise exception 'an account address must stay @bright.blue (got %)', quote_literal(requested)
    using errcode = '42501',
          hint = 'Ask an admin if this account genuinely needs to move off the company domain.';
end;
$$;

comment on function public.enforce_email_change_domain() is
  'Blocks moving an existing auth.users row to an address outside @bright.blue, which would otherwise redirect account recovery off the company domain.';

drop trigger if exists enforce_allowed_signup_domain on auth.users;
drop function if exists public.enforce_allowed_signup_domain();

create trigger enforce_verified_google_signup
  before insert on auth.users
  for each row execute function public.enforce_verified_google_signup();

create trigger enforce_email_change_domain
  before update of email, email_change on auth.users
  for each row execute function public.enforce_email_change_domain();

-- Postgres grants EXECUTE on a new function to PUBLIC by default, and nothing in
-- the earlier migrations took it back. `can_ship()` is the check standing between
-- a member and an endpoint that spends money, and `set_task_assigned_by()` is a
-- trigger function that has no business being callable at all. Neither is
-- exploitable on its own — can_ship() reads auth.uid() and answers false for a
-- caller who is nobody, and a trigger function called directly errors on the
-- missing trigger context — but a SECURITY DEFINER function reachable by `anon`
-- is a standing invitation to the next person who adds an argument to it.
revoke all on function public.can_ship() from public, anon;
grant execute on function public.can_ship() to authenticated, service_role;

revoke all on function public.set_task_assigned_by() from public, anon, authenticated;
