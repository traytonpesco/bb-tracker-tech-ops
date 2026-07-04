import { useEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'

// Slim bar above a kanban to rename or delete it. Any board (General included)
// can be deleted while another remains; the last board is protected upstream.
export default function KanbanToolbar({ project, onRename, onDelete, canDelete = true }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(project.name)
  const inputRef = useRef(null)

  useEffect(() => { setDraft(project.name) }, [project.name])
  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editing])

  const commit = () => {
    if (draft.trim()) onRename(project.id, draft)
    setEditing(false)
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 pb-1 md:px-8">
      {editing ? (
        <input
          ref={inputRef}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
            if (e.key === 'Escape') { setDraft(project.name); setEditing(false) }
          }}
        />
      ) : (
        <button
          className="group -ml-1.5 inline-flex items-center gap-2 rounded-lg px-1.5 py-0.5 hover:bg-slate-900/5 dark:hover:bg-white/10"
          onClick={() => setEditing(true)}
          title="Rename kanban"
        >
          <span className="text-sm font-semibold">{project.name}</span>
          <Pencil
            className="h-3 w-3 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden
          />
        </button>
      )}

      {canDelete && (
        <button
          className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-400 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-800 dark:hover:border-red-900 dark:hover:bg-red-950 dark:hover:text-red-400"
          onClick={() => onDelete(project.id)}
        >
          Delete kanban
        </button>
      )}
    </div>
  )
}
