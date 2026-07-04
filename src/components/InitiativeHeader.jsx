import { useEffect, useRef, useState } from 'react'
import { Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

// Header for a single initiative: editable name, priority star, the current
// section breadcrumb, and a New Task action on kanbans. Section navigation
// itself lives in the sidebar tree.
export default function InitiativeHeader({
  title, onRename, isPriority, onTogglePriority, onDelete,
  sectionLabel, showNewTask, onNewTask, taskCount
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!editing) setDraft(title)
  }, [title, editing])

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editing])

  const commit = () => {
    if (draft.trim()) onRename(draft)
    setEditing(false)
  }
  const cancel = () => {
    setDraft(title)
    setEditing(false)
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-5 md:px-8 md:pt-6">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        {editing ? (
          <input
            ref={inputRef}
            className="min-w-[220px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xl font-bold tracking-tight text-slate-900 outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit()
              if (e.key === 'Escape') cancel()
            }}
          />
        ) : (
          <button
            className="group -ml-1.5 flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-0.5 text-left hover:bg-slate-900/5 dark:hover:bg-white/10"
            onClick={() => setEditing(true)}
            title="Rename initiative"
          >
            <h1 className="truncate text-xl font-bold tracking-tight">{title}</h1>
            <Pencil
              className="h-3.5 w-3.5 shrink-0 text-slate-400 opacity-60 transition-opacity group-hover:opacity-100"
              aria-hidden
            />
          </button>
        )}

        <button
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors',
            isPriority
              ? 'border-emerald-300 bg-emerald-50 text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
              : 'border-slate-200 text-slate-400 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600 dark:border-slate-800 dark:hover:border-emerald-800 dark:hover:bg-emerald-950 dark:hover:text-emerald-400'
          )}
          onClick={onTogglePriority}
          title={isPriority ? 'Remove as top priority' : 'Set as top priority'}
          aria-pressed={isPriority}
        >
          <Star className={cn('h-3.5 w-3.5', isPriority && 'fill-current')} aria-hidden />
          {isPriority && <span>Top priority</span>}
        </button>

        {onDelete && (
          <button
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-400 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-800 dark:hover:border-red-900 dark:hover:bg-red-950 dark:hover:text-red-400"
            onClick={onDelete}
            title="Delete initiative"
            aria-label="Delete initiative"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
          </button>
        )}

        <span className="text-slate-300 dark:text-slate-600" aria-hidden>/</span>
        <span className="truncate text-sm font-medium text-slate-500 dark:text-slate-400">{sectionLabel}</span>
      </div>

      <div className="flex items-center gap-3">
        {showNewTask && (
          <>
            <span className="rounded-full bg-slate-900/5 px-2.5 py-0.5 text-xs font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
              {taskCount} {taskCount === 1 ? 'task' : 'tasks'}
            </span>
            <Button className="rounded-full" size="sm" onClick={onNewTask}>
              <Plus className="mr-1 h-4 w-4" aria-hidden />
              New Task
            </Button>
          </>
        )}
      </div>
    </header>
  )
}
