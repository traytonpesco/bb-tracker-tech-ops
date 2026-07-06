import { useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import TaskCard from './TaskCard'

const renameInputClass =
  'w-full rounded-lg border border-primary bg-white px-2 py-1 text-[13px] font-semibold text-slate-900 outline-none dark:bg-slate-900 dark:text-slate-100'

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
  onRemoveColumn,
  onLinkDoc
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
    <div className="flex min-h-full items-start gap-4 pb-1.5 max-lg:flex-col lg:overflow-x-auto">
      {columns.map((status) => {
        const columnTasks = tasks.filter((t) => t.status === status.id)
        return (
          <section
            key={status.id}
            className={cn(
              'group/column flex flex-col rounded-2xl border border-transparent bg-slate-900/[0.035] p-3 pb-4 transition-colors dark:bg-white/[0.045]',
              'max-lg:w-full lg:min-w-[280px] lg:flex-1 lg:basis-[300px]',
              overColumn === status.id && 'border-primary/40 bg-primary/5 dark:bg-primary/10'
            )}
            onDragOver={(e) => {
              // Doc drags target task cards, not columns.
              if (e.dataTransfer.types.includes('application/x-bbct-doc')) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (overColumn !== status.id) setOverColumn(status.id)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOverColumn(null)
            }}
            onDrop={(e) => handleDrop(e, status.id)}
          >
            <div className="flex items-center justify-between gap-2 px-1.5 pb-3 pt-1">
              {editingId === status.id ? (
                <input
                  ref={renameRef}
                  className={renameInputClass}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onRenameKey}
                  onBlur={commitRename}
                />
              ) : (
                <button
                  className="-mx-1.5 -my-0.5 inline-flex items-center gap-2 rounded-md px-1.5 py-0.5 text-[13px] font-semibold hover:bg-slate-900/5 dark:hover:bg-white/10"
                  onClick={() => beginRename(status)}
                  title="Click to rename"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full dark:invert" style={{ background: status.color }} />
                  {status.name}
                </button>
              )}
              <span className="inline-flex items-center gap-1">
                <span className="min-w-[22px] rounded-full border border-slate-200 bg-white px-1.5 py-px text-center text-xs tabular-nums text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  {columnTasks.length}
                </span>
                {columns.length > 1 && editingId !== status.id && (
                  <button
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-900/10 hover:text-slate-700 group-hover/column:opacity-100 dark:hover:bg-white/10 dark:hover:text-slate-200"
                    onClick={() => onRemoveColumn(status.id)}
                    aria-label={`Delete ${status.name} column`}
                    title="Delete column"
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                )}
              </span>
            </div>

            <div className="flex min-h-[40px] flex-col gap-2.5">
              {columnTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  dragging={draggingId === task.id}
                  onOpen={onOpenTask}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onLinkDoc={onLinkDoc}
                />
              ))}
              {columnTasks.length === 0 && (
                <div className="rounded-xl border-[1.5px] border-dashed border-slate-300 p-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                  Drop tasks here
                </div>
              )}
              <button
                className="mt-0.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 p-2 text-xs text-slate-500 transition-colors hover:border-slate-400 hover:bg-white hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:bg-slate-900 dark:hover:text-slate-100"
                onClick={() => onAddTask(status.id)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add task
              </button>
            </div>
          </section>
        )
      })}

      <div className="flex flex-col justify-start rounded-2xl border-[1.5px] border-dashed border-slate-300 p-3 max-lg:w-full lg:min-w-[210px] lg:basis-[210px] dark:border-slate-700">
        {addingColumn ? (
          <input
            ref={addRef}
            className={renameInputClass}
            value={newColName}
            placeholder="Column name"
            onChange={(e) => setNewColName(e.target.value)}
            onKeyDown={onAddKey}
            onBlur={commitAddColumn}
          />
        ) : (
          <button
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl p-2.5 text-[13px] font-semibold text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
            onClick={() => setAddingColumn(true)}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add column
          </button>
        )}
      </div>
    </div>
  )
}
