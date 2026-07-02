import { useEffect, useMemo, useRef, useState } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { INITIATIVES, PRIORITIES, priorityMeta } from '../data/constants'
import { DEFAULT_COLUMNS, columnMeta } from '../data/columnsStore'
import { useOptions } from '../data/optionsStore'
import { taskProgress, taskTags } from '../utils/format'
import { defaultProjectId, resolveProjectId } from '../data/projectsStore'
import Avatar from './Avatar'

marked.setOptions({ gfm: true, breaks: true })

// Optional Markdown notes for a task, with a Write/Preview toggle. Empty by
// default, so it stays out of the way until there is something to jot down.
function MarkdownNotes({ value, onChange }) {
  const [mode, setMode] = useState('write')
  const rendered = useMemo(
    () => DOMPurify.sanitize(marked.parse(value || '')),
    [value]
  )
  const hasContent = Boolean(value && value.trim())

  return (
    <label className="field">
      <span className="field-label">
        Notes (Markdown)
        <span className="notes-modes">
          <button
            type="button"
            className={`notes-mode ${mode === 'write' ? 'active' : ''}`}
            onClick={() => setMode('write')}
          >
            Write
          </button>
          <button
            type="button"
            className={`notes-mode ${mode === 'preview' ? 'active' : ''}`}
            onClick={() => setMode('preview')}
          >
            Preview
          </button>
        </span>
      </span>
      {mode === 'write' ? (
        <textarea
          className="field-textarea notes-textarea"
          value={value || ''}
          placeholder="Optional. Add context, acceptance criteria, links. Markdown supported."
          rows={5}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : hasContent ? (
        <article className="notes-preview" dangerouslySetInnerHTML={{ __html: rendered }} />
      ) : (
        <div className="notes-empty">Nothing to preview yet.</div>
      )}
    </label>
  )
}

// A select paired with a "+" button that reveals an inline input for adding a
// brand new option. onAdd persists the option and returns its value/id, which
// we then apply to the task via onAdded.
function AddableSelect({ label, addLabel, onAdd, onAdded, children }) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef(null)
  const skipBlur = useRef(false)

  useEffect(() => {
    if (adding && inputRef.current) inputRef.current.focus()
  }, [adding])

  const reset = () => {
    setAdding(false)
    setDraft('')
  }
  const commit = () => {
    if (skipBlur.current) {
      skipBlur.current = false
      reset()
      return
    }
    const value = draft.trim()
    if (value) {
      const created = onAdd(value)
      if (created != null) onAdded(created)
    }
    reset()
  }

  return (
    <label className="field">
      <span className="field-label">
        {label}
        <button
          type="button"
          className="field-add"
          onClick={() => setAdding(true)}
          title={addLabel || `Add ${label.toLowerCase()}`}
        >
          +
        </button>
      </span>
      {adding ? (
        <input
          ref={inputRef}
          className="field-input"
          value={draft}
          placeholder={`New ${label.toLowerCase()}`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit()
            } else if (e.key === 'Escape') {
              skipBlur.current = true
              reset()
            }
          }}
        />
      ) : (
        children
      )}
    </label>
  )
}

// Slide-over panel showing every field of a task, fully editable.
// Every change calls onChange immediately so the store persists right away.
export default function TaskDetail({ task, isNew, initiatives = INITIATIVES, columns = DEFAULT_COLUMNS, allTags = [], projectsFor, onChange, onClose, onDelete }) {
  const [tagDraft, setTagDraft] = useState('')
  const { people, views, stages, teams, addPerson, addView, addStage, addTeam } = useOptions()

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!task) return null

  const set = (field) => (e) => onChange({ [field]: e.target.value })
  const setNum = (field) => (e) => onChange({ [field]: Number(e.target.value) })

  const tags = taskTags(task)
  const addTag = (raw) => {
    const value = raw.trim()
    setTagDraft('')
    if (!value) return
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) return
    onChange({ tags: [...tags, value] })
  }
  const removeTag = (tag) => onChange({ tags: tags.filter((t) => t !== tag) })
  const onTagKey = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTag(tagDraft)
    } else if (e.key === 'Backspace' && !tagDraft && tags.length) {
      removeTag(tags[tags.length - 1])
    }
  }
  const tagSuggestions = allTags.filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()))

  return (
    <>
      <div className="slideover-scrim" onClick={onClose} />
      <aside className="slideover" role="dialog" aria-label="Task detail">
        <header className="slideover-header">
          <div className="slideover-header-left">
            <span className="slideover-id">{isNew ? 'New task' : task.id}</span>
            <span
              className="status-pill"
              style={{ color: columnMeta(task.status).color, background: `${columnMeta(task.status).color}1a` }}
            >
              <span className="status-pill-dot" style={{ background: columnMeta(task.status).color }} />
              {columnMeta(task.status).name}
            </span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="slideover-body">
          <input
            className="detail-title"
            value={task.title}
            placeholder="Task title"
            onChange={set('title')}
            autoFocus={isNew}
          />

          <label className="field">
            <span className="field-label">Description</span>
            <textarea
              className="field-textarea"
              value={task.description}
              placeholder="Add a short description of the work."
              rows={4}
              onChange={set('description')}
            />
          </label>

          <MarkdownNotes value={task.notes} onChange={(v) => onChange({ notes: v })} />

          <div className="field-grid">
            <label className="field">
              <span className="field-label">Status</span>
              <select className="field-select" value={task.status} onChange={set('status')}>
                {columns.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>

            <label className="field">
              <span className="field-label">Priority</span>
              <div className="select-with-dot">
                <span className="priority-dot" style={{ background: priorityMeta(task.priority).color }} />
                <select className="field-select" value={task.priority} onChange={set('priority')}>
                  {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </label>

            <label className="field">
              <span className="field-label">Initiative</span>
              <select
                className="field-select"
                value={task.initiative}
                onChange={(e) => onChange({ initiative: e.target.value, project: defaultProjectId(e.target.value) })}
              >
                {initiatives.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </label>

            {projectsFor && (
              <label className="field">
                <span className="field-label">Kanban</span>
                <select
                  className="field-select"
                  value={resolveProjectId(task)}
                  onChange={set('project')}
                >
                  {projectsFor(task.initiative).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
            )}

            <AddableSelect label="Stage" onAdd={addStage} onAdded={(id) => onChange({ stage: id })}>
              <select className="field-select" value={task.stage} onChange={set('stage')}>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </AddableSelect>

            <AddableSelect label="View" onAdd={addView} onAdded={(id) => onChange({ view: id })}>
              <select className="field-select" value={task.view} onChange={set('view')}>
                {views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </AddableSelect>

            <AddableSelect label="Team" onAdd={addTeam} onAdded={(name) => onChange({ team: name })}>
              <select className="field-select" value={task.team} onChange={set('team')}>
                {teams.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </AddableSelect>
          </div>

          <AddableSelect label="Assignee" onAdd={addPerson} onAdded={(name) => onChange({ owner: name })}>
            <div className="owner-field">
              <Avatar name={task.owner} size={26} />
              <select className="field-select" value={task.owner} onChange={set('owner')}>
                <option value="">Unassigned</option>
                {people.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
          </AddableSelect>

          <label className="field">
            <span className="field-label">Tags</span>
            <div className="tag-input">
              {tags.map((tag) => (
                <span key={tag} className="tag-chip">
                  {tag}
                  <button
                    type="button"
                    className="tag-chip-x"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove ${tag}`}
                  >
                    <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M3 3l6 6M9 3l-6 6" strokeLinecap="round" />
                    </svg>
                  </button>
                </span>
              ))}
              <input
                className="tag-input-field"
                list="tag-suggestions"
                value={tagDraft}
                placeholder={tags.length ? 'Add tag' : 'e.g. Brand facing, Commercial pricing'}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={onTagKey}
                onBlur={() => addTag(tagDraft)}
              />
            </div>
            <datalist id="tag-suggestions">
              {tagSuggestions.map((s) => <option key={s} value={s} />)}
            </datalist>
          </label>

          <div className="field-grid">
            <label className="field">
              <span className="field-label">Start date</span>
              <input className="field-input" type="date" value={task.startDate} onChange={set('startDate')} />
            </label>
            <label className="field">
              <span className="field-label">Due date</span>
              <input className="field-input" type="date" value={task.dueDate} onChange={set('dueDate')} />
            </label>
          </div>

          <label className="field">
            <span className="field-label">
              Progress
              <span className="field-label-value">{taskProgress(task)}%</span>
            </span>
            <input
              className="field-range"
              type="range"
              min="0"
              max="100"
              step="5"
              value={task.percentDone}
              onChange={setNum('percentDone')}
            />
          </label>

          <label className="field">
            <span className="field-label">Dependencies</span>
            <input
              className="field-input"
              value={task.dependencies}
              placeholder="e.g. RM-1, INF-2"
              onChange={set('dependencies')}
            />
          </label>

          <label className="field">
            <span className="field-label">Linked PRD</span>
            <input
              className="field-input"
              type="url"
              value={task.linkedPRD}
              placeholder="https://"
              onChange={set('linkedPRD')}
            />
          </label>

          {task.linkedPRD && (
            <a className="prd-link" href={task.linkedPRD} target="_blank" rel="noreferrer">
              Open linked PRD
              <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M6 3h7v7M13 3L6 10M11 9v3H3V4h3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          )}
        </div>

        <footer className="slideover-footer">
          <button className="btn-danger" onClick={() => onDelete(task.id)}>Delete task</button>
          <button className="btn-primary" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </>
  )
}
