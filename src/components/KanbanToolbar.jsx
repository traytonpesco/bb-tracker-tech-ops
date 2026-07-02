import { useEffect, useRef, useState } from 'react'

// Slim bar above a custom kanban to rename or delete it. The default "General"
// kanban cannot be removed, so this only renders for user-created kanbans.
export default function KanbanToolbar({ project, onRename, onDelete }) {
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
    <div className="kanban-toolbar">
      {editing ? (
        <input
          ref={inputRef}
          className="kanban-rename-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
            if (e.key === 'Escape') { setDraft(project.name); setEditing(false) }
          }}
        />
      ) : (
        <button className="kanban-name-btn" onClick={() => setEditing(true)} title="Rename kanban">
          <span className="kanban-name">{project.name}</span>
          <span className="edit-pen" aria-hidden>
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M11.5 2.5l2 2L6 12l-2.6.6L4 10l7.5-7.5z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      )}

      <button
        className="kanban-delete"
        onClick={() => {
          if (window.confirm(`Delete the "${project.name}" kanban? Its tasks move to General.`)) {
            onDelete(project.id)
          }
        }}
      >
        Delete kanban
      </button>
    </div>
  )
}
