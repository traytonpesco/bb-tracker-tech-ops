import { useEffect, useMemo, useRef, useState } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { ExternalLink, Plus, X } from 'lucide-react'
import { INITIATIVES, PRIORITIES, priorityMeta } from '../data/constants'
import { DEFAULT_COLUMNS, columnMeta } from '../data/columnsStore'
import { useOptions } from '../data/optionsStore'
import { taskProgress, taskTags } from '../utils/format'
import { defaultProjectId, resolveProjectId } from '../data/projectsStore'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import Avatar from './Avatar'

marked.setOptions({ gfm: true, breaks: true })

const fieldClass = 'flex flex-col gap-1.5'
const fieldLabelClass =
  'flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400'
const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[13.5px] text-slate-900 outline-none transition-shadow placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500'
const selectClass = cn(inputClass, 'appearance-none pr-8 bg-no-repeat [background-position:right_10px_center]')
const selectArrow = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2394a3b8' d='M6 8L2 4h8z'/%3E%3C/svg%3E\")"
}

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
    <label className={fieldClass}>
      <span className={fieldLabelClass}>
        Notes (Markdown)
        <span className="inline-flex gap-0.5 rounded-lg border border-slate-200 bg-slate-900/5 p-0.5 dark:border-slate-700 dark:bg-white/10">
          {['write', 'preview'].map((m) => (
            <button
              key={m}
              type="button"
              className={cn(
                'rounded-md px-2.5 py-0.5 text-[11px] capitalize transition-colors',
                mode === m
                  ? 'bg-white font-semibold text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              )}
              onClick={() => setMode(m)}
            >
              {m}
            </button>
          ))}
        </span>
      </span>
      {mode === 'write' ? (
        <textarea
          className={cn(inputClass, 'min-h-[120px] resize-y font-mono text-[13px] leading-relaxed')}
          value={value || ''}
          placeholder="Optional. Add context, acceptance criteria, links. Markdown supported."
          rows={5}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : hasContent ? (
        <article className="notes-preview" dangerouslySetInnerHTML={{ __html: rendered }} />
      ) : (
        <div className="py-3 text-xs text-slate-400 dark:text-slate-500">Nothing to preview yet.</div>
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
    <label className={fieldClass}>
      <span className={fieldLabelClass}>
        {label}
        <button
          type="button"
          className="flex h-[18px] w-[18px] items-center justify-center rounded border border-slate-300 bg-white text-slate-500 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          onClick={() => setAdding(true)}
          title={addLabel || `Add ${label.toLowerCase()}`}
        >
          <Plus className="h-3 w-3" aria-hidden />
        </button>
      </span>
      {adding ? (
        <input
          ref={inputRef}
          className={inputClass}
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
      <div
        className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[1px] animate-in fade-in duration-200"
        onClick={onClose}
      />
      <aside
        className="fixed right-0 top-0 z-50 flex h-screen w-[460px] max-w-[100vw] flex-col border-l border-slate-200 bg-white shadow-2xl animate-in fade-in slide-in-from-right-8 duration-300 md:max-w-[92vw] dark:border-slate-800 dark:bg-slate-950"
        role="dialog"
        aria-label="Task detail"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500">
              {isNew ? 'New task' : task.id}
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold dark:invert"
              style={{ color: columnMeta(task.status).color, background: `${columnMeta(task.status).color}1a` }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: columnMeta(task.status).color }} />
              {columnMeta(task.status).name}
            </span>
          </div>
          <button
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          <input
            className="w-full rounded-lg px-1 py-1 text-xl font-bold tracking-tight text-slate-900 outline-none placeholder:text-slate-300 focus:bg-slate-900/5 dark:text-slate-100 dark:placeholder:text-slate-600 dark:focus:bg-white/10"
            value={task.title}
            placeholder="Task title"
            onChange={set('title')}
            autoFocus={isNew}
          />

          <label className={fieldClass}>
            <span className={fieldLabelClass}>Description</span>
            <textarea
              className={cn(inputClass, 'resize-y leading-normal')}
              value={task.description}
              placeholder="Add a short description of the work."
              rows={4}
              onChange={set('description')}
            />
          </label>

          <MarkdownNotes value={task.notes} onChange={(v) => onChange({ notes: v })} />

          <div className="grid grid-cols-2 gap-3.5 max-[380px]:grid-cols-1">
            <label className={fieldClass}>
              <span className={fieldLabelClass}>Status</span>
              <select className={selectClass} style={selectArrow} value={task.status} onChange={set('status')}>
                {columns.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Priority</span>
              <div className="relative flex items-center">
                <span
                  className="absolute left-2.5 z-10 h-2 w-2 rounded-full dark:invert"
                  style={{ background: priorityMeta(task.priority).color }}
                />
                <select
                  className={cn(selectClass, 'pl-6')}
                  style={selectArrow}
                  value={task.priority}
                  onChange={set('priority')}
                >
                  {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </label>

            <label className={fieldClass}>
              <span className={fieldLabelClass}>Initiative</span>
              <select
                className={selectClass}
                style={selectArrow}
                value={task.initiative}
                onChange={(e) => {
                  const next = e.target.value
                  // Move the task to the new initiative's first board.
                  const firstBoard = projectsFor ? projectsFor(next)[0]?.id : null
                  onChange({ initiative: next, project: firstBoard ?? defaultProjectId(next) })
                }}
              >
                {initiatives.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </label>

            {projectsFor && (
              <label className={fieldClass}>
                <span className={fieldLabelClass}>Kanban</span>
                <select
                  className={selectClass}
                  style={selectArrow}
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
              <select className={selectClass} style={selectArrow} value={task.stage} onChange={set('stage')}>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </AddableSelect>

            <AddableSelect label="View" onAdd={addView} onAdded={(id) => onChange({ view: id })}>
              <select className={selectClass} style={selectArrow} value={task.view} onChange={set('view')}>
                {views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </AddableSelect>

            <AddableSelect label="Team" onAdd={addTeam} onAdded={(name) => onChange({ team: name })}>
              <select className={selectClass} style={selectArrow} value={task.team} onChange={set('team')}>
                {teams.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </AddableSelect>
          </div>

          <AddableSelect label="Assignee" onAdd={addPerson} onAdded={(name) => onChange({ owner: name })}>
            <div className="flex items-center gap-2.5">
              <Avatar name={task.owner} size={26} />
              <select className={cn(selectClass, 'flex-1')} style={selectArrow} value={task.owner} onChange={set('owner')}>
                <option value="">Unassigned</option>
                {people.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
          </AddableSelect>

          <label className={fieldClass}>
            <span className={fieldLabelClass}>Tags</span>
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 focus-within:border-primary dark:border-slate-700 dark:bg-slate-900">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-900/5 py-0.5 pl-2.5 pr-1 text-xs dark:border-slate-700 dark:bg-white/10"
                >
                  {tag}
                  <button
                    type="button"
                    className="flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-900/10 hover:text-slate-900 dark:hover:bg-white/20 dark:hover:text-slate-100"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove ${tag}`}
                  >
                    <X className="h-2.5 w-2.5" aria-hidden />
                  </button>
                </span>
              ))}
              <input
                className="min-w-[120px] flex-1 bg-transparent px-0.5 py-0.5 text-[13px] text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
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

          <div className="grid grid-cols-2 gap-3.5 max-[380px]:grid-cols-1">
            <label className={fieldClass}>
              <span className={fieldLabelClass}>Start date</span>
              <input className={inputClass} type="date" value={task.startDate} onChange={set('startDate')} />
            </label>
            <label className={fieldClass}>
              <span className={fieldLabelClass}>Due date</span>
              <input className={inputClass} type="date" value={task.dueDate} onChange={set('dueDate')} />
            </label>
          </div>

          <label className={fieldClass}>
            <span className={fieldLabelClass}>
              Progress
              <span className="tabular-nums text-primary">{taskProgress(task)}%</span>
            </span>
            <input
              className="h-1 w-full accent-primary"
              type="range"
              min="0"
              max="100"
              step="5"
              value={task.percentDone}
              onChange={setNum('percentDone')}
            />
          </label>

          <label className={fieldClass}>
            <span className={fieldLabelClass}>Dependencies</span>
            <input
              className={inputClass}
              value={task.dependencies}
              placeholder="e.g. RM-1, INF-2"
              onChange={set('dependencies')}
            />
          </label>

          <label className={fieldClass}>
            <span className={fieldLabelClass}>Linked PRD</span>
            <input
              className={inputClass}
              type="url"
              value={task.linkedPRD}
              placeholder="https://"
              onChange={set('linkedPRD')}
            />
          </label>

          {task.linkedPRD && (
            <a
              className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-primary hover:underline"
              href={task.linkedPRD}
              target="_blank"
              rel="noreferrer"
            >
              Open linked PRD
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
            onClick={() => onDelete(task.id)}
          >
            Delete task
          </Button>
          <Button size="sm" className="rounded-full" onClick={onClose}>Done</Button>
        </footer>
      </aside>
    </>
  )
}
