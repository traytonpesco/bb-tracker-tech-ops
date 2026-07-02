const TYPE_META = {
  initiative: { label: 'Initiative', icon: (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><circle cx="8" cy="8" r="6" /></svg>
  ) },
  prd: { label: 'PRD', icon: (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M4 1.5h5L12.5 5v9.5h-8.5z" strokeLinejoin="round" />
      <path d="M9 1.5V5h3.5M6 8h4M6 10.5h4" strokeLinecap="round" />
    </svg>
  ) },
  kanban: { label: 'Kanban', icon: (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor">
      <rect x="1" y="2" width="4" height="12" rx="1" />
      <rect x="6" y="2" width="4" height="8" rx="1" />
      <rect x="11" y="2" width="4" height="10" rx="1" />
    </svg>
  ) },
  task: { label: 'Task', icon: (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d="M5 8l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) }
}

function timeAgo(iso) {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  return `${days}d ago`
}

function describe(entry) {
  const p = entry.payload || {}
  if (entry.type === 'initiative') {
    const t = (p.tasks || []).length
    const d = (p.prds || []).length
    const k = (p.projects || []).length
    const parts = []
    if (t) parts.push(`${t} ${t === 1 ? 'task' : 'tasks'}`)
    if (d) parts.push(`${d} ${d === 1 ? 'PRD' : 'PRDs'}`)
    if (k) parts.push(`${k} ${k === 1 ? 'kanban' : 'kanbans'}`)
    return parts.length ? `Includes ${parts.join(', ')}` : 'No nested items'
  }
  return entry.context ? `in ${entry.context}` : ''
}

// Modal listing everything that has been deleted, newest first, with the option
// to restore an item (rebuilding it and any nested data) or purge it for good.
export default function TrashPanel({ items, onRestore, onPurge, onClose }) {
  return (
    <div className="trash-overlay" onClick={onClose}>
      <div className="trash-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Archive">
        <div className="trash-head">
          <h2 className="trash-title">Archive</h2>
          <button className="trash-close" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {items.length === 0 ? (
          <div className="trash-empty">
            <p>Nothing here.</p>
            <p className="trash-empty-sub">Deleted initiatives, PRDs, kanbans and tasks show up here so you can recover them.</p>
          </div>
        ) : (
          <ul className="trash-list">
            {items.map((entry) => {
              const meta = TYPE_META[entry.type] || TYPE_META.task
              return (
                <li key={entry.id} className="trash-item">
                  <span className={`trash-icon trash-icon-${entry.type}`} aria-hidden>{meta.icon}</span>
                  <div className="trash-info">
                    <div className="trash-item-top">
                      <span className="trash-type">{meta.label}</span>
                      <span className="trash-time">{timeAgo(entry.deletedAt)}</span>
                    </div>
                    <div className="trash-name">{entry.label}</div>
                    <div className="trash-desc">{describe(entry)}</div>
                  </div>
                  <div className="trash-actions">
                    <button className="trash-restore" onClick={() => onRestore(entry)}>Restore</button>
                    <button className="trash-purge" onClick={() => onPurge(entry)} aria-label="Delete forever">
                      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M3 4h10M6.5 4V2.5h3V4M4.5 4l.5 9.5h6l.5-9.5M6.5 6.5v5M9.5 6.5v5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
