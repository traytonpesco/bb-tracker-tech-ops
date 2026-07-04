import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { Download, Trash2, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { downloadDoc } from '../utils/format'

marked.setOptions({ gfm: true, breaks: true })

// Faithful HTML document preview. The document renders in a sandboxed iframe
// with `allow-scripts` but deliberately WITHOUT `allow-same-origin`: many docs
// are interactive apps whose content (forms, cards) is built by their own JS,
// so scripts must run — but the frame stays an opaque origin that cannot reach
// the tracker's DOM, cookies, or storage. NEVER add `allow-same-origin`
// alongside `allow-scripts` (that would let framed script escape the sandbox).
// Because the frame is cross-origin we can't measure its content, and these
// docs are typically fixed 100vh single screens anyway, so we give it a tall
// viewport and let it scroll internally rather than trying to auto-size (the
// old scrollHeight approach always read back the iframe's own height for such
// layouts, leaving them clipped). DOMPurify is intentionally not applied — the
// sandbox is the boundary and sanitizing would break the doc's own scripts/CSS.
export function HtmlDocFrame({ html, title = 'HTML document', className }) {
  return (
    <iframe
      srcDoc={html}
      sandbox="allow-scripts"
      title={title}
      className={cn(
        'w-full h-[80vh] rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800',
        className
      )}
    />
  )
}

const segmentedClass =
  'inline-flex gap-0.5 rounded-full border border-slate-200/80 bg-white/80 p-1 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80'
const segmentBtnClass = (active) =>
  cn(
    'rounded-full px-4 py-1 text-xs font-medium transition-colors',
    active
      ? 'bg-primary text-primary-foreground shadow-sm'
      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
  )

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

  // Markdown renders sanitized inline; HTML renders in the sandboxed iframe.
  const rendered = useMemo(() => {
    if (format === 'html') return ''
    return DOMPurify.sanitize(marked.parse(markdown || ''))
  }, [format, markdown])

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
    <div className="flex h-full flex-col gap-3.5">
      <div className="flex items-center gap-2.5">
        <input
          className="min-w-0 flex-1 border-b border-transparent bg-transparent py-0.5 text-xl font-bold tracking-tight outline-none placeholder:text-slate-300 hover:border-slate-200 focus:border-slate-400 dark:placeholder:text-slate-600 dark:hover:border-slate-700 dark:focus:border-slate-500"
          value={title}
          placeholder="Untitled PRD"
          onChange={(e) => onChange({ title: e.target.value })}
        />
        {onDelete && (
          <button
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-800 dark:hover:border-red-900 dark:hover:bg-red-950 dark:hover:text-red-400"
            onClick={onDelete}
            title="Delete this PRD"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Delete
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className={segmentedClass}>
            <button className={segmentBtnClass(mode === 'edit')} onClick={() => setMode('edit')}>Edit</button>
            <button className={segmentBtnClass(mode === 'preview')} onClick={() => setMode('preview')}>Preview</button>
          </div>
          <div className={segmentedClass}>
            <button
              className={segmentBtnClass(format === 'markdown')}
              onClick={() => onChange({ format: 'markdown' })}
            >
              Markdown
            </button>
            <button
              className={segmentBtnClass(format === 'html')}
              onClick={() => onChange({ format: 'html' })}
            >
              HTML
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasContent && (
            <button
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-500"
              onClick={() => downloadDoc(doc)}
              title="Download this document"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              Download
            </button>
          )}
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".md,.markdown,.txt,.html,.htm,text/markdown,text/html,text/plain"
              onChange={(e) => readFile(e.target.files?.[0])}
              hidden
            />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-500">
              <Upload className="h-3.5 w-3.5" aria-hidden />
              Upload {format === 'html' ? '.html' : '.md'}
            </span>
          </label>
        </div>
      </div>

      {mode === 'edit' ? (
        <div
          className="relative min-h-[420px] flex-1"
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <textarea
            className={cn(
              'h-full min-h-[420px] w-full resize-y rounded-2xl border bg-white px-5 py-4 font-mono text-[13px] leading-relaxed text-slate-900 outline-none transition-colors placeholder:text-slate-400 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500',
              dragOver
                ? 'border-dashed border-primary bg-primary/5 dark:bg-primary/10'
                : 'border-slate-300 focus:border-primary dark:border-slate-700'
            )}
            value={activeSource}
            placeholder={
              format === 'html'
                ? '<h1>Product Requirements</h1>\n\nDrop an .html file here, paste, or start typing.'
                : '# Product Requirements\n\nDrop a .md file here, paste, or start typing.'
            }
            onChange={(e) => setSource(e.target.value)}
          />
          {dragOver && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-white/60 text-sm font-semibold dark:bg-slate-950/60">
              Drop {format === 'html' ? 'HTML' : 'markdown'} file to load
            </div>
          )}
        </div>
      ) : (
        hasContent ? (
          format === 'html' ? (
            <HtmlDocFrame html={html} title={title.trim() || 'HTML document'} className="min-h-[420px]" />
          ) : (
            <article className="prd-preview" dangerouslySetInnerHTML={{ __html: rendered }} />
          )
        ) : (
          <div className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] border-dashed border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <p className="m-0 text-sm">No PRD yet.</p>
            <p className="m-0 text-xs text-slate-400 dark:text-slate-500">Switch to Edit, or drop a file, to add one.</p>
          </div>
        )
      )}
    </div>
  )
}
