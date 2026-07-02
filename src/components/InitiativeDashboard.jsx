import { DEFAULT_COLUMNS, columnMeta } from '../data/columnsStore'
import { isDone, isOverdue, formatDate } from '../utils/format'
import { resolveProjectId } from '../data/projectsStore'
import ProgressRing from './ProgressRing'
import Avatar from './Avatar'

// Overview shown when an initiative is first opened: completion, status
// breakdown, progress per kanban, and the overdue list, all scoped to it.
export default function InitiativeDashboard({ tasks, projects, columns = DEFAULT_COLUMNS, color, onOpenTask, onOpenProject }) {
  const total = tasks.length
  const done = tasks.filter(isDone).length
  const completion = total ? Math.round((done / total) * 100) : 0

  const statusCounts = columns.map((s) => ({
    ...s,
    count: tasks.filter((t) => t.status === s.id).length
  }))

  const projectStats = projects.map((p) => {
    const scoped = tasks.filter((t) => resolveProjectId(t) === p.id)
    const pDone = scoped.filter(isDone).length
    return {
      ...p,
      count: scoped.length,
      done: pDone,
      progress: scoped.length ? Math.round((pDone / scoped.length) * 100) : 0
    }
  })

  const overdue = tasks
    .filter(isOverdue)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))

  return (
    <div className="dashboard init-dashboard">
      <div className="dash-grid">
        <section className="dash-card dash-overall">
          <span className="dash-card-label">Completion</span>
          <div className="dash-overall-ring">
            <ProgressRing value={completion} size={132} stroke={12} color={color} trackColor="#e6e8ec" />
            <div className="dash-overall-center">
              <span className="dash-overall-value">{completion}%</span>
              <span className="dash-overall-caption">{done}/{total} done</span>
            </div>
          </div>
        </section>

        <section className="dash-card dash-status">
          <span className="dash-card-label">Tasks by status</span>
          <ul className="init-status-list">
            {statusCounts.map((s) => (
              <li key={s.id}>
                <span className="legend-dot" style={{ background: s.color }} />
                <span className="legend-name">{s.name}</span>
                <span className="init-status-track">
                  <span
                    className="init-status-fill"
                    style={{ width: `${total ? (s.count / total) * 100 : 0}%`, background: s.color }}
                  />
                </span>
                <span className="legend-count">{s.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="dash-card dash-initiatives">
          <span className="dash-card-label">Progress by kanban</span>
          <div className="init-bars">
            {projectStats.map((p) => (
              <button key={p.id} className="init-bar-row" onClick={() => onOpenProject(p.id)}>
                <span className="init-bar-name">
                  {p.name}
                  <span className="init-bar-sub">{p.done}/{p.count}</span>
                </span>
                <span className="init-bar-track">
                  <span className="init-bar-fill" style={{ width: `${p.progress}%`, background: color }} />
                </span>
                <span className="init-bar-value">{p.progress}%</span>
              </button>
            ))}
          </div>
        </section>

        <section className="dash-card dash-overdue">
          <span className="dash-card-label">
            Overdue
            <span className="overdue-badge">{overdue.length}</span>
          </span>
          {overdue.length === 0 ? (
            <div className="overdue-empty">Nothing overdue. Everything is on track.</div>
          ) : (
            <ul className="overdue-list">
              {overdue.map((t) => (
                <li key={t.id}>
                  <button className="overdue-item" onClick={() => onOpenTask(t)}>
                    <Avatar name={t.owner} size={24} />
                    <span className="overdue-item-main">
                      <span className="overdue-item-title">{t.title}</span>
                      <span className="overdue-item-meta">{columnMeta(t.status).name}</span>
                    </span>
                    <span className="overdue-item-date">Due {formatDate(t.dueDate)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
