import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import DocChips from '@/components/documents/DocChips'
import { useDocDropTarget } from '@/components/documents/useDocDropTarget'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { useTaskPanel } from '@/components/task/TaskPanelProvider'
import { TaskRowShell } from '@/components/task/TaskRowShell'
import { errorMessage, type TaskStatus } from '@/components/task/fields'
import { useUpdateTask } from '@/data/mutations'
import { isAtRisk } from '@/data/derive'
import type { TaskRow } from '@/data/queries'
import { PersonCell, RankMark, headClass } from '@/routes/cells'
import { AddSubtaskRow } from './AddSubtaskRow'
import { TaskDueCell } from './TaskDueCell'
import { TaskStatusSelect } from './TaskStatusSelect'

interface TaskTableProps {
  rows: TaskRow[]
  /** Mutation failures surface in the route's single banner, above the table. */
  onError: (message: string | null) => void
}

/**
 * The `/i/:id` table (plan §8 Journey 2): a table, not a kanban, because Bob
 * arrives asking "what is the holdup" and a date-sorted table with a status
 * column answers that in one scan.
 *
 * Subtasks expand inline under their parent — there is no third route. The
 * disclosure arrow and the title are separate sibling buttons (the row itself
 * has no click handler), so expanding can never open the slide-over and
 * clicking a title can never toggle. A subtask opens the same slide-over as a
 * task, which is what keeps the third tier from becoming a third page.
 */
export function TaskTable({ rows, onError }: TaskTableProps) {
  const { openTask } = useTaskPanel()
  const { openDocument } = useDocumentPanel()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div>
      <div
        className="mb-2 grid grid-cols-[2rem_minmax(0,1fr)_7rem_3rem_6.5rem_3.5rem_6.5rem] items-center gap-x-4 px-4"
        aria-hidden
      >
        <span className={cn(headClass, 'px-0 text-center')}>RK</span>
        <span className={headClass}>Task</span>
        <span className={headClass}>Owner</span>
        <span className={cn(headClass, 'text-right')}>Sub</span>
        <span className={headClass}>Due</span>
        <span className={headClass}>Docs</span>
        <span className={headClass}>Status</span>
      </div>
      <div className="flex flex-col gap-2">
        {rows.flatMap((task, index) => {
          const isOpen = expanded.has(task.id)
          return [
            <TaskLine
              key={task.id}
              task={task}
              rank={index + 1}
              expanded={isOpen}
              onToggle={task.subTotal > 0 ? () => toggle(task.id) : undefined}
              onOpen={() => openTask(task.id)}
              onOpenDocument={openDocument}
              onError={onError}
            />,
            ...(isOpen
              ? [
                  ...task.subtasks.map((sub) => (
                    <TaskLine
                      key={sub.id}
                      task={sub}
                      indented
                      onOpen={() => openTask(sub.id)}
                      onOpenDocument={openDocument}
                      onError={onError}
                    />
                  )),
                  <AddSubtaskRow key={`${task.id}:add`} parentId={task.id} onError={onError} />
                ]
              : [])
          ]
        })}
      </div>
    </div>
  )
}

function TaskLine({
  task,
  rank,
  indented,
  expanded,
  onToggle,
  onOpen,
  onOpenDocument,
  onError
}: {
  task: TaskRow
  rank?: number
  indented?: boolean
  expanded?: boolean
  onToggle?: () => void
  onOpen: () => void
  onOpenDocument: (id: string) => void
  onError: (message: string | null) => void
}) {
  const updateTask = useUpdateTask()
  const { dropProps, dropClassName } = useDocDropTarget(task, { onError })
  const done = task.status === 'done'
  // A subtask's problem rolls up to its parent's row as a red SUB count — the
  // hint that the holdup is inside, without expanding (plan §2). When the
  // parent is itself at risk the DUE cell already says so, and a second red
  // would just be noise.
  const subRisk = !isAtRisk(task) && task.subtasks.some(isAtRisk)

  const changeStatus = (status: TaskStatus) => {
    onError(null)
    updateTask.mutate(
      { id: task.id, patch: { status } },
      { onError: (err) => onError(errorMessage(err)) }
    )
  }

  return (
    <TaskRowShell className={cn(indented ? 'ml-4' : undefined, dropClassName)} {...dropProps}>
      <div className="grid grid-cols-[2rem_minmax(0,1fr)_7rem_3rem_6.5rem_3.5rem_6.5rem] items-center gap-x-4 text-[13.5px]">
        <span className="flex justify-center">
          {rank !== undefined ? <RankMark rank={rank} /> : null}
        </span>
        <span className={cn('flex min-w-0 items-center gap-1', indented && 'pl-4')}>
          {indented ? (
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center text-slate-300 dark:text-slate-600"
              aria-hidden
            >
              –
            </span>
          ) : onToggle ? (
            <button
              type="button"
              onClick={onToggle}
              aria-label={expanded ? 'Collapse subtasks' : 'Expand subtasks'}
              aria-expanded={expanded}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          ) : (
            <span className="h-5 w-5 shrink-0" aria-hidden />
          )}
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              'truncate text-left hover:underline',
              done && 'text-slate-400 line-through dark:text-slate-500'
            )}
          >
            {task.title}
          </button>
        </span>
        <span>
          <PersonCell person={task.owner} fallback="unassigned" />
        </span>
        <span className="text-right tabular-nums">
          {task.subTotal > 0 ? (
            <span
              className={cn(
                subRisk
                  ? 'font-medium text-red-600 dark:text-red-400'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              {task.subDone}/{task.subTotal}
            </span>
          ) : (
            <span className="text-slate-300 dark:text-slate-600">—</span>
          )}
        </span>
        <span className="whitespace-nowrap">
          <TaskDueCell
            status={task.status}
            due_date={task.due_date}
            due_confirmed_at={task.due_confirmed_at}
          />
        </span>
        <span>
          <DocChips
            documents={task.documents}
            onOpen={(doc) => onOpenDocument(doc.id)}
            onOpenAll={() => {
              const first = task.documents[3]
              if (first) onOpenDocument(first.id)
            }}
          />
        </span>
        <span className="whitespace-nowrap">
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

export default TaskTable
