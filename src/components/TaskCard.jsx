import { priorityMeta, initiativeColor } from '../data/constants'
import { stageMeta } from '../data/optionsStore'
import { taskProgress, isOverdue, formatDate, taskTags } from '../utils/format'
import Avatar from './Avatar'

// Board card: title, stage tag, priority dot, owner avatar, and a mini progress bar.
export default function TaskCard({ task, onOpen, onDragStart, onDragEnd, dragging }) {
  const stage = stageMeta(task.stage)
  const priority = priorityMeta(task.priority)
  const progress = taskProgress(task)
  const overdue = isOverdue(task)
  const barColor = initiativeColor(task.initiative)
  const tags = taskTags(task)

  return (
    <article
      className={`card ${dragging ? 'card-dragging' : ''}`}
      draggable
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(task)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(task)
      }}
    >
      <div className="card-top">
        <span className="stage-tag" style={{ color: stage.color, background: `${stage.color}1a` }}>
          {stage.name}
        </span>
        <span
          className="priority-dot"
          style={{ background: priority.color }}
          title={`${priority.name} priority`}
        />
      </div>

      <h3 className="card-title">{task.title || 'Untitled task'}</h3>

      {tags.length > 0 && (
        <div className="card-tags">
          {tags.map((tag) => (
            <span key={tag} className="card-tag">{tag}</span>
          ))}
        </div>
      )}

      <div className="card-footer">
        <div className="card-footer-left">
          <Avatar name={task.owner} size={22} />
          {task.dueDate && (
            <span className={`card-due ${overdue ? 'overdue' : ''}`}>
              {overdue && <span className="overdue-dot" />}
              {formatDate(task.dueDate)}
            </span>
          )}
        </div>
        <span className="card-id">{task.id}</span>
      </div>

      {progress > 0 && (
        <div className="card-progress" title={`${progress}% done`}>
          <div className="card-progress-fill" style={{ width: `${progress}%`, background: barColor }} />
        </div>
      )}
    </article>
  )
}
