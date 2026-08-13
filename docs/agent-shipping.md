# Shipping a feature request without leaving the tracker

Accept a request on `/features` and a cloud agent implements it, tests it in a
browser, and leaves a pull request with your name on the review. No localhost, no
Cursor window, and no code reaching main that nobody read.

## The path a request takes

1. Someone submits it from the widget. It lands in `feature_requests`.
2. The team votes on it at `/features`.
3. You press **Accept & build**. `/api/agents/launch` verifies your session, checks
   `profiles.can_ship`, claims a row in `feature_request_runs`, and posts the prompt
   from `api/_lib/prompt.ts` to `POST https://api.cursor.com/v1/agents`.
4. The orchestrator agent reads `AGENTS.md` and `memory-bank/INVARIANTS.md`, then
   picks a subagent from `.cursor/agents/` — `fast-implementer` (small model) for
   contained UI work, `deep-implementer` (large model) for anything touching
   migrations, RLS, permissions or write paths. **That routing decision is made by
   the `description` fields in those two files.** If it routes wrong, edit the
   descriptions, not the code.
5. `browser-qa` signs in as the QA account, drives the finished feature in a real
   browser, and reports. It is `readonly: true` on purpose — the thing writing the
   verdict has no stake in the verdict.
6. The agent closes with a `<<<BBCT-RESULT … BBCT-RESULT>>>` JSON block.
7. `/api/agents/sync` reads the run. `PASS` parks it as `awaiting_review` and the
   card turns green with a link to the PR — **that is where the automation stops.**
   `FAIL` sends one follow-up run with the QA finding, and if that also fails the
   card turns amber and says **Needs you**.
8. You read the diff and merge it on GitHub, and Vercel deploys main. An admin then
   presses **Mark shipped** on the card, because nothing tells the tracker you
   merged — see *What the tracker does not know* below.

The sync endpoint is driven by the page: while any run is live, `/features` calls it
every 20 seconds — but only from a browser signed in as someone with `can_ship`,
because each call spends Cursor requests and can buy the one paid retry. A teammate
without the flag still watches the card move over Realtime; they just do not drive
it. If nobody with the flag has the page open, runs sit still until someone does or
until the cron below runs.

**Merging is deliberately not automated.** The verdict that gates it is the agent's
own and nothing re-checks it, so a confidently wrong `PASS` is indistinguishable
from a real one until somebody reads the diff. Reading it is the only place that
gets caught, and it is cheap next to a broken main. The cost is honest: a run that
finishes at 2am waits for a person.

## Setup

### 1. Apply the migration

```bash
supabase db push        # 20260812100000_agent_shipping.sql
                        # 20260812220702_agent_run_sync_throttle.sql
                        # 20260812231500_agent_run_awaiting_review.sql
```

Adds `profiles.can_ship`, `public.can_ship()`, and `feature_request_runs`, then
`feature_request_runs.last_synced_at` and `public.claim_run_for_sync()`, then the
`awaiting_review` run status.

### 2. Give yourself the flag

`can_ship` is guarded by `enforce_profiles_is_admin_guard`, which fires for
`service_role` too, so the first one needs the same bootstrap as the first admin:

```sql
alter table public.profiles disable trigger enforce_profiles_is_admin_guard;
update public.profiles set can_ship = true where email = 'you@bright.blue';
alter table public.profiles enable trigger enforce_profiles_is_admin_guard;
```

After that an admin can grant it to anyone else from a normal session.

### 3. Make the QA account

`browser-qa` needs to reach a signed-in app, and the only door a human uses is
Google — which a headless agent cannot walk through. `agent-qa@bright.blue` is the
exception that keeps a password for exactly this reason. One script, run from a
machine that has the service key:

```bash
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-qa-user.mjs
```

It prints the generated password once. Re-running it rotates the password rather
than failing, which is what you want when the password is what you lost.

The address must be `@bright.blue` or `@secretlab.com` — `enforce_allowed_signup_domain`
is a BEFORE INSERT trigger on `auth.users`, so it fires for the admin API too.
Override with `BBCT_QA_EMAIL` if you want a different one.

The account stays a plain member. Do not make it an admin, and never give the agent
the service-role key — QA that needs to bypass RLS is not verifying the product. It
will appear in People like any teammate; it is named "Agent QA" so nobody wonders
who joined.

### 4. Cursor API key

Cursor dashboard → API Keys. Cloud agents need a paid plan. Then check the model ids
this repo names actually exist, because they move:

```bash
curl -s https://api.cursor.com/v1/models -H "Authorization: Bearer $CURSOR_API_KEY"
```

The key's Cursor account also has to be able to see this repository, which is
private. Without the Cursor GitHub app installed on `willy5xx/bb-connect-tracker`,
the launch comes back as `400 validation_error: Failed to verify existence of branch
'main'` — Cursor cannot tell a repo it may not read from one that does not exist, so
the message names the branch rather than the permission.

Three places name a model: `AGENT_ORCHESTRATOR_MODEL` (default `claude-opus-5`), and
the `model:` frontmatter in `.cursor/agents/fast-implementer.md` (`composer-2`) and
`deep-implementer.md` (`claude-opus-5[effort=high]`). The launch endpoint validates
the orchestrator id and refuses with a readable message; the subagent ids are only
checked when the agent runs, so fix those by hand if the list disagrees.

### 5. Vercel environment variables

None of these are `VITE_` prefixed. Anything `VITE_` is compiled into the bundle, and
these bypass RLS, spend money and sign in as a real account.

There is no GitHub credential in this list, and that is the point: nothing in this
app writes to the repository. The agent's branch and PR are Cursor's doing, through
the Cursor GitHub app from step 4, and the merge is a person's.

| Variable | Value |
| --- | --- |
| `CURSOR_API_KEY` | from step 4 |
| `SUPABASE_URL` | same project as `VITE_SUPABASE_URL` — the bare project URL, no `/rest/v1` |
| `SUPABASE_ANON_KEY` | same as `VITE_SUPABASE_ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | server only — never sent to the agent |
| `BBCT_QA_EMAIL` / `BBCT_QA_PASSWORD` | from step 3 |
| `AGENT_ORCHESTRATOR_MODEL` | optional override |
| `AGENT_REPO_URL` / `AGENT_REPO_REF` | optional, default this repo and `main` |
| `AGENT_MAX_CONCURRENT_RUNS` | optional, default `3` — runs allowed `queued` or `running` at once |
| `AGENT_MAX_LAUNCHES_PER_HOUR` | optional, default `10` — launches by one person in a rolling hour |
| `AGENT_MAX_LAUNCHES_PER_DAY` | optional, default `10` — launches by everyone in a rolling day |
| `CRON_SECRET` | only if you add a cron (below) |

Any of the three caps set to `0` turns **Accept & build** off entirely, which is the
switch to reach for if an agent is loose. A value that is not a whole number is a
startup error rather than a fall back to the default — a cap that silently reverts
is a cap nobody is enforcing.

### 6. Optional: a cron instead of the page

Page-driven polling means a run advances only while someone with `can_ship` has
`/features` open. On a plan that allows a sub-daily cron, add to `vercel.json` and
set `CRON_SECRET`:

```json
"crons": [{ "path": "/api/agents/sync", "schedule": "*/5 * * * *" }]
```

Left out by default because Hobby caps cron at once a day, and a daily backstop is
worse than the page poll.

## Things you should know before you trust it

**QA runs against production data.** There is one Supabase project. `browser-qa` is
told to prefer existing rows, prefix anything it creates with `[qa]`, and clean up
in the same pass — but it is an agent following instructions, not a transaction that
rolls back. If you start seeing debris, the fix is a second Supabase project for QA,
not a stricter prompt.

**The verdict is self-reported.** Nothing downstream re-checks the agent's `PASS`.
An unparseable or missing verdict is read as `FAIL`, so the failure mode is a run
that parks rather than one that overstates itself. A confident `PASS` is worth
exactly what the agent's browser QA was worth, which is why it buys a review and
not a merge. Read the diff, not the summary.

**Who may advance a run.** `/api/agents/sync` needs either the `CRON_SECRET` or a
session holding `can_ship` — the same capability `/api/agents/launch` checks. Every
tick costs Cursor requests and can send the one paid retry, so a signed-in session
is not enough. `feature_request_runs` stays readable by everyone; watching is free,
driving is not.

**What the tracker does not know.** Whether the PR was merged. There is no GitHub
webhook and no credential to poll with, so the run stops at `awaiting_review` and
stays there forever — `shipped` on a run is a status nothing writes. What does
move is `feature_requests.resolution`, and only because an admin presses **Mark
shipped** on the card. Forget to, and the request sits in the open queue with a
merged PR attached. If that turns out to bite, the fix is a webhook that closes the
loop honestly, not the tracker guessing from the fact that QA passed.

**One run per request, two attempts total.** Enforced by a partial unique index and
by `attempt between 1 and 2` on the table, not only by the code. Pressing **Build
again** on a parked request starts a fresh run, which is deliberate.

**Cost is unbounded per run.** A `deep-implementer` on a large model can work for a
long time on a badly specified request. The request text is the whole brief, so a
vague one is expensive twice. What *is* bounded is how many runs exist: the three
caps above are checked before the row is claimed, so a refused launch has spent
nothing. Hitting one is a **429** on the card that names the cap and says when to
come back.

**Nobody polls Cursor more than once every 15 seconds per run.** `sync` claims each
run with a conditional update on `last_synced_at` before it talks to Cursor, so the
number of browsers watching a card has no effect on the number of API calls it
makes. The claim is also what stops the single QA-failure retry being sent twice by
two overlapping ticks — that would buy two agents for one failure.

**If the launch endpoint crashes mid-flight**, the claimed row would hold the
one-run lock forever; `sync` releases anything still `queued` with no Cursor ids
after five minutes.
