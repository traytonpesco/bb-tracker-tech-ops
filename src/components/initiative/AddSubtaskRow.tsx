import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useProfiles } from '@/data/queries'
import { useCreateTask } from '@/data/mutations'
import { OwnerSelect, errorMessage } from '@/components/task/fields'

interface AddSubtaskRowProps {
  parentId: string
  onError: (message: string | null) => void
}

/**
 * The expanded region's create affordance. Inline rather than a dialog: a run
 * of subtasks is how a task gets broken down, and a modal per subtask is the
 * friction that stops people doing it.
 *
 * Sends `parent_task_id` and deliberately NOT `initiative_id` —
 * `enforce_task_depth()` derives the initiative from the parent, so passing
 * one would look like the write was ignored.
 *
 * The composer stays open after each create until Esc (or a blur on an empty
 * input), so breaking a task into four subtasks is four Enters.
 */
export function AddSubtaskRow({ parentId, onError }: AddSubtaskRowProps) {
  const { profile } = useAuth()
  const { data: people = [] } = useProfiles()
  const createTask = useCreateTask()
  const [composing, setComposing] = useState(false)
  const [title, setTitle] = useState('')
  const [ownerId, setOwnerId] = useState<string | null>(null)

  const close = () => {
    setComposing(false)
    setTitle('')
    setOwnerId(null)
  }

  const open = () => {
    setComposing(true)
    setOwnerId(profile?.id ?? null)
  }

  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed || !ownerId || createTask.isPending) return
    onError(null)
    createTask.mutate(
      { title: trimmed, parent_task_id: parentId, owner_id: ownerId },
      {
        onSuccess: () => setTitle(''),
        onError: (err) => onError(errorMessage(err))
      }
    )
  }

  return (
    <div className="ml-4 py-1">
      {composing ? (
        <span className="flex flex-wrap items-center gap-1.5 pl-4">
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center text-slate-300 dark:text-slate-600"
              aria-hidden
            >
              +
            </span>
            <input
              autoFocus
              value={title}
              disabled={createTask.isPending}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
                if (e.key === 'Escape') close()
              }}
              onBlur={() => {
                if (!title.trim()) close()
              }}
              placeholder="Subtask title — Enter to add, Esc to stop"
              aria-label="New subtask title"
              className="h-7 w-full min-w-[10rem] max-w-sm flex-1 rounded-md border border-slate-300 bg-transparent px-2 text-[13.5px] outline-none placeholder:text-slate-400 focus:border-primary dark:border-slate-700 dark:placeholder:text-slate-500"
            />
            <OwnerSelect
              compact
              allowUnassigned={false}
              value={ownerId}
              people={people}
              disabled={createTask.isPending}
              onChange={setOwnerId}
            />
            {createTask.isPending && (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" aria-hidden />
            )}
          </span>
        ) : (
          <button
            type="button"
            onClick={open}
            className="flex h-7 items-center gap-1 pl-4 text-[13px] text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
          >
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center"
              aria-hidden
            >
              +
            </span>
            Add subtask
          </button>
        )}
    </div>
  )
}

export default AddSubtaskRow
