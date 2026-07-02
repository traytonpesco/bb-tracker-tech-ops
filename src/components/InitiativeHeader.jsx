import { useEffect, useRef, useState } from 'react'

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
    <header className="topbar">
      <div className="topbar-heading">
        {editing ? (
          <input
            ref={inputRef}
            className="topbar-title-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit()
              if (e.key === 'Escape') cancel()
            }}
          />
        ) : (
          <button className="topbar-title-btn editable" onClick={() => setEditing(true)} title="Rename initiative">
            <h1 className="topbar-title">{title}</h1>
            <span className="edit-pen" aria-hidden>
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M11.5 2.5l2 2L6 12l-2.6.6L4 10l7.5-7.5z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </button>
        )}

        <button
          className={`priority-toggle ${isPriority ? 'active' : ''}`}
          onClick={onTogglePriority}
          title={isPriority ? 'Remove as top priority' : 'Set as top priority'}
          aria-pressed={isPriority}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" fill={isPriority ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4">
            <path d="M8 1.6l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.9 4.2 13.4l.7-4.3-3.1-3 4.3-.6z" strokeLinejoin="round" />
          </svg>
          {isPriority && <span className="priority-toggle-text">Top priority</span>}
        </button>

        {onDelete && (
          <button
            className="initiative-delete"
            onClick={onDelete}
            title="Delete initiative"
            aria-label="Delete initiative"
          >
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M3 4.5h10M6.5 4.5V3h3v1.5M5 4.5l.5 8h5l.5-8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        <span className="topbar-section" aria-hidden>/</span>
        <span className="topbar-section-label">{sectionLabel}</span>
      </div>

      <div className="topbar-actions">
        {showNewTask && (
          <>
            <span className="topbar-count">{taskCount} {taskCount === 1 ? 'task' : 'tasks'}</span>
            <button className="btn-primary" onClick={onNewTask}>
              <span className="btn-plus" aria-hidden>+</span>
              New Task
            </button>
          </>
        )}
      </div>
    </header>
  )
}
