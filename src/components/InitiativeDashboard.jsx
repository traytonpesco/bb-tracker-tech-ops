import { DEFAULT_COLUMNS, columnMeta } from '../data/columnsStore'
import { isDone, isOverdue, formatDate } from '../utils/format'
import { resolveProjectId } from '../data/projectsStore'
import { cn } from '@/lib/utils'
import ProgressRing from './ProgressRing'
import Avatar from './Avatar'

const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'
const cardLabelClass =
  'flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400'

// Overview shown when an initiative is first opened: completion, status
// breakdown, progress per kanban, and the overdue list, all scoped to it.
export default function InitiativeDashboard({ tasks, projects, columns = DEFAULT_COLUMNS, color, onOpenTask, onOpenProject }) {
  const total = tasks.length
  const done = tasks.filter(isDone).length
  const completion = total ? Math.round((done / total) * 100) : 0

  const statusCounts = columns.map((s) => ({
    ...s,
    count: tasks.filter((t) => t.status === s.id).length
  }))

  const projectStats = projects.map((p) => {
    const scoped = tasks.filter((t) => resolveProjectId(t) === p.id)
    const pDone = scoped.filter(isDone).length
    return {
      ...p,
      count: scoped.length,
      done: pDone,
      progress: scoped.length ? Math.round((pDone / scoped.length) * 100) : 0
    }
  })

  const overdue = tasks
    .filter(isOverdue)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-12 pt-2 md:px-8">
      <div className="grid grid-cols-12 gap-4">
        <section className={cn(cardClass, 'col-span-12 flex flex-col items-center lg:col-span-3')}>
          <span className={cardLabelClass}>Completion</span>
          <div className="relative mt-4 flex items-center justify-center">
            <ProgressRing value={completion} size={132} stroke={12} color={color} trackColor="rgba(148,163,184,0.22)" />
            <div className="absolute flex flex-col items-center">
              <span className="text-3xl font-bold tracking-tight">{completion}%</span>
              <span className="text-xs text-slate-400 dark:text-slate-500">{done}/{total} done</span>
            </div>
          </div>
        </section>

        <section className={cn(cardClass, 'col-span-12 lg:col-span-4')}>
          <span className={cardLabelClass}>Tasks by status</span>
          <ul className="mt-4 flex flex-col gap-3">
            {statusCounts.map((s) => (
              <li key={s.id} className="flex items-center gap-2.5 text-xs">
                <span className="h-2.5 w-2.5 rounded-full dark:invert" style={{ background: s.color }} />
                <span className="min-w-[92px] text-slate-500 dark:text-slate-400">{s.name}</span>
                <span className="h-[7px] flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <span
                    className="block h-full rounded-full dark:invert"
                    style={{ width: `${total ? (s.count / total) * 100 : 0}%`, background: s.color }}
                  />
                </span>
                <span className="min-w-[20px] text-right font-semibold tabular-nums">{s.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={cn(cardClass, 'col-span-12 lg:col-span-5')}>
          <span className={cardLabelClass}>Progress by kanban</span>
          <div className="mt-4 flex flex-col gap-3">
            {projectStats.map((p) => (
              <button
                key={p.id}
                className="grid grid-cols-[110px_1fr_42px] items-center gap-3 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-slate-900/5 md:grid-cols-[150px_1fr_42px] dark:hover:bg-white/10"
                onClick={() => onOpenProject(p.id)}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-xs text-slate-700 dark:text-slate-300">{p.name}</span>
                  <span className="text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">{p.done}/{p.count}</span>
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <span
                    className="block h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${p.progress}%`, background: color }}
                  />
                </span>
                <span className="text-right text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {p.progress}%
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className={cn(cardClass, 'col-span-12 lg:col-span-5')}>
          <span className={cardLabelClass}>
            Overdue
            <span className="rounded-full bg-red-50 px-2 py-px text-[11px] font-bold normal-case tracking-normal text-red-600 dark:bg-red-950 dark:text-red-400">
              {overdue.length}
            </span>
          </span>
          {overdue.length === 0 ? (
            <div className="mt-4 text-[13.5px] text-slate-400 dark:text-slate-500">
              Nothing overdue. Everything is on track.
            </div>
          ) : (
            <ul className="mt-3.5 flex flex-col gap-1">
              {overdue.map((t) => (
                <li key={t.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-900/5 dark:hover:bg-white/10"
                    onClick={() => onOpenTask(t)}
                  >
                    <Avatar name={t.owner} size={24} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
                      <span className="truncate text-[13.5px] font-medium">{t.title}</span>
                      <span className="text-xs text-slate-400 dark:text-slate-500">{columnMeta(t.status).name}</span>
                    </span>
                    <span className="whitespace-nowrap text-xs font-semibold text-red-600 dark:text-red-400">
                      Due {formatDate(t.dueDate)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
