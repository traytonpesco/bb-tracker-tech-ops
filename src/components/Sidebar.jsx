import { useEffect, useRef, useState } from 'react'
import { avgProgress } from '../utils/format'
import ProgressRing from './ProgressRing'

const SECTION_ICONS = {
  dashboard: (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
      <rect x="1" y="1" width="6" height="8" rx="1.5" />
      <rect x="1" y="11" width="6" height="4" rx="1.5" />
      <rect x="9" y="1" width="6" height="4" rx="1.5" />
      <rect x="9" y="7" width="6" height="8" rx="1.5" />
    </svg>
  ),
  prd: (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M4 1.5h5L12.5 5v9.5h-8.5z" strokeLinejoin="round" />
      <path d="M9 1.5V5h3.5M6 8h4M6 10.5h4" strokeLinecap="round" />
    </svg>
  ),
  kanban: (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
      <rect x="1" y="2" width="4" height="12" rx="1" />
      <rect x="6" y="2" width="4" height="8" rx="1" />
      <rect x="11" y="2" width="4" height="10" rx="1" />
    </svg>
  )
}

// Dark left navigation. Dashboard, All Initiatives, then each initiative as an
// expandable tree (Obsidian style) revealing its dashboard, PRD, and kanbans.
export default function Sidebar({
  tasks, initiatives, selectedInitiative, activeScreen, initiativeSection, mobileOpen, priorityId,
  projectsFor, prdsFor, onSelectInitiative, onSelectSection, onAddKanban, onAddPrd, onOpenDashboard, onAddInitiative, onCloseMobileNav,
  trashCount = 0, onOpenTrash
}) {
  const overall = avgProgress(tasks)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const addInputRef = useRef(null)
  const skipBlur = useRef(false)

  // Accordion: only one initiative is expanded at a time.
  const [expandedId, setExpandedId] = useState(selectedInitiative !== 'all' ? selectedInitiative : null)
  const [addingKanbanFor, setAddingKanbanFor] = useState(null)
  const [kanbanDraft, setKanbanDraft] = useState('')
  const kanbanInputRef = useRef(null)
  const skipKanbanBlur = useRef(false)

  const [addingPrdFor, setAddingPrdFor] = useState(null)
  const [prdDraft, setPrdDraft] = useState('')
  const prdInputRef = useRef(null)
  const skipPrdBlur = useRef(false)

  useEffect(() => {
    if (adding && addInputRef.current) addInputRef.current.focus()
  }, [adding])

  useEffect(() => {
    if (addingKanbanFor && kanbanInputRef.current) kanbanInputRef.current.focus()
  }, [addingKanbanFor])

  useEffect(() => {
    if (addingPrdFor && prdInputRef.current) prdInputRef.current.focus()
  }, [addingPrdFor])

  // Selecting a different initiative expands it and collapses the previous one.
  useEffect(() => {
    if (selectedInitiative === 'all') return
    setExpandedId(selectedInitiative)
  }, [selectedInitiative])

  const toggleExpand = (id) => setExpandedId((prev) => (prev === id ? null : id))

  const submitAdd = () => {
    if (skipBlur.current) {
      skipBlur.current = false
      return
    }
    if (draft.trim()) onAddInitiative(draft.trim())
    setDraft('')
    setAdding(false)
  }
  const cancelAdd = () => {
    skipBlur.current = true
    setDraft('')
    setAdding(false)
  }

  const submitKanban = (initiativeId) => {
    if (skipKanbanBlur.current) {
      skipKanbanBlur.current = false
      return
    }
    if (kanbanDraft.trim()) onAddKanban(initiativeId, kanbanDraft.trim())
    setKanbanDraft('')
    setAddingKanbanFor(null)
  }
  const cancelKanban = () => {
    skipKanbanBlur.current = true
    setKanbanDraft('')
    setAddingKanbanFor(null)
  }

  const submitPrd = (initiativeId) => {
    if (skipPrdBlur.current) {
      skipPrdBlur.current = false
      return
    }
    // Title is optional, so an empty draft still creates a PRD.
    onAddPrd(initiativeId, prdDraft.trim())
    setPrdDraft('')
    setAddingPrdFor(null)
  }
  const cancelPrd = () => {
    skipPrdBlur.current = true
    setPrdDraft('')
    setAddingPrdFor(null)
  }

  const priorityInitiative = initiatives.find((i) => i.id === priorityId) || null
  const restInitiatives = initiatives.filter((i) => i.id !== priorityId)

  const renderSections = (initiative) => {
    const isSel = activeScreen === 'workspace' && selectedInitiative === initiative.id
    const prdDocs = prdsFor(initiative.id)
    const sections = [
      { key: 'dashboard', label: 'Dashboard', icon: SECTION_ICONS.dashboard },
      ...prdDocs.map((d) => ({ key: d.id, label: d.title.trim() || 'Untitled PRD', icon: SECTION_ICONS.prd })),
      ...projectsFor(initiative.id).map((p) => ({ key: p.id, label: p.name, icon: SECTION_ICONS.kanban }))
    ]
    return (
      <div className="nav-children">
        {sections.map((s) => (
          <button
            key={s.key}
            className={`nav-child ${isSel && initiativeSection === s.key ? 'active' : ''}`}
            onClick={() => onSelectSection(initiative.id, s.key)}
          >
            <span className="nav-child-icon" aria-hidden>{s.icon}</span>
            <span className="nav-label">{s.label}</span>
          </button>
        ))}
        {addingPrdFor === initiative.id ? (
          <input
            ref={prdInputRef}
            className="nav-add-input nav-child-input"
            value={prdDraft}
            placeholder="PRD title (optional)"
            onChange={(e) => setPrdDraft(e.target.value)}
            onBlur={() => submitPrd(initiative.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitPrd(initiative.id)
              if (e.key === 'Escape') cancelPrd()
            }}
          />
        ) : (
          <button
            className="nav-child nav-child-add"
            onClick={() => { setPrdDraft(''); setAddingPrdFor(initiative.id) }}
          >
            <span className="nav-add-plus" aria-hidden>+</span>
            <span className="nav-label">New PRD</span>
          </button>
        )}
        {addingKanbanFor === initiative.id ? (
          <input
            ref={kanbanInputRef}
            className="nav-add-input nav-child-input"
            value={kanbanDraft}
            placeholder="Kanban name"
            onChange={(e) => setKanbanDraft(e.target.value)}
            onBlur={() => submitKanban(initiative.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitKanban(initiative.id)
              if (e.key === 'Escape') cancelKanban()
            }}
          />
        ) : (
          <button
            className="nav-child nav-child-add"
            onClick={() => { setKanbanDraft(''); setAddingKanbanFor(initiative.id) }}
          >
            <span className="nav-add-plus" aria-hidden>+</span>
            <span className="nav-label">New kanban</span>
          </button>
        )}
      </div>
    )
  }

  const renderInitiative = (initiative, pinned = false) => {
    const scoped = tasks.filter((t) => t.initiative === initiative.id)
    const progress = avgProgress(scoped)
    const isSel = activeScreen === 'workspace' && selectedInitiative === initiative.id
    const isOpen = expandedId === initiative.id
    return (
      <div key={initiative.id} className="nav-group">
        <div className={`nav-parent ${isSel ? 'selected' : ''} ${pinned ? 'nav-priority' : ''}`}>
          <button
            className={`nav-caret ${isOpen ? 'open' : ''}`}
            onClick={() => toggleExpand(initiative.id)}
            aria-label={isOpen ? 'Collapse' : 'Expand'}
          >
            <svg viewBox="0 0 12 12" width="10" height="10" fill="currentColor">
              <path d="M4 2l4 4-4 4z" />
            </svg>
          </button>
          <button
            className="nav-parent-label"
            onClick={() => {
              if (expandedId === initiative.id) {
                setExpandedId(null)
              } else {
                setExpandedId(initiative.id)
                onSelectInitiative(initiative.id)
              }
            }}
          >
            {pinned ? (
              <span className="nav-priority-star" aria-hidden>
                <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                  <path d="M8 1.6l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.9 4.2 13.4l.7-4.3-3.1-3 4.3-.6z" />
                </svg>
              </span>
            ) : (
              <span className="nav-dot" />
            )}
            <span className="nav-label">{initiative.name}</span>
            <ProgressRing value={progress} size={22} stroke={3} color={initiative.color} />
          </button>
        </div>
        {isOpen && renderSections(initiative)}
      </div>
    )
  }

  return (
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="sidebar-progress">
        <div className="sidebar-progress-row">
          <span className="sidebar-progress-label">Overall progress</span>
          <span className="sidebar-progress-value">{overall}%</span>
          <button className="sidebar-close" onClick={onCloseMobileNav} aria-label="Close navigation">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="sidebar-progress-bar">
          <div className="sidebar-progress-fill" style={{ width: `${overall}%` }} />
        </div>
      </div>

      <nav className="sidebar-nav">
        <button
          className={`nav-item nav-dashboard ${activeScreen === 'dashboard' ? 'active' : ''}`}
          onClick={onOpenDashboard}
        >
          <span className="nav-icon" aria-hidden>
            <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor">
              <rect x="1" y="1" width="6" height="8" rx="1.5" />
              <rect x="1" y="11" width="6" height="4" rx="1.5" />
              <rect x="9" y="1" width="6" height="4" rx="1.5" />
              <rect x="9" y="7" width="6" height="8" rx="1.5" />
            </svg>
          </span>
          <span className="nav-label">Dashboard</span>
        </button>

        <div className="nav-section-label">Initiatives</div>

        {priorityInitiative && renderInitiative(priorityInitiative, true)}

        <button
          className={`nav-item ${activeScreen === 'workspace' && selectedInitiative === 'all' ? 'active' : ''}`}
          onClick={() => onSelectInitiative('all')}
        >
          <span className="nav-label">All Initiatives</span>
          <span className="nav-meta">{overall}%</span>
        </button>

        {restInitiatives.map((initiative) => renderInitiative(initiative))}

        {adding ? (
          <div className="nav-add-form">
            <input
              ref={addInputRef}
              className="nav-add-input"
              value={draft}
              placeholder="Initiative name"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={submitAdd}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitAdd()
                if (e.key === 'Escape') cancelAdd()
              }}
            />
          </div>
        ) : (
          <button className="nav-add" onClick={() => setAdding(true)}>
            <span className="nav-add-plus" aria-hidden>+</span>
            <span className="nav-label">Add initiative</span>
          </button>
        )}
      </nav>

      <div className="sidebar-footer">
        <button className="nav-trash" onClick={onOpenTrash}>
          <span className="nav-icon" aria-hidden>
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 4h10M6.5 4V2.5h3V4M4.5 4l.5 9.5h6l.5-9.5M6.5 6.5v5M9.5 6.5v5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="nav-label">Archive</span>
          {trashCount > 0 && <span className="nav-trash-count">{trashCount}</span>}
        </button>
      </div>
    </aside>
  )
}
