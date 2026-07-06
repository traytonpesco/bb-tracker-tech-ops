import { CircleDot, FileText, SquareCheckBig, SquareKanban, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const TYPE_META = {
  initiative: {
    label: 'Initiative',
    icon: <CircleDot className="h-4 w-4" aria-hidden />,
    iconClass: 'bg-blue-600/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
  },
  prd: {
    label: 'PRD',
    icon: <FileText className="h-4 w-4" aria-hidden />,
    iconClass: 'bg-yellow-600/10 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400'
  },
  kanban: {
    label: 'Kanban',
    icon: <SquareKanban className="h-4 w-4" aria-hidden />,
    iconClass: 'bg-violet-600/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400'
  },
  task: {
    label: 'Task',
    icon: <SquareCheckBig className="h-4 w-4" aria-hidden />,
    iconClass: 'bg-green-600/10 text-green-600 dark:bg-green-500/15 dark:text-green-400'
  }
}

function timeAgo(iso) {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  return `${days}d ago`
}

function describe(entry) {
  const p = entry.payload || {}
  if (entry.type === 'initiative') {
    const t = (p.tasks || []).length
    const d = (p.prds || []).length
    const k = (p.projects || []).length
    const parts = []
    if (t) parts.push(`${t} ${t === 1 ? 'task' : 'tasks'}`)
    if (d) parts.push(`${d} ${d === 1 ? 'PRD' : 'PRDs'}`)
    if (k) parts.push(`${k} ${k === 1 ? 'kanban' : 'kanbans'}`)
    return parts.length ? `Includes ${parts.join(', ')}` : 'No nested items'
  }
  return entry.context ? `in ${entry.context}` : ''
}

// Modal listing everything that has been deleted, newest first, with the option
// to restore an item (rebuilding it and any nested data) or purge it for good.
export default function TrashPanel({ items, onRestore, onPurge, onClose }) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-6 animate-in fade-in duration-200 max-md:items-end max-md:p-0"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl max-md:max-h-[88vh] max-md:max-w-full max-md:rounded-b-none dark:border-slate-800 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Archive"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="m-0 text-base font-bold tracking-tight">Archive</h2>
          <button
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="px-6 py-11 text-center text-slate-400 dark:text-slate-500">
            <p className="m-0 mb-1.5 text-sm">Nothing here.</p>
            <p className="m-0 text-xs opacity-80">
              Deleted initiatives, PRDs, kanbans and tasks show up here so you can recover them.
            </p>
          </div>
        ) : (
          <ul className="m-0 list-none overflow-y-auto p-2">
            {items.map((entry) => {
              const meta = TYPE_META[entry.type] || TYPE_META.task
              return (
                <li
                  key={entry.id}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-900/[0.03] dark:hover:bg-white/5"
                >
                  <span
                    className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', meta.iconClass)}
                    aria-hidden
                  >
                    {meta.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">{timeAgo(entry.deletedAt)}</span>
                    </div>
                    <div className="truncate text-sm font-semibold">{entry.label}</div>
                    <div className="truncate text-xs text-slate-400 dark:text-slate-500">{describe(entry)}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 max-md:flex-col">
                    <button
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500 dark:hover:bg-slate-800"
                      onClick={() => onRestore(entry)}
                    >
                      Restore
                    </button>
                    <button
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-600/10 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                      onClick={() => onPurge(entry)}
                      aria-label="Delete forever"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
