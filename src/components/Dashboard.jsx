import { useState } from 'react'
import { INITIATIVES, STATUSES, PEOPLE, statusMeta, initiativeName } from '../data/constants'
import { avgProgress, isOverdue, formatDate } from '../utils/format'
import ProgressRing from './ProgressRing'
import Avatar from './Avatar'

// Workspace overview: overall progress, status donut, per-initiative bars,
// per-person workload, and an overdue list.
export default function Dashboard({ tasks, initiatives = INITIATIVES, nameOf = initiativeName, onOpenTask, onOpenInitiative }) {
  const [expandedPerson, setExpandedPerson] = useState(null)
  const overall = avgProgress(tasks)
  const total = tasks.length || 1

  const statusCounts = STATUSES.map((s) => ({
    ...s,
    count: tasks.filter((t) => t.status === s.id).length
  }))

  // Build donut segments from status counts.
  const circumference = 2 * Math.PI * 52
  let offsetAcc = 0
  const segments = statusCounts.map((s) => {
    const fraction = s.count / total
    const seg = {
      color: s.color,
      dash: fraction * circumference,
      offset: -offsetAcc * circumference,
      fraction
    }
    offsetAcc += fraction
    return seg
  })

  const doneCount = statusCounts.find((s) => s.id === 'done')?.count ?? 0

  const initiativeStats = initiatives.map((i) => {
    const scoped = tasks.filter((t) => t.initiative === i.id)
    const done = scoped.filter((t) => t.status === 'done').length
    return {
      ...i,
      count: scoped.length,
      done,
      // Completion is finished tasks out of the total tasks in the initiative.
      progress: scoped.length ? Math.round((done / scoped.length) * 100) : 0
    }
  }).filter((i) => i.count > 0)

  const overdue = tasks
    .filter(isOverdue)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))

  // Workload per person, plus an unassigned bucket if needed.
  const ownerNames = [
    ...PEOPLE.map((p) => p.name),
    ...tasks.map((t) => t.owner).filter((o) => o && !PEOPLE.some((p) => p.name === o))
  ]
  const uniqueOwners = [...new Set(ownerNames)]

  const workload = uniqueOwners.map((name) => {
    const scoped = tasks.filter((t) => t.owner === name)
    const openTasks = scoped
      .filter((t) => t.status !== 'done')
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    return {
      name,
      total: scoped.length,
      done: scoped.filter((t) => t.status === 'done').length,
      open: openTasks.length,
      progress: avgProgress(scoped),
      openTasks
    }
  }).sort((a, b) => b.open - a.open)

  const unassigned = tasks.filter((t) => !t.owner && t.status !== 'done')

  return (
    <div className="dashboard">
      <div className="dashboard-head">
        <h1 className="dashboard-title">Workspace Overview</h1>
        <p className="dashboard-sub">Progress across every Bright.Blue Connect initiative.</p>
      </div>

      <div className="dash-grid">
        <section className="dash-card dash-overall">
          <span className="dash-card-label">Overall complete</span>
          <div className="dash-overall-ring">
            <ProgressRing value={overall} size={132} stroke={12} color="#111827" trackColor="#e6e8ec" />
            <div className="dash-overall-center">
              <span className="dash-overall-value">{overall}%</span>
              <span className="dash-overall-caption">{tasks.length} tasks</span>
            </div>
          </div>
        </section>

        <section className="dash-card dash-status">
          <span className="dash-card-label">Tasks by status</span>
          <div className="donut-wrap">
            <svg viewBox="0 0 120 120" className="donut">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#eef2f7" strokeWidth="14" />
              {segments.map((seg, idx) => seg.fraction > 0 && (
                <circle
                  key={idx}
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 60 60)"
                />
              ))}
            </svg>
            <div className="donut-center">
              <span className="donut-value">{doneCount}</span>
              <span className="donut-caption">done</span>
            </div>
          </div>
          <ul className="status-legend">
            {statusCounts.map((s) => (
              <li key={s.id}>
                <span className="legend-dot" style={{ background: s.color }} />
                <span className="legend-name">{s.name}</span>
                <span className="legend-count">{s.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="dash-card dash-initiatives">
          <span className="dash-card-label">Progress by initiative</span>
          <div className="init-bars">
            {initiativeStats.map((i) => (
              <button key={i.id} className="init-bar-row" onClick={() => onOpenInitiative(i.id)}>
                <span className="init-bar-name">{i.name}</span>
                <span className="init-bar-track">
                  <span className="init-bar-fill" style={{ width: `${i.progress}%`, background: i.color }} />
                </span>
                <span className="init-bar-value">{i.progress}%</span>
              </button>
            ))}
          </div>
        </section>

        <section className="dash-card dash-people">
          <span className="dash-card-label">
            Workload by person
            <span className="dash-card-hint">who needs to do what</span>
          </span>
          <div className="people-list">
            {workload.map((person) => {
              const isOpen = expandedPerson === person.name
              return (
                <div key={person.name} className={`person ${isOpen ? 'person-expanded' : ''}`}>
                  <button
                    className="person-row"
                    onClick={() => setExpandedPerson(isOpen ? null : person.name)}
                    disabled={person.total === 0}
                  >
                    <Avatar name={person.name} size={28} />
                    <span className="person-main">
                      <span className="person-name">{person.name}</span>
                      <span className="person-track">
                        <span className="person-fill" style={{ width: `${person.progress}%` }} />
                      </span>
                    </span>
                    <span className="person-counts">
                      <span className="person-open">{person.open} to do</span>
                      <span className="person-total">{person.done}/{person.total} done</span>
                    </span>
                    {person.total > 0 && (
                      <span className={`person-chevron ${isOpen ? 'up' : ''}`} aria-hidden>
                        <svg viewBox="0 0 12 12" width="12" height="12" fill="currentColor">
                          <path d="M6 8L2 4h8z" />
                        </svg>
                      </span>
                    )}
                  </button>
                  {isOpen && person.openTasks.length > 0 && (
                    <ul className="person-tasks">
                      {person.openTasks.map((t) => (
                        <li key={t.id}>
                          <button className="person-task" onClick={() => onOpenTask(t)}>
                            <span className="person-task-status" style={{ background: statusMeta(t.status).color }} />
                            <span className="person-task-title">{t.title || 'Untitled task'}</span>
                            <span className="person-task-meta">{nameOf(t.initiative)}</span>
                            {t.dueDate && (
                              <span className={`person-task-due ${isOverdue(t) ? 'overdue' : ''}`}>
                                {formatDate(t.dueDate)}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {isOpen && person.openTasks.length === 0 && (
                    <div className="person-clear">All caught up.</div>
                  )}
                </div>
              )
            })}
            {unassigned.length > 0 && (
              <div className="person person-unassigned">
                <div className="person-row person-row-static">
                  <Avatar name="" size={28} />
                  <span className="person-main">
                    <span className="person-name">Unassigned</span>
                  </span>
                  <span className="person-counts">
                    <span className="person-open">{unassigned.length} to do</span>
                  </span>
                </div>
              </div>
            )}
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
                      <span className="overdue-item-meta">
                        {nameOf(t.initiative)} · {statusMeta(t.status).name}
                      </span>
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
