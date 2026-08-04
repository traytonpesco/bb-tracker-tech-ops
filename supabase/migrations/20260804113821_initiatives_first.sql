-- Plan v2 §4 — the initiatives-first revision.
--
-- The thing being ranked changes from a task to an initiative, and that single
-- move deletes a table. `initiatives.position` already orders every initiative,
-- so a second table holding an order for rows that carry one buys nothing.
--
-- It also relocates the one privileged verb in the product. The old argument for
-- a separate `priorities` table was that RLS gates rows and not columns, so
-- "only an admin may rank" had to be a policy on a table of its own. That still
-- holds - it just resolves differently now: there is nothing on `initiatives`
-- that a member should be allowed to write, so every write goes admin-only and
-- `position` needs no guard of its own.
--
-- Read 20260803212830_security_fixes.sql alongside this file. Two of its fixes
-- were written about `priorities` and both dissolve here rather than regress;
-- see the note under the drop.


-- ---------------------------------------------------------------------------
-- Retiring public.priorities.
--
-- Its grants, its four policies, its deferred unique constraint on `position`,
-- the priorities_set_by_idx index and its membership in supabase_realtime all
-- go with the table - none of them need separate statements.
--
-- What the security-fixes migration invested in this table, and where it lands:
--
--   * ON DELETE RESTRICT on priorities.task_id - a safety rail so a ranked task
--     could not be deleted out from under the rank. There is no longer a second
--     row to protect: the rank is a column on the row being deleted, so the
--     hazard is gone rather than unguarded.
--
--   * Admin-only hard DELETE on tasks, initiatives and documents - that was the
--     actual security fix (a cascade executes as the constraint owner and never
--     consults RLS, so any member who could delete upstream could rewrite the
--     rank). Those three policies are NOT touched here. They still describe the
--     product: the app soft-deletes through archived_at, and purging is
--     privileged. `initiatives_delete_admin` in particular is now also the
--     delete half of the admin-only write rule below.
-- ---------------------------------------------------------------------------

drop table public.priorities;


-- ---------------------------------------------------------------------------
-- The initiative lead.
--
-- Accountable for the initiative, not doing the work - that is what tasks.owner_id
-- is for. Nullable on purpose: "this bet has nobody in charge of it" is a state
-- leadership needs to see on the overview, so it has to be representable.
--
-- SET NULL rather than CASCADE, because losing the lead must not delete the
-- initiative. An initiative with no lead is a real state; a deleted initiative
-- is not the same thing at all.
-- ---------------------------------------------------------------------------

alter table public.initiatives
  add column owner_id uuid references public.profiles (id) on delete set null;

comment on column public.initiatives.owner_id is
  'The initiative lead - accountable for the bet, not the person doing the tasks. Null means nobody is leading it, which the overview renders rather than hides.';

-- Indexed for the same two reasons as every other FK here: the overview joins
-- through it on every load, and the SET NULL above scans it whenever a profile
-- is deleted. Also keeps Supabase's unindexed-FK advisor quiet.
create index initiatives_owner_id_idx on public.initiatives (owner_id);


-- ---------------------------------------------------------------------------
-- Every write to initiatives becomes admin-only.
--
-- Creating, renaming, recolouring, reordering and assigning a lead are all
-- things only an admin should do, so rather than singling out `position` the
-- whole table goes read-only for members. SELECT is untouched: everyone sees the
-- ranking, which is the point of having one.
--
-- The grants stay exactly as they are. Admins and members hold the same database
-- role (`authenticated`) and are told apart only by is_admin(), so revoking the
-- privilege would lock admins out too - the grant opens the door far enough for
-- the policy to be the thing that decides.
--
-- Two consequences worth writing down here rather than discovering in the UI:
--
--   * A denied UPDATE is not a 403. The USING clause filters the rows out before
--     anything is written, so PostgREST answers 200 with an empty array. The
--     reorder request must send `Prefer: return=representation` and treat `[]` as
--     a failure. Only the INSERT policy below produces a clean 403.
--
--   * `position` still has no unique constraint, so two initiatives can share
--     one. Deliberate: there is no cap and therefore no scarcity to protect,
--     ties break by name, and a reorder that writes a clean 1..n sequence in one
--     request never produces a tie anyway.
-- ---------------------------------------------------------------------------

drop policy initiatives_insert_authenticated on public.initiatives;
create policy initiatives_insert_admin on public.initiatives
  for insert to authenticated
  with check (public.is_admin());

-- Both halves matter: USING decides which rows may be touched, WITH CHECK
-- decides what they may become. Omitting WITH CHECK would default it to USING,
-- but stating it is cheaper than remembering that.
drop policy initiatives_update_authenticated on public.initiatives;
create policy initiatives_update_admin on public.initiatives
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- DELETE is already admin-only from the security-fixes migration
-- (initiatives_delete_admin). Left alone on purpose: recreating it here would
-- add nothing and would make this file look like it owns a rule it does not.


-- ---------------------------------------------------------------------------
-- Seed: leads on the demo initiatives.
--
-- This lives in the migration rather than in supabase/seed.sql because we
-- develop cloud-first (§5) and `supabase db push` does not re-run the seed.
-- seed.sql is updated to match so a from-scratch reset produces the same shape,
-- but this file is what actually lands on the linked project.
--
-- Joined on the deterministic seed uuid, not on email: will@bright.blue in
-- seed.sql is will@secretlab.com on cloud today, because the address changed in
-- auth and the sync_profile_email trigger correctly carried it across. The uuid
-- is the stable identifier; email is the thing that drifts.
--
-- A missing profile makes each statement a no-op instead of an error, so this
-- applies cleanly to an unseeded database too.
--
-- Initiative 7 (Platform & Infra) is deliberately left with no lead. The
-- "nobody is in charge of this" empty state has to be exercised by the seed or
-- it only ever gets looked at in production.
-- ---------------------------------------------------------------------------

update public.initiatives i
   set owner_id = p.id
  from (values
    ('10000000-0000-4000-8000-000000000001'::uuid, '00000000-0000-4000-8000-000000000001'::uuid), -- Long-Term Listings     -> Will
    ('10000000-0000-4000-8000-000000000002'::uuid, '00000000-0000-4000-8000-000000000002'::uuid), -- Retail Media           -> Charles
    ('10000000-0000-4000-8000-000000000003'::uuid, '00000000-0000-4000-8000-000000000003'::uuid), -- Exclusive Storefront   -> Jordan
    ('10000000-0000-4000-8000-000000000004'::uuid, '00000000-0000-4000-8000-000000000004'::uuid), -- Boost My Listing       -> Priya
    ('10000000-0000-4000-8000-000000000005'::uuid, '00000000-0000-4000-8000-000000000005'::uuid), -- Media Only             -> Sam
    ('10000000-0000-4000-8000-000000000006'::uuid, '00000000-0000-4000-8000-000000000002'::uuid)  -- Local & Small Business -> Charles
  ) as lead (initiative_id, profile_id)
  join public.profiles p on p.id = lead.profile_id
 where i.id = lead.initiative_id;
