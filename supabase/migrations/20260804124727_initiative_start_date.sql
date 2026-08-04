-- Plan v2 §11.1 — a start date on initiatives, so `/` can draw a timeline.
--
-- This is a deliberate partial reversal of §3, which deleted `startDate` on the
-- grounds that "nobody maintains it, and one date per task is what makes both the
-- Snapshot and the calendar legible." That reasoning is about per-row maintenance
-- load, and it is still correct where it was aimed: twenty-two task start dates
-- rot inside a fortnight, and a Gantt drawn from rotten spans is worse than no
-- Gantt because it looks authoritative while being wrong.
--
-- It does not reach this far up the hierarchy. There are seven initiatives, every
-- write to `initiatives` is already admin-only, and the admin is the one person
-- with a reason to care when a bet starts. So the column lands here and nowhere
-- else. **Do not add the matching column to `tasks`** - that is where the field
-- rots, and a task keeps exactly one date by design.
--
-- No policy work: `initiatives_insert_admin` / `initiatives_update_admin` from
-- 20260804113821_initiatives_first.sql are table-wide, so this column inherits the
-- gate it should have the moment it exists. Nothing to grant either - the column
-- privileges on `initiatives` are table-level, not per-column.

alter table public.initiatives
  add column start_date date;

comment on column public.initiatives.start_date is
  'Optional left edge of the timeline bar on / (plan §11.1). Nullable on purpose: when unset the bar is derived from the earliest due date among the initiative''s tasks, so the timeline works before anyone types anything and a typed value is a correction rather than a prerequisite. Deliberately absent from public.tasks - see §3.';


-- Seed: give the ranked initiatives a start date so the timeline has spans to
-- draw on a fresh read, and leave one without so the derived-span fallback is
-- exercised rather than merely written.
--
-- Joined on the deterministic seed uuids rather than on name or email. The admin's
-- address has already drifted once on cloud (seed created will@bright.blue; the
-- live profile is will@secretlab.com, carried across correctly by
-- sync_profile_email), and a value-matched update would silently no-op on exactly
-- the rows that matter. Every statement here is a no-op against an unseeded
-- database rather than an error.

update public.initiatives set start_date = date '2026-07-14'
  where id = '10000000-0000-4000-8000-000000000001' and start_date is null;

update public.initiatives set start_date = date '2026-07-21'
  where id = '10000000-0000-4000-8000-000000000002' and start_date is null;

update public.initiatives set start_date = date '2026-07-07'
  where id = '10000000-0000-4000-8000-000000000003' and start_date is null;

update public.initiatives set start_date = date '2026-08-03'
  where id = '10000000-0000-4000-8000-000000000004' and start_date is null;

update public.initiatives set start_date = date '2026-06-30'
  where id = '10000000-0000-4000-8000-000000000005' and start_date is null;

update public.initiatives set start_date = date '2026-07-28'
  where id = '10000000-0000-4000-8000-000000000006' and start_date is null;

-- Initiative 7 keeps a null start_date on purpose. It is also the one left with no
-- lead by the fourth migration, so the same row exercises both empty states.
