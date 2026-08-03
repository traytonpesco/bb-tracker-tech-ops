import { useCallback, useMemo, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth'
import { rankedTasks, useSnapshot, type DocumentRef, type SnapshotTask } from '@/data/queries'
import { PermissionError, useReorderRank, useUnrank } from '@/data/mutations'
import TheTen from './TheTen'
import EverythingElse, { type GroupBy } from './EverythingElse'
import PromoteDialog from './PromoteDialog'
import { useScope, type Scope } from './useScope'

// The Snapshot: one screen, three columns, three questions (plan §2).
//
// Everything here is derived from a single `useSnapshot()` fetch, so the rank,
// the owner and the date can never render from different instants.

interface SnapshotProps {
  onOpenTask: (taskId: string) => void
  onOpenDocument: (doc: DocumentRef) => void
}

export default function Snapshot({ onOpenTask, onOpenDocument }: SnapshotProps) {
  const { profile } = useAuth()
  const { data: tasks, isLoading, error } = useSnapshot()
  const [scope, setScope] = useScope(profile?.is_admin)
  const [groupBy, setGroupBy] = useState<GroupBy>('person')
  const [promoting, setPromoting] = useState<SnapshotTask | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const reorder = useReorderRank()
  const unrank = useUnrank()

  const isAdmin = Boolean(profile?.is_admin)
  const all = useMemo(() => tasks ?? [], [tasks])

  const ranked = useMemo(() => rankedTasks(all), [all])
  const rankedIds = useMemo(() => ranked.map((t) => t.id), [ranked])

  const inScope = useCallback(
    (task: SnapshotTask) => scope === 'everyone' || task.owner_id === profile?.id,
    [scope, profile?.id]
  )

  const visibleRanked = useMemo(() => ranked.filter(inScope), [ranked, inScope])
  const visibleUnranked = useMemo(
    () => all.filter((t) => t.position === null && inScope(t)),
    [all, inScope]
  )

  // An RLS refusal comes back as a resolved-looking 200; the mutation hooks turn
  // that into a PermissionError, and it is only real if the user is told.
  const report = (err: unknown) => {
    if (err instanceof PermissionError) {
      setActionError('Only an admin can change the ranking. Nothing was saved.')
    } else {
      setActionError(err instanceof Error ? err.message : 'Something went wrong. Nothing was saved.')
    }
  }

  const handleReorder = async (orderedTaskIds: string[]) => {
    setActionError(null)
    try {
      return await reorder.mutateAsync(orderedTaskIds)
    } catch (err) {
      report(err)
      throw err
    }
  }

  const handleUnrank = async (task: SnapshotTask) => {
    setActionError(null)
    try {
      await unrank.mutateAsync(task.id)
      // Renumber what is left so the ten stays 1..n with no hole for the next
      // promotion to collide with.
      const remaining = rankedIds.filter((id) => id !== task.id)
      if (remaining.length > 0) await reorder.mutateAsync(remaining)
    } catch (err) {
      report(err)
    }
  }

  const handlePromote = async (task: SnapshotTask) => {
    if (ranked.length >= 10) {
      setPromoting(task)
      return
    }
    setActionError(null)
    try {
      await reorder.mutateAsync([...rankedIds, task.id])
    } catch (err) {
      report(err)
    }
  }

  const handleSwap = async (displacedTaskId: string) => {
    if (!promoting) return
    setActionError(null)
    const incomingId = promoting.id
    try {
      // The displaced row has to go before the incoming one can take its
      // position — `position` is unique, and PostgREST gives each request its
      // own transaction, so the deferred constraint cannot cover both.
      await unrank.mutateAsync(displacedTaskId)
      await reorder.mutateAsync(rankedIds.map((id) => (id === displacedTaskId ? incomingId : id)))
      setPromoting(null)
    } catch (err) {
      report(err)
      setPromoting(null)
    }
  }

  if (isLoading) {
    return <div className="px-4 py-10 text-sm text-slate-400 md:px-8">Loading the snapshot…</div>
  }

  if (error) {
    return (
      <div className="px-4 py-10 md:px-8">
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          Could not load the snapshot: {error instanceof Error ? error.message : String(error)}
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-7 px-4 pb-16 pt-4 md:px-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Snapshot
        </h1>
        <span className="text-xs text-slate-400 dark:text-slate-500">
          {new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric'
          })}
        </span>
        <div className="ml-auto">
          <ScopeToggle value={scope} onChange={setScope} />
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss"
            className="shrink-0 rounded p-0.5 hover:bg-red-600/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}

      <TheTen
        tasks={visibleRanked}
        rankedIds={rankedIds}
        canRank={isAdmin}
        emptyMessage={
          scope === 'mine'
            ? 'None of your work is in the top ten.'
            : 'Nothing is ranked yet.'
        }
        reorderDisabledReason={
          scope === 'mine' ? 'switch to Everyone to reorder' : undefined
        }
        onReorder={handleReorder}
        onUnrank={handleUnrank}
        onOpenTask={onOpenTask}
        onOpenDocument={onOpenDocument}
      />

      <EverythingElse
        tasks={visibleUnranked}
        groupBy={groupBy}
        onChangeGroupBy={setGroupBy}
        canRank={isAdmin}
        emptyMessage={
          scope === 'mine'
            ? 'Nothing else is assigned to you.'
            : 'Everything is in the top ten.'
        }
        onPromote={handlePromote}
        onOpenTask={onOpenTask}
        onOpenDocument={onOpenDocument}
      />

      <PromoteDialog
        incoming={promoting}
        ranked={ranked}
        pending={reorder.isPending || unrank.isPending}
        onCancel={() => setPromoting(null)}
        onConfirm={handleSwap}
      />
    </div>
  )
}

function ScopeToggle({ value, onChange }: { value: Scope; onChange: (next: Scope) => void }) {
  return (
    <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      {(['mine', 'everyone'] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={value === option}
          className={cn(
            'rounded-full px-3.5 py-1 text-[13px] font-medium capitalize transition-colors',
            value === option
              ? 'bg-primary text-primary-foreground'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          )}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
