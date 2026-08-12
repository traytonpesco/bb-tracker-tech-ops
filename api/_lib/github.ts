import { config } from './env.js'

/**
 * Merging the agent's PR is the moment code reaches production, so this module does
 * exactly one thing and reports precisely what happened. "Already merged" is a
 * success, not an error — a retried sync tick must not park a shipped run.
 */

export interface MergeOutcome {
  merged: boolean
  /** Set when the merge was refused for a reason a human needs to see. */
  reason?: string
}

interface PullRef {
  owner: string
  repo: string
  number: number
}

export function parsePrUrl(prUrl: string): PullRef | null {
  const match = /github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(prUrl)
  if (!match) return null
  return { owner: match[1], repo: match[2], number: Number(match[3]) }
}

async function gh(path: string, init?: RequestInit) {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${config.githubToken()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.headers ?? {})
    }
  })
}

export async function mergePullRequest(prUrl: string, title: string): Promise<MergeOutcome> {
  const ref = parsePrUrl(prUrl)
  if (!ref) return { merged: false, reason: `Could not read a PR number out of ${prUrl}` }

  const { owner, repo, number } = ref

  const stateRes = await gh(`/repos/${owner}/${repo}/pulls/${number}`)
  if (!stateRes.ok) {
    return { merged: false, reason: `GitHub returned ${stateRes.status} reading the PR` }
  }
  const pr = (await stateRes.json()) as { merged?: boolean; mergeable?: boolean | null; state?: string }

  if (pr.merged) return { merged: true }
  if (pr.state === 'closed') return { merged: false, reason: 'The PR was closed without merging' }
  // `mergeable` is null while GitHub is still computing it. Leave the run open and
  // let the next tick ask again rather than guessing.
  if (pr.mergeable === false) return { merged: false, reason: 'The PR has conflicts with main' }
  if (pr.mergeable == null) return { merged: false, reason: 'pending-mergeability' }

  const mergeRes = await gh(`/repos/${owner}/${repo}/pulls/${number}/merge`, {
    method: 'PUT',
    body: JSON.stringify({ merge_method: 'squash', commit_title: title })
  })

  if (mergeRes.ok) return { merged: true }
  // 405 is GitHub's "not mergeable right now", which includes the already-merged
  // race between two sync ticks; re-read rather than trusting the code alone.
  if (mergeRes.status === 405 || mergeRes.status === 409) {
    const recheck = await gh(`/repos/${owner}/${repo}/pulls/${number}`)
    if (recheck.ok) {
      const now = (await recheck.json()) as { merged?: boolean }
      if (now.merged) return { merged: true }
    }
  }
  return { merged: false, reason: `GitHub refused the merge (${mergeRes.status}): ${await mergeRes.text()}` }
}
