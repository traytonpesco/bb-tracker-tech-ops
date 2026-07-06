import { useEffect, useRef, useState } from 'react'
import { Bookmark, Tag, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from './Avatar'

const chipClass = (active) =>
  cn(
    'rounded-full border px-3 py-1 text-xs transition-colors',
    active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-slate-300 bg-white/70 text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:text-slate-100'
  )

const labelClass =
  'mr-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500'

// Filter bar: narrow the workspace by tag and by assignee, and save the current
// tag selection as a reusable named filter.
export default function FilterBar({
  availableTags,
  activeTags,
  availablePeople = [],
  activePeople = [],
  savedFilters,
  onToggleTag,
  onTogglePerson,
  onClear,
  onApplySaved,
  onSaveFilter,
  onRemoveSaved
}) {
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef(null)
  const skipBlur = useRef(false)

  useEffect(() => {
    if (saving && inputRef.current) inputRef.current.focus()
  }, [saving])

  if (!availableTags.length && !availablePeople.length && !savedFilters.length) return null

  const hasActive = activeTags.length > 0 || activePeople.length > 0

  const beginSave = () => {
    setDraft('')
    setSaving(true)
  }

  const commitSave = () => {
    if (skipBlur.current) {
      skipBlur.current = false
      return
    }
    const name = draft.trim()
    if (name) onSaveFilter(name)
    setSaving(false)
    setDraft('')
  }

  const cancelSave = () => {
    skipBlur.current = true
    setSaving(false)
    setDraft('')
  }

  const isSavedActive = (f) =>
    f.tags.length === activeTags.length && f.tags.every((t) => activeTags.includes(t))

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pb-3 pt-1 md:px-8">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={labelClass}>
          <Tag className="h-3 w-3" aria-hidden />
          Tags
        </span>
        {availableTags.map((tag) => (
          <button key={tag} className={chipClass(activeTags.includes(tag))} onClick={() => onToggleTag(tag)}>
            {tag}
          </button>
        ))}
        {availableTags.length === 0 && (
          <span className="text-xs text-slate-400 dark:text-slate-500">No tags in this view</span>
        )}
      </div>

      {availablePeople.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={labelClass}>
            <User className="h-3 w-3" aria-hidden />
            Assignee
          </span>
          {availablePeople.map((name) => (
            <button
              key={name}
              className={cn(chipClass(activePeople.includes(name)), 'inline-flex items-center gap-1.5 py-0.5 pl-1')}
              onClick={() => onTogglePerson(name)}
            >
              <Avatar name={name} size={18} />
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {savedFilters.map((f) => (
          <span
            key={f.id}
            className={cn(
              'inline-flex items-center overflow-hidden rounded-full border bg-white/70 dark:bg-slate-900/70',
              isSavedActive(f)
                ? 'border-primary ring-1 ring-inset ring-primary'
                : 'border-slate-300 dark:border-slate-700'
            )}
          >
            <button
              className={cn(
                'inline-flex items-center gap-1.5 py-1 pl-2.5 pr-1 text-xs',
                isSavedActive(f)
                  ? 'font-semibold text-primary'
                  : 'text-slate-600 dark:text-slate-400'
              )}
              onClick={() => onApplySaved(f)}
              title={f.tags.join(', ')}
            >
              <Bookmark className="h-3 w-3" aria-hidden />
              {f.name}
            </button>
            <button
              className="inline-flex items-center py-1 pl-1 pr-2 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              onClick={() => onRemoveSaved(f.id)}
              aria-label={`Delete filter ${f.name}`}
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </span>
        ))}

        {hasActive && (
          <button
            className="px-1.5 py-1 text-xs text-slate-400 underline underline-offset-2 hover:text-slate-900 dark:hover:text-slate-100"
            onClick={onClear}
          >
            Clear
          </button>
        )}

        {activeTags.length > 0 && (
          saving ? (
            <input
              ref={inputRef}
              className="w-[130px] rounded-full border border-primary bg-white px-3 py-1 text-xs text-slate-900 outline-none dark:bg-slate-900 dark:text-slate-100"
              value={draft}
              placeholder="Filter name"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitSave}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitSave()
                else if (e.key === 'Escape') cancelSave()
              }}
            />
          ) : (
            <button
              className="rounded-full border border-slate-300 bg-slate-900/5 px-3 py-1 text-xs font-medium text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:bg-white/10 dark:text-slate-300 dark:hover:border-slate-500"
              onClick={beginSave}
            >
              Save filter
            </button>
          )
        )}
      </div>
    </div>
  )
}
