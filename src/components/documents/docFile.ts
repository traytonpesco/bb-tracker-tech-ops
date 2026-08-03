// Shared plumbing between the viewer and the task panel: turning a `documents`
// row into a rendered body or a downloaded file.

import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { downloadDoc } from '@/utils/format'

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
 * `downloadDoc` predates the `documents` table and still reads the old
 * localStorage shape, where the source lived in `html` or `markdown` depending
 * on the format. A row keeps both in one `body` column, so fan it back out.
 */
export function downloadDocumentFile(doc: DocFile): void {
  downloadDoc({
    title: doc.title,
    format: doc.format === 'html' ? 'html' : 'markdown',
    html: doc.format === 'html' ? doc.body : '',
    markdown: doc.format === 'html' ? '' : doc.body
  })
}

export function formatLabel(format: 'md' | 'html'): string {
  return format === 'html' ? 'HTML' : 'Markdown'
}

/** Mutations reject an RLS-blocked write by throwing; show what came back. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}
