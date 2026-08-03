import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import DocChips from '@/components/documents/DocChips'
import type { DocumentRef, SnapshotTask } from '@/data/queries'
import { formatDue, freshnessDotClass, freshnessLabel, freshnessOf } from '@/data/freshness'
import { ROW_GRID } from './layout'

// The single row shared by THE TEN and EVERYTHING ELSE. Rank, task, owner,
// date, docs — read left to right it answers the three questions in order
// (plan §2), which only works if there is exactly one implementation of it.

interface SnapshotRowProps {
  task: SnapshotTask
  /** Rank number for THE TEN; omitted in EVERYTHING ELSE. */
  rank?: number | null
  onOpenTask: (taskId: string) => void
  onOpenDocument: (doc: DocumentRef) => void
  /** Drag handle slot — admins only, and only in THE TEN. */
  handle?: ReactNode
  /** Trailing slot for the row's one privileged action (promote / remove). */
  action?: ReactNode
  dragging?: boolean
  className?: string
}

export default function SnapshotRow({
  task,
  rank,
  onOpenTask,
  onOpenDocument,
  handle,
  action,
  dragging,
  className
}: SnapshotRowProps) {
  const freshness = freshnessOf(task)
  const isDone = task.status === 'done'

  return (
    <div
      role="row"
      className={cn(
        ROW_GRID,
        'group h-11 rounded-lg px-2 text-sm transition-colors',
        'hover:bg-slate-900/[0.035] dark:hover:bg-white/[0.05]',
        dragging && 'bg-white shadow-lg ring-1 ring-primary/30 dark:bg-slate-900',
        className
      )}
    >
      <div role="cell" className="flex items-center justify-center">
        {handle}
      </div>

      <div
        role="cell"
        className={cn(
          'text-right text-[13px] font-semibold tabular-nums',
          rank ? 'text-slate-900 dark:text-slate-100' : 'text-transparent'
        )}
      >
        {rank ?? ''}
      </div>

      <div role="cell" className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden
          className="h-4 w-[3px] shrink-0 rounded-full"
          style={{ background: task.initiative?.color ?? 'transparent' }}
        />
        <button
          type="button"
          onClick={() => onOpenTask(task.id)}
          className={cn(
            'min-w-0 truncate text-left outline-none hover:text-primary focus-visible:text-primary focus-visible:underline',
            isDone ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-slate-100'
          )}
          title={task.title}
        >
          {task.title}
        </button>
        {task.initiative && (
          <span className="hidden shrink-0 truncate text-xs text-slate-400 lg:inline dark:text-slate-500">
            {task.initiative.name}
          </span>
        )}
      </div>

      <div role="cell" className="flex min-w-0 items-center gap-2">
        <Avatar name={task.owner?.name} size={22} title={task.owner?.email} />
        <span
          className={cn(
            'min-w-0 truncate text-[13px]',
            task.owner ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'
          )}
        >
          {task.owner?.name ?? 'Unassigned'}
        </span>
      </div>

      <div role="cell" className="flex min-w-0 items-center gap-2">
        {task.status === 'blocked' ? (
          // A blocked task's date is not a prediction, so it does not get one.
          <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
            Blocked
          </span>
        ) : (
          <>
            <span className="w-[3.75rem] shrink-0 tabular-nums text-slate-700 dark:text-slate-300">
              {formatDue(task.due_date)}
            </span>
            <span
              aria-hidden
              className={cn('h-1.5 w-1.5 shrink-0 rounded-full', freshnessDotClass(freshness))}
            />
            <span className="min-w-0 truncate text-xs text-slate-400 dark:text-slate-500">
              {freshnessLabel(task)}
            </span>
          </>
        )}
      </div>

      <div role="cell" className="flex items-center">
        <DocChips
          documents={task.documents}
          onOpen={onOpenDocument}
          onOpenAll={() => onOpenTask(task.id)}
        />
      </div>

      <div role="cell" className="flex items-center justify-end">
        {action}
      </div>
    </div>
  )
}

/** Column labels, aligned to the same grid as the rows beneath them. */
export function SnapshotHeader({ rankLabel = '#' }: { rankLabel?: string }) {
  return (
    <div
      role="row"
      className={cn(
        ROW_GRID,
        'h-7 px-2 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500'
      )}
    >
      <span role="columnheader" />
      <span role="columnheader" className="text-right">
        {rankLabel}
      </span>
      <span role="columnheader">Task</span>
      <span role="columnheader">Owner</span>
      <span role="columnheader">By when</span>
      <span role="columnheader">Docs</span>
      <span role="columnheader" />
    </div>
  )
}
