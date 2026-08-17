import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent
} from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Link } from 'react-router-dom'
import { CalendarCheck2, CornerUpLeft, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/lib/auth'
import { useInitiatives, useProfiles, useTask } from '@/data/queries'
import {
  useArchiveTask,
  useConfirmDueDate,
  useDeleteTask,
  useUpdateTask,
  type TaskPatch
} from '@/data/mutations'
import { formatDue, freshnessDotClass, freshnessLabel, freshnessOf } from '@/data/freshness'
import { TaskDocuments } from '@/components/documents/TaskDocuments'
import {
  ErrorBanner,
  InitiativeSelect,
  OwnerSelect,
  StatusPicker,
  WorkAreaSelect,
  controlClass,
  errorMessage,
  fieldLabelClass,
  statusMeta
} from './fields'
import { Subtasks } from './Subtasks'
import { TaskNotes } from './TaskNotes'
import { TaskOperations } from './TaskOperations'
import { TaskHandoffs } from './TaskHandoffs'
import { useTaskPanel } from './TaskPanelProvider'
import './panel.css'

export interface TaskDetailProps {
  /** Renders nothing when null — the caller owns which task is open. */
  taskId: string | null
  onClose: () => void
}

// The slide-over is a Radix dialog with modal={false}. A modal dialog sets
// pointer-events:none on body and aria-hides every sibling, and both of those
// break the DocumentViewer that TaskDocuments opens *above* this panel. What
// non-modal drops is hand-filled below: the overlay's own click handler, a
// window-level Escape listener (so the viewer's document-level
// stopPropagation shields the panel when it is open), a scroll lock, a Tab
// trap, and refocusing the trigger on close.
//
// A subtask opens this same panel — it has no route and no second editor
// (plan §8 rule 3), which is why the header gets a parent jump and every
// section reads sensibly when `task.parent_task_id` is set.

/** Text edits land this long after the last keystroke; blur and close flush. */
const AUTOSAVE_MS = 600

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function TaskDetail({ taskId, onClose }: TaskDetailProps) {
  // The id of the task being shown lags the prop so the panel still has
  // content during the exit animation after `taskId` becomes null.
  const [shownId, setShownId] = useState(taskId)
  useEffect(() => {
    if (taskId) setShownId(taskId)
  }, [taskId])

  const panelRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)

  // "The trigger is refocused on close": Radix only does this for dialogs
  // opened via Dialog.Trigger, and this panel opens programmatically.
  useEffect(() => {
    if (taskId && !restoreRef.current) {
      restoreRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    if (!taskId && restoreRef.current) {
      restoreRef.current.focus()
      restoreRef.current = null
    }
  }, [taskId])

  useEffect(() => {
    if (taskId) panelRef.current?.focus()
  }, [taskId, shownId])

  // Holds the Escape event that *this* panel's own Radix layer prevented, so the
  // listener below can tell it apart from an inner layer's preventDefault.
  const ownEscapeRef = useRef<KeyboardEvent | null>(null)

  useEffect(() => {
    if (!taskId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // A Radix layer that consumes Escape (an open Select dropdown) marks it
      // defaultPrevented before this listener runs, and closing the panel too
      // would punish dismissing a dropdown. But this panel's own layer prevents
      // default as well — it has to, or Radix dismisses a non-modal dialog out
      // from under the DocumentViewer — so the flag alone cannot tell "somebody
      // else handled this" from "we handled this". Identity can: only the exact
      // event we prevented still counts as a close.
      const preventedByThisPanel = ownEscapeRef.current === e
      ownEscapeRef.current = null
      if (!e.defaultPrevented || preventedByThisPanel) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [taskId, onClose])

  // Non-modal dialogs do not lock scroll; same store/restore as DocumentViewer.
  useEffect(() => {
    if (!taskId) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [taskId])

  const trapTab = useCallback((e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return
    const node = e.currentTarget
    const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null
    )
    if (items.length === 0) {
      e.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    const leaving = e.shiftKey
      ? active === first || !node.contains(active)
      : active === last || !node.contains(active)
    if (leaving) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    }
  }, [])

  return (
    <DialogPrimitive.Root
      modal={false}
      open={taskId !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          onClick={onClose}
          className="connect-panel-fade fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[1px]"
        />
        <DialogPrimitive.Content
          ref={panelRef}
          tabIndex={-1}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            ownEscapeRef.current = e
            e.preventDefault()
          }}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onKeyDown={trapTab}
          className="connect-panel-in fixed right-0 top-0 z-50 flex h-screen w-full max-w-[480px] flex-col border-l border-slate-200 bg-white shadow-2xl outline-none dark:border-slate-800 dark:bg-slate-950"
        >
          <DialogPrimitive.Title className="sr-only">Task detail</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Edit the task, its subtasks, documents and notes.
          </DialogPrimitive.Description>
          {shownId && (
            // Remounting per task keeps the drafts below from leaking between tasks.
            <TaskDetailPanel key={shownId} taskId={shownId} onClose={onClose} />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function TaskDetailPanel({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { profile } = useAuth()
  // `useTask` deliberately does not filter archived rows, so the panel outlives
  // archiving from inside it and can still offer Restore.
  const { data: task = null, isLoading } = useTask(taskId)
  const { data: parent = null } = useTask(task?.parent_task_id)
  const { data: people = [] } = useProfiles()
  const { data: initiatives = [] } = useInitiatives()
  const { openTask } = useTaskPanel()

  const updateTask = useUpdateTask()
  const confirmDueDate = useConfirmDueDate()
  const archiveTask = useArchiveTask()
  const deleteTask = useDeleteTask()

  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [titleDraft, setTitleDraft] = useState<string | null>(null)
  const [notesDraft, setNotesDraft] = useState<string | null>(null)

  const save = useCallback(
    (patch: TaskPatch) => {
      setError(null)
      updateTask.mutate({ id: taskId, patch }, { onError: (err) => setError(errorMessage(err)) })
    },
    [taskId, updateTask]
  )

  // Text fields autosave rather than needing a Save button, so the pending
  // patch has to survive both a debounce window and the panel closing.
  const pending = useRef<TaskPatch>({})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    const patch = pending.current
    pending.current = {}
    if (Object.keys(patch).length > 0) save(patch)
  }, [save])

  const queue = useCallback(
    (patch: TaskPatch) => {
      pending.current = { ...pending.current, ...patch }
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => flush(), AUTOSAVE_MS)
    },
    [flush]
  )

  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => flushRef.current(), [])

  // Drop a draft once the server echoes it back, so edits made elsewhere stop
  // being masked by a value this panel is no longer holding.
  useEffect(() => {
    if (titleDraft !== null && task?.title === titleDraft) setTitleDraft(null)
  }, [task?.title, titleDraft])
  useEffect(() => {
    if (notesDraft !== null && task?.notes === notesDraft) setNotesDraft(null)
  }, [task?.notes, notesDraft])

  if (!task) {
    return (
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <span className="px-1 text-xl font-bold tracking-tight text-slate-300 dark:text-slate-600">
            {isLoading ? 'Loading…' : 'Not found'}
          </span>
          <CloseButton onClose={onClose} />
        </header>
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {isLoading ? 'Loading…' : 'This task no longer exists.'}
        </div>
      </div>
    )
  }

  const status = statusMeta(task.status)
  const freshness = freshnessOf(task)
  const isArchived = task.archived_at !== null
  const isSubtask = task.parent_task_id !== null

  return (
    <>
      <header className="shrink-0 border-b border-slate-200 px-5 pb-3 pt-4 dark:border-slate-800">
        <div className="flex items-start gap-2">
          <input
            className="min-w-0 flex-1 rounded-lg px-1 py-0.5 text-xl font-bold tracking-tight text-slate-900 outline-none placeholder:text-slate-300 focus:bg-slate-900/5 dark:text-slate-100 dark:placeholder:text-slate-600 dark:focus:bg-white/10"
            value={titleDraft ?? task.title}
            placeholder="Task title"
            aria-label="Title"
            onChange={(e) => {
              setTitleDraft(e.target.value)
              queue({ title: e.target.value })
            }}
            onBlur={flush}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
          />
          <div className="flex shrink-0 items-center gap-1 pt-0.5">
            {updateTask.isPending && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" aria-hidden />
            )}
            <CloseButton onClose={onClose} />
          </div>
        </div>
        <div className="mt-1 flex flex-col gap-1 pl-1">
          <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-slate-500 dark:text-slate-400">
            <span
              className="h-3.5 w-[3px] shrink-0 rounded-full"
              style={{ background: task.initiative?.color ?? '#cbd5e1' }}
              aria-hidden
            />
            <span className="truncate">{task.initiative?.name ?? 'No initiative'}</span>
            {isArchived && (
              <span className="shrink-0 rounded-full bg-slate-900/5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-white/10 dark:text-slate-400">
                Archived
              </span>
            )}
          </span>
          {isSubtask && (
            <button
              type="button"
              onClick={() => openTask(task.parent_task_id!)}
              title="Open the task this belongs to"
              className="flex min-w-0 items-center gap-1.5 self-start rounded-md text-[12.5px] text-slate-500 transition-colors hover:text-primary dark:text-slate-400"
            >
              <CornerUpLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">Part of {parent?.title ?? '…'}</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div
          className={cn(
            'grid gap-3.5',
            isSubtask ? 'grid-cols-1' : 'grid-cols-2 max-[420px]:grid-cols-1'
          )}
        >
          {/* A div, not the fields' usual <label>: the avatar link beside the
              select is interactive content, and a label would forward its
              clicks to the select underneath. */}
          <div className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Owner</span>
            <span className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1">
                <OwnerSelect
                  value={task.owner_id}
                  people={people}
                  onChange={(next) => save({ owner_id: next })}
                />
              </span>
              {/* The select edits; the avatar navigates to the owner's lens
                  (plan §11.2). Siblings, never nested — and the panel closes
                  so the lens is not hidden behind it. */}
              {task.owner && (
                <Link
                  to={`/who/${task.owner.id}`}
                  onClick={onClose}
                  title={`${task.owner.name || task.owner.email}'s work`}
                  aria-label={`Open ${task.owner.name || task.owner.email}'s work`}
                  className="shrink-0 rounded-full transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar name={task.owner.name || task.owner.email} size={24} title={task.owner.email} />
                </Link>
              )}
            </span>
            {task.owner && task.assignedBy && (
              <span className="text-[12px] text-slate-500 dark:text-slate-400">
                Assigned by{' '}
                <Link
                  to={`/who/${task.assignedBy.id}`}
                  onClick={onClose}
                  className="font-medium text-slate-600 hover:text-primary dark:text-slate-300"
                >
                  {task.assignedBy.name || task.assignedBy.email}
                </Link>
              </span>
            )}
          </div>
          {/* The depth trigger forces a subtask into its parent's initiative,
              so offering the picker on one would offer a write that lands
              silently rewritten. */}
          {!isSubtask && (
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabelClass}>Initiative</span>
              <InitiativeSelect
                value={task.initiative_id}
                initiatives={initiatives}
                onChange={(next) => save({ initiative_id: next })}
              />
            </label>
          )}
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Work area</span>
            <WorkAreaSelect value={task.work_area} onChange={(next) => save({ work_area: next })} />
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={fieldLabelClass}>Status</span>
          <StatusPicker value={task.status} onChange={(next) => save({ status: next })} />
        </div>

        {/* The operational half (PRD §8.3, §9). Progressive disclosure keeps an
            ordinary non-Operations task as simple as it was before — these
            fields stay collapsed until the work is physical or urgent. */}
        <TaskOperations task={task} onSave={save} onError={setError} />

        <section className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className={fieldLabelClass}>By when</span>
            <span className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
              <span className={cn('h-2 w-2 rounded-full', freshnessDotClass(freshness))} />
              {freshnessLabel(task)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              className={cn(controlClass, 'flex-1')}
              value={task.due_date ?? ''}
              aria-label="Due date"
              onChange={(e) => {
                const value = e.target.value
                // A freshly chosen date is by definition freshly confirmed;
                // clearing it leaves nothing to have confirmed.
                save(
                  value
                    ? { due_date: value, due_confirmed_at: new Date().toISOString() }
                    : { due_date: null, due_confirmed_at: null }
                )
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1.5 rounded-lg"
              disabled={!task.due_date || confirmDueDate.isPending}
              onClick={() => {
                setError(null)
                confirmDueDate.mutate(task.id, {
                  onError: (err) => setError(errorMessage(err))
                })
              }}
              title={
                task.due_date
                  ? `Re-confirm ${formatDue(task.due_date)} without changing it`
                  : 'Set a date first'
              }
            >
              {confirmDueDate.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden />
              )}
              Confirm
            </Button>
          </div>
          {task.status === 'blocked' && (
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              The tables show a{' '}
              <span
                className={cn(
                  'rounded px-1 py-px text-[10px] font-bold uppercase tracking-wide',
                  status.active
                )}
              >
                blocked
              </span>{' '}
              chip here instead of the date.
            </p>
          )}
        </section>

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabelClass}>Description</span>
          <Textarea
            className="min-h-[110px] resize-y rounded-lg border-slate-300 text-[13.5px] leading-relaxed dark:border-slate-700 dark:bg-slate-900"
            value={notesDraft ?? task.notes}
            placeholder="Context, acceptance criteria, links."
            onChange={(e) => {
              setNotesDraft(e.target.value)
              queue({ notes: e.target.value })
            }}
            onBlur={flush}
          />
        </label>

        {!isSubtask && (
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <Subtasks task={task} />
          </div>
        )}

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <TaskDocuments taskId={task.id} />
        </div>

        {/* Handoffs sit between documents and notes: they are how this task
            crosses a person, area or region (PRD §8.2), and the thread below is
            where the conversation about that continues. */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <TaskHandoffs task={task} people={people} onError={setError} />
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <TaskNotes taskId={task.id} />
        </div>
      </div>

      <footer className="flex shrink-0 flex-col gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
        {confirmingDelete && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            <span className="min-w-0 flex-1">
              Delete permanently? Archiving is the reversible option.
              {task.subTotal > 0 &&
                ` This also deletes ${task.subTotal} subtask${task.subTotal === 1 ? '' : 's'}.`}
            </span>
            <div className="flex shrink-0 gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-lg"
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="h-8 rounded-lg"
                disabled={deleteTask.isPending}
                onClick={() => {
                  setError(null)
                  deleteTask.mutate(task.id, {
                    onSuccess: () => {
                      setConfirmingDelete(false)
                      onClose()
                    },
                    onError: (err) => {
                      setConfirmingDelete(false)
                      setError(errorMessage(err))
                    }
                  })
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-full"
              disabled={archiveTask.isPending}
              onClick={() => {
                setError(null)
                archiveTask.mutate(
                  { id: task.id, archived: !isArchived },
                  { onError: (err) => setError(errorMessage(err)) }
                )
              }}
            >
              {isArchived ? 'Restore' : 'Archive'}
            </Button>
            {Boolean(profile?.is_admin) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                onClick={() => {
                  setError(null)
                  setConfirmingDelete(true)
                }}
              >
                Delete
              </Button>
            )}
          </div>
          <Button size="sm" className="h-8 rounded-full" onClick={onClose}>
            Done
          </Button>
        </div>
      </footer>
    </>
  )
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      onClick={onClose}
      aria-label="Close"
    >
      <X className="h-4 w-4" aria-hidden />
    </button>
  )
}

export default TaskDetail
