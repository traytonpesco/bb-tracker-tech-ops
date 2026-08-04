-- In-app feature requests: members submit, admins review in the dashboard.
-- Append-only from the app's perspective — no member reads the queue.

create table public.feature_requests (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (length(trim(title)) > 0),
  description text not null check (length(trim(description)) > 0),
  -- Optional "why / when would you use this" — enough context for triage without
  -- forcing a rigid template.
  use_case    text,
  -- Auto-captured from the router at submit time so triage knows where the idea
  -- came from.
  page_path   text,
  created_at  timestamptz not null default now()
);

comment on table public.feature_requests is
  'User-submitted product ideas. Reviewed manually in Supabase; no in-app admin UI yet.';

create index feature_requests_author_id_idx on public.feature_requests (author_id);
create index feature_requests_created_at_idx on public.feature_requests (created_at desc);

revoke all on table public.feature_requests from anon, authenticated;

grant select, insert on table public.feature_requests to authenticated;

grant all on table public.feature_requests to service_role;

alter table public.feature_requests enable row level security;

-- Authors can read their own submissions (so INSERT … RETURNING works for
-- requireRows); admins see the full queue for manual review.
create policy feature_requests_select on public.feature_requests
  for select to authenticated
  using (
    author_id = (select auth.uid())
    or public.is_admin()
  );

create policy feature_requests_insert_own on public.feature_requests
  for insert to authenticated
  with check (author_id = (select auth.uid()));
