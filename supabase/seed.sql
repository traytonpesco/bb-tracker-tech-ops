-- Local development seed. Runs after every `supabase db reset`.
--
-- Goal: a database that makes the overview worth looking at on the first load -
-- every visual state the UI has to render is present here (all four statuses,
-- overdue / due-soon / undated tasks, unassigned work, all four freshness bands,
-- an initiative with no lead and no date, three tasks with subtasks covering the
-- done/total spread, an attributed note thread with two authors on the blocked
-- task, and a task carrying more documents than fit inline).
--
-- The equivalent statements also live in 20260804113821_initiatives_first.sql and
-- 20260804113831_subtasks_notes_and_initiative_dates.sql, because we develop
-- cloud-first (§5) and `supabase db push` does not re-run this file. This copy is
-- what a from-scratch reset uses; keep the two in step.
--
-- The five users below are fabricated and their uuids are deterministic. This
-- also ran once against the `bb-tracker` cloud project (2026-08-03) to give it
-- something to show before the real roster exists, so those five are real auth
-- accounts up there. They are demo scaffolding: replace them with the actual
-- team rather than leaving them in place, and do not re-run this over a cloud
-- database that has real work in it - the upserts would overwrite it.
--
-- Idempotent: every statement is an upsert keyed on a fixed uuid, so this can be
-- re-run against an already-seeded database without duplicating anything.
--
-- Deterministic uuid prefixes:
--   0000... users     1000... initiatives
--   2000... tasks     3000... documents    4000... task notes
--
-- All five users can sign in locally with a magic link; catch the mail at
-- http://127.0.0.1:54324. will@bright.blue is the admin.

begin;

-- ---------------------------------------------------------------------------
-- People
--
-- Inserted into auth.users, NOT into public.profiles: the handle_new_user
-- trigger creates the profile rows. If profiles comes out empty after a reset,
-- the trigger is broken, and that is worth finding out on every reset.
--
-- `enforce_verified_google_signup` only admits Google @bright.blue identities,
-- and the seed role cannot disable that trigger (not the table owner). Stamping
-- the fabricated users as Google identities is what lets them exist at all.
-- They still sign in locally with the email identity + password `localdev`.
-- ---------------------------------------------------------------------------

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new,
  email_change_token_current, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  u.id,
  'authenticated',
  'authenticated',
  u.email,
  crypt('localdev', gen_salt('bf')),
  now(),
  '{"provider":"google","providers":["google","email"]}'::jsonb,
  jsonb_build_object('name', u.name, 'email_verified', true),
  now() - interval '90 days',
  now() - interval '90 days',
  '', '', '', '', ''
from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 'will@bright.blue',    'Will Leifker'),
  ('00000000-0000-4000-8000-000000000002'::uuid, 'charles@bright.blue', 'Charles McCarty'),
  ('00000000-0000-4000-8000-000000000003'::uuid, 'jordan@bright.blue',  'Jordan Diaz'),
  ('00000000-0000-4000-8000-000000000004'::uuid, 'priya@bright.blue',   'Priya Raman'),
  ('00000000-0000-4000-8000-000000000005'::uuid, 'sam@bright.blue',     'Sam Okafor'),
  ('00000000-0000-4000-8000-000000000006'::uuid, 'trayton@bright.blue', 'Trayton')
) as u (id, email, name)
on conflict (id) do nothing;

-- The email identity each user signs in through.
insert into auth.identities (
  provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select
  u.id::text,
  u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email',
  null,
  now() - interval '90 days',
  now() - interval '90 days'
from auth.users u
where u.id in (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000004',
  '00000000-0000-4000-8000-000000000005',
  '00000000-0000-4000-8000-000000000006'
)
on conflict (provider_id, provider) do nothing;

-- Promote the one admin.
--
-- §4 says a direct SQL update as service_role "bypasses both RLS and the
-- trigger". Only the first half is true - a BEFORE UPDATE trigger fires for
-- every role, superusers included - so the bootstrap has to disable the guard
-- for the length of the update. Requires table ownership, which is exactly the
-- privilege level this operation should demand.
alter table public.profiles disable trigger enforce_profiles_is_admin_guard;
update public.profiles
   set is_admin = (id = '00000000-0000-4000-8000-000000000001'),
       default_work_area = case id
         when '00000000-0000-4000-8000-000000000001' then 'visionaries'
         when '00000000-0000-4000-8000-000000000002' then 'backend'
         when '00000000-0000-4000-8000-000000000003' then 'project_managers'
         when '00000000-0000-4000-8000-000000000004' then 'operations'
         when '00000000-0000-4000-8000-000000000005' then 'operations'
         when '00000000-0000-4000-8000-000000000006' then 'operations'
       end,
       role_label = case id
         when '00000000-0000-4000-8000-000000000001' then 'Visionary'
         when '00000000-0000-4000-8000-000000000002' then 'Backend developer'
         when '00000000-0000-4000-8000-000000000003' then 'Project manager'
         when '00000000-0000-4000-8000-000000000004' then 'Operations'
         when '00000000-0000-4000-8000-000000000005' then 'Operations'
         when '00000000-0000-4000-8000-000000000006' then 'Technical Operations Lead'
         else role_label
       end,
       role_description = case id
         when '00000000-0000-4000-8000-000000000001' then
           'Direction, commercial decisions, and the routing org chart.'
         when '00000000-0000-4000-8000-000000000002' then
           'Services, data, and the embedded side of the estate.'
         when '00000000-0000-4000-8000-000000000003' then
           'Sequencing, dates, and who is waiting on whom.'
         when '00000000-0000-4000-8000-000000000004' then
           'Machines, venues, and campaign installation.'
         when '00000000-0000-4000-8000-000000000005' then
           'Machines, venues, and campaign installation.'
         when '00000000-0000-4000-8000-000000000006' then
           'Bridge UK and US operations: urgent hardware, campaign deployment, and handing the next action to the right specialist.'
         else role_description
       end;
alter table public.profiles enable trigger enforce_profiles_is_admin_guard;

-- ---------------------------------------------------------------------------
-- Initiatives (the seven from src/data/constants.js; the slug ids are dropped)
--
-- `position` is the ranking - there is no priorities table. Every initiative gets
-- a lead and a commitment date except Platform & Infra, which deliberately gets
-- neither: "this bet has nobody in charge and no date" is a state the overview
-- has to render, and it only gets looked at if the seed produces it.
--
-- The confirmation timestamps cover every freshness band, including a date that
-- is already overdue and has never been confirmed at all (Media Only).
-- ---------------------------------------------------------------------------

insert into public.initiatives (id, name, color, position, owner_id, due_date, due_confirmed_at) values
  ('10000000-0000-4000-8000-000000000001', 'Long-Term Listings',    '#2563eb', 1,
   '00000000-0000-4000-8000-000000000001', current_date + 12, now() - interval '2 days'),
  ('10000000-0000-4000-8000-000000000002', 'Retail Media',          '#7c3aed', 2,
   '00000000-0000-4000-8000-000000000002', current_date + 29, now() - interval '19 days'),
  ('10000000-0000-4000-8000-000000000003', 'Exclusive Storefront',  '#0891b2', 3,
   '00000000-0000-4000-8000-000000000003', current_date + 8,  now()),
  ('10000000-0000-4000-8000-000000000004', 'Boost My Listing',      '#db2777', 4,
   '00000000-0000-4000-8000-000000000004', current_date + 40, now() - interval '30 days'),
  ('10000000-0000-4000-8000-000000000005', 'Media Only',            '#ea580c', 5,
   '00000000-0000-4000-8000-000000000005', current_date - 4,  null),
  ('10000000-0000-4000-8000-000000000006', 'Local & Small Business','#16a34a', 6,
   '00000000-0000-4000-8000-000000000002', current_date + 21, now() - interval '10 days'),
  ('10000000-0000-4000-8000-000000000007', 'Platform & Infra',      '#4b5563', 7,
   null, null, null),
  ('10000000-0000-4000-8000-000000000008', 'Scaling & Machine Builds', '#0f766e', 8,
   '00000000-0000-4000-8000-000000000006', current_date + 60, now()),
  ('10000000-0000-4000-8000-000000000009', 'Machine Improvement & R&D', '#7c3aed', 9,
   '00000000-0000-4000-8000-000000000006', null, now())
on conflict (id) do update
  set name             = excluded.name,
      color            = excluded.color,
      position         = excluded.position,
      owner_id         = excluded.owner_id,
      due_date         = excluded.due_date,
      due_confirmed_at = excluded.due_confirmed_at,
      archived_at      = null;

-- ---------------------------------------------------------------------------
-- Tasks
--
-- Dates are relative to now() so the seed never goes stale. The spread is
-- deliberate - between them these rows cover:
--   status:      todo / doing / blocked / done
--   due_date:    overdue, due within the week, far out, and none at all
--   owner:       all five people, plus three unassigned rows
--   freshness:   confirmed today, ~2d, ~10d (amber), ~30d (red), and never
--   archive:     two rows for /archive to have something to restore
-- ---------------------------------------------------------------------------

insert into public.tasks (
  id, initiative_id, title, notes, owner_id, status, due_date, due_confirmed_at,
  created_by, archived_at
) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003',
   'Storefront checkout flow',
   'End-to-end checkout for the exclusive storefront. Payment provider is picked; the open question is guest checkout.',
   '00000000-0000-4000-8000-000000000001', 'doing',
   current_date + 9, now() - interval '2 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
   'Retail media reporting API',
   'Public reporting endpoints for spend, impressions and attributed sales.',
   '00000000-0000-4000-8000-000000000002', 'doing',
   current_date + 17, now() - interval '19 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   'Listing ingest v2',
   'Replace the nightly batch with an incremental feed.',
   '00000000-0000-4000-8000-000000000001', 'doing',
   current_date + 29, now() - interval '1 day',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000007',
   'SSO handoff with identity provider',
   'Waiting on the client IT team to publish metadata. Nothing we can do until then.',
   '00000000-0000-4000-8000-000000000003', 'blocked',
   current_date + 5, now() - interval '33 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004',
   'Bid pacing algorithm rewrite',
   'Current pacing burns the daily budget before noon on high-traffic days.',
   '00000000-0000-4000-8000-000000000004', 'todo',
   current_date + 12, null,
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000005',
   'Creative asset pipeline',
   'Automated resizing and format conversion for campaign creative.',
   '00000000-0000-4000-8000-000000000005', 'todo',
   current_date - 3, now() - interval '10 days',
   '00000000-0000-4000-8000-000000000002', null),

  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000006',
   'Self-serve onboarding',
   'A small business should be able to get live without talking to anyone.',
   '00000000-0000-4000-8000-000000000002', 'doing',
   current_date + 2, now(),
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000007',
   'Postgres 17 upgrade rehearsal',
   'Dry run against a restored snapshot. Took four hours; documented.',
   '00000000-0000-4000-8000-000000000003', 'done',
   current_date - 12, now() - interval '30 days',
   '00000000-0000-4000-8000-000000000003', null),

  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001',
   'Bulk listing importer QA',
   'Nobody owns this yet.',
   null, 'todo',
   current_date + 21, now() - interval '10 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000002',
   'Sponsored placement auction tuning',
   'Second-price auction is leaving money on the table at low fill rates.',
   '00000000-0000-4000-8000-000000000004', 'todo',
   null, null,
   '00000000-0000-4000-8000-000000000002', null),

  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000003',
   'Storefront theme editor',
   'Let merchants change colours and logo without a deploy.',
   '00000000-0000-4000-8000-000000000005', 'todo',
   current_date + 45, now() - interval '30 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000004',
   'Boost analytics dashboard',
   'Blocked on the reporting API landing first.',
   '00000000-0000-4000-8000-000000000001', 'blocked',
   current_date - 1, now() - interval '10 days',
   '00000000-0000-4000-8000-000000000002', null),

  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000005',
   'Programmatic buy reconciliation',
   'Monthly reconciliation against the DSP invoice. Shipped.',
   '00000000-0000-4000-8000-000000000002', 'done',
   current_date - 20, now() - interval '30 days',
   '00000000-0000-4000-8000-000000000002', null),

  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000006',
   'SMB pricing experiment',
   'Idea stage. No date, no owner.',
   null, 'todo',
   null, null,
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000007',
   'Realtime subscription fan-out',
   'One channel per table, invalidating the query cache.',
   '00000000-0000-4000-8000-000000000003', 'doing',
   current_date + 7, now() - interval '2 days',
   '00000000-0000-4000-8000-000000000003', null),

  ('20000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000001',
   'Listing quality score v3',
   'Add image quality and description completeness to the score.',
   '00000000-0000-4000-8000-000000000004', 'todo',
   current_date + 33, now() - interval '10 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000002',
   'Retail media invoicing export',
   'Finance needs this for month end. Slipped once already.',
   '00000000-0000-4000-8000-000000000005', 'doing',
   current_date - 6, now(),
   '00000000-0000-4000-8000-000000000002', null),

  ('20000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000003',
   'Checkout fraud rules',
   'Velocity checks and a manual review queue.',
   '00000000-0000-4000-8000-000000000001', 'todo',
   current_date + 14, now() - interval '30 days',
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000004',
   'Budget cap notifications',
   'Blocked pending a decision on the email provider.',
   '00000000-0000-4000-8000-000000000002', 'blocked',
   null, null,
   '00000000-0000-4000-8000-000000000001', null),

  ('20000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000000005',
   'Campaign wrap report template',
   'One-pager sent to the client at the end of every campaign.',
   '00000000-0000-4000-8000-000000000003', 'done',
   current_date - 30, now() - interval '30 days',
   '00000000-0000-4000-8000-000000000003', null),

  -- Archived: /archive needs rows to restore or purge.
  ('20000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000000006',
   'Legacy coupon tool retirement',
   'Turned off in June. Kept for the record.',
   '00000000-0000-4000-8000-000000000004', 'done',
   current_date - 60, now() - interval '40 days',
   '00000000-0000-4000-8000-000000000001', now() - interval '15 days'),

  ('20000000-0000-4000-8000-000000000022', '10000000-0000-4000-8000-000000000007',
   'Kanban column migration spike',
   'Dropped with the board tier.',
   null, 'todo',
   null, null,
   '00000000-0000-4000-8000-000000000001', now() - interval '5 days')

on conflict (id) do update
  set initiative_id    = excluded.initiative_id,
      title            = excluded.title,
      notes            = excluded.notes,
      owner_id         = excluded.owner_id,
      status           = excluded.status,
      due_date         = excluded.due_date,
      due_confirmed_at = excluded.due_confirmed_at,
      created_by       = excluded.created_by,
      archived_at      = excluded.archived_at;

-- ---------------------------------------------------------------------------
-- Subtasks.
--
-- A separate statement on purpose, and it has to come after the one above: the
-- enforce_task_depth trigger reads the parent row to copy its initiative, so a
-- child inserted ahead of its parent fails outright. initiative_id is given here
-- as the parent's own value because the trigger would overwrite anything else -
-- silently and correctly, but it would look like the seed had been ignored.
--
-- Three parents, covering the three shapes the done/total column has to render:
-- 3 of 5 under the checkout task, 1 of 3 under the blocked SSO task, 0 of 2 under
-- bid pacing. The children repeat the top-level spread - all four statuses,
-- overdue and undated, owned and unowned - because a subtask is the same row.
-- ---------------------------------------------------------------------------

insert into public.tasks (
  id, initiative_id, parent_task_id, title, notes, owner_id, status,
  due_date, due_confirmed_at, created_by
) values
  ('20000000-0000-4000-8000-000000000023', '10000000-0000-4000-8000-000000000003',
   '20000000-0000-4000-8000-000000000001',
   'Cart hold and release',
   'Ten minute hold, released on abandon. Decided 2026-07-28.',
   '00000000-0000-4000-8000-000000000001', 'done',
   current_date - 5, now() - interval '3 days',
   '00000000-0000-4000-8000-000000000001'),

  ('20000000-0000-4000-8000-000000000024', '10000000-0000-4000-8000-000000000003',
   '20000000-0000-4000-8000-000000000001',
   'Guest checkout decision',
   'Shipped as guest-first. Accounts are optional at the end of the flow.',
   '00000000-0000-4000-8000-000000000003', 'done',
   current_date - 2, now() - interval '6 days',
   '00000000-0000-4000-8000-000000000001'),

  ('20000000-0000-4000-8000-000000000025', '10000000-0000-4000-8000-000000000003',
   '20000000-0000-4000-8000-000000000001',
   'Stripe webhook handling',
   'Idempotent handler for payment_intent.succeeded and .failed.',
   '00000000-0000-4000-8000-000000000001', 'done',
   current_date + 1, now() - interval '1 day',
   '00000000-0000-4000-8000-000000000001'),

  ('20000000-0000-4000-8000-000000000026', '10000000-0000-4000-8000-000000000003',
   '20000000-0000-4000-8000-000000000001',
   'Apple Pay and Google Pay on mobile',
   'Wallet buttons above the card form on small screens.',
   '00000000-0000-4000-8000-000000000005', 'doing',
   current_date + 6, now() - interval '2 days',
   '00000000-0000-4000-8000-000000000001'),

  ('20000000-0000-4000-8000-000000000027', '10000000-0000-4000-8000-000000000003',
   '20000000-0000-4000-8000-000000000001',
   'Delisted-mid-session copy',
   'What the cart says when a listing goes away underneath it. Nobody owns this yet.',
   null, 'todo',
   null, null,
   '00000000-0000-4000-8000-000000000001'),

  ('20000000-0000-4000-8000-000000000028', '10000000-0000-4000-8000-000000000007',
   '20000000-0000-4000-8000-000000000004',
   'Fix OAuth redirect bug',
   'Safari drops the session on the return leg.',
   '00000000-0000-4000-8000-000000000002', 'blocked',
   current_date, now() - interval '1 day',
   '00000000-0000-4000-8000-000000000003'),

  ('20000000-0000-4000-8000-000000000029', '10000000-0000-4000-8000-000000000007',
   '20000000-0000-4000-8000-000000000004',
   'Add password reset fallback',
   'A way in for users whose IdP account is not provisioned yet.',
   '00000000-0000-4000-8000-000000000003', 'todo',
   current_date + 4, now() - interval '12 days',
   '00000000-0000-4000-8000-000000000003'),

  ('20000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000007',
   '20000000-0000-4000-8000-000000000004',
   'Session expiry copy',
   'Wording for the timeout screen. Done and reviewed.',
   '00000000-0000-4000-8000-000000000001', 'done',
   current_date + 6, now() - interval '2 days',
   '00000000-0000-4000-8000-000000000003'),

  ('20000000-0000-4000-8000-000000000031', '10000000-0000-4000-8000-000000000004',
   '20000000-0000-4000-8000-000000000005',
   'Traffic curve backfill',
   'Trailing 28 days of hourly traffic share, per placement.',
   '00000000-0000-4000-8000-000000000004', 'todo',
   current_date + 8, now() - interval '20 days',
   '00000000-0000-4000-8000-000000000004'),

  ('20000000-0000-4000-8000-000000000032', '10000000-0000-4000-8000-000000000004',
   '20000000-0000-4000-8000-000000000005',
   'Pacing simulator',
   'Replay a day of traffic against a candidate curve before shipping it.',
   null, 'todo',
   current_date + 15, null,
   '00000000-0000-4000-8000-000000000004')

on conflict (id) do update
  set initiative_id    = excluded.initiative_id,
      parent_task_id   = excluded.parent_task_id,
      title            = excluded.title,
      notes            = excluded.notes,
      owner_id         = excluded.owner_id,
      status           = excluded.status,
      due_date         = excluded.due_date,
      due_confirmed_at = excluded.due_confirmed_at,
      created_by       = excluded.created_by,
      archived_at      = excluded.archived_at;

-- Scaling & Machine Builds — the initiative that keeps the physical side of the
-- business on the board. Operations-heavy on purpose: the Operations lens and
-- the area-capacity signal need something to read.
insert into public.tasks (
  id, initiative_id, title, notes, owner_id, status, due_date, due_confirmed_at,
  created_by, work_area
) values
  ('20000000-0000-4000-8000-000000000041', '10000000-0000-4000-8000-000000000008',
   'Confirm next machine order quantity',
   'How many units the next campaign wave needs, and when the order has to land.',
   '00000000-0000-4000-8000-000000000006', 'doing',
   current_date + 10, now() - interval '1 day',
   '00000000-0000-4000-8000-000000000006', 'operations'),

  ('20000000-0000-4000-8000-000000000042', '10000000-0000-4000-8000-000000000008',
   'Bench-test incoming units',
   'Power, network and display check on each unit before it is allocated.',
   '00000000-0000-4000-8000-000000000004', 'todo',
   current_date + 18, now() - interval '3 days',
   '00000000-0000-4000-8000-000000000006', 'operations'),

  ('20000000-0000-4000-8000-000000000043', '10000000-0000-4000-8000-000000000008',
   'Spare parts shelf',
   'PSUs, cables and one spare board per model, labelled and shelved.',
   null, 'todo',
   null, null,
   '00000000-0000-4000-8000-000000000006', 'operations'),

  ('20000000-0000-4000-8000-000000000044', '10000000-0000-4000-8000-000000000008',
   'Firmware image for the next batch',
   'Signed image and rollback notes for the units about to ship.',
   '00000000-0000-4000-8000-000000000002', 'doing',
   current_date + 14, now() - interval '2 days',
   '00000000-0000-4000-8000-000000000006', 'backend'),

  ('20000000-0000-4000-8000-000000000045', '10000000-0000-4000-8000-000000000008',
   'Venue capacity forecast',
   'Which venues are booked and how many units each can take.',
   '00000000-0000-4000-8000-000000000003', 'todo',
   current_date + 21, now() - interval '5 days',
   '00000000-0000-4000-8000-000000000006', 'project_managers'),

  -- Machine Improvement & R&D — the systematic side. Same people as scaling,
  -- different question: not "how many machines" but "how do we stop the same
  -- failure coming back".
  ('20000000-0000-4000-8000-000000000046', '10000000-0000-4000-8000-000000000009',
   'Fix the SmartMaster board',
   'The board is the point of failure on three units this month. Log the failure mode and the fix.',
   '00000000-0000-4000-8000-000000000006', 'doing',
   current_date + 7, now() - interval '1 day',
   '00000000-0000-4000-8000-000000000006', 'operations'),

  ('20000000-0000-4000-8000-000000000047', '10000000-0000-4000-8000-000000000009',
   'Fix the seal on the door',
   'Two venues report condensation inside the unit. The seal is the suspect.',
   '00000000-0000-4000-8000-000000000006', 'todo',
   current_date + 14, now() - interval '2 days',
   '00000000-0000-4000-8000-000000000006', 'operations'),

  ('20000000-0000-4000-8000-000000000048', '10000000-0000-4000-8000-000000000009',
   'HDMI board failure pattern',
   'Collect every HDMI failure with unit, venue and date. The factory conversation needs a tally.',
   '00000000-0000-4000-8000-000000000006', 'doing',
   null, null,
   '00000000-0000-4000-8000-000000000006', 'operations')
on conflict (id) do update
  set initiative_id    = excluded.initiative_id,
      title            = excluded.title,
      notes            = excluded.notes,
      owner_id         = excluded.owner_id,
      status           = excluded.status,
      due_date         = excluded.due_date,
      due_confirmed_at = excluded.due_confirmed_at,
      created_by       = excluded.created_by,
      work_area        = excluded.work_area;

-- ---------------------------------------------------------------------------
-- A note thread on the blocked task.
--
-- Two notes from two different people, which is the case worth seeding: with one
-- author the thread renders correctly whether or not attribution actually works.
-- This is also the answer to "why is this blocked" - the reason lives in the
-- thread, not in the status enum.
-- ---------------------------------------------------------------------------

insert into public.task_notes (id, task_id, author_id, body, created_at, updated_at) values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004',
   '00000000-0000-4000-8000-000000000002',
   'Redirect fails on Safari only. Looks like the cookie SameSite setting on the return leg.',
   now() - interval '2 hours', now() - interval '2 hours'),

  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004',
   '00000000-0000-4000-8000-000000000003',
   'Hit this too, repro on 17.4. Separately: their IT team still has not published the IdP metadata, so we are blocked on them either way.',
   now() - interval '1 day', now() - interval '1 day')

on conflict (id) do update
  set task_id    = excluded.task_id,
      author_id  = excluded.author_id,
      body       = excluded.body,
      created_at = excluded.created_at;

-- ---------------------------------------------------------------------------
-- Documents. Both formats, because the viewer renders them through two
-- different paths (DOMPurify inline for md, sandboxed opaque-origin iframe for
-- html) and both need something real to render.
-- ---------------------------------------------------------------------------

insert into public.documents (id, initiative_id, title, format, body) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003',
   'Checkout flow spec', 'md',
   $doc$# Checkout flow

## Scope

- Guest checkout, no account required
- One saved card per account
- Apple Pay and Google Pay on mobile

## Open questions

1. Do we hold inventory during checkout, and for how long?
2. What happens to a cart when a listing is delisted mid-session?

> Decision 2026-07-28: hold for 10 minutes, release on abandon.
$doc$),

  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003',
   'Checkout wireframe', 'html',
   $doc$<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: -apple-system, system-ui, sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
      .frame { max-width: 420px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; }
      h1 { font-size: 18px; margin: 0 0 16px; }
      .row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
      .total { font-weight: 600; border-bottom: 0; }
      button { width: 100%; margin-top: 16px; padding: 12px; border: 0; border-radius: 8px; background: #0891b2; color: #fff; font-size: 15px; }
    </style>
  </head>
  <body>
    <div class="frame">
      <h1>Checkout</h1>
      <div class="row"><span>Exclusive listing fee</span><span>$249.00</span></div>
      <div class="row"><span>Featured placement</span><span>$80.00</span></div>
      <div class="row total"><span>Total</span><span>$329.00</span></div>
      <button>Pay now</button>
    </div>
  </body>
</html>
$doc$),

  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003',
   'Payment provider comparison', 'md',
   $doc$# Payment providers

| Provider | Fee | Payouts | Notes |
|---|---|---|---|
| Stripe | 2.9% + 30c | 2 days | Best API |
| Adyen | negotiated | 3 days | Heavier integration |
| Braintree | 2.9% + 30c | 2 days | PayPal bundled |

**Chosen: Stripe.** Revisit at volume.
$doc$),

  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002',
   'Reporting API contract', 'md',
   $doc$# Reporting API

`GET /v1/reports/spend?from=&to=&granularity=day`

Returns spend, impressions, clicks and attributed sales per bucket.

- Auth: bearer token, scoped to one advertiser
- Rate limit: 60 req/min
- Attribution window: 14 days click, 1 day view
$doc$),

  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000007',
   'SSO handoff sequence', 'html',
   $doc$<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; padding: 24px; color: #0f172a; }
      .step { border-left: 3px solid #4b5563; padding: 8px 14px; margin: 0 0 10px; background: #f8fafc; }
      .note { font-size: 12px; color: #64748b; }
    </style>
  </head>
  <body>
    <h2>SAML handoff</h2>
    <div class="step">1. User hits /login, we redirect to the IdP</div>
    <div class="step">2. IdP authenticates and POSTs an assertion back</div>
    <div class="step">3. We verify the signature against published metadata</div>
    <div class="step">4. Session issued, redirect to /</div>
    <p class="note" id="sandbox-note">Static.</p>
    <script>
      // Present on purpose: the viewer renders untrusted HTML in an opaque-origin
      // sandbox, so this may run but must not be able to reach the parent page.
      document.getElementById('sandbox-note').textContent =
        'Script ran inside the sandbox. Parent origin unreachable.';
    </script>
  </body>
</html>
$doc$),

  ('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001',
   'Ingest v2 rollout plan', 'md',
   $doc$# Ingest v2 rollout

1. Shadow-write the new pipeline alongside the batch (week 1)
2. Compare row counts nightly (week 2)
3. Flip reads for 10% of sellers (week 3)
4. Full cutover, delete the batch job (week 4)

Rollback is a config flag until step 4.
$doc$),

  ('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000004',
   'Bid pacing math', 'md',
   $doc$# Pacing

Target spend for hour `h` of a day with budget `B`:

    target(h) = B * traffic_share(h)

Current implementation uses a flat 1/24, which is why budgets exhaust by noon.
Use the trailing 28-day traffic curve instead.
$doc$),

  ('30000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000003',
   'Storefront launch checklist', 'md',
   $doc$# Launch checklist

- [x] Payment provider contracted
- [x] Wireframes signed off
- [ ] Fraud rules live
- [ ] Load test at 10x expected peak
- [ ] Support runbook written
$doc$)

on conflict (id) do update
  set initiative_id = excluded.initiative_id,
      title         = excluded.title,
      format        = excluded.format,
      body          = excluded.body,
      archived_at   = null;

-- ---------------------------------------------------------------------------
-- Links. Task 1 carries four documents so the Snapshot row has to render the
-- three-chip stack plus its "+1" overflow, and doc 2 and doc 5 are each attached
-- to two tasks so the many-to-many case is exercised rather than assumed.
-- ---------------------------------------------------------------------------

insert into public.task_documents (task_id, document_id, linked_at) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', now() - interval '20 days'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', now() - interval '14 days'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', now() - interval '9 days'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000008', now() - interval '2 days'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004', now() - interval '11 days'),
  ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000006', now() - interval '7 days'),
  ('20000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000005', now() - interval '18 days'),
  ('20000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000007', now() - interval '4 days'),
  ('20000000-0000-4000-8000-000000000015', '30000000-0000-4000-8000-000000000005', now() - interval '3 days'),
  ('20000000-0000-4000-8000-000000000018', '30000000-0000-4000-8000-000000000002', now() - interval '1 day')
on conflict (task_id, document_id) do update
  set linked_at = excluded.linked_at;

commit;
