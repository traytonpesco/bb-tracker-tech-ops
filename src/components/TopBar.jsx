import { useEffect, useRef, useState } from 'react'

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
          <button
            className={`topbar-title-btn ${canRename ? 'editable' : ''}`}
            onClick={startEditing}
            disabled={!canRename}
            title={canRename ? 'Rename initiative' : undefined}
          >
            <h1 className="topbar-title">{title}</h1>
            {canRename && (
              <span className="edit-pen" aria-hidden>
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <path d="M11.5 2.5l2 2L6 12l-2.6.6L4 10l7.5-7.5z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            )}
          </button>
        )}
        {canRename && (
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
        )}
        <span className="topbar-count">{taskCount} {taskCount === 1 ? 'task' : 'tasks'}</span>
      </div>

      <div className="topbar-actions">
        <div className="view-switcher" role="tablist" aria-label="View">
          <button
            role="tab"
            aria-selected={view === 'board'}
            className={`view-tab ${view === 'board' ? 'active' : ''}`}
            onClick={() => onChangeView('board')}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden>
              <rect x="1" y="2" width="4" height="12" rx="1" />
              <rect x="6" y="2" width="4" height="8" rx="1" />
              <rect x="11" y="2" width="4" height="10" rx="1" />
            </svg>
            Board
          </button>
          <button
            role="tab"
            aria-selected={view === 'list'}
            className={`view-tab ${view === 'list' ? 'active' : ''}`}
            onClick={() => onChangeView('list')}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden>
              <rect x="1" y="2" width="14" height="2.4" rx="1.2" />
              <rect x="1" y="6.8" width="14" height="2.4" rx="1.2" />
              <rect x="1" y="11.6" width="14" height="2.4" rx="1.2" />
            </svg>
            List
          </button>
          <button
            role="tab"
            aria-selected={view === 'calendar'}
            className={`view-tab ${view === 'calendar' ? 'active' : ''}`}
            onClick={() => onChangeView('calendar')}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
              <rect x="1.5" y="2.5" width="13" height="12" rx="1.5" />
              <path d="M1.5 6h13M5 1.5v2M11 1.5v2" strokeLinecap="round" />
            </svg>
            Calendar
          </button>
        </div>

        <button className="btn-primary" onClick={onNewTask}>
          <span className="btn-plus" aria-hidden>+</span>
          New Task
        </button>
      </div>
    </header>
  )
}
