import { cn } from '@/lib/utils'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger
} from '@/components/ui/select'
import { STATUSES, statusMeta, type TaskStatus } from '@/components/task/fields'

interface TaskStatusSelectProps {
  value: TaskStatus
  onChange: (next: TaskStatus) => void
  disabled?: boolean
}

/**
 * Status edits from the row (plan §8: "status changes from the row's status
 * cell and from the slide-over"). Presentational on purpose: the value always
 * comes from server state, so a refused write leaves the trigger showing the
 * true status while the caller surfaces the error — there is no local copy
 * that could claim a change the database rejected.
 */
export function TaskStatusSelect({ value, onChange, disabled }: TaskStatusSelectProps) {
  const current = statusMeta(value)

  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(next as TaskStatus)}
    >
      <SelectTrigger
        aria-label={`Status: ${current.label}. Change status`}
        className="h-7 w-[108px] gap-1.5 rounded-md border-transparent bg-transparent px-2 text-[11px] font-bold uppercase tracking-wide text-slate-600 hover:border-slate-200 focus:ring-1 focus:ring-slate-300 focus:ring-offset-0 disabled:opacity-60 dark:text-slate-300 dark:hover:border-slate-700 dark:focus:ring-slate-600"
      >
        {/* A div, not a span: the trigger's `[&>span]:line-clamp-1` collapses
            flex rows (same Radix quirk fields.tsx works around). */}
        <div className="flex min-w-0 items-center gap-1.5 truncate">
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', current.dot)} aria-hidden />
          <span className="truncate">{current.label}</span>
        </div>
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((s) => (
          <SelectItem key={s.id} value={s.id} className="text-[13px]">
            <span className="flex items-center gap-2">
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', s.dot)} aria-hidden />
              {s.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default TaskStatusSelect
