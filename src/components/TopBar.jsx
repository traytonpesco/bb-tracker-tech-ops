import { useEffect, useRef, useState } from 'react'
import { Calendar, Kanban, List, Pencil, Plus, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

const viewTabClass = (active) =>
  cn(
    'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors md:flex-none',
    active
      ? 'bg-primary text-primary-foreground shadow-sm'
      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
  )

// Header of the main area: current scope title, Board/List switcher, and New Task.
// When a specific initiative is selected its name can be renamed inline.
export default function TopBar({ title, canRename, onRename, isPriority, onTogglePriority, view, onChangeView, onNewTask, taskCount }) {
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

  const startEditing = () => {
    if (!canRename) return
    setDraft(title)
    setEditing(true)
  }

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
      <div className="flex min-w-0 items-center gap-3">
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
            className={cn(
              'group -ml-1.5 flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-0.5 text-left',
              canRename ? 'cursor-text hover:bg-slate-900/5 dark:hover:bg-white/10' : 'cursor-default'
            )}
            onClick={startEditing}
            disabled={!canRename}
            title={canRename ? 'Rename initiative' : undefined}
          >
            <h1 className="truncate text-xl font-bold tracking-tight">{title}</h1>
            {canRename && (
              <Pencil
                className="h-3.5 w-3.5 shrink-0 text-slate-400 opacity-60 transition-opacity group-hover:opacity-100"
                aria-hidden
              />
            )}
          </button>
        )}
        {canRename && (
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
        )}
        <span className="shrink-0 rounded-full bg-slate-900/5 px-2.5 py-0.5 text-xs font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
          {taskCount} {taskCount === 1 ? 'task' : 'tasks'}
        </span>
      </div>

      <div className="flex w-full items-center gap-3 md:w-auto">
        <div
          className="flex flex-1 rounded-full border border-slate-200/80 bg-white/80 p-1 backdrop-blur md:flex-none dark:border-slate-800 dark:bg-slate-900/80"
          role="tablist"
          aria-label="View"
        >
          <button role="tab" aria-selected={view === 'board'} className={viewTabClass(view === 'board')} onClick={() => onChangeView('board')}>
            <Kanban className="h-3.5 w-3.5" aria-hidden />
            Board
          </button>
          <button role="tab" aria-selected={view === 'list'} className={viewTabClass(view === 'list')} onClick={() => onChangeView('list')}>
            <List className="h-3.5 w-3.5" aria-hidden />
            List
          </button>
          <button role="tab" aria-selected={view === 'calendar'} className={viewTabClass(view === 'calendar')} onClick={() => onChangeView('calendar')}>
            <Calendar className="h-3.5 w-3.5" aria-hidden />
            Calendar
          </button>
        </div>

        <Button className="rounded-full" size="sm" onClick={onNewTask}>
          <Plus className="mr-1 h-4 w-4" aria-hidden />
          New Task
        </Button>
      </div>
    </header>
  )
}
