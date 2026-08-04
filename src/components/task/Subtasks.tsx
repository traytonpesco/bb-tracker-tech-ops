import { useEffect, useRef, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { TaskRow } from '@/data/queries'
import { useCreateTask, useUpdateTask } from '@/data/mutations'
import { formatDue, freshnessDotClass, freshnessOf } from '@/data/freshness'
import { useTaskPanel } from './TaskPanelProvider'
import { ErrorBanner, controlClass, errorMessage, fieldLabelClass } from './fields'

/**
 * A subtask is a task, not a new object (plan §8 rule 3): same table, same
 * fields, same slide-over. So a row here is only a checkbox, a title that
 * opens this same panel, and the date signals every row in the app carries.
 *
 * The caller renders this only for top-level tasks. A subtask never gets the
 * section, because a fourth tier cannot be inserted — `enforce_task_depth()`
 * makes it a Postgres exception, so offering the affordance would be offering
 * a guaranteed error.
 */
export function Subtasks({ task }: { task: TaskRow }) {
  const { openTask } = useTaskPanel()
  const updateTask = useUpdateTask()
  const createTask = useCreateTask()

  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (adding) inputRef.current?.focus()
  }, [adding])

  const toggle = (sub: TaskRow, done: boolean) => {
    setError(null)
    updateTask.mutate(
      { id: sub.id, patch: { status: done ? 'done' : 'todo' } },
      { onError: (err) => setError(errorMessage(err)) }
    )
  }

  const add = () => {
    const title = draft.trim()
    if (!title || createTask.isPending) return
    setError(null)
    createTask.mutate(
      // No initiative_id: the depth trigger rewrites it from the parent, so a
      // sent one is silently ignored and reads as a mangled write.
      { title, parent_task_id: task.id },
      {
        onSuccess: () => setDraft(''),
        onError: (err) => setError(errorMessage(err))
      }
    )
  }

  return (
    <section className="flex flex-col gap-2" aria-label="Subtasks">
      <header className="flex items-baseline justify-between gap-2">
        <h3 className={fieldLabelClass}>Subtasks</h3>
        {task.subTotal > 0 && (
          <span className="text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
            {task.subDone} of {task.subTotal}
          </span>
        )}
      </header>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {task.subtasks.length > 0 && (
        <ul className="flex flex-col">
          {task.subtasks.map((sub) => {
            const done = sub.status === 'done'
            return (
              <li key={sub.id} className="flex items-center gap-2.5 py-1.5">
                <Checkbox
                  checked={done}
                  onCheckedChange={(checked) => toggle(sub, checked === true)}
                  aria-label={done ? `Mark “${sub.title}” to do` : `Mark “${sub.title}” done`}
                />
                <button
                  type="button"
                  onClick={() => openTask(sub.id)}
                  title={`Open ${sub.title}`}
                  className={cn(
                    'min-w-0 flex-1 truncate text-left text-[13.5px] transition-colors hover:text-primary',
                    done
                      ? 'text-slate-400 line-through decoration-slate-300 dark:text-slate-500 dark:decoration-slate-600'
                      : 'text-slate-800 dark:text-slate-200'
                  )}
                >
                  {sub.title}
                </button>
                <Avatar name={sub.owner?.name} size={20} title={sub.owner?.name ?? 'Unassigned'} />
                <span className="flex shrink-0 items-center gap-1.5 text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
                  <span
                    className={cn('h-1.5 w-1.5 rounded-full', freshnessDotClass(freshnessOf(sub)))}
                    aria-hidden
                  />
                  {formatDue(sub.due_date)}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {adding ? (
        <div className="flex items-center gap-2">
          <Input
            ref={inputRef}
            className={cn(controlClass, 'h-8 flex-1 text-[13px]')}
            value={draft}
            placeholder="Subtask title"
            aria-label="New subtask title"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                // Keep the panel open; only this form closes.
                e.stopPropagation()
                setAdding(false)
                setDraft('')
              }
            }}
          />
          <Button
            size="sm"
            className="h-8 shrink-0 rounded-lg"
            disabled={!draft.trim() || createTask.isPending}
            onClick={add}
          >
            {createTask.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              'Add'
            )}
          </Button>
        </div>
      ) : (
        <button
          type="button"
          className="flex items-center gap-1.5 self-start rounded-lg px-1 py-1 text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
          onClick={() => setAdding(true)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add subtask
        </button>
      )}
    </section>
  )
}

export default Subtasks
