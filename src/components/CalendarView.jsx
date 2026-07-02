import { useMemo, useState } from 'react'
import { initiativeColor } from '../data/constants'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

// Local YYYY-MM-DD key for a Date, matching how task dates are stored.
const toKey = (date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// Month calendar plotting each task on its start date and its due date. Weeks
// begin on Monday. Clicking an entry opens the task.
export default function CalendarView({ tasks, onOpenTask, nameOf = (id) => id }) {
  const today = new Date()
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() })

  // Map each date key to the tasks that start or are due on it.
  const byDate = useMemo(() => {
    const map = new Map()
    const push = (key, task, type) => {
      if (!key) return
      if (!map.has(key)) map.set(key, [])
      map.get(key).push({ task, type })
    }
    tasks.forEach((t) => {
      push(t.startDate, t, 'start')
      push(t.dueDate, t, 'due')
    })
    return map
  }, [tasks])

  const { year, month } = cursor
  const first = new Date(year, month, 1)
  const startOffset = (first.getDay() + 6) % 7 // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weeks = Math.ceil((startOffset + daysInMonth) / 7)
  const todayKey = toKey(today)

  const cells = []
  for (let i = 0; i < weeks * 7; i++) {
    const date = new Date(year, month, 1 - startOffset + i)
    cells.push(date)
  }

  const goPrev = () => setCursor(({ year, month }) => (month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 }))
  const goNext = () => setCursor(({ year, month }) => (month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 }))
  const goToday = () => setCursor({ year: today.getFullYear(), month: today.getMonth() })

  return (
    <div className="calendar">
      <div className="calendar-toolbar">
        <div className="calendar-nav">
          <button className="calendar-nav-btn" onClick={goPrev} aria-label="Previous month">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M10 3L5 8l5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h2 className="calendar-title">{MONTHS[month]} {year}</h2>
          <button className="calendar-nav-btn" onClick={goNext} aria-label="Next month">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M6 3l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button className="calendar-today" onClick={goToday}>Today</button>
        </div>
        <div className="calendar-legend">
          <span className="calendar-legend-item"><span className="cal-marker cal-marker-start" />Starts</span>
          <span className="calendar-legend-item"><span className="cal-marker cal-marker-due" />Due</span>
        </div>
      </div>

      <div className="calendar-grid calendar-weekdays">
        {WEEKDAYS.map((d) => <div key={d} className="calendar-weekday">{d}</div>)}
      </div>

      <div className="calendar-grid calendar-body">
        {cells.map((date, i) => {
          const key = toKey(date)
          const inMonth = date.getMonth() === month
          const isToday = key === todayKey
          const entries = byDate.get(key) || []
          const shown = entries.slice(0, 4)
          const extra = entries.length - shown.length
          return (
            <div key={i} className={`calendar-cell ${inMonth ? '' : 'calendar-cell-muted'} ${isToday ? 'calendar-cell-today' : ''}`}>
              <div className="calendar-date">{date.getDate()}</div>
              <div className="calendar-entries">
                {shown.map(({ task, type }, j) => (
                  <button
                    key={`${task.id}-${type}-${j}`}
                    className={`calendar-entry calendar-entry-${type}`}
                    style={{ '--entry-color': initiativeColor(task.initiative) }}
                    onClick={() => onOpenTask(task)}
                    title={`${task.title || 'Untitled task'} — ${type === 'start' ? 'starts' : 'due'} (${nameOf(task.initiative)})`}
                  >
                    <span className={`cal-marker cal-marker-${type}`} aria-hidden />
                    <span className="calendar-entry-title">{task.title || 'Untitled task'}</span>
                  </button>
                ))}
                {extra > 0 && <span className="calendar-more">+{extra} more</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
