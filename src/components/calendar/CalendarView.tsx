import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { freshnessDotClass, freshnessOf } from '@/data/freshness'
import type { SnapshotTask } from '@/data/queries'

// The second read on "when is it going to be done" (plan §3).
//
// Two deliberate changes from the version this replaces:
//
//  1. DUE DATES ONLY. The old calendar plotted every task twice, once on its
//     start date and once on its due date, which turned a month into a smear
//     of overlapping bars. `startDate` is gone from the model, so each task now
//     appears exactly once, on the day it lands.
//
//  2. It speaks the Snapshot's language. Owner avatar and freshness dot on
//     every chip, so the calendar answers questions 1 and 2 in the same visual
//     vocabulary rather than being a separate dialect you have to learn.

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

const MAX_CHIPS = 4

/** Local YYYY-MM-DD, matching how `due_date` is stored. */
function toKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const navBtnClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-500 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:text-slate-100'

interface CalendarViewProps {
  tasks: SnapshotTask[]
  onOpenTask: (taskId: string) => void
}

export default function CalendarView({ tasks, onOpenTask }: CalendarViewProps) {
  const today = new Date()
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() })

  const byDate = useMemo(() => {
    const map = new Map<string, SnapshotTask[]>()
    for (const task of tasks) {
      if (!task.due_date) continue
      const list = map.get(task.due_date)
      if (list) list.push(task)
      else map.set(task.due_date, [task])
    }
    // Ranked work first inside a day, so a busy cell leads with what matters.
    for (const list of map.values()) {
      list.sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
    }
    return map
  }, [tasks])

  const { year, month } = cursor
  const first = new Date(year, month, 1)
  const startOffset = (first.getDay() + 6) % 7 // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weeks = Math.ceil((startOffset + daysInMonth) / 7)
  const todayKey = toKey(today)

  const cells: Date[] = []
  for (let i = 0; i < weeks * 7; i++) {
    cells.push(new Date(year, month, 1 - startOffset + i))
  }

  const goPrev = () =>
    setCursor(({ year, month }) =>
      month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 }
    )
  const goNext = () =>
    setCursor(({ year, month }) =>
      month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 }
    )
  const goToday = () => setCursor({ year: today.getFullYear(), month: today.getMonth() })

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button className={navBtnClass} onClick={goPrev} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <h2 className="min-w-[168px] text-center text-[17px] font-bold tracking-tight">
            {MONTHS[month]} {year}
          </h2>
          <button className={navBtnClass} onClick={goNext} aria-label="Next month">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
          <button
            className="ml-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:text-slate-100"
            onClick={goToday}
          >
            Today
          </button>
        </div>
        <div className="flex items-center gap-3.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Aging
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Stale or blocked
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800">
        {WEEKDAYS.map((d) => (
          <div
            key={d}
            className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500"
          >
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
        {cells.map((date, i) => {
          const key = toKey(date)
          const inMonth = date.getMonth() === month
          const isToday = key === todayKey
          const entries = byDate.get(key) ?? []
          const shown = entries.slice(0, MAX_CHIPS)
          const extra = entries.length - shown.length

          return (
            <div
              key={i}
              className={cn(
                'flex min-h-[76px] flex-col gap-1 p-1.5 pb-2 md:min-h-[104px]',
                isToday ? 'bg-primary/5 dark:bg-primary/15' : 'bg-white dark:bg-slate-900',
                !inMonth && 'bg-slate-50 dark:bg-slate-950'
              )}
            >
              <div
                className={cn(
                  'text-xs font-semibold tabular-nums',
                  isToday
                    ? 'flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground'
                    : 'text-slate-500 dark:text-slate-400',
                  !inMonth && 'text-slate-300 dark:text-slate-600'
                )}
              >
                {date.getDate()}
              </div>

              <div className="flex flex-col gap-[3px] overflow-hidden max-md:flex-row max-md:flex-wrap">
                {shown.map((task) => (
                  <button
                    key={task.id}
                    className="flex w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-left text-[11.5px] transition-colors hover:bg-slate-100 max-md:w-auto max-md:border-0 max-md:bg-transparent max-md:p-0.5 dark:border-slate-800 dark:bg-slate-950 dark:hover:bg-slate-800"
                    style={{ borderLeft: `3px solid ${task.initiative?.color ?? '#4b5563'}` }}
                    onClick={() => onOpenTask(task.id)}
                    title={`${task.title} — ${task.owner?.name ?? 'Unassigned'}${
                      task.position ? ` · #${task.position}` : ''
                    }`}
                  >
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', freshnessDotClass(freshnessOf(task)))}
                      aria-hidden
                    />
                    <Avatar name={task.owner?.name} size={14} title={task.owner?.name} />
                    <span className="truncate max-md:hidden">{task.title}</span>
                  </button>
                ))}
                {extra > 0 && (
                  <span className="pl-0.5 text-[10.5px] text-slate-400 dark:text-slate-500">
                    +{extra} more
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
