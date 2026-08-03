import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CalendarCheck2, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/lib/auth'
import { useArchivedTasks, useInitiatives, useProfiles, useSnapshot } from '@/data/queries'
import type { InitiativeRef, PersonRef, SnapshotTask } from '@/data/queries'
import {
  RankedTaskError,
  useArchiveTask,
  useConfirmDueDate,
  useDeleteTask,
  useUpdateTask,
  type TaskPatch
} from '@/data/mutations'
import {
  formatDue,
  freshnessDotClass,
  freshnessLabel,
  freshnessOf
} from '@/data/freshness'
import { TaskDocuments } from '@/components/documents/TaskDocuments'
import {
  ErrorBanner,
  InitiativeSelect,
  OwnerSelect,
  StatusPicker,
  controlClass,
  errorMessage,
  fieldLabelClass,
  statusMeta
} from './fields'

export interface TaskDetailProps {
  /** Renders nothing when null — the caller owns which task is open. */
  taskId: string | null
  onClose: () => void
}

/** Text edits land this long after the last keystroke; blur and close flush. */
const AUTOSAVE_MS = 600

export function TaskDetail({ taskId, onClose }: TaskDetailProps) {
  if (!taskId) return null
  // Remounting per task keeps the drafts below from leaking between tasks.
  return <TaskDetailPanel key={taskId} taskId={taskId} onClose={onClose} />
}

function TaskDetailPanel({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { profile } = useAuth()
  const snapshot = useSnapshot()
  // The panel outlives archiving: the moment a task is archived it leaves the
  // Snapshot query, and without this the panel would blank out mid-interaction
  // instead of offering Restore.
  const archived = useArchivedTasks()
  const { data: people = [] } = useProfiles()
  const { data: initiatives = [] } = useInitiatives()

  const task = useMemo<SnapshotTask | null>(
    () =>
      snapshot.data?.find((t) => t.id === taskId) ??
      archived.data?.find((t) => t.id === taskId) ??
      null,
    [snapshot.data, archived.data, taskId]
  )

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const loading = snapshot.isLoading || archived.isLoading

  const panel = (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[1px] animate-in fade-in duration-200"
        onClick={onClose}
      />
      <aside
        className="fixed right-0 top-0 z-50 flex h-screen w-[480px] max-w-[100vw] flex-col border-l border-slate-200 bg-white shadow-2xl animate-in fade-in slide-in-from-right-8 duration-300 md:max-w-[92vw] dark:border-slate-800 dark:bg-slate-950"
        role="dialog"
        aria-modal="true"
        aria-label="Task detail"
      >
        {task ? (
          <TaskDetailBody
            task={task}
            people={people}
            initiatives={initiatives}
            isAdmin={Boolean(profile?.is_admin)}
            error={error}
            saving={updateTask.isPending}
            confirming={confirmDueDate.isPending}
            archiving={archiveTask.isPending}
            deleting={deleteTask.isPending}
            confirmingDelete={confirmingDelete}
            title={titleDraft ?? task.title}
            notes={notesDraft ?? task.notes}
            onTitle={(value) => {
              setTitleDraft(value)
              queue({ title: value })
            }}
            onNotes={(value) => {
              setNotesDraft(value)
              queue({ notes: value })
            }}
            onFlush={flush}
            onSave={save}
            onDismissError={() => setError(null)}
            onConfirmDue={() => {
              setError(null)
              confirmDueDate.mutate(task.id, { onError: (err) => setError(errorMessage(err)) })
            }}
            onArchive={(nextArchived) => {
              setError(null)
              archiveTask.mutate(
                { id: task.id, archived: nextArchived },
                { onError: (err) => setError(errorMessage(err)) }
              )
            }}
            onAskDelete={() => {
              setError(null)
              setConfirmingDelete(true)
            }}
            onCancelDelete={() => setConfirmingDelete(false)}
            onDelete={() => {
              setError(null)
              deleteTask.mutate(task.id, {
                onSuccess: () => {
                  setConfirmingDelete(false)
                  onClose()
                },
                onError: (err) => {
                  setConfirmingDelete(false)
                  setError(
                    err instanceof RankedTaskError && task.position !== null
                      ? `This task is #${task.position} in the top ten. Remove it from the rank before deleting it.`
                      : errorMessage(err)
                  )
                }
              })
            }}
            onClose={onClose}
          />
        ) : (
          <div className="flex h-full flex-col">
            <PanelHeader onClose={onClose} />
            <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {loading ? 'Loading…' : 'This task no longer exists.'}
            </div>
          </div>
        )}
      </aside>
    </>
  )

  // The panel is a full-screen overlay, so it has to escape whatever stacking
  // context (transformed sidebar, scroll container) the caller renders inside.
  return createPortal(panel, document.body)
}

function PanelHeader({ children, onClose }: { children?: ReactNode; onClose: () => void }) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
      <div className="flex min-w-0 items-center gap-2">{children}</div>
      <button
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        onClick={onClose}
        aria-label="Close"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </header>
  )
}

interface BodyProps {
  task: SnapshotTask
  people: PersonRef[]
  initiatives: InitiativeRef[]
  isAdmin: boolean
  error: string | null
  saving: boolean
  confirming: boolean
  archiving: boolean
  deleting: boolean
  confirmingDelete: boolean
  title: string
  notes: string
  onTitle: (value: string) => void
  onNotes: (value: string) => void
  onFlush: () => void
  onSave: (patch: TaskPatch) => void
  onDismissError: () => void
  onConfirmDue: () => void
  onArchive: (archived: boolean) => void
  onAskDelete: () => void
  onCancelDelete: () => void
  onDelete: () => void
  onClose: () => void
}

function TaskDetailBody({
  task,
  people,
  initiatives,
  isAdmin,
  error,
  saving,
  confirming,
  archiving,
  deleting,
  confirmingDelete,
  title,
  notes,
  onTitle,
  onNotes,
  onFlush,
  onSave,
  onDismissError,
  onConfirmDue,
  onArchive,
  onAskDelete,
  onCancelDelete,
  onDelete,
  onClose
}: BodyProps) {
  const status = statusMeta(task.status)
  const freshness = freshnessOf(task)
  const isArchived = task.archived_at !== null

  return (
    <>
      <PanelHeader onClose={onClose}>
        {task.position !== null && (
          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold tabular-nums text-primary-foreground">
            {task.position}
          </span>
        )}
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-slate-500 dark:text-slate-400">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: task.initiative?.color ?? '#cbd5e1' }}
          />
          <span className="truncate">{task.initiative?.name ?? 'No initiative'}</span>
        </span>
        {isArchived && (
          <span className="shrink-0 rounded-full bg-slate-900/5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-white/10 dark:text-slate-400">
            Archived
          </span>
        )}
        {saving && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" aria-hidden />}
      </PanelHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
        {error && <ErrorBanner message={error} onDismiss={onDismissError} />}

        <input
          className="w-full rounded-lg px-1 py-1 text-xl font-bold tracking-tight text-slate-900 outline-none placeholder:text-slate-300 focus:bg-slate-900/5 dark:text-slate-100 dark:placeholder:text-slate-600 dark:focus:bg-white/10"
          value={title}
          placeholder="Task title"
          aria-label="Title"
          onChange={(e) => onTitle(e.target.value)}
          onBlur={onFlush}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
        />

        <StatusPicker value={task.status} onChange={(next) => onSave({ status: next })} />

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
                onSave(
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
              disabled={!task.due_date || confirming}
              onClick={onConfirmDue}
              title={
                task.due_date
                  ? `Re-confirm ${formatDue(task.due_date)} without changing it`
                  : 'Set a date first'
              }
            >
              {confirming ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden />
              )}
              Still on track
            </Button>
          </div>
          {task.status === 'blocked' && (
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              The Snapshot shows a{' '}
              <span className={cn('rounded px-1 py-px text-[10px] font-bold uppercase tracking-wide', status.active)}>
                blocked
              </span>{' '}
              chip here instead of the date.
            </p>
          )}
        </section>

        <div className="grid grid-cols-2 gap-3.5 max-[420px]:grid-cols-1">
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Owner</span>
            <OwnerSelect
              value={task.owner_id}
              people={people}
              onChange={(next) => onSave({ owner_id: next })}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Initiative</span>
            <InitiativeSelect
              value={task.initiative_id}
              initiatives={initiatives}
              onChange={(next) => onSave({ initiative_id: next })}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabelClass}>Notes</span>
          <Textarea
            className="min-h-[110px] resize-y rounded-lg border-slate-300 text-[13.5px] leading-relaxed dark:border-slate-700 dark:bg-slate-900"
            value={notes}
            placeholder="Context, acceptance criteria, links."
            onChange={(e) => onNotes(e.target.value)}
            onBlur={onFlush}
          />
        </label>

        <TaskDocuments taskId={task.id} />
      </div>

      <footer className="flex shrink-0 flex-col gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
        {confirmingDelete && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            <span className="min-w-0 flex-1">
              {task.position !== null
                ? `This task is #${task.position} in the top ten. Remove it from the rank before deleting it.`
                : 'Delete permanently? Archiving is the reversible option.'}
            </span>
            <div className="flex shrink-0 gap-1.5">
              <Button variant="ghost" size="sm" className="h-8 rounded-lg" onClick={onCancelDelete}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="h-8 rounded-lg"
                disabled={deleting || task.position !== null}
                onClick={onDelete}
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
              disabled={archiving}
              onClick={() => onArchive(!isArchived)}
            >
              {isArchived ? 'Restore' : 'Archive'}
            </Button>
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                onClick={onAskDelete}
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

export default TaskDetail
