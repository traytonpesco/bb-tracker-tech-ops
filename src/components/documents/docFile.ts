// Shared plumbing between the viewer and the task panel: turning a `documents`
// row into a rendered body or a downloaded file.

import { marked } from 'marked'
import DOMPurify from 'dompurify'

marked.setOptions({ gfm: true, breaks: true })

export interface DocFile {
  title: string
  format: 'md' | 'html'
  body: string
}

/**
 * Markdown is rendered inline, so unlike the HTML path (which is isolated by
 * the iframe sandbox) it shares this document's origin and must be sanitized.
 */
export function renderMarkdown(body: string): string {
  return DOMPurify.sanitize(marked.parse(body || '') as string)
}

/**
 * Saves the document's source, named after its title. Lives here rather than in
 * `utils/format.js` (where it used to) because that file's version took the old
 * localStorage shape, with the source split across `html` and `markdown` keys —
 * a `documents` row keeps one `body`, so the adapter that fanned it back out was
 * pure translation between a dead shape and a live one.
 */
export function downloadDocumentFile(doc: DocFile): void {
  const isHtml = doc.format === 'html'
  // Windows and macOS both refuse these in filenames, and a document title is
  // free text, so a slash in it must not silently produce no download.
  const base = doc.title.trim().replace(/[\\/:*?"<>|]/g, '-') || 'document'
  const blob = new Blob([doc.body], { type: isHtml ? 'text/html' : 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = base + (isHtml ? '.html' : '.md')
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function formatLabel(format: 'md' | 'html'): string {
  return format === 'html' ? 'HTML' : 'Markdown'
}

/**
 * `Aug 3` / `Aug 3 2025` when the year differs. `formatDue` in data/freshness
 * anchors date-only strings (`${due}T00:00:00`) and would return '—' for a
 * timestamptz, so the `/docs` list's last-touched column gets its own.
 */
export function formatUpdatedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  })
}

/** Mutations reject an RLS-blocked write by throwing; show what came back. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}
