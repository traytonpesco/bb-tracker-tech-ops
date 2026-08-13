-- A run now ends at a pull request, not at a merge.
--
-- `awaiting_review` rather than reusing `needs_attention`, which is the one thing
-- worth arguing about here. Both states want a person, so collapsing them is
-- tempting - but they want opposite people doing opposite things. `needs_attention`
-- means the pipeline stopped short: two attempts and no green QA, or a PASS with no
-- PR to show for it, and the card is amber because something is wrong.
-- `awaiting_review` means everything the agent was asked to do it did, and there is
-- a branch waiting for someone to read it. Merged into one value, the only way the
-- UI could tell "read this diff" from "this failed" would be whether the `error`
-- column happens to be null, which is a state machine hidden in a nullable text
-- field - and the first person to write an explanatory `error` on a healthy run
-- would silently turn it amber.
--
-- `shipped` stays legal in the constraint but no code writes it. The server has no
-- way to learn that a human merged the pull request - that would take a GitHub
-- webhook this app does not have - so a run cannot honestly claim the merge
-- happened. It stays in the list because rows already carry it and a constraint
-- that invalidates existing data is a failed deploy. The record of what actually
-- shipped is `feature_requests.resolution`, set by an admin who did the merging.

alter table public.feature_request_runs
  drop constraint feature_request_runs_status_check;

alter table public.feature_request_runs
  add constraint feature_request_runs_status_check
  check (status in ('queued', 'running', 'awaiting_review', 'needs_attention', 'shipped', 'failed', 'cancelled'));

comment on column public.feature_request_runs.status is
  'queued: accepted, not yet handed to Cursor. running: Cursor owns it. awaiting_review: QA passed and a pull request is open for a human to read and merge - the terminal success. needs_attention: the agent stopped without a green QA, or the retry burned. shipped: historical only, from when sync merged the PR itself; nothing writes it now. failed: the launch or the API call broke. cancelled: a human pulled it.';
