-- Feature request resolution: admins mark shipped or declined from the dashboard.

alter table public.feature_requests
  add column resolution text check (resolution in ('shipped', 'declined')),
  add column resolved_at timestamptz;

comment on column public.feature_requests.resolution is
  'NULL = still open. Set to shipped or declined from the Supabase dashboard (service_role), not the app.';

comment on column public.feature_requests.resolved_at is
  'When resolution was set. Written from the dashboard alongside resolution.';

comment on table public.feature_requests is
  'User-submitted product ideas. Visible to the whole team; votes in feature_request_votes. Resolution (shipped/declined) is set from the dashboard.';
