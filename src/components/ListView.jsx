import { priorityMeta, initiativeName, initiativeColor } from '../data/constants'
import { columnMeta } from '../data/columnsStore'
import { useOptions } from '../data/optionsStore'
import { taskProgress, isOverdue, formatDate } from '../utils/format'
import Avatar from './Avatar'

// Compact list, grouped by stage, for scanning everything quickly.
export default function ListView({ tasks, onOpenTask, showInitiative, nameOf = initiativeName }) {
  const { stages } = useOptions()
  const groups = stages.map((stage) => ({
    stage,
    items: tasks.filter((t) => t.stage === stage.id)
  })).filter((g) => g.items.length > 0)

  if (tasks.length === 0) {
    return <div className="empty-state">No tasks yet. Create one with the New Task button.</div>
  }

  return (
    <div className="list-view">
      {groups.map(({ stage, items }) => (
        <section key={stage.id} className="list-group">
          <header className="list-group-header">
            <span className="stage-tag" style={{ color: stage.color, background: `${stage.color}1a` }}>
              {stage.name}
            </span>
            <span className="list-group-count">{items.length}</span>
          </header>

          <div className="list-rows">
            {items.map((task) => {
              const status = columnMeta(task.status)
              const priority = priorityMeta(task.priority)
              const progress = taskProgress(task)
              const overdue = isOverdue(task)
              return (
                <button key={task.id} className="list-row" onClick={() => onOpenTask(task)}>
                  <span className="list-status" style={{ color: status.color }}>
                    <span className="list-status-dot" style={{ background: status.color }} />
                  </span>
                  <span className="list-priority" title={`${priority.name} priority`}>
                    <span className="priority-dot" style={{ background: priority.color }} />
                  </span>
                  <span className="list-title">{task.title || 'Untitled task'}</span>
                  {showInitiative && (
                    <span className="list-initiative">{nameOf(task.initiative)}</span>
                  )}
                  <span className="list-progress">
                    <span className="list-progress-track">
                      <span className="list-progress-fill" style={{ width: `${progress}%`, background: initiativeColor(task.initiative) }} />
                    </span>
                    <span className="list-progress-value">{progress}%</span>
                  </span>
                  <span className={`list-due ${overdue ? 'overdue' : ''}`}>
                    {overdue && <span className="overdue-dot" />}
                    {formatDate(task.dueDate) || 'No date'}
                  </span>
                  <span className="list-owner">
                    <Avatar name={task.owner} size={22} />
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
