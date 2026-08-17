// `/areas/:workArea` — the work-area lens (PRD §7.1, §7.2). One organisational
// area's urgent issues, handoffs, current work, people and procedures, asked of
// the shared data rather than of a separate workspace.
//
// This is a filter, not a permission: `useWorkAreaWork` is a `where` clause any
// signed-in account may run for any area, and nothing here is hidden from the
// other three lenses. The Operations lens orders its sections by what interrupts
// planned work first (PRD §7.2); the other three use the same component with the
// urgent section simply empty.

import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowRightLeft, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import DocChips from '@/components/documents/DocChips'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { TaskDueCell } from '@/components/initiative/TaskDueCell'
import { TaskStatusSelect } from '@/components/initiative/TaskStatusSelect'
import { ErrorBanner, errorMessage, type TaskStatus } from '@/components/task/fields'
import NewTaskDialog from '@/components/task/NewTaskDialog'
import { TaskRowShell } from '@/components/task/TaskRowShell'
import { useTaskPanel } from '@/components/task/TaskPanelProvider'
import { useUpdateTask } from '@/data/mutations'
import {
  useHandoffs,
  useProcedures,
  useProfiles,
  useWorkAreaWork,
  type HandoffRow,
  type PersonWorkTask,
  type ProcedureRow,
  type TeamMember
} from '@/data/queries'
import { byDueDate, isAtRisk } from '@/data/derive'
import { daysSince, shortAge } from '@/data/freshness'
import {
  handoffStateMeta,
  isHandoffOpen,
  isWorkArea,
  workAreaLabel,
  workAreaMeta,
  type WorkArea
} from '@/data/workAreas'
import { PageState, RankMark, errorText, headClass } from './cells'

export default function Area() {
  const { workArea: raw } = useParams<{ workArea: string }>()
  const workArea = isWorkArea(raw) ? raw : null

  if (!workArea) {
    return (
      <PageState>
        That work area does not exist.{' '}
        <Link to="/" className="text-primary hover:underline">
          Back to Priorities
        </Link>
      </PageState>
    )
  }
  return <AreaLens workArea={workArea} />
}

function AreaLens({ workArea }: { workArea: WorkArea }) {
  const work = useWorkAreaWork(workArea)
  const handoffs = useHandoffs()
  const procedures = useProcedures()
  const profiles = useProfiles()
  const [actionError, setActionError] = useState<string | null>(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)

  const meta = workAreaMeta(workArea)

  const tasks = useMemo(() => work.data ?? [], [work.data])

  // The Operations ordering (PRD §7.2): urgent first, then everything else by
  // due date. Inside an area the initiative's rank on `/` says nothing about
  // what to do first — the date does, so the list is numbered in date order.
  const { urgent, rest } = useMemo(() => {
    const urgent: PersonWorkTask[] = []
    const rest: PersonWorkTask[] = []
    for (const task of tasks) {
      if (task.status === 'done') continue
      if (task.urgent) urgent.push(task)
      else rest.push(task)
    }
    // Oldest urgent first — age is the thing the lens sorts on (PRD §8.3).
    urgent.sort((a, b) => (a.urgent_at ?? '').localeCompare(b.urgent_at ?? ''))
    rest.sort(byDueDate)
    return { urgent, rest }
  }, [tasks])

  // 1-based priority within the area, after the date sort. This is the number
  // shown on the row — not the initiative's rank, which repeats per initiative
  // and reads as noise here.
  const rankById = useMemo(() => new Map(rest.map((t, i) => [t.id, i + 1])), [rest])

  const blockers = useMemo(() => rest.filter(isAtRisk), [rest])

  const areaHandoffs = useMemo(
    () =>
      (handoffs.data ?? []).filter(
        (h) => h.to_work_area === workArea || h.from_work_area === workArea
      ),
    [handoffs.data, workArea]
  )
  const openHandoffs = useMemo(() => areaHandoffs.filter((h) => isHandoffOpen(h.state)), [areaHandoffs])

  const areaProcedures = useMemo(
    () => (procedures.data ?? []).filter((p) => p.work_area === workArea),
    [procedures.data, workArea]
  )

  const people = useMemo(() => {
    const byId = new Map<string, TeamMember>()
    for (const task of tasks) {
      if (task.status === 'done') continue
      const owner = task.owner
      if (owner && !byId.has(owner.id)) {
        const full = profiles.data?.find((p) => p.id === owner.id)
        byId.set(
          owner.id,
          full ?? {
            ...owner,
            is_admin: false,
            default_work_area: null,
            role_label: '',
            role_description: ''
          }
        )
      }
    }
    return [...byId.values()]
  }, [tasks, profiles.data])

  if (work.isLoading || handoffs.isLoading || procedures.isLoading) {
    return <PageState>Loading…</PageState>
  }
  if (work.error) return <PageState>{errorText(work.error)}</PageState>
  if (handoffs.error) return <PageState>{errorText(handoffs.error)}</PageState>
  if (procedures.error) return <PageState>{errorText(procedures.error)}</PageState>

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <header className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">{workAreaLabel(workArea)}</h1>
          {meta && <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{meta.blurb}</p>}
        </div>
        <Button size="sm" className="h-9 shrink-0 gap-1.5 rounded-full" onClick={() => setNewTaskOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden />
          Task
        </Button>
      </header>

      {actionError && (
        <div className="mb-4">
          <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
        </div>
      )}

      {urgent.length > 0 && (
        <Section
          title="Urgent"
          icon={<AlertTriangle className="h-3.5 w-3.5 text-red-500" aria-hidden />}
          count={urgent.length}
        >
          <div className="flex flex-col gap-2">
            {urgent.map((task) => (
              <UrgentLine key={task.id} task={task} onError={setActionError} />
            ))}
          </div>
        </Section>
      )}

      {openHandoffs.length > 0 && (
        <Section
          title="Handoffs"
          icon={<ArrowRightLeft className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
          count={openHandoffs.length}
        >
          <div className="flex flex-col gap-2">
            {openHandoffs.map((handoff) => (
              <HandoffLine key={handoff.id} handoff={handoff} people={profiles.data ?? []} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Priorities" count={rest.length}>
        {rest.length === 0 ? (
          <PageState>Nothing open in {workAreaLabel(workArea)} right now.</PageState>
        ) : (
          <>
            <div
              className="mb-2 grid grid-cols-[minmax(0,1fr)_6.5rem_3.5rem_6.5rem] items-center gap-x-4 px-4"
              aria-hidden
            >
              <span className={headClass}>Task</span>
              <span className={headClass}>Due</span>
              <span className={headClass}>Docs</span>
              <span className={headClass}>Status</span>
            </div>
            <div className="flex flex-col gap-2">
              {rest.map((task) => (
                <AreaWorkLine key={task.id} task={task} rank={rankById.get(task.id) ?? 0} onError={setActionError} />
              ))}
            </div>
          </>
        )}
      </Section>

      {blockers.length > 0 && (
        <Section title="Frozen & at risk" count={blockers.length}>
          <div className="flex flex-col gap-2">
            {blockers.map((task) => (
              <AreaWorkLine key={task.id} task={task} rank={rankById.get(task.id) ?? 0} onError={setActionError} />
            ))}
          </div>
        </Section>
      )}

      {people.length > 0 && <PeopleStrip people={people} />}

      {areaProcedures.length > 0 && <ProcedureList procedures={areaProcedures} people={profiles.data ?? []} />}

      <NewTaskDialog
        open={newTaskOpen}
        onOpenChange={setNewTaskOpen}
        defaultWorkArea={workArea}
      />
    </div>
  )
}

function Section({
  title,
  icon,
  count,
  children
}: {
  title: string
  icon?: React.ReactNode
  count?: number
  children: React.ReactNode
}) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center gap-1.5 px-1">
        {icon}
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          {title}
        </h2>
        {count !== undefined && (
          <span className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500">{count}</span>
        )}
      </div>
      {children}
    </section>
  )
}

/** An urgent row leads with its age and reason — the two facts that decide whether it interrupts. */
function UrgentLine({
  task,
  onError
}: {
  task: PersonWorkTask
  onError: (message: string | null) => void
}) {
  const { openTask } = useTaskPanel()
  const updateTask = useUpdateTask()
  const age = daysSince(task.urgent_at)

  return (
    <TaskRowShell className="border-red-200 dark:border-red-900/60">
      <div className="flex items-center gap-3 px-1 py-0.5 text-[13.5px]">
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-400">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden />
          {age !== null ? shortAge(age) : 'urgent'}
        </span>
        <button
          type="button"
          onClick={() => openTask(task.id)}
          className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
        >
          {task.title}
        </button>
        {task.location && (
          <span className="shrink-0 text-[12px] text-slate-500 dark:text-slate-400">{task.location}</span>
        )}
        {task.owner && (
          <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
            <Avatar name={task.owner.name || task.owner.email} size={18} title={task.owner.email} />
          </span>
        )}
        <span className="shrink-0">
          <TaskStatusSelect
            value={task.status}
            disabled={updateTask.isPending}
            onChange={(status: TaskStatus) => {
              onError(null)
              updateTask.mutate({ id: task.id, patch: { status } }, { onError: (err) => onError(errorMessage(err)) })
            }}
          />
        </span>
      </div>
      {task.urgent_reason && (
        <p className="px-1 pb-1 text-[12px] text-slate-500 dark:text-slate-400">{task.urgent_reason}</p>
      )}
    </TaskRowShell>
  )
}

/** A normal work row — same treatment as the person lens so the area is not a new dialect. */
function AreaWorkLine({
  task,
  rank,
  onError
}: {
  task: PersonWorkTask
  /** 1-based priority within the area's date-ordered list. */
  rank: number
  onError: (message: string | null) => void
}) {
  const { openTask } = useTaskPanel()
  const { openDocument } = useDocumentPanel()
  const updateTask = useUpdateTask()
  const isSubtask = task.parent_task_id !== null
  const done = task.status === 'done'
  const initiative = task.initiative

  const changeStatus = (status: TaskStatus) => {
    onError(null)
    updateTask.mutate({ id: task.id, patch: { status } }, { onError: (err) => onError(errorMessage(err)) })
  }

  return (
    <TaskRowShell>
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_3.5rem_6.5rem] items-center gap-x-4 text-[13.5px]">
        <span className={cn('flex min-w-0 flex-col gap-0.5', isSubtask && 'pl-4')}>
          {initiative && (
            <span className="flex min-w-0 items-center gap-1.5">
              {isSubtask && (
                <span className="shrink-0 text-slate-300 dark:text-slate-600" aria-hidden>
                  –
                </span>
              )}
              <RankMark rank={rank} />
              <span
                className="h-2.5 w-[3px] shrink-0 rounded-full"
                style={{ background: initiative.color }}
                aria-hidden
              />
              <Link
                to={`/i/${initiative.id}`}
                className="truncate text-[11.5px] font-medium uppercase tracking-wide text-slate-400 hover:text-primary dark:text-slate-500"
              >
                {initiative.name}
              </Link>
            </span>
          )}
          <span className="flex min-w-0 items-baseline gap-1.5">
            <button
              type="button"
              onClick={() => openTask(task.id)}
              className={cn('truncate text-left hover:underline', done && 'text-slate-400 line-through dark:text-slate-500')}
            >
              {task.title}
            </button>
            {task.owner && (
              <Link
                to={`/who/${task.owner.id}`}
                className="shrink-0 text-[12px] text-slate-400 hover:text-primary dark:text-slate-500"
              >
                {task.owner.name || task.owner.email}
              </Link>
            )}
          </span>
        </span>
        <span className="whitespace-nowrap">
          <TaskDueCell status={task.status} due_date={task.due_date} due_confirmed_at={task.due_confirmed_at} />
        </span>
        <span>
          <DocChips
            documents={task.documents}
            onOpen={(doc) => openDocument(doc.id)}
            onOpenAll={() => {
              const first = task.documents[3]
              if (first) openDocument(first.id)
            }}
          />
        </span>
        <span className="whitespace-nowrap">
          <TaskStatusSelect value={task.status} disabled={updateTask.isPending} onChange={changeStatus} />
        </span>
      </div>
    </TaskRowShell>
  )
}

function HandoffLine({ handoff, people }: { handoff: HandoffRow; people: TeamMember[] }) {
  const { openTask } = useTaskPanel()
  const state = handoffStateMeta(handoff.state)
  const from = people.find((p) => p.id === handoff.from_profile_id)
  const to = people.find((p) => p.id === handoff.to_profile_id)

  return (
    <TaskRowShell>
      <button
        type="button"
        onClick={() => openTask(handoff.task_id)}
        className="flex w-full items-center gap-3 px-1 py-0.5 text-left text-[13px]"
      >
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', state.chip)}>
          {state.label}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {from?.name || from?.email || 'Someone'} → {to?.name || to?.email || workAreaLabel(handoff.to_work_area)}
        </span>
        <span className="shrink-0 text-[12px] text-slate-400 dark:text-slate-500">
          {workAreaLabel(handoff.from_work_area)} → {workAreaLabel(handoff.to_work_area)}
        </span>
      </button>
    </TaskRowShell>
  )
}

function PeopleStrip({ people }: { people: TeamMember[] }) {
  return (
    <Section title="People" count={people.length}>
      <div className="flex flex-wrap gap-1.5 px-1">
        {people.map((person) => {
          const name = person.name || person.email
          return (
            <Link
              key={person.id}
              to={`/who/${person.id}`}
              title={`${name}'s work`}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 px-2 py-1 text-[12.5px] text-slate-600 transition hover:border-primary/40 hover:text-primary dark:border-slate-700 dark:text-slate-400"
            >
              <Avatar name={name} size={16} title={name} />
              {name}
            </Link>
          )
        })}
      </div>
    </Section>
  )
}

function ProcedureList({ procedures, people }: { procedures: ProcedureRow[]; people: TeamMember[] }) {
  const { openDocument } = useDocumentPanel()
  return (
    <Section title="Procedures" count={procedures.length}>
      <ul className="flex flex-col gap-1 px-1">
        {procedures.map((proc) => {
          const owner = people.find((p) => p.id === proc.owner_id)
          return (
            <li key={proc.id} className="flex items-center gap-2 text-[13px]">
              {proc.document_id ? (
                <button
                  type="button"
                  onClick={() => openDocument(proc.document_id!)}
                  className="truncate font-medium text-primary hover:underline"
                >
                  {proc.name}
                </button>
              ) : (
                <span className="truncate font-medium text-slate-700 dark:text-slate-300">{proc.name}</span>
              )}
              <span className="truncate text-[12px] text-slate-400 dark:text-slate-500">{proc.purpose}</span>
              {owner && (
                <span className="ml-auto shrink-0 text-[12px] text-slate-400 dark:text-slate-500">
                  {owner.name || owner.email}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
