import { cn } from '@/lib/utils'
import { formatDue, freshnessDotClass, freshnessLabel, freshnessOf } from '@/data/freshness'

/**
 * `/`'s `DueCell` keeps the date itself neutral and lets the dot carry the
 * freshness. This route is the diagnostic view (plan §8 Journey 2), where a
 * stale or overdue date has to be found in one scan of a longer table — so
 * here the date goes red with its dot. Still no red row: the chip and the
 * date are the whole treatment.
 */
export function TaskDueCell({
  status,
  due_date,
  due_confirmed_at
}: {
  status?: string | null
  due_date: string | null
  due_confirmed_at: string | null
}) {
  const target = { status, due_date, due_confirmed_at }
  const freshness = freshnessOf(target)

  if (freshness === 'blocked') {
    return (
      <span className="rounded bg-red-50 px-1 py-px text-[10px] font-bold uppercase tracking-wide text-red-600 dark:bg-red-950/60 dark:text-red-400">
        blocked
      </span>
    )
  }
  if (!due_date) return <span className="text-slate-300 dark:text-slate-600">—</span>

  return (
    <span className="flex items-center gap-1.5" title={freshnessLabel(target)}>
      <span className={cn('h-2 w-2 shrink-0 rounded-full', freshnessDotClass(freshness))} aria-hidden />
      <span
        className={cn(
          'tabular-nums',
          freshness === 'stale' && 'font-medium text-red-600 dark:text-red-400'
        )}
      >
        {formatDue(due_date)}
      </span>
    </span>
  )
}

export default TaskDueCell
