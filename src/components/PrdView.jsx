import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

marked.setOptions({ gfm: true, breaks: true })

// PRD editor for an initiative. Author in Markdown or raw HTML (toggle the
// format), drop/upload a file, or flip to a rendered preview. The parent saves
// every change.
export default function PrdView({ doc, onChange, onDelete }) {
  const { title, markdown, html, format } = doc
  const activeSource = format === 'html' ? html : markdown
  const hasContent = Boolean(activeSource && activeSource.trim())

  const [mode, setMode] = useState(hasContent ? 'preview' : 'edit')
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    setMode(hasContent ? 'preview' : 'edit')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rendered = useMemo(() => {
    if (format === 'html') return DOMPurify.sanitize(html || '')
    return DOMPurify.sanitize(marked.parse(markdown || ''))
  }, [format, markdown, html])

  const readFile = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const isHtml = /\.html?$/i.test(file.name) || format === 'html'
      onChange(isHtml ? { html: text, format: 'html' } : { markdown: text, format: 'markdown' })
      setMode('preview')
    }
    reader.readAsText(file)
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) readFile(file)
  }

  const setSource = (value) => {
    onChange(format === 'html' ? { html: value } : { markdown: value })
  }

  return (
    <div className="prd-view">
      <div className="prd-title-row">
        <input
          className="prd-title-input"
          value={title}
          placeholder="Untitled PRD"
          onChange={(e) => onChange({ title: e.target.value })}
        />
        {onDelete && (
          <button className="prd-delete" onClick={onDelete} title="Delete this PRD">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M3 4.5h10M6.5 4.5V3h3v1.5M5 4.5l.5 8h5l.5-8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Delete
          </button>
        )}
      </div>
      <div className="prd-toolbar">
        <div className="prd-toolbar-left">
          <div className="prd-modes">
            <button className={`prd-mode ${mode === 'edit' ? 'active' : ''}`} onClick={() => setMode('edit')}>Edit</button>
            <button className={`prd-mode ${mode === 'preview' ? 'active' : ''}`} onClick={() => setMode('preview')}>Preview</button>
          </div>
          <div className="prd-formats">
            <button
              className={`prd-format ${format === 'markdown' ? 'active' : ''}`}
              onClick={() => onChange({ format: 'markdown' })}
            >
              Markdown
            </button>
            <button
              className={`prd-format ${format === 'html' ? 'active' : ''}`}
              onClick={() => onChange({ format: 'html' })}
            >
              HTML
            </button>
          </div>
        </div>
        <label className="prd-upload">
          <input
            type="file"
            accept=".md,.markdown,.txt,.html,.htm,text/markdown,text/html,text/plain"
            onChange={(e) => readFile(e.target.files?.[0])}
            hidden
          />
          <span className="btn-secondary">Upload {format === 'html' ? '.html' : '.md'}</span>
        </label>
      </div>

      {mode === 'edit' ? (
        <div
          className={`prd-editor ${dragOver ? 'prd-drag' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <textarea
            className="prd-textarea"
            value={activeSource}
            placeholder={
              format === 'html'
                ? '<h1>Product Requirements</h1>\n\nDrop an .html file here, paste, or start typing.'
                : '# Product Requirements\n\nDrop a .md file here, paste, or start typing.'
            }
            onChange={(e) => setSource(e.target.value)}
          />
          {dragOver && <div className="prd-drop-hint">Drop {format === 'html' ? 'HTML' : 'markdown'} file to load</div>}
        </div>
      ) : (
        hasContent ? (
          <article className="prd-preview" dangerouslySetInnerHTML={{ __html: rendered }} />
        ) : (
          <div className="prd-empty">
            <p>No PRD yet.</p>
            <p className="prd-empty-sub">Switch to Edit, or drop a file, to add one.</p>
          </div>
        )
      )}
    </div>
  )
}
