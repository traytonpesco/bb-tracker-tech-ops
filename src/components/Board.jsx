import { useEffect, useRef, useState } from 'react'
import TaskCard from './TaskCard'

// Kanban board with user-defined columns. Cards drag between columns to change
// status; columns can be renamed, deleted, and added.
export default function Board({
  columns,
  tasks,
  onOpenTask,
  onChangeStatus,
  onAddTask,
  onRenameColumn,
  onAddColumn,
  onRemoveColumn
}) {
  const [draggingId, setDraggingId] = useState(null)
  const [overColumn, setOverColumn] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState('')
  const [addingColumn, setAddingColumn] = useState(false)
  const [newColName, setNewColName] = useState('')
  const skipBlur = useRef(false)
  const renameRef = useRef(null)
  const addRef = useRef(null)

  useEffect(() => {
    if (editingId && renameRef.current) renameRef.current.select()
  }, [editingId])

  useEffect(() => {
    if (addingColumn && addRef.current) addRef.current.focus()
  }, [addingColumn])

  const handleDragStart = (e, task) => {
    setDraggingId(task.id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', task.id)
  }

  const handleDragEnd = () => {
    setDraggingId(null)
    setOverColumn(null)
  }

  const handleDrop = (e, statusId) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || draggingId
    if (id) onChangeStatus(id, statusId)
    setDraggingId(null)
    setOverColumn(null)
  }

  const beginRename = (col) => {
    setEditingId(col.id)
    setDraft(col.name)
  }

  const commitRename = () => {
    if (skipBlur.current) {
      skipBlur.current = false
      setEditingId(null)
      return
    }
    if (editingId) onRenameColumn(editingId, draft)
    setEditingId(null)
  }

  const onRenameKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commitRename()
    } else if (e.key === 'Escape') {
      skipBlur.current = true
      setEditingId(null)
    }
  }

  const commitAddColumn = () => {
    if (skipBlur.current) {
      skipBlur.current = false
      setAddingColumn(false)
      setNewColName('')
      return
    }
    const name = newColName.trim()
    if (name) onAddColumn(name)
    setAddingColumn(false)
    setNewColName('')
  }

  const onAddKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commitAddColumn()
    } else if (e.key === 'Escape') {
      skipBlur.current = true
      setAddingColumn(false)
      setNewColName('')
    }
  }

  return (
    <div className="board">
      {columns.map((status) => {
        const columnTasks = tasks.filter((t) => t.status === status.id)
        return (
          <section
            key={status.id}
            className={`column ${overColumn === status.id ? 'column-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (overColumn !== status.id) setOverColumn(status.id)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOverColumn(null)
            }}
            onDrop={(e) => handleDrop(e, status.id)}
          >
            <div className="column-header">
              {editingId === status.id ? (
                <input
                  ref={renameRef}
                  className="column-rename-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onRenameKey}
                  onBlur={commitRename}
                />
              ) : (
                <button
                  className="column-title"
                  onClick={() => beginRename(status)}
                  title="Click to rename"
                >
                  <span className="column-dot" style={{ background: status.color }} />
                  {status.name}
                </button>
              )}
              <span className="column-header-right">
                <span className="column-count">{columnTasks.length}</span>
                {columns.length > 1 && editingId !== status.id && (
                  <button
                    className="column-delete"
                    onClick={() => onRemoveColumn(status.id)}
                    aria-label={`Delete ${status.name} column`}
                    title="Delete column"
                  >
                    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M3 3l6 6M9 3l-6 6" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </span>
            </div>

            <div className="column-body">
              {columnTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  dragging={draggingId === task.id}
                  onOpen={onOpenTask}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                />
              ))}
              {columnTasks.length === 0 && (
                <div className="column-empty">Drop tasks here</div>
              )}
              <button className="column-add-task" onClick={() => onAddTask(status.id)}>
                <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M7 2v10M2 7h10" strokeLinecap="round" />
                </svg>
                Add task
              </button>
            </div>
          </section>
        )
      })}

      <div className="column column-adder">
        {addingColumn ? (
          <input
            ref={addRef}
            className="column-add-input"
            value={newColName}
            placeholder="Column name"
            onChange={(e) => setNewColName(e.target.value)}
            onKeyDown={onAddKey}
            onBlur={commitAddColumn}
          />
        ) : (
          <button className="column-add-btn" onClick={() => setAddingColumn(true)}>
            <svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M7 2v10M2 7h10" strokeLinecap="round" />
            </svg>
            Add column
          </button>
        )}
      </div>
    </div>
  )
}
