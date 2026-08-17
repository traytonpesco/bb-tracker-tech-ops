// `/update` — the team-wide update (PRD §8.7). A view over the records that
// already exist, not a second database: priorities by area, what is urgent,
// what is frozen, and which handoffs are still waiting.

import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRightLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { useTaskPanel } from '@/components/task/TaskPanelProvider'
import {
  useAllTasks,
  useHandoffs,
  useInitiativeOverview,
  useProfiles,
  type TaskRow
} from '@/data/queries'
import { isAtRisk } from '@/data/derive'
import { formatDue, relativeToNow } from '@/data/freshness'
import {
  FLOW_LEVELS,
  WORK_AREAS,
  flowMeta,
  flowOf,
  handoffStateMeta,
  isHandoffOpen,
  workAreaLabel,
  type FlowLevel
} from '@/data/workAreas'
import { PageState, errorText } from './cells'

export default function Update() {
  const initiatives = useInitiativeOverview()
  const tasks = useAllTasks()
  const handoffs = useHandoffs()
  const profiles = useProfiles()

  const openTasks = useMemo(() => (tasks.data ?? []).filter((t) => t.status !== 'done'), [tasks.data])
  const urgent = useMemo(() => openTasks.filter((t) => t.urgent), [openTasks])
  const frozen = useMemo(() => openTasks.filter((t) => t.status === 'blocked'), [openTasks])
  const atRisk = useMemo(() => openTasks.filter((t) => isAtRisk(t) && !t.urgent), [openTasks])
  const openHandoffs = useMemo(
    () => (handoffs.data ?? []).filter((h) => isHandoffOpen(h.state)),
    [handoffs.data]
  )

  if (initiatives.isLoading || tasks.isLoading || handoffs.isLoading || profiles.isLoading) {
    return <PageState>Loading…</PageState>
  }
  if (initiatives.error) return <PageState>{errorText(initiatives.error)}</PageState>
  if (tasks.error) return <PageState>{errorText(tasks.error)}</PageState>
  if (handoffs.error) return <PageState>{errorText(handoffs.error)}</PageState>
  if (profiles.error) return <PageState>{errorText(profiles.error)}</PageState>

  const people = profiles.data ?? []
  const byArea = new Map(WORK_AREAS.map((a) => [a.id, [] as TaskRow[]]))
  for (const task of openTasks) {
    byArea.get(task.work_area)?.push(task)
  }

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <header className="mb-5">
        <h1 className="truncate text-xl font-bold tracking-tight">Team update</h1>
        <p className="text-[13px] text-slate-500 dark:text-slate-400">
          The current record, read aloud. Priorities by area, what is urgent, what is frozen, and
          which handoffs are still waiting.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <h2 className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            <AlertTriangle className="h-3.5 w-3.5 text-red-500" aria-hidden />
            Urgent
          </h2>
          {urgent.length === 0 ? (
            <p className="text-[13px] text-slate-400 dark:text-slate-500">Nothing urgent right now.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {urgent.map((task) => (
                <UpdateTaskLine key={task.id} task={task} />
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <h2 className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            <ArrowRightLeft className="h-3.5 w-3.5 text-slate-400" aria-hidden />
            Waiting handoffs
          </h2>
          {openHandoffs.length === 0 ? (
            <p className="text-[13px] text-slate-400 dark:text-slate-500">No handoffs waiting.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {openHandoffs.map((handoff) => {
                const state = handoffStateMeta(handoff.state)
                const from = people.find((p) => p.id === handoff.from_profile_id)
                const to = people.find((p) => p.id === handoff.to_profile_id)
                return (
                  <li key={handoff.id} className="flex items-center gap-2 text-[13px]">
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', state.chip)}>
                      {state.label}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {from?.name || from?.email || 'Someone'} →{' '}
                      {to?.name || to?.email || workAreaLabel(handoff.to_work_area)}
                    </span>
                    {handoff.due_at && (
                      <span className="shrink-0 text-[12px] text-slate-400 dark:text-slate-500">
                        {relativeToNow(handoff.due_at)}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          Priorities by area
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {WORK_AREAS.map((area) => {
            const list = byArea.get(area.id) ?? []
            const areaUrgent = list.filter((t) => t.urgent).length
            const areaFrozen = list.filter((t) => t.status === 'blocked').length
            const flow = areaFrozen > 0 ? 'frozen' : areaUrgent > 0 ? 'stuck' : list.length >= 4 ? 'slowing' : list.length >= 2 ? 'steady' : 'flowing'
            const flowStyle = flowMeta(flow)
            return (
              <Link
                key={area.id}
                to={`/areas/${area.id}`}
                className="rounded-lg border border-slate-200 p-3 transition-colors hover:border-primary/40 dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {area.label}
                  </span>
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', flowStyle.text)}>
                    {flowStyle.label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                  <span>{list.length} open</span>
                  {areaUrgent > 0 && <span className="text-red-600 dark:text-red-400">{areaUrgent} urgent</span>}
                  {areaFrozen > 0 && <span>{areaFrozen} frozen</span>}
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          Frozen & at risk
        </h2>
        {frozen.length === 0 && atRisk.length === 0 ? (
          <p className="text-[13px] text-slate-400 dark:text-slate-500">Nothing frozen or at risk.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {frozen.map((task) => (
              <UpdateTaskLine key={task.id} task={task} />
            ))}
            {atRisk.map((task) => (
              <UpdateTaskLine key={task.id} task={task} />
            ))}
          </ul>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          Initiatives
        </h2>
        <ul className="flex flex-col gap-1.5">
          {(initiatives.data ?? []).map((initiative) => (
            <li key={initiative.id} className="flex items-center gap-2 text-[13px]">
              <span
                className="h-2.5 w-[3px] shrink-0 rounded-full"
                style={{ background: initiative.color }}
                aria-hidden
              />
              <Link to={`/i/${initiative.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                {initiative.name}
              </Link>
              <span className="shrink-0 tabular-nums text-[12px] text-slate-400 dark:text-slate-500">
                {initiative.tasksDone}/{initiative.tasksTotal}
              </span>
              {initiative.due_date && (
                <span className="shrink-0 text-[12px] text-slate-400 dark:text-slate-500">
                  {formatDue(initiative.due_date)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function UpdateTaskLine({ task }: { task: TaskRow }) {
  const { openTask } = useTaskPanel()
  const flow = flowOf(task)
  const flowStyle = flowMeta(flow)
  return (
    <li className="flex items-center gap-2 text-[13px]">
      <span className={cn('h-2 w-2 shrink-0 rounded-full', flowStyle.bar)} aria-hidden />
      <button
        type="button"
        onClick={() => openTask(task.id)}
        className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
      >
        {task.title}
      </button>
      {task.owner && (
        <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
          <Avatar name={task.owner.name || task.owner.email} size={16} title={task.owner.email} />
          {task.owner.name || task.owner.email}
        </span>
      )}
      {task.due_date && (
        <span className="shrink-0 text-[12px] text-slate-400 dark:text-slate-500">
          {formatDue(task.due_date)}
        </span>
      )}
    </li>
  )
}
