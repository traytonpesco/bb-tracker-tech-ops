/**
 * The prompt is the product here. Everything else in this pipeline is plumbing that
 * moves a string from a card in the tracker to a VM and a verdict back again — this
 * file decides whether what comes back is worth merging.
 *
 * Three things it has to do:
 *   1. Route. The orchestrator picks `fast-implementer` or `deep-implementer`; the
 *      rubric lives in those agents' `description` fields in `.cursor/agents/`, so
 *      this prompt points at the decision instead of restating it.
 *   2. Constrain. The repo's own rules are the guardrail, not a paraphrase of them.
 *   3. Report in a shape a program can read, because the answer decides whether a
 *      pull request goes in front of a reviewer or the card goes amber.
 */

export interface FeatureRequestContext {
  id: string
  title: string
  description: string
  use_case: string | null
  page_path: string | null
  authorName: string
  upCount: number
  downCount: number
  acceptedBy: string
}

/** Fenced so it survives an agent that wraps its closing message in markdown. */
export const RESULT_OPEN = '<<<BBCT-RESULT'
export const RESULT_CLOSE = 'BBCT-RESULT>>>'

export interface AgentVerdict {
  verdict: 'PASS' | 'FAIL'
  model?: string
  summary?: string
  qa?: string
}

/**
 * Absence of a verdict is a FAIL. An agent that finished without saying its QA
 * passed has not said its QA passed, and the only safe reading of silence is the
 * one that does not present the branch as finished work.
 */
export function parseVerdict(result: string | undefined): AgentVerdict {
  if (!result) return { verdict: 'FAIL', summary: 'The agent finished without a result message.' }

  const start = result.lastIndexOf(RESULT_OPEN)
  const end = result.lastIndexOf(RESULT_CLOSE)
  if (start === -1 || end === -1 || end < start) {
    return {
      verdict: 'FAIL',
      summary: result.slice(-1500),
      qa: 'No machine-readable verdict block in the result, so this was not put up for review.'
    }
  }

  try {
    const parsed = JSON.parse(result.slice(start + RESULT_OPEN.length, end).trim()) as Partial<AgentVerdict>
    return {
      verdict: parsed.verdict === 'PASS' ? 'PASS' : 'FAIL',
      model: parsed.model,
      summary: parsed.summary ?? result.slice(-1500),
      qa: parsed.qa
    }
  } catch {
    return {
      verdict: 'FAIL',
      summary: result.slice(-1500),
      qa: 'The verdict block was not valid JSON, so this was not put up for review.'
    }
  }
}

const RESULT_CONTRACT = `## How to finish

Your closing message must end with this block, exactly, and nothing after it:

${RESULT_OPEN}
{
  "verdict": "PASS" | "FAIL",
  "model": "the subagent model that wrote the implementation",
  "summary": "what you changed, in two or three sentences a non-engineer can read",
  "qa": "what browser-qa actually exercised and saw"
}
${RESULT_CLOSE}

**PASS puts your pull request in front of a teammate as finished work, ready to
merge.** Say PASS only when \`browser-qa\` drove the finished feature in a real
browser and it worked. Anything else — could not verify, ran out of time, works but
you are unsure, typecheck clean but never opened the app — is FAIL with the reason
in \`qa\`. FAIL is a normal outcome and costs nothing but a second pass. A PASS you
were not sure about spends a reviewer's afternoon discovering that, and the whole
point of the verdict is that it is worth trusting.`

export function buildLaunchPrompt(ctx: FeatureRequestContext): string {
  return `You are taking one feature request in bb-connect-tracker from a card to a
pull request, end to end: implement it, verify it in a browser, and leave a branch a
reviewer can read straight through and merge without finding surprises.

## Read first

\`AGENTS.md\` and \`memory-bank/INVARIANTS.md\`, before anything else. They are short
and they are binding. The app answers exactly three questions — who is working on
what, when will it be done, what are the top priorities — and a request that serves
none of them should come back as a FAIL saying so rather than as a feature.

## The request

Title: ${ctx.title}

${ctx.description}
${ctx.use_case ? `\nWhen they would use it: ${ctx.use_case}` : ''}
${ctx.page_path ? `\nSubmitted from: ${ctx.page_path}` : ''}
Submitted by: ${ctx.authorName}
Team votes: ${ctx.upCount} up, ${ctx.downCount} down
Accepted by: ${ctx.acceptedBy}

Nobody is going to clarify this for you. Where it is ambiguous, choose the reading
that changes the least and say which reading you took in your summary.

## How to work

1. **Route it.** Read the \`description\` fields of the subagents in
   \`.cursor/agents/\`. \`fast-implementer\` (a small, quick model) handles contained
   UI work; \`deep-implementer\` (a large model) handles migrations, RLS, permissions,
   auth, write paths and anything cross-cutting. Choose on blast radius, not on how
   long the request is — one sentence asking for a new column in the database is
   deep work, three paragraphs asking for a badge is not. If you are between them,
   take the deeper one: the cost of the wrong choice is asymmetric. Delegate the
   implementation rather than writing it yourself.
2. **Verify it.** Delegate to \`browser-qa\` when the implementation is done. It is
   read-only and it signs in with the QA account, so it reports and does not patch.
   A clean typecheck and a clean build prove nothing about whether the feature
   works — do not skip this and do not do it yourself in its place.
3. **Fix what QA found**, by sending it back to the implementer, then have
   \`browser-qa\` confirm the fix. Iterate here rather than shipping something you
   know is half right.
4. **Leave the branch clean.** The gates are \`npx tsc --noEmit -p tsconfig.app.json\`
   and \`npm run build\`; if you touched the database or a policy, also
   \`node scripts/verify-rls.mjs\`. Do not weaken a check to make it pass. Do not run
   \`supabase start\` or Docker — development here is cloud-first.

Commit with a message in the style of the existing log: what changed and why, no
mention of an agent having written it.

${RESULT_CONTRACT}`
}

export function buildRetryPrompt(qaFinding: string | undefined): string {
  return `Your QA pass did not come back clean, and this is the one retry — there is
no third attempt. If this run does not end in a verified PASS, the request goes back
to a human with whatever state you leave it in.

What went wrong last time:

${qaFinding?.trim() || 'No usable detail was reported, which is itself the problem: the previous run finished without a readable verdict.'}

Fix the cause rather than the symptom. Then have \`browser-qa\` exercise the whole
feature again from a fresh sign-in — not only the step that failed, since the fix may
have moved the failure somewhere else. Keep working on the same branch and PR.

If the real answer is that this request cannot be implemented as specified, say that
in \`summary\` with a FAIL verdict. That is a genuinely useful outcome and far better
than a plausible-looking diff that does not do what was asked.

${RESULT_CONTRACT}`
}
