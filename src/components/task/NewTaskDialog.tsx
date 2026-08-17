import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { useInitiatives, useProfiles } from '@/data/queries'
import { useCreateTask } from '@/data/mutations'
import {
  ErrorBanner,
  InitiativeSelect,
  OwnerSelect,
  StatusPicker,
  WorkAreaSelect,
  controlClass,
  errorMessage,
  fieldLabelClass,
  type TaskStatus
} from './fields'
import { isWorkArea, type WorkArea } from '@/data/workAreas'
import { useAuth } from '@/lib/auth'

export interface NewTaskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Preselects the initiative when opened from one, e.g. an initiative board. */
  defaultInitiativeId?: string
  /** Preselects the phase when opened from an initiative with a phase selected. */
  defaultPhaseId?: string
  /** Preselects the owner when opened from a person lens. */
  defaultOwnerId?: string
  /** Preselects the work area when opened from an area lens (PRD §8.1). */
  defaultWorkArea?: WorkArea
}

export function NewTaskDialog({
  open,
  onOpenChange,
  defaultInitiativeId,
  defaultPhaseId,
  defaultOwnerId,
  defaultWorkArea
}: NewTaskDialogProps) {
  const { profile } = useAuth()
  const { data: initiatives = [] } = useInitiatives()
  const { data: people = [] } = useProfiles()
  const createTask = useCreateTask()

  const [title, setTitle] = useState('')
  const [initiativeId, setInitiativeId] = useState<string | null>(defaultInitiativeId ?? null)
  const [ownerId, setOwnerId] = useState<string | null>(defaultOwnerId ?? null)
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState(0)
  const titleRef = useRef<HTMLInputElement>(null)

  // The area defaults to the lens the dialog was opened from, then the
  // account's own default; the database fills it from the creator's profile
  // when neither is set (PRD §8.1).
  const profileArea = isWorkArea(profile?.default_work_area) ? profile.default_work_area : null
  const [workArea, setWorkArea] = useState<WorkArea | null>(defaultWorkArea ?? profileArea)

  // Everything but the title is sticky across a run of creates: the second
  // task of a sitting almost always belongs with the first.
  useEffect(() => {
    if (!open) return
    setTitle('')
    setError(null)
    setCreated(0)
    setInitiativeId(defaultInitiativeId ?? null)
    setOwnerId(defaultOwnerId ?? null)
    setWorkArea(defaultWorkArea ?? profileArea)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultInitiativeId, defaultOwnerId, defaultWorkArea])

  const resolvedInitiativeId = initiativeId ?? (initiatives.length === 1 ? initiatives[0].id : null)
  const canSubmit = title.trim().length > 0 && Boolean(resolvedInitiativeId) && !createTask.isPending

  const submit = (again: boolean) => {
    if (!canSubmit || !resolvedInitiativeId) return
    setError(null)
    createTask.mutate(
      {
        title: title.trim(),
        initiative_id: resolvedInitiativeId,
        ...(defaultPhaseId ? { phase_id: defaultPhaseId } : {}),
        owner_id: ownerId,
        status,
        due_date: dueDate || null,
        // A date set at creation has just been decided, so it starts fresh
        // rather than as a never-confirmed red dot.
        due_confirmed_at: dueDate ? new Date().toISOString() : null,
        ...(workArea ? { work_area: workArea } : {})
      },
      {
        onSuccess: () => {
          if (again) {
            setTitle('')
            setCreated((n) => n + 1)
            titleRef.current?.focus()
          } else {
            onOpenChange(false)
          }
        },
        onError: (err) => setError(errorMessage(err))
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[460px] gap-4 rounded-2xl"
        onKeyDown={(e) => {
          // Cmd/Ctrl+Enter keeps the dialog open for the next one; plain Enter
          // in the title field creates and closes.
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            submit(true)
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>
            A title and an initiative are all it takes. Everything else can wait.
          </DialogDescription>
        </DialogHeader>

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div className="flex flex-col gap-3.5">
          <Input
            ref={titleRef}
            autoFocus
            className={cn(controlClass, 'h-10 text-[15px] font-medium')}
            value={title}
            placeholder="What needs doing?"
            aria-label="Title"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                e.preventDefault()
                submit(false)
              }
            }}
          />

          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Initiative</span>
            <InitiativeSelect
              value={resolvedInitiativeId}
              initiatives={initiatives}
              onChange={setInitiativeId}
            />
          </label>

          <StatusPicker value={status} onChange={setStatus} />

          <div className="grid grid-cols-2 gap-3.5 max-[420px]:grid-cols-1">
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabelClass}>Owner</span>
              <OwnerSelect value={ownerId} people={people} onChange={setOwnerId} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabelClass}>Work area</span>
              <WorkAreaSelect
                value={workArea ?? 'operations'}
                onChange={(next) => setWorkArea(next)}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Due date</span>
            <Input
              type="date"
              className={controlClass}
              value={dueDate}
              aria-label="Due date"
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        </div>

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <span className="text-[12px] text-slate-500 dark:text-slate-400">
            {created > 0
              ? `${created} task${created === 1 ? '' : 's'} added`
              : 'Enter to add · ⌘Enter to add another'}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-full"
              disabled={!canSubmit}
              onClick={() => submit(true)}
            >
              Add another
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-9 gap-1.5 rounded-full"
              disabled={!canSubmit}
              onClick={() => submit(false)}
            >
              {createTask.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              Add task
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default NewTaskDialog
