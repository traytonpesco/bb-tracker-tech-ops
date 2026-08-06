import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Download, FileCode2, FileText, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDocuments, useInitiatives } from '@/data/queries'
import { HtmlDocFrame } from './HtmlDocFrame'
import { DeleteDocumentControl } from './DeleteDocumentControl'
import { downloadDocumentFile, formatLabel, renderMarkdown } from './docFile'

export interface DocumentViewerProps {
  /** Renders nothing when null — the caller owns which document is open. */
  documentId: string | null
  onClose: () => void
}

/**
 * One-click preview of a single document, from a Snapshot row or the task
 * panel. Reads from the same cached `useDocuments()` list every other surface
 * already has, so opening is a re-render rather than a round trip.
 *
 * Portalled to `document.body` because the callers are themselves slide-overs:
 * rendering in place would trap the viewer inside the parent's stacking
 * context and put it behind its backdrop.
 */
export function DocumentViewer({ documentId, onClose }: DocumentViewerProps) {
  const { data: documents, isLoading } = useDocuments()
  const { data: initiatives } = useInitiatives()
  const panelRef = useRef<HTMLElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)

  const doc = useMemo(
    () => (documentId ? documents?.find((d) => d.id === documentId) ?? null : null),
    [documents, documentId]
  )
  const initiative = initiatives?.find((i) => i.id === doc?.initiative_id) ?? null

  const isOpen = documentId !== null

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) return
    // Restore the previous value rather than clearing it: the task slide-over
    // that opened this may have locked scrolling itself.
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [isOpen])

  // Programmatic opens have no Radix trigger to refocus on close — same hand-fill as TaskDetail.
  useEffect(() => {
    if (documentId && !restoreRef.current) {
      restoreRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    if (!documentId && restoreRef.current) {
      restoreRef.current.focus()
      restoreRef.current = null
    }
  }, [documentId])

  useEffect(() => {
    if (isOpen) panelRef.current?.focus()
  }, [isOpen, documentId])

  const rendered = useMemo(
    () => (doc && doc.format !== 'html' ? renderMarkdown(doc.body) : ''),
    [doc]
  )

  if (!isOpen) return null

  const title = doc?.title || 'Document'

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div
        className="connect-fade-in absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] dark:bg-slate-950/60"
        onClick={onClose}
        aria-hidden
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="connect-slide-in-right relative flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl outline-none dark:border-slate-800 dark:bg-slate-950"
      >
        <header className="flex items-start gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            {doc?.format === 'html' ? (
              <FileCode2 className="h-4 w-4" aria-hidden />
            ) : (
              <FileText className="h-4 w-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold tracking-tight">{title}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              {initiative && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: initiative.color }}
                    aria-hidden
                  />
                  {initiative.name}
                </span>
              )}
              {doc && (
                <>
                  {initiative && <span aria-hidden>·</span>}
                  <span>{formatLabel(doc.format)}</span>
                </>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {doc && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadDocumentFile(doc)}
                title={`Download ${doc.format === 'html' ? '.html' : '.md'}`}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                Download
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close document">
              <X className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {doc ? (
            doc.format === 'html' ? (
              <HtmlDocFrame html={doc.body} title={title} className="h-[calc(100vh-14rem)]" />
            ) : (
              <article className="prd-preview" dangerouslySetInnerHTML={{ __html: rendered }} />
            )
          ) : (
            <p className="pt-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {isLoading ? 'Loading…' : 'This document is no longer available.'}
            </p>
          )}
        </div>

        {doc && (
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 px-6 py-3 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Deleting removes this document from every linked task.
            </p>
            <DeleteDocumentControl documentId={doc.id} title={doc.title} onDeleted={onClose} />
          </footer>
        )}
      </aside>
    </div>,
    document.body
  )
}

export default DocumentViewer
