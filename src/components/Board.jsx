import { useState } from 'react'
import { STATUSES } from '../data/constants'
import TaskCard from './TaskCard'

// Kanban board. Cards drag between status columns to change status.
export default function Board({ tasks, onOpenTask, onChangeStatus }) {
  const [draggingId, setDraggingId] = useState(null)
  const [overColumn, setOverColumn] = useState(null)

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

  return (
    <div className="board">
      {STATUSES.map((status) => {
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
              <span className="column-title">
                <span className="column-dot" style={{ background: status.color }} />
                {status.name}
              </span>
              <span className="column-count">{columnTasks.length}</span>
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
            </div>
          </section>
        )
      })}
    </div>
  )
}
