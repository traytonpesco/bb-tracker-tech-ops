import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { INITIATIVES, PEOPLE, initiativeName } from '../data/constants'
import { DEFAULT_COLUMNS, columnMeta } from '../data/columnsStore'
import { avgProgress, isDone, isOverdue, formatDate } from '../utils/format'
import { cn } from '@/lib/utils'
import ProgressRing from './ProgressRing'
import Avatar from './Avatar'

const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'
const cardLabelClass =
  'flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400'

// Workspace overview: overall progress, status donut, per-initiative bars,
// per-person workload, and an overdue list.
export default function Dashboard({ tasks, initiatives = INITIATIVES, columns = DEFAULT_COLUMNS, nameOf = initiativeName, onOpenTask, onOpenInitiative }) {
  const [expandedPerson, setExpandedPerson] = useState(null)
  const overall = avgProgress(tasks)
  const total = tasks.length || 1

  const statusCounts = columns.map((s) => ({
    ...s,
    count: tasks.filter((t) => t.status === s.id).length
  }))

  // Build donut segments from status counts.
  const circumference = 2 * Math.PI * 52
  let offsetAcc = 0
  const segments = statusCounts.map((s) => {
    const fraction = s.count / total
    const seg = {
      color: s.color,
      dash: fraction * circumference,
      offset: -offsetAcc * circumference,
      fraction
    }
    offsetAcc += fraction
    return seg
  })

  const doneCount = tasks.filter(isDone).length

  const initiativeStats = initiatives.map((i) => {
    const scoped = tasks.filter((t) => t.initiative === i.id)
    const done = scoped.filter(isDone).length
    return {
      ...i,
      count: scoped.length,
      done,
      // Completion is finished tasks out of the total tasks in the initiative.
      progress: scoped.length ? Math.round((done / scoped.length) * 100) : 0
    }
  }).filter((i) => i.count > 0)

  const overdue = tasks
    .filter(isOverdue)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))

  // Workload per person, plus an unassigned bucket if needed.
  const ownerNames = [
    ...PEOPLE.map((p) => p.name),
    ...tasks.map((t) => t.owner).filter((o) => o && !PEOPLE.some((p) => p.name === o))
  ]
  const uniqueOwners = [...new Set(ownerNames)]

  const workload = uniqueOwners.map((name) => {
    const scoped = tasks.filter((t) => t.owner === name)
    const openTasks = scoped
      .filter((t) => !isDone(t))
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    return {
      name,
      total: scoped.length,
      done: scoped.filter(isDone).length,
      open: openTasks.length,
      progress: avgProgress(scoped),
      openTasks
    }
  }).sort((a, b) => b.open - a.open)

  const unassigned = tasks.filter((t) => !t.owner && !isDone(t))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-12 pt-6 md:px-8">
      <div className="mb-6">
        <h1 className="mb-1 text-2xl font-bold tracking-tight">Workspace Overview</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Progress across every Bright.Blue Connect initiative.</p>
      </div>

      <div className="grid grid-cols-12 gap-4">
        <section className={cn(cardClass, 'col-span-12 flex flex-col items-center lg:col-span-3')}>
          <span className={cardLabelClass}>Overall complete</span>
          <div className="relative mt-4 flex items-center justify-center">
            <span className="dark:invert">
              <ProgressRing value={overall} size={132} stroke={12} color="#111827" trackColor="#e6e8ec" />
            </span>
            <div className="absolute flex flex-col items-center">
              <span className="text-3xl font-bold tracking-tight">{overall}%</span>
              <span className="text-xs text-slate-400 dark:text-slate-500">{tasks.length} tasks</span>
            </div>
          </div>
        </section>

        <section className={cn(cardClass, 'col-span-12 lg:col-span-4')}>
          <span className={cardLabelClass}>Tasks by status</span>
          <div className="relative mx-auto mb-1.5 mt-4 w-[150px]">
            <svg viewBox="0 0 120 120" className="h-[150px] w-[150px] dark:invert">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#eef2f7" strokeWidth="14" />
              {segments.map((seg, idx) => seg.fraction > 0 && (
                <circle
                  key={idx}
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 60 60)"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold tracking-tight">{doneCount}</span>
              <span className="text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">done</span>
            </div>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {statusCounts.map((s) => (
              <li key={s.id} className="flex items-center gap-2.5 text-[13px]">
                <span className="h-2.5 w-2.5 rounded-full dark:invert" style={{ background: s.color }} />
                <span className="flex-1 text-slate-500 dark:text-slate-400">{s.name}</span>
                <span className="font-semibold tabular-nums">{s.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={cn(cardClass, 'col-span-12 lg:col-span-5')}>
          <span className={cardLabelClass}>Progress by initiative</span>
          <div className="mt-4 flex flex-col gap-3">
            {initiativeStats.map((i) => (
              <button
                key={i.id}
                className="grid grid-cols-[110px_1fr_42px] items-center gap-3 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-slate-900/5 md:grid-cols-[150px_1fr_42px] dark:hover:bg-white/10"
                onClick={() => onOpenInitiative(i.id)}
              >
                <span className="truncate text-xs text-slate-700 dark:text-slate-300">{i.name}</span>
                <span className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <span
                    className="block h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${i.progress}%`, background: i.color }}
                  />
                </span>
                <span className="text-right text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {i.progress}%
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className={cn(cardClass, 'col-span-12 lg:col-span-7')}>
          <span className={cardLabelClass}>
            Workload by person
            <span className="font-normal normal-case tracking-normal text-slate-400 dark:text-slate-500">
              who needs to do what
            </span>
          </span>
          <div className="mt-3.5 flex flex-col gap-0.5">
            {workload.map((person) => {
              const isOpen = expandedPerson === person.name
              return (
                <div key={person.name} className={cn('rounded-xl', isOpen && 'bg-slate-900/5 dark:bg-white/5')}>
                  <button
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-900/5 disabled:cursor-default disabled:opacity-55 dark:hover:bg-white/5"
                    onClick={() => setExpandedPerson(isOpen ? null : person.name)}
                    disabled={person.total === 0}
                  >
                    <Avatar name={person.name} size={28} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="text-[13px] font-semibold">{person.name}</span>
                      <span className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <span
                          className="block h-full rounded-full bg-slate-500 transition-[width] duration-500 dark:bg-slate-400"
                          style={{ width: `${person.progress}%` }}
                        />
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-0.5 whitespace-nowrap">
                      <span className="text-xs font-semibold">{person.open} to do</span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">{person.done}/{person.total} done</span>
                    </span>
                    {person.total > 0 && (
                      <ChevronDown
                        className={cn('h-4 w-4 text-slate-400 transition-transform', isOpen && 'rotate-180')}
                        aria-hidden
                      />
                    )}
                  </button>
                  {isOpen && person.openTasks.length > 0 && (
                    <ul className="mb-1.5 flex flex-col gap-px pl-1">
                      {person.openTasks.map((t) => (
                        <li key={t.id}>
                          <button
                            className="flex w-full items-center gap-2.5 rounded-lg py-1.5 pl-3 pr-2.5 text-left transition-colors hover:bg-slate-900/5 dark:hover:bg-white/10"
                            onClick={() => onOpenTask(t)}
                          >
                            <span
                              className="h-[7px] w-[7px] shrink-0 rounded-full dark:invert"
                              style={{ background: columnMeta(t.status).color }}
                            />
                            <span className="min-w-0 flex-1 truncate text-xs">{t.title || 'Untitled task'}</span>
                            <span className="hidden whitespace-nowrap text-[11px] text-slate-400 md:inline dark:text-slate-500">
                              {nameOf(t.initiative)}
                            </span>
                            {t.dueDate && (
                              <span
                                className={cn(
                                  'whitespace-nowrap text-[11px] tabular-nums',
                                  isOverdue(t)
                                    ? 'font-semibold text-red-600 dark:text-red-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                )}
                              >
                                {formatDate(t.dueDate)}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {isOpen && person.openTasks.length === 0 && (
                    <div className="px-3 pb-2.5 text-xs text-slate-400 dark:text-slate-500">All caught up.</div>
                  )}
                </div>
              )
            })}
            {unassigned.length > 0 && (
              <div className="flex items-center gap-3 rounded-xl px-2.5 py-2">
                <Avatar name="" size={28} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[13px] font-semibold">Unassigned</span>
                </span>
                <span className="text-xs font-semibold">{unassigned.length} to do</span>
              </div>
            )}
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
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {nameOf(t.initiative)} · {columnMeta(t.status).name}
                      </span>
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
