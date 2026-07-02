import { useEffect, useRef, useState } from 'react'

// Tag filter bar: toggle available tags to narrow the workspace, and save the
// current selection as a reusable named filter.
export default function FilterBar({
  availableTags,
  activeTags,
  savedFilters,
  onToggleTag,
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

  if (!availableTags.length && !savedFilters.length) return null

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
    <div className="filter-bar">
      <div className="filter-group">
        <span className="filter-label">
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M2 3h12l-4.5 5.5V13L6.5 11V8.5L2 3z" strokeLinejoin="round" />
          </svg>
          Tags
        </span>
        {availableTags.map((tag) => (
          <button
            key={tag}
            className={`filter-chip ${activeTags.includes(tag) ? 'filter-chip-active' : ''}`}
            onClick={() => onToggleTag(tag)}
          >
            {tag}
          </button>
        ))}
        {availableTags.length === 0 && <span className="filter-empty">No tags in this view</span>}
      </div>

      <div className="filter-group filter-group-right">
        {savedFilters.map((f) => (
          <span key={f.id} className={`saved-filter ${isSavedActive(f) ? 'saved-filter-active' : ''}`}>
            <button className="saved-filter-apply" onClick={() => onApplySaved(f)} title={f.tags.join(', ')}>
              <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M4 2h8v12l-4-3-4 3V2z" strokeLinejoin="round" />
              </svg>
              {f.name}
            </button>
            <button
              className="saved-filter-x"
              onClick={() => onRemoveSaved(f.id)}
              aria-label={`Delete filter ${f.name}`}
            >
              <svg viewBox="0 0 12 12" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M3 3l6 6M9 3l-6 6" strokeLinecap="round" />
              </svg>
            </button>
          </span>
        ))}

        {activeTags.length > 0 && (
          <button className="filter-clear" onClick={onClear}>Clear</button>
        )}

        {activeTags.length > 0 && (
          saving ? (
            <input
              ref={inputRef}
              className="filter-save-input"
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
            <button className="filter-save" onClick={beginSave}>Save filter</button>
          )
        )}
      </div>
    </div>
  )
}
