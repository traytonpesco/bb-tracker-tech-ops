-- Finishes the revoke that 20260813150000 started, on the two functions that
-- migration itself created.
--
-- It took `PUBLIC` back off `can_ship()` and `set_task_assigned_by()` and then
-- added two SECURITY DEFINER functions of its own, which Postgres duly handed to
-- `PUBLIC` under exactly the default the migration's own comment was complaining
-- about. Supabase's security advisor is what noticed; it is worth running after
-- any migration that adds a function, because this default is easy to write past.
--
-- Neither is dangerous to call: both are trigger functions, so reaching one
-- through `/rest/v1/rpc/` gets a "trigger functions can only be called as
-- triggers" error rather than any behaviour. That is an argument about today's
-- function bodies, not about the grant, and the grant is what the next person
-- inherits.
revoke all on function public.enforce_verified_google_signup() from public, anon, authenticated;
revoke all on function public.enforce_email_change_domain() from public, anon, authenticated;

-- `can_ship()` had no business being reachable by `authenticated` either. Nothing
-- signed in calls it: no RLS policy references it (unlike `is_admin()`, which
-- seven of them do and which therefore has to keep its grant), and the two places
-- that ask the question — `/api/agents/launch` and `/api/agents/sync` — read
-- `profiles.can_ship` through the service role instead. A capability check that
-- only the server performs only the server needs to be able to run.
revoke all on function public.can_ship() from public, anon, authenticated;
grant execute on function public.can_ship() to service_role;
