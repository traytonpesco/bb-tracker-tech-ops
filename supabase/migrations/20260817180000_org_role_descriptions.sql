-- The routing page grows from four issue-category routes into the people
-- directory Visionaries maintain (PRD §3.10, §8.4): everyone on the team, a
-- short role, and what that role is supposed to be doing.
--
-- Actual work is still derived from tasks. A person owning work outside their
-- default area is credit for helping another group, not a performance score
-- (PRD §4: no disciplinary records, no individual rankings). Nothing here
-- auto-assigns or auto-moves a task — the chart still proposes and a human
-- still accepts the handoff.

alter table public.profiles
  add column role_label text not null default '',
  add column role_description text not null default '';

comment on column public.profiles.role_label is
  'The company role this account is recorded as holding. Visionary-maintained, empty until somebody writes it.';

comment on column public.profiles.role_description is
  'What this role is supposed to be doing. Compared against owned tasks so helping another area stays visible as credit, not as a score.';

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

  -- Role text is the org chart, so Visionaries may write it as well as admins.
  if (new.role_label is distinct from old.role_label
      or new.role_description is distinct from old.role_description)
     and not (public.is_admin() or public.is_visionary()) then
    raise exception 'only a Visionary or an admin may change a recorded role'
      using errcode = '42501',
            hint = 'The org chart is maintained from the Visionary lens (PRD §8.4).';
  end if;

  return new;
end;
$$;

comment on function public.enforce_profiles_is_admin_guard() is
  'Blocks non-admin changes to is_admin, can_ship and default_work_area, and non-Visionary changes to role_label and role_description.';

grant update (role_label, role_description) on table public.profiles to authenticated;
