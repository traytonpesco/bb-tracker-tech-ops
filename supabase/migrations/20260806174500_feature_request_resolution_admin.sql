-- Admin resolution from the app. UPDATE is column-scoped so members cannot rewrite
-- title, description or author_id even if a policy were misconfigured.

grant update (resolution, resolved_at) on public.feature_requests to authenticated;

create policy feature_requests_update_admin on public.feature_requests
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
