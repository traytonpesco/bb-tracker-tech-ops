// The timeline half of the `/` toggle (plan §11.1): the same rows as the
// table, in the same rank order, drawn against a day axis instead of columns.
//
// Three plan rules shape everything below:
//
//  - A task has exactly one date (§3), so a task is a diamond on its due day,
//    never a bar with an invented width.
//  - A bar's edges come from `initiativeSpan` (data/derive.ts): a typed date
//    wins on its own side, task due dates fill the gaps, and a row with
//    neither draws no bar rather than a zero-width artifact.
//  - Progress is the derived done/total, drawn as the bar's fill. There is no
//    percentage field and there must never be one (§2).

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTaskPanel } from '@/components/task/TaskPanelProvider'
import { byDueDate, initiativeSpan, isAtRisk, type InitiativeSpan } from '@/data/derive'
import { formatDue } from '@/data/freshness'
import { useAllTasks, type InitiativeRow, type TaskRow } from '@/data/queries'
import { PageState, errorText } from '@/routes/cells'

type Zoom = 'week' | 'month' | 'quarter'

// Week zoom is scale-only; month and quarter also enforce a minimum calendar
// window (the current month or quarter) so their headers aren't truncated to
// however far the nearest due date happens to reach.
const PX_PER_DAY: Record<Zoom, number> = { week: 36, month: 14, quarter: 5 }
const ZOOMS: Zoom[] = ['week', 'month', 'quarter']

const HEADER_H = 52
const ROW_H = 56
const TASK_ROW_H = 40

const DAY_MS = 86_400_000

/** Local YYYY-MM-DD, matching how `date` columns are stored. */
function toKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const parseDay = (iso: string) => new Date(`${iso}T00:00:00`)

const labelClass =
  'text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500'

const hoverClass = 'bg-slate-50/80 dark:bg-white/[0.03]'

interface TimelineEntry {
  row: InitiativeRow
  rank: number
  span: InitiativeSpan | null
  /** Top-level tasks only — progress ignores subtasks (§2), so markers do too. */
  tasks: TaskRow[]
}

export function Timeline({ rows }: { rows: InitiativeRow[] }) {
  const { data: tasks, isLoading, error } = useAllTasks()
  const { openTask } = useTaskPanel()
  const [zoom, setZoom] = useState<Zoom>('week')
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [hovered, setHovered] = useState<string | null>(null)

  const entries = useMemo<TimelineEntry[]>(() => {
    const topByInitiative = new Map<string, TaskRow[]>()
    for (const task of tasks ?? []) {
      if (task.parent_task_id) continue
      const list = topByInitiative.get(task.initiative_id)
      if (list) list.push(task)
      else topByInitiative.set(task.initiative_id, [task])
    }
    return rows.map((row, index) => {
      const top = (topByInitiative.get(row.id) ?? []).sort(byDueDate)
      return { row, rank: index + 1, span: initiativeSpan(row, top), tasks: top }
    })
  }, [rows, tasks])

  const todayKey = toKey(new Date())

  // The axis window: wide enough for every bar edge, every marker and today.
  // Month/quarter zoom also floor to the current calendar period so the axis
  // isn't clipped to the latest due date alone. Snapped out to whole weeks so
  // weekend shading and week ticks align.
  const days = useMemo(() => {
    const keys = [todayKey]
    for (const e of entries) {
      if (e.span) keys.push(e.span.start, e.span.end)
      for (const t of e.tasks) if (t.due_date) keys.push(t.due_date)
    }
    keys.sort()
    let start = parseDay(keys[0])
    let end = parseDay(keys[keys.length - 1])

    const today = parseDay(todayKey)
    if (zoom === 'month') {
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
      const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)
      if (monthStart < start) start = monthStart
      if (monthEnd > end) end = monthEnd
    } else if (zoom === 'quarter') {
      const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3
      const quarterStart = new Date(today.getFullYear(), quarterStartMonth, 1)
      const quarterEnd = new Date(today.getFullYear(), quarterStartMonth + 3, 0)
      if (quarterStart < start) start = quarterStart
      if (quarterEnd > end) end = quarterEnd
    }

    start = new Date(start)
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7)) // back to Monday
    end = new Date(end)
    // Out to Sunday, plus two days so a trailing `!n` on a late bar is not clipped.
    end.setDate(end.getDate() + ((7 - end.getDay()) % 7) + 2)
    const out: Date[] = []
    const cursor = new Date(start)
    while (cursor <= end || out.length < 28) {
      out.push(new Date(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }
    return out
  }, [entries, todayKey, zoom])

  const months = useMemo(() => {
    const segs: { key: string; label: string; days: number; containsToday: boolean }[] = []
    for (const d of days) {
      const key = `${d.getFullYear()}-${d.getMonth()}`
      const isToday = toKey(d) === todayKey
      const last = segs[segs.length - 1]
      if (last && last.key === key) {
        last.days += 1
        if (isToday) last.containsToday = true
      } else {
        const withYear = segs.length === 0 || d.getMonth() === 0
        segs.push({
          key,
          days: 1,
          containsToday: isToday,
          label: d.toLocaleDateString('en-US', {
            month: 'long',
            ...(withYear ? { year: 'numeric' } : {})
          })
        })
      }
    }
    return segs
  }, [days, todayKey])

  const weeks = useMemo(() => {
    const out: { key: string; label: string; days: number; containsToday: boolean }[] = []
    for (let i = 0; i < days.length; i += 7) {
      const chunk = days.slice(i, i + 7)
      out.push({
        key: toKey(chunk[0]),
        label: chunk[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        days: chunk.length,
        containsToday: chunk.some((d) => toKey(d) === todayKey)
      })
    }
    return out
  }, [days, todayKey])

  if (isLoading) return <PageState>Loading…</PageState>
  if (error) return <PageState>{errorText(error)}</PageState>

  const px = PX_PER_DAY[zoom]
  const startMs = days[0].getTime()
  const indexOf = (iso: string) => Math.round((parseDay(iso).getTime() - startMs) / DAY_MS)

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const shared = { px, indexOf, hovered, setHovered }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-slate-400 dark:bg-slate-500" aria-hidden />
            Task due
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rotate-45 rounded-[2px] border-2 border-slate-400 dark:border-slate-500"
              aria-hidden
            />
            Done
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-red-500" aria-hidden />
            At risk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-px bg-slate-400 dark:bg-slate-500" aria-hidden />
            Today
          </span>
        </div>
        <ToggleGroup
          type="single"
          value={zoom}
          onValueChange={(v) => {
            if (ZOOMS.includes(v as Zoom)) setZoom(v as Zoom)
          }}
          aria-label="Timeline zoom"
          className="gap-0.5 rounded-md border border-border bg-muted/60 p-0.5"
        >
          {ZOOMS.map((z) => (
            <ToggleGroupItem
              key={z}
              value={z}
              className="h-6 rounded px-2 text-[11px] capitalize data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
            >
              {z}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="flex overflow-hidden rounded-xl border border-border bg-background">
        {/* Row labels — fixed, while the axis scrolls under them. */}
        <div className="w-[300px] shrink-0 border-r border-border">
          <div
            className="flex items-end justify-between border-b border-border px-3 pb-2"
            style={{ height: HEADER_H }}
          >
            <span className={labelClass}>Initiative</span>
            <span className={labelClass}>Tasks</span>
          </div>
          <div className="divide-y divide-border">
            {entries.map((entry) => (
              <InitiativeLabel
                key={entry.row.id}
                entry={entry}
                expanded={expanded.has(entry.row.id)}
                onToggle={() => toggleExpand(entry.row.id)}
                hovered={hovered}
                onHover={setHovered}
                onOpenTask={openTask}
              />
            ))}
          </div>
        </div>

        {/* The day axis. */}
        <div className="min-w-0 flex-1 overflow-x-auto">
          <div className="relative" style={{ width: days.length * px }}>
            <AxisHeader days={days} months={months} weeks={weeks} zoom={zoom} px={px} todayKey={todayKey} />
            <BackgroundLayer days={days} zoom={zoom} px={px} />
            <div className="divide-y divide-border">
              {entries.map((entry) => (
                <InitiativeAxis
                  key={entry.row.id}
                  entry={entry}
                  expanded={expanded.has(entry.row.id)}
                  onOpenTask={openTask}
                  {...shared}
                />
              ))}
            </div>
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-0 w-px bg-slate-400/70 dark:bg-slate-500/60"
              style={{ top: HEADER_H, left: (indexOf(todayKey) + 0.5) * px }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Left panel
// ---------------------------------------------------------------------------

interface LabelProps {
  entry: TimelineEntry
  expanded: boolean
  onToggle: () => void
  hovered: string | null
  onHover: (id: string | null) => void
  onOpenTask: (id: string) => void
}

function InitiativeLabel({ entry, expanded, onToggle, hovered, onHover, onOpenTask }: LabelProps) {
  const { row, rank, tasks } = entry
  const canExpand = tasks.length > 0
  return (
    <>
      <div
        className={cn('flex items-center gap-2 px-3', hovered === row.id && hoverClass)}
        style={{ height: ROW_H }}
        onMouseEnter={() => onHover(row.id)}
        onMouseLeave={() => onHover(null)}
      >
        {canExpand ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={tasks.map((t) => `timeline-task-${t.id}`).join(' ')}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} tasks for ${row.name}`}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-500 dark:hover:bg-white/5 dark:hover:text-slate-200"
          >
            <ChevronRight
              className={cn('h-3.5 w-3.5 transition-transform duration-200', expanded && 'rotate-90')}
              aria-hidden
            />
          </button>
        ) : (
          <span className="h-5 w-5 shrink-0" aria-hidden />
        )}
        <span className="w-5 shrink-0 text-right tabular-nums text-[13px] text-slate-400 dark:text-slate-500">
          {rank}
        </span>
        <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: row.color }} aria-hidden />
        <Link
          to={`/i/${row.id}`}
          className="min-w-0 truncate text-[13.5px] font-medium text-primary hover:underline"
        >
          {row.name}
        </Link>
        <span className="ml-auto shrink-0 tabular-nums text-[13px] text-slate-500 dark:text-slate-400">
          {row.tasksDone}/{row.tasksTotal}
        </span>
      </div>
      {expanded &&
        tasks.map((task) => {
          const done = task.status === 'done'
          return (
            <div
              key={task.id}
              id={`timeline-task-${task.id}`}
              className={cn('flex items-center gap-2 pl-11 pr-3', hovered === task.id && hoverClass)}
              style={{ height: TASK_ROW_H }}
              onMouseEnter={() => onHover(task.id)}
              onMouseLeave={() => onHover(null)}
            >
              <button
                type="button"
                onClick={() => onOpenTask(task.id)}
                className={cn(
                  'min-w-0 truncate text-left text-[13px] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  done
                    ? 'text-slate-400 line-through dark:text-slate-500'
                    : 'text-slate-700 dark:text-slate-300'
                )}
              >
                {task.title}
              </button>
              {task.owner ? (
                <Link
                  to={`/who/${task.owner.id}`}
                  title={`${task.owner.name || task.owner.email}'s work`}
                  aria-label={`Open ${task.owner.name || task.owner.email}'s work`}
                  className="ml-auto shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar name={task.owner.name || task.owner.email} size={18} title={task.owner.email} />
                </Link>
              ) : (
                <span className="ml-auto shrink-0">
                  <Avatar name={undefined} size={18} title="Unassigned" />
                </span>
              )}
            </div>
          )
        })}
    </>
  )
}

// ---------------------------------------------------------------------------
// Axis rows
// ---------------------------------------------------------------------------

interface AxisProps {
  entry: TimelineEntry
  expanded: boolean
  px: number
  indexOf: (iso: string) => number
  hovered: string | null
  setHovered: (id: string | null) => void
  onOpenTask: (id: string) => void
}

function InitiativeAxis({ entry, expanded, px, indexOf, hovered, setHovered, onOpenTask }: AxisProps) {
  const { row, span, tasks } = entry
  const pct = row.tasksTotal === 0 ? 0 : (row.tasksDone / row.tasksTotal) * 100
  const barLeft = span ? indexOf(span.start) * px : 0
  const barWidth = span ? (indexOf(span.end) - indexOf(span.start) + 1) * px : 0

  return (
    <>
      <div
        className={cn('relative', hovered === row.id && hoverClass)}
        style={{ height: ROW_H }}
        onMouseEnter={() => setHovered(row.id)}
        onMouseLeave={() => setHovered(null)}
      >
        {span ? (
          <>
            <div
              className="absolute top-1/2 h-5 -translate-y-1/2"
              style={{ left: barLeft, width: barWidth }}
            >
              <Link
                to={`/i/${row.id}`}
                aria-label={`${row.name}, ${formatDue(span.start)} to ${formatDue(span.end)}, ${row.tasksDone} of ${row.tasksTotal} tasks done${row.riskCount > 0 ? `, ${row.riskCount} at risk` : ''}`}
                className="block h-full w-full rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              >
                <span
                  className="absolute inset-0 rounded-full"
                  style={{ background: `color-mix(in srgb, ${row.color} 18%, transparent)` }}
                  aria-hidden
                />
                <span
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ width: `${pct}%`, background: row.color }}
                  aria-hidden
                />
              </Link>
              {row.lead ? (
                <Link
                  to={`/who/${row.lead.id}`}
                  title={`${row.lead.name || row.lead.email}'s work`}
                  aria-label={`Open ${row.lead.name || row.lead.email}'s work`}
                  className="absolute left-0.5 top-0 flex h-full items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar
                    name={row.lead.name || row.lead.email}
                    size={16}
                    title={row.lead.email}
                  />
                </Link>
              ) : (
                <span
                  className="pointer-events-none absolute left-0.5 top-0 flex h-full items-center"
                  aria-hidden
                >
                  <Avatar name={undefined} size={16} title="No lead" />
                </span>
              )}
            </div>
            {row.riskCount > 0 && (
              <span
                className="absolute top-1/2 -translate-y-1/2 tabular-nums text-[11px] font-semibold text-red-600 dark:text-red-400"
                style={{ left: barLeft + barWidth + 6 }}
                aria-hidden
              >
                !{row.riskCount}
              </span>
            )}
          </>
        ) : (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 dark:text-slate-500">
            No dates
          </span>
        )}
      </div>
      {expanded &&
        tasks.map((task) => (
          <TaskMarker
            key={task.id}
            task={task}
            color={row.color}
            px={px}
            indexOf={indexOf}
            hovered={hovered === task.id}
            onHover={setHovered}
            onOpen={() => onOpenTask(task.id)}
          />
        ))}
    </>
  )
}

function TaskMarker({
  task,
  color,
  px,
  indexOf,
  hovered,
  onHover,
  onOpen
}: {
  task: TaskRow
  color: string
  px: number
  indexOf: (iso: string) => number
  hovered: boolean
  onHover: (id: string | null) => void
  onOpen: () => void
}) {
  const done = task.status === 'done'
  const atRisk = isAtRisk(task)
  return (
    <div
      className={cn('relative', hovered && hoverClass)}
      style={{ height: TASK_ROW_H }}
      onMouseEnter={() => onHover(task.id)}
      onMouseLeave={() => onHover(null)}
    >
      {task.due_date ? (
        <button
          type="button"
          onClick={onOpen}
          title={`${task.title} — ${task.owner?.name ?? 'Unassigned'}`}
          aria-label={`${task.title}, due ${formatDue(task.due_date)}, ${task.owner?.name ?? 'unassigned'}${atRisk ? ', at risk' : ''}`}
          className={cn(
            'absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            done && 'border-2 bg-background',
            atRisk && 'bg-red-500'
          )}
          style={{
            left: (indexOf(task.due_date) + 0.5) * px,
            ...(done ? { borderColor: color } : atRisk ? {} : { background: color })
          }}
        />
      ) : (
        <span
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600"
          aria-hidden
        >
          —
        </span>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Axis chrome
// ---------------------------------------------------------------------------

interface HeaderProps {
  days: Date[]
  months: { key: string; label: string; days: number; containsToday: boolean }[]
  weeks: { key: string; label: string; days: number; containsToday: boolean }[]
  zoom: Zoom
  px: number
  todayKey: string
}

function AxisHeader({ days, months, weeks, zoom, px, todayKey }: HeaderProps) {
  const todayLabel = parseDay(todayKey).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  })

  return (
    <div className="relative border-b border-border" style={{ height: HEADER_H }}>
      <div className="flex h-6">
        {months.map((m, i) => (
          <div
            key={m.key}
            className={cn('flex h-full items-center overflow-hidden', i > 0 && 'border-l border-border')}
            style={{ width: m.days * px }}
          >
            <span className={cn(labelClass, 'sticky left-0 whitespace-nowrap pl-2')}>{m.label}</span>
          </div>
        ))}
      </div>
      <div className="flex h-7">
        {zoom === 'quarter'
          ? months.map((m, i) => (
              <div
                key={`${m.key}-sub`}
                className={cn(
                  'flex items-center overflow-hidden',
                  i > 0 && 'border-l border-slate-100 dark:border-slate-800/60',
                  m.containsToday && 'bg-primary/5 dark:bg-primary/10'
                )}
                style={{ width: m.days * px }}
              >
                {m.containsToday && (
                  <span className="truncate pl-1 tabular-nums text-[10px] font-semibold text-primary">
                    {todayLabel}
                  </span>
                )}
              </div>
            ))
          : zoom === 'month'
            ? weeks.map((w, i) => (
                <div
                  key={w.key}
                  className={cn(
                    'flex items-center overflow-hidden',
                    i > 0 && 'border-l border-slate-100 dark:border-slate-800/60'
                  )}
                  style={{ width: w.days * px }}
                >
                  <span
                    className={cn(
                      'truncate pl-1 tabular-nums text-[10px]',
                      w.containsToday
                        ? 'font-semibold text-primary'
                        : 'text-slate-400 dark:text-slate-500'
                    )}
                  >
                    {w.label}
                  </span>
                </div>
              ))
            : days.map((d, i) => {
              const isToday = toKey(d) === todayKey
              const weekend = d.getDay() === 0 || d.getDay() === 6
              return (
                <div
                  key={toKey(d)}
                  aria-current={isToday ? 'date' : undefined}
                  className={cn(
                    'flex flex-col items-center justify-center',
                    i > 0 && 'border-l border-slate-100 dark:border-slate-800/60',
                    weekend && 'bg-slate-50 dark:bg-white/[0.02]'
                  )}
                  style={{ width: px }}
                >
                  <span className="text-[9px] font-medium uppercase leading-none text-slate-400 dark:text-slate-500">
                    {d.toLocaleDateString('en-US', { weekday: 'narrow' })}
                  </span>
                  {isToday ? (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary tabular-nums text-[9px] font-semibold text-primary-foreground">
                      {d.getDate()}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        'tabular-nums text-[10px] leading-tight',
                        weekend
                          ? 'text-slate-300 dark:text-slate-600'
                          : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {d.getDate()}
                    </span>
                  )}
                </div>
              )
            })}
      </div>
    </div>
  )
}

/** Weekend shading and week/month gridlines, behind the rows. */
function BackgroundLayer({ days, zoom, px }: { days: Date[]; zoom: Zoom; px: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 flex"
      style={{ top: HEADER_H }}
    >
      {days.map((d, i) => {
        const day = d.getDay()
        const weekend = day === 0 || day === 6
        const line =
          i === 0
            ? ''
            : d.getDate() === 1
              ? 'border-l border-slate-300/80 dark:border-slate-600/70'
              : day === 1
                ? 'border-l border-slate-200 dark:border-slate-700/50'
                : zoom === 'week'
                  ? 'border-l border-slate-100 dark:border-slate-800/60'
                  : ''
        return (
          <div
            key={toKey(d)}
            className={cn(
              'h-full',
              zoom === 'week' && weekend && 'bg-slate-100/60 dark:bg-white/[0.03]',
              line
            )}
            style={{ width: px }}
          />
        )
      })}
    </div>
  )
}
