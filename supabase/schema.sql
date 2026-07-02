-- Bright.Blue Connect Tracker: shared workspace storage.
--
-- Run this once in your Supabase project: open the SQL Editor, paste this whole
-- file, and click "Run". It creates one table that stores the whole workspace
-- as a handful of JSON rows (tasks, initiative names, projects, PRDs, etc).

create table if not exists public.workspace (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Row Level Security is on, with a single policy allowing the public "anon"
-- role full access. Access to the app itself is gated by the in-app code.
-- (This is convenience-level protection, not hardened auth.)
alter table public.workspace enable row level security;

drop policy if exists "anon full access" on public.workspace;
create policy "anon full access"
  on public.workspace
  for all
  to anon
  using (true)
  with check (true);

-- Broadcast row changes over Realtime so edits appear live for everyone.
alter publication supabase_realtime add table public.workspace;
