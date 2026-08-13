import { useState } from 'react'
import {
  AlertTriangle,
  Bot,
  GitPullRequest,
  Lightbulb,
  Loader2,
  ThumbsDown,
  ThumbsUp
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth'
import Avatar from '@/components/Avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TaskRowShell } from '@/components/task/TaskRowShell'
import { ErrorBanner, errorMessage } from '@/components/task/fields'
import {
  useAcceptFeatureRequest,
  useResolveFeatureRequest,
  useVoteFeatureRequest
} from '@/data/mutations'
import {
  isRunActive,
  useFeatureRequests,
  useFeatureRunSync,
  type FeatureRequestResolution,
  type FeatureRequestRow,
  type FeatureRequestRun,
  type FeatureRequestVote
} from '@/data/queries'
import { PageState, errorText } from './cells'

function formatSubmittedAt(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

function sortFeatureRequests(rows: FeatureRequestRow[]) {
  return [...rows].sort((a, b) => {
    if (a.resolution === null && b.resolution !== null) return -1
    if (a.resolution !== null && b.resolution === null) return 1
    if (a.resolution === null && b.resolution === null) {
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    }
    return new Date(b.resolved_at ?? 0).getTime() - new Date(a.resolved_at ?? 0).getTime()
  })
}

function ResolutionBadge({ resolution }: { resolution: FeatureRequestResolution }) {
  if (resolution === 'shipped') {
    return (
      <Badge
        variant="outline"
        className="border-emerald-200 bg-emerald-50 px-2 py-0 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400"
      >
        Shipped
      </Badge>
    )
  }
  return (
    <Badge
      variant="secondary"
      className="px-2 py-0 text-[11px] font-medium text-slate-500 dark:text-slate-400"
    >
      Declined
    </Badge>
  )
}

export default function Features() {
  const { data, isLoading, error } = useFeatureRequests()
  const [actionError, setActionError] = useState<string | null>(null)
  // Zero doubles as "not loaded yet" and "nothing failed but the queue is empty";
  // neither is worth a figure beside the title, and the empty state already says so.
  const openCount = data?.filter((row) => row.resolution === null).length ?? 0

  useFeatureRunSync(data?.some((row) => isRunActive(row.run)) ?? false)

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <header className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Lightbulb className="h-5 w-5 text-primary" aria-hidden />
            Feature requests
            {openCount > 0 && (
              <span className="text-[13px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                {openCount} open
              </span>
            )}
          </h1>
          <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
            Ideas from the team — vote to signal what matters.
          </p>
        </div>
      </header>

      {actionError && (
        <div className="mb-4">
          <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
        </div>
      )}

      {isLoading ? (
        <PageState>Loading…</PageState>
      ) : error ? (
        <PageState>{errorText(error)}</PageState>
      ) : !data || data.length === 0 ? (
        <PageState>
          No feature requests yet. Use the button in the bottom-right corner to submit one.
        </PageState>
      ) : (
        <ul className="flex flex-col gap-2">
          {sortFeatureRequests(data).map((row) => (
            <FeatureRequestCard key={row.id} row={row} onError={setActionError} />
          ))}
        </ul>
      )}
    </div>
  )
}

function FeatureRequestCard({
  row,
  onError
}: {
  row: FeatureRequestRow
  onError: (message: string | null) => void
}) {
  const { profile } = useAuth()
  const isAdmin = Boolean(profile?.is_admin)
  const canShip = Boolean(profile?.can_ship)
  const vote = useVoteFeatureRequest()
  const resolve = useResolveFeatureRequest()
  const accept = useAcceptFeatureRequest()
  const authorName = row.author.name || row.author.email
  const isResolved = row.resolution !== null
  const runInFlight = isRunActive(row.run)

  const acceptAndBuild = () => {
    onError(null)
    accept.mutate({ id: row.id }, { onError: (err) => onError(errorMessage(err)) })
  }

  const castVote = (next: FeatureRequestVote) => {
    const voteValue = row.myVote === next ? null : next
    onError(null)
    vote.mutate(
      { requestId: row.id, vote: voteValue },
      { onError: (err) => onError(errorMessage(err)) }
    )
  }

  const setResolution = (resolution: FeatureRequestResolution | null) => {
    onError(null)
    resolve.mutate(
      { id: row.id, resolution },
      { onError: (err) => onError(errorMessage(err)) }
    )
  }

  if (isResolved && row.resolution) {
    return (
      <li>
        <TaskRowShell className="py-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-tight">{row.title}</h2>
            <ResolutionBadge resolution={row.resolution} />
            {row.run?.pr_url && <PullRequestLink url={row.run.pr_url} />}
            {isAdmin && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                disabled={resolve.isPending}
                onClick={() => setResolution(null)}
              >
                Reopen
              </Button>
            )}
          </div>
          {row.run?.summary && (
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {row.run.summary}
            </p>
          )}
        </TaskRowShell>
      </li>
    )
  }

  return (
    <li>
      <TaskRowShell className="py-3">
        <div className="flex gap-4">
          <VoteColumn
            upCount={row.upCount}
            downCount={row.downCount}
            myVote={row.myVote}
            disabled={vote.isPending}
            onUp={() => castVote(1)}
            onDown={() => castVote(-1)}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-tight">{row.title}</h2>
              {canShip && !runInFlight && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 px-2 text-[11px]"
                  disabled={accept.isPending}
                  onClick={acceptAndBuild}
                  title="Hands this to a cloud agent, which implements it, tests it in a browser, and opens a pull request for you to review and merge."
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden />
                  {accept.isPending ? 'Starting…' : row.run ? 'Build again' : 'Accept & build'}
                </Button>
              )}
              {/* Nothing tells this app that a PR was merged — GitHub would have to,
                  and there is no webhook — so the queue learns it from whoever did
                  the merging. Shown only once a PR exists, because before that there
                  is nothing a person could have merged. */}
              {isAdmin && !runInFlight && row.run?.pr_url && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  disabled={resolve.isPending}
                  onClick={() => setResolution('shipped')}
                >
                  Mark shipped
                </Button>
              )}
              {isAdmin && !runInFlight && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  disabled={resolve.isPending}
                  onClick={() => setResolution('declined')}
                >
                  Decline
                </Button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
              {row.description}
            </p>
            {row.use_case && (
              <p className="mt-2 text-[12.5px] text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-600 dark:text-slate-300">When:</span>{' '}
                {row.use_case}
              </p>
            )}
            {row.run && <RunPanel run={row.run} />}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-400 dark:text-slate-500">
              <span className="flex items-center gap-1.5">
                <Avatar name={authorName} size={16} title={authorName} />
                {authorName}
              </span>
              <span>{formatSubmittedAt(row.created_at)}</span>
              {row.page_path && <span className="truncate">from {row.page_path}</span>}
            </div>
          </div>
        </div>
      </TaskRowShell>
    </li>
  )
}

function PullRequestLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 underline-offset-2 hover:text-primary hover:underline dark:text-slate-400"
    >
      <GitPullRequest className="h-3.5 w-3.5" aria-hidden />
      {url.split('/').pop()}
    </a>
  )
}

/**
 * What the agent is doing, in the queue rather than in a dashboard somewhere else.
 * Deliberately quiet while the run is healthy and loud only when it stops needing a
 * machine and starts needing a person. Two states do that and they are not the same
 * ask: `needs_attention` is amber because something went wrong, `awaiting_review` is
 * green because nothing did and there is a diff to read.
 */
function RunPanel({ run }: { run: FeatureRequestRun }) {
  const active = isRunActive(run)
  const stuck = run.status === 'needs_attention' || run.status === 'failed'
  const readyToMerge = run.status === 'awaiting_review'

  return (
    <div
      className={cn(
        'mt-3 rounded-md border px-3 py-2',
        stuck && 'border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/30',
        readyToMerge &&
          'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/30',
        !stuck &&
          !readyToMerge &&
          'border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40'
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 font-medium',
            stuck && 'text-amber-700 dark:text-amber-400',
            readyToMerge && 'text-emerald-700 dark:text-emerald-400',
            !stuck && !readyToMerge && 'text-slate-600 dark:text-slate-300'
          )}
        >
          {active ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : stuck ? (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          ) : readyToMerge ? (
            <GitPullRequest className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <Bot className="h-3.5 w-3.5" aria-hidden />
          )}
          {runLabel(run)}
        </span>
        {run.model && <span className="text-slate-400 dark:text-slate-500">{run.model}</span>}
        {run.pr_url && <PullRequestLink url={run.pr_url} />}
      </div>

      {run.summary && (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
          {run.summary}
        </p>
      )}
      {run.qa_notes && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-600 dark:text-slate-300">QA:</span> {run.qa_notes}
        </p>
      )}
      {run.error && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-amber-700 dark:text-amber-400">
          {run.error}
        </p>
      )}
    </div>
  )
}

function runLabel(run: FeatureRequestRun): string {
  switch (run.status) {
    case 'queued':
      return 'Handing off to an agent'
    // Cursor is the authority on which phase a live run is in, and a second guess
    // here would just be a different number of steps to be wrong about.
    case 'running':
      return run.attempt > 1 ? 'Agent working — second attempt' : 'Agent working'
    case 'awaiting_review':
      return 'QA passed — review the PR and merge it'
    case 'needs_attention':
      return 'Needs you'
    case 'shipped':
      return 'Shipped to main'
    case 'failed':
      return 'The run failed'
    case 'cancelled':
      return 'Cancelled'
  }
}

function VoteColumn({
  upCount,
  downCount,
  myVote,
  disabled,
  onUp,
  onDown
}: {
  upCount: number
  downCount: number
  myVote: FeatureRequestVote | null
  disabled: boolean
  onUp: () => void
  onDown: () => void
}) {
  const btnClass = (active: boolean) =>
    cn(
      'flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:opacity-50',
      active
        ? 'bg-primary/10 text-primary'
        : 'text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/5 dark:hover:text-slate-200'
    )

  return (
    <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
      <button
        type="button"
        onClick={onUp}
        disabled={disabled}
        aria-label={myVote === 1 ? 'Remove upvote' : 'Upvote'}
        aria-pressed={myVote === 1}
        className={btnClass(myVote === 1)}
      >
        <ThumbsUp className="h-4 w-4" aria-hidden />
      </button>
      <span
        className={cn(
          'min-w-[1.25rem] text-center text-[13px] font-semibold tabular-nums',
          upCount - downCount > 0 && 'text-emerald-600 dark:text-emerald-400',
          upCount - downCount < 0 && 'text-red-600 dark:text-red-400',
          upCount - downCount === 0 && 'text-slate-400 dark:text-slate-500'
        )}
        aria-label={`${upCount} up, ${downCount} down`}
      >
        {upCount - downCount}
      </span>
      <button
        type="button"
        onClick={onDown}
        disabled={disabled}
        aria-label={myVote === -1 ? 'Remove downvote' : 'Downvote'}
        aria-pressed={myVote === -1}
        className={btnClass(myVote === -1)}
      >
        <ThumbsDown className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}
