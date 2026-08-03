-- Plan v2 §4 — the six tables.
--
-- Two tiers only: Initiative -> Task. There is no board/middle tier; tasks
-- reference an initiative directly. Every soft delete is `archived_at`.
--
-- RLS, functions and triggers live in the next migration.

-- 1. People. Mirrors auth.users; rows are created by handle_new_user() on signup.
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  name       text not null default '',
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.profiles is
  'Application-visible mirror of auth.users. Populated by the handle_new_user trigger.';
comment on column public.profiles.is_admin is
  'Admin is the only role distinction. Only an admin may rank priorities. Writes to this column are gated by the enforce_profiles_is_admin_guard trigger, not by RLS.';

-- 2. Initiatives.
create table public.initiatives (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  color       text not null default '#4b5563',
  position    int not null default 0,
  archived_at timestamptz
);

-- 3. Tasks. Point straight at an initiative; there is no middle tier.
create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  initiative_id    uuid not null references public.initiatives (id) on delete cascade,
  title            text not null,
  notes            text not null default '',
  owner_id         uuid references public.profiles (id) on delete set null,
  status           text not null default 'todo'
                     check (status in ('todo', 'doing', 'blocked', 'done')),
  due_date         date,
  due_confirmed_at timestamptz,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);

comment on column public.tasks.due_confirmed_at is
  'When a human last affirmed due_date. Drives the freshness dot: green <=7d, amber 8-21d, red >21d or never.';

-- 4. The CEO's stack rank. A separate table so "admin only" is one RLS policy on
--    one table instead of a column-level rule. The 1-10 cap lives in the schema.
create table public.priorities (
  task_id  uuid primary key references public.tasks (id) on delete cascade,
  position int not null check (position between 1 and 10),
  set_by   uuid references public.profiles (id) on delete set null,
  set_at   timestamptz not null default now(),
  -- Deferred so a reorder can rewrite all ten positions inside one transaction
  -- without tripping the constraint mid-statement.
  constraint priorities_position_key unique (position) deferrable initially deferred
);

-- 5. Documents.
create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  initiative_id uuid not null references public.initiatives (id) on delete cascade,
  title         text not null default 'Untitled',
  format        text not null default 'md' check (format in ('md', 'html')),
  body          text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz
);

-- 6. Task <-> document links (references, never copies). Many-to-many by
--    construction: a task carries any number of documents and a document can be
--    attached to many tasks. This is what the stacked chips on a Snapshot row render.
create table public.task_documents (
  task_id     uuid references public.tasks (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  linked_at   timestamptz not null default now(),
  primary key (task_id, document_id)
);

create index task_documents_task_id_linked_at_idx
  on public.task_documents (task_id, linked_at);

-- Remaining foreign keys, indexed so the Snapshot's joins and every `on delete`
-- cascade avoid sequential scans (and so Supabase's unindexed-FK advisor is quiet).
create index task_documents_document_id_idx on public.task_documents (document_id);
create index tasks_initiative_id_idx        on public.tasks (initiative_id);
create index tasks_owner_id_idx             on public.tasks (owner_id);
create index tasks_created_by_idx           on public.tasks (created_by);
create index documents_initiative_id_idx    on public.documents (initiative_id);
create index priorities_set_by_idx          on public.priorities (set_by);
