// `/who/:personId` — the person lens (plan §11.2): everything one teammate
// owns across every initiative, subtasks included, ordered by initiative rank
// then due date. Question 1 ("who is working on what") asked from the person's
// end instead of the initiative's.
//
// `/who/me` resolves to the signed-in user, so "my tasks" is one stable,
// bookmarkable link rather than a second screen — and it renders the same
// screen as `/who/:thatPersonsId`.
//
// The table deliberately reuse the `/i/:id` treatment — TaskDueCell, DocChips,
// TaskStatusSelect — so the lens is not a new dialect.

import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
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
import { useUpdateTask } from '@/data/mutations'
import { usePersonWork, useProfiles, type PersonWorkTask } from '@/data/queries'
import { PageState, RankMark, errorText, headClass } from './cells'

export default function Who() {
  const { personId } = useParams<{ personId: string }>()
  const { user } = useAuth()
  const resolvedId = personId === 'me' ? user?.id : personId

  const profiles = useProfiles()
  const work = usePersonWork(resolvedId)
  const [actionError, setActionError] = useState<string | null>(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)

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
          <div className="flex flex-col gap-2">
            {tasks.map((task) => (
              <PersonWorkLine key={task.id} task={task} onError={setActionError} />
            ))}
          </div>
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

/** One owned row — a task, or a subtask with the parent it belongs to named. */
function PersonWorkLine({
  task,
  onError
}: {
  task: PersonWorkTask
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
              <RankMark rank={task.initiativeRank} />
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
                title="Open the task this belongs to"
                className="shrink-0 truncate text-[12px] text-slate-400 hover:text-primary dark:text-slate-500"
              >
                part of {task.parentTitle ?? '…'}
              </button>
            )}
          </span>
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
            onOpen={(doc) => openDocument(doc.id)}
            onOpenAll={() => {
              const first = task.documents[3]
              if (first) openDocument(first.id)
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
