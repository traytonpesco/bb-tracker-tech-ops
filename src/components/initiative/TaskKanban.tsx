import { useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { snapCenterToCursor } from '@dnd-kit/modifiers'
import { cn } from '@/lib/utils'
import DocChips from '@/components/documents/DocChips'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { useTaskPanel } from '@/components/task/TaskPanelProvider'
import { TaskRowShell } from '@/components/task/TaskRowShell'
import { STATUSES, errorMessage, statusMeta, type TaskStatus } from '@/components/task/fields'
import { useUpdateTask } from '@/data/mutations'
import type { TaskRow } from '@/data/queries'
import { PersonCell, RankMark } from '@/routes/cells'
import { TaskDueCell } from './TaskDueCell'

interface TaskKanbanProps {
  rows: TaskRow[]
  onError: (message: string | null) => void
}

type ColumnOrder = Record<TaskStatus, string[]>

function emptyColumnOrder(): ColumnOrder {
  return Object.fromEntries(STATUSES.map((s) => [s.id, [] as string[]])) as ColumnOrder
}

function taskStatus(task: TaskRow): TaskStatus {
  return STATUSES.some((s) => s.id === task.status) ? task.status : 'todo'
}

/** Keeps kanban order stable; new tasks from the server land at the bottom. */
function mergeColumnOrder(prev: ColumnOrder, tasks: TaskRow[]): ColumnOrder {
  const next = emptyColumnOrder()
  for (const status of STATUSES) {
    const inColumn = tasks.filter((t) => taskStatus(t) === status.id)
    const ids = new Set(inColumn.map((t) => t.id))
    const kept = (prev[status.id] ?? []).filter((id) => ids.has(id))
    const appended = inColumn.filter((t) => !kept.includes(t.id)).map((t) => t.id)
    next[status.id] = [...kept, ...appended]
  }
  return next
}

function appendToColumn(order: ColumnOrder, status: TaskStatus, taskId: string): ColumnOrder {
  const next = emptyColumnOrder()
  for (const s of STATUSES) {
    next[s.id] = order[s.id].filter((id) => id !== taskId)
  }
  next[status] = [...next[status], taskId]
  return next
}

function tasksByColumn(tasks: TaskRow[], order: ColumnOrder): Record<TaskStatus, TaskRow[]> {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  return Object.fromEntries(
    STATUSES.map((s) => [
      s.id,
      order[s.id].map((id) => byId.get(id)).filter((t): t is TaskRow => Boolean(t))
    ])
  ) as Record<TaskStatus, TaskRow[]>
}

/**
 * Status columns for top-level tasks only. Subtasks stay in the slide-over —
 * inline expansion does not map cleanly to columns, and the table view still
 * owns that workflow.
 */
export function TaskKanban({ rows, onError }: TaskKanbanProps) {
  const { openTask } = useTaskPanel()
  const updateTask = useUpdateTask()
  const rankById = useMemo(() => new Map(rows.map((task, index) => [task.id, index + 1])), [rows])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeWidth, setActiveWidth] = useState<number | null>(null)
  // Drop applies status in the UI before the mutation round-trip — without this
  // the card un-hides in the source column for a frame when activeId clears.
  const [optimisticStatus, setOptimisticStatus] = useState<Partial<Record<string, TaskStatus>>>({})
  const [columnOrder, setColumnOrder] = useState<ColumnOrder>(() => emptyColumnOrder())

  const effectiveRows = useMemo(
    () =>
      rows.map((task) => {
        const pending = optimisticStatus[task.id]
        return pending ? { ...task, status: pending } : task
      }),
    [rows, optimisticStatus]
  )

  useEffect(() => {
    setColumnOrder((prev) => mergeColumnOrder(prev, effectiveRows))
  }, [effectiveRows])

  useEffect(() => {
    setOptimisticStatus((prev) => {
      const ids = Object.keys(prev)
      if (ids.length === 0) return prev
      const next = { ...prev }
      let changed = false
      for (const id of ids) {
        const task = rows.find((t) => t.id === id)
        if (task && task.status === prev[id]) {
          delete next[id]
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [rows])

  const byStatus = useMemo(
    () => tasksByColumn(effectiveRows, columnOrder),
    [effectiveRows, columnOrder]
  )

  const activeTask = activeId ? effectiveRows.find((t) => t.id === activeId) : undefined

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  )

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id))
    setActiveWidth(active.rect.current.initial?.width ?? null)
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) {
      setActiveId(null)
      setActiveWidth(null)
      return
    }

    const taskId = String(active.id)
    const nextStatus = resolveDropStatus(String(over.id), effectiveRows)
    if (!nextStatus) {
      setActiveId(null)
      setActiveWidth(null)
      return
    }

    const task = effectiveRows.find((t) => t.id === taskId)
    if (!task) {
      setActiveId(null)
      setActiveWidth(null)
      return
    }

    setColumnOrder((prev) => appendToColumn(prev, nextStatus, taskId))

    if (task.status === nextStatus) {
      setActiveId(null)
      setActiveWidth(null)
      return
    }

    setOptimisticStatus((prev) => ({ ...prev, [taskId]: nextStatus }))
    setActiveId(null)
    setActiveWidth(null)

    onError(null)
    updateTask.mutate(
      { id: taskId, patch: { status: nextStatus } },
      {
        onError: (err) => {
          setOptimisticStatus((prev) => {
            const next = { ...prev }
            delete next[taskId]
            return next
          })
          onError(errorMessage(err))
        }
      }
    )
  }

  const handleDragCancel = () => {
    setActiveId(null)
    setActiveWidth(null)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STATUSES.map((status) => (
          <KanbanColumn
            key={status.id}
            status={status.id}
            label={status.label}
            dot={status.dot}
            tasks={byStatus[status.id]}
            rankById={rankById}
            onOpenTask={openTask}
            dragDisabled={updateTask.isPending}
            activeId={activeId}
          />
        ))}
      </div>

      <DragOverlay modifiers={[snapCenterToCursor]} dropAnimation={null}>
        {activeTask ? (
          <div style={activeWidth ? { width: activeWidth } : undefined}>
            <KanbanCard
              task={activeTask}
              rank={rankById.get(activeTask.id)}
              onOpen={() => {}}
              isOverlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function resolveDropStatus(overId: string, rows: TaskRow[]): TaskStatus | null {
  if (STATUSES.some((s) => s.id === overId)) return overId as TaskStatus
  const task = rows.find((t) => t.id === overId)
  return task && STATUSES.some((s) => s.id === task.status) ? task.status : null
}

function KanbanColumn({
  status,
  label,
  dot,
  tasks,
  rankById,
  onOpenTask,
  dragDisabled,
  activeId
}: {
  status: TaskStatus
  label: string
  dot: string
  tasks: TaskRow[]
  rankById: Map<string, number>
  onOpenTask: (id: string) => void
  dragDisabled: boolean
  activeId: string | null
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <section
      ref={setNodeRef}
      className={cn(
        'flex min-h-[12rem] flex-col rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 transition-colors dark:border-slate-800/80 dark:bg-slate-900/40',
        isOver && 'border-primary/40 bg-primary/5 dark:bg-primary/10'
      )}
    >
      <header className="mb-3 flex items-center gap-2 px-1">
        <span className={cn('h-2 w-2 shrink-0 rounded-full', dot)} aria-hidden />
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
          {label}
        </h2>
        <span className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
          {tasks.length}
        </span>
      </header>
      <div className="flex flex-1 flex-col gap-2">
        {tasks.map((task) => (
          <DraggableKanbanCard
            key={task.id}
            task={task}
            rank={rankById.get(task.id)}
            onOpen={() => onOpenTask(task.id)}
            disabled={dragDisabled}
            isActive={activeId === task.id}
          />
        ))}
      </div>
    </section>
  )
}

function DraggableKanbanCard({
  task,
  rank,
  onOpen,
  disabled,
  isActive
}: {
  task: TaskRow
  rank?: number
  onOpen: () => void
  disabled: boolean
  isActive: boolean
}) {
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: task.id,
    disabled
  })
  const { setNodeRef: setDropRef } = useDroppable({ id: task.id })

  const setNodeRef = (node: HTMLElement | null) => {
    setDragRef(node)
    setDropRef(node)
  }

  // DragOverlay renders the moving card — hide the source so it does not
  // stack with the overlay (and do not translate it; the overlay follows).
  return (
    <div ref={setNodeRef} className={cn((isDragging || isActive) && 'invisible')}>
      <KanbanCard task={task} rank={rank} onOpen={onOpen} dragHandleProps={{ ...attributes, ...listeners }} />
    </div>
  )
}

function KanbanCard({
  task,
  rank,
  onOpen,
  dragHandleProps,
  isOverlay
}: {
  task: TaskRow
  rank?: number
  onOpen: () => void
  dragHandleProps?: Record<string, unknown>
  isOverlay?: boolean
}) {
  const { openDocument } = useDocumentPanel()
  const done = task.status === 'done'
  const meta = statusMeta(task.status)

  return (
    <TaskRowShell
      className={cn('cursor-grab active:cursor-grabbing py-2.5', isOverlay && 'shadow-lg ring-2 ring-primary/20')}
      {...dragHandleProps}
    >
      <div className="flex flex-col gap-2 text-[13px]">
        <div className="flex min-w-0 items-start gap-2">
          {rank !== undefined && <RankMark rank={rank} />}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpen()
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              'min-w-0 flex-1 truncate text-left font-medium hover:underline',
              done && 'text-slate-400 line-through dark:text-slate-500'
            )}
          >
            {task.title}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <PersonCell person={task.owner} fallback="unassigned" />
          <TaskDueCell
            status={task.status}
            due_date={task.due_date}
            due_confirmed_at={task.due_confirmed_at}
          />
        </div>
        {(task.documents.length > 0 || task.subTotal > 0) && (
          <div className="flex items-center justify-between gap-2">
            {task.documents.length > 0 ? (
              <DocChips
                documents={task.documents}
                onOpen={(doc) => openDocument(doc.id)}
                onOpenAll={() => {
                  const first = task.documents[3]
                  if (first) openDocument(first.id)
                }}
              />
            ) : (
              <span />
            )}
            {task.subTotal > 0 && (
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {task.subDone}/{task.subTotal} sub
              </span>
            )}
          </div>
        )}
        <span className="sr-only">Status: {meta.label}</span>
      </div>
    </TaskRowShell>
  )
}

export default TaskKanban
