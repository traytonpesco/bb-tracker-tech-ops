-- Feature requests become team-visible; members vote up or down once each.

-- Everyone signed in sees the queue — transparency matches the rest of the app.
drop policy if exists feature_requests_select on public.feature_requests;

create policy feature_requests_select on public.feature_requests
  for select to authenticated
  using (true);

comment on table public.feature_requests is
  'User-submitted product ideas. Visible to the whole team; votes in feature_request_votes.';

create table public.feature_request_votes (
  feature_request_id uuid not null references public.feature_requests (id) on delete cascade,
  voter_id           uuid not null references public.profiles (id) on delete cascade,
  vote               smallint not null check (vote in (-1, 1)),
  created_at         timestamptz not null default now(),
  primary key (feature_request_id, voter_id)
);

comment on table public.feature_request_votes is
  'One vote per member per request: +1 (up) or -1 (down). Toggle by deleting.';

create index feature_request_votes_request_idx on public.feature_request_votes (feature_request_id);

revoke all on table public.feature_request_votes from anon, authenticated;

grant select, insert, update, delete on table public.feature_request_votes to authenticated;

grant all on table public.feature_request_votes to service_role;

alter table public.feature_request_votes enable row level security;

create policy feature_request_votes_select on public.feature_request_votes
  for select to authenticated
  using (true);

create policy feature_request_votes_insert_own on public.feature_request_votes
  for insert to authenticated
  with check (voter_id = (select auth.uid()));

create policy feature_request_votes_update_own on public.feature_request_votes
  for update to authenticated
  using (voter_id = (select auth.uid()))
  with check (voter_id = (select auth.uid()));

create policy feature_request_votes_delete_own on public.feature_request_votes
  for delete to authenticated
  using (voter_id = (select auth.uid()));
