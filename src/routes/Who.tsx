// `/who/:personId` — the person lens (plan §11.2): everything one teammate
// owns across every initiative, subtasks included, ordered so the row numbered
// 1 is the thing they should be doing first. Dragging a row sets that order —
// it persists as `tasks.queue_position` — and a queue nobody has dragged yet
// falls back to the implicit rule: urgent leads, then due date. Done work
// sits below, unnumbered. Question 1 ("who is working on what") asked from
// the person's end instead of the initiative's.
//
// `/who/me` resolves to the signed-in user, so "my tasks" is one stable,
// bookmarkable link rather than a second screen — and it renders the same
// screen as `/who/:thatPersonsId`.
//
// The table deliberately reuse the `/i/:id` treatment — TaskDueCell, DocChips,
// TaskStatusSelect — so the lens is not a new dialect.

import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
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
import { useAuth } from '@/lib/auth'
import { useReorderQueue, useUpdateTask } from '@/data/mutations'
import { byDueDate, byQueue } from '@/data/derive'
import { queryKeys, usePersonWork, useProfiles, type PersonWorkTask } from '@/data/queries'
import { PageState, RankMark, errorText, headClass } from './cells'

export default function Who() {
  const { personId } = useParams<{ personId: string }>()
  const { user } = useAuth()
  const resolvedId = personId === 'me' ? user?.id : personId

  const profiles = useProfiles()
  const work = usePersonWork(resolvedId)
  const reorder = useReorderQueue()
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState<string | null>(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  if (profiles.isLoading || work.isLoading) return <PageState>Loading…</PageState>
  if (profiles.error) return <PageState>{errorText(profiles.error)}</PageState>
  if (work.error) return <PageState>{errorText(work.error)}</PageState>

  const person = profiles.data?.find((p) => p.id === resolvedId) ?? null
  if (!person) {
    return (
      <PageState>
        That person is not on this team.{' '}
        <Link to="/" className="text-primary hover:underline">
          Back to Priorities
        </Link>
      </PageState>
    )
  }

  const tasks = work.data ?? []
  const open = tasks.filter((t) => t.status !== 'done').length
  const name = person.name || person.email

  // Personal priority order: the dragged queue order where it exists, the
  // implicit urgent-then-due-date rule where it does not (`byQueue` owns both
  // halves). The number on the row is this person's queue position, not the
  // initiative's rank on `/`.
  const openTasks = tasks.filter((t) => t.status !== 'done').sort(byQueue)
  const doneTasks = tasks.filter((t) => t.status === 'done').sort(byDueDate)
  const rankById = new Map(openTasks.map((t, i) => [t.id, i + 1]))

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = openTasks.map((t) => t.id)
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from < 0 || to < 0) return
    const next = arrayMove(ids, from, to)
    const positions = new Map(next.map((id, i) => [id, i + 1]))
    // Write the new positions into the cache before the round-trip; the
    // mutation's invalidation refetches the same values, so the row never
    // snaps back to its old slot for a frame.
    queryClient.setQueryData<PersonWorkTask[]>(
      [...queryKeys.tasks, 'person', resolvedId ?? ''],
      (old) =>
        old?.map((t) => (positions.has(t.id) ? { ...t, queue_position: positions.get(t.id)! } : t))
    )
    setActionError(null)
    reorder.mutate(next, { onError: (err) => setActionError(errorMessage(err)) })
  }

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <header className="mb-5 flex items-center gap-3">
        <Avatar name={name} size={36} title={person.email} />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">{name}</h1>
          <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{person.email}</p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          <span className="tabular-nums text-sm text-slate-500 dark:text-slate-400">
            {open} open
          </span>
          <Button
            size="sm"
            className="h-9 gap-1.5 rounded-full"
            onClick={() => setNewTaskOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Task
          </Button>
        </div>
      </header>

      {actionError && (
        <div className="mb-4">
          <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
        </div>
      )}

      {tasks.length === 0 ? (
        <PageState>
          Nothing assigned to {name} right now.{' '}
          <button
            type="button"
            onClick={() => setNewTaskOpen(true)}
            className="text-primary hover:underline"
          >
            Add a task
          </button>
        </PageState>
      ) : (
        <section>
          <div
            className="mb-2 grid grid-cols-[minmax(0,1fr)_6.5rem_3.5rem_6.5rem] items-center gap-x-4 px-4"
            aria-hidden
          >
            <span className={headClass}>Task</span>
            <span className={headClass}>Due</span>
            <span className={headClass}>Docs</span>
            <span className={headClass}>Status</span>
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={openTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-2">
                {openTasks.map((task) => (
                  <SortableWorkLine
                    key={task.id}
                    task={task}
                    rank={rankById.get(task.id)}
                    onError={setActionError}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          {doneTasks.length > 0 && (
            <div className="mt-2 flex flex-col gap-2">
              {doneTasks.map((task) => (
                <PersonWorkLine key={task.id} task={task} onError={setActionError} />
              ))}
            </div>
          )}
        </section>
      )}

      <NewTaskDialog
        open={newTaskOpen}
        onOpenChange={setNewTaskOpen}
        defaultOwnerId={person.id}
      />
    </div>
  )
}

/**
 * The draggable shell around an open row. The whole row is the handle — the
 * 4px activation distance keeps plain clicks working — and the interactive
 * cells stop pointer-down propagation so a select or link never starts a drag.
 */
function SortableWorkLine({
  task,
  rank,
  onError
}: {
  task: PersonWorkTask
  rank?: number
  onError: (message: string | null) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id
  })
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition: transition ?? undefined
      }}
      className={cn('cursor-grab active:cursor-grabbing', isDragging && 'relative z-10 opacity-80')}
      {...attributes}
      {...listeners}
    >
      <PersonWorkLine task={task} rank={rank} onError={onError} />
    </div>
  )
}

/** One owned row — a task, or a subtask with the parent it belongs to named. */
function PersonWorkLine({
  task,
  rank,
  onError
}: {
  task: PersonWorkTask
  /** 1-based position in the person's queue; undefined on a done row. */
  rank?: number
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
    updateTask.mutate(
      { id: task.id, patch: { status } },
      { onError: (err) => onError(errorMessage(err)) }
    )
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
              {rank !== undefined ? (
                <RankMark rank={rank} />
              ) : (
                <span className="inline-flex w-5 shrink-0" aria-hidden />
              )}
              <span
                className="h-2.5 w-[3px] shrink-0 rounded-full"
                style={{ background: initiative.color }}
                aria-hidden
              />
              <Link
                to={`/i/${initiative.id}`}
                onPointerDown={(e) => e.stopPropagation()}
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
              onPointerDown={(e) => e.stopPropagation()}
              className={cn(
                'truncate text-left hover:underline',
                done && 'text-slate-400 line-through dark:text-slate-500'
              )}
            >
              {task.title}
            </button>
            {isSubtask && (
              <button
                type="button"
                onClick={() => openTask(task.parent_task_id!)}
                onPointerDown={(e) => e.stopPropagation()}
                title="Open the task this belongs to"
                className="shrink-0 truncate text-[12px] text-slate-400 hover:text-primary dark:text-slate-500"
              >
                part of {task.parentTitle ?? '…'}
              </button>
            )}
          </span>
        </span>
        <span className="whitespace-nowrap" onPointerDown={(e) => e.stopPropagation()}>
          <TaskDueCell
            status={task.status}
            due_date={task.due_date}
            due_confirmed_at={task.due_confirmed_at}
          />
        </span>
        <span onPointerDown={(e) => e.stopPropagation()}>
          <DocChips
            documents={task.documents}
            onOpen={(doc) => openDocument(doc.id)}
            onOpenAll={() => {
              const first = task.documents[3]
              if (first) openDocument(first.id)
            }}
          />
        </span>
        <span className="whitespace-nowrap" onPointerDown={(e) => e.stopPropagation()}>
          <TaskStatusSelect
            value={task.status}
            disabled={updateTask.isPending}
            onChange={changeStatus}
          />
        </span>
      </div>
    </TaskRowShell>
  )
}
