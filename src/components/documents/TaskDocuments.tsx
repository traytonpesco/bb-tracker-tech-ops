import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlertCircle,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Search,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useDocuments, useInitiatives, useTask, type DocumentRecord } from '@/data/queries'
import { useAttachDocument, useDetachDocument } from '@/data/mutations'
import { NewDocumentDialog } from './NewDocumentDialog'
import { useDocumentPanel } from './DocumentPanelProvider'
import { downloadDocumentFile, errorMessage, formatLabel } from './docFile'
import type { DroppedDocFile } from './docFileDrop'
import { useFileDropTarget } from './useFileDropTarget'

export interface TaskDocumentsProps {
  taskId: string
}

/** Enough to scan without the picker swallowing the panel. */
const MAX_RESULTS = 6

/**
 * The documents panel of the task detail slide-over: what is attached, plus
 * the two ways to attach more (pick an existing one, or write a new one).
 *
 * The picker deliberately stays open after each attach and clears its query
 * instead of closing, because the pain being fixed is attaching several
 * documents to one task — that should be type/Enter/type/Enter, not four
 * round trips through the same menu.
 */
export function TaskDocuments({ taskId }: TaskDocumentsProps) {
  const { data: task = null, isLoading: taskLoading } = useTask(taskId)
  const { data: documents } = useDocuments()
  const { data: initiatives } = useInitiatives()
  const { openDocument } = useDocumentPanel()

  const attachDocument = useAttachDocument()
  const detachDocument = useDetachDocument()

  const attached = task?.documents ?? []

  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [createPrefill, setCreatePrefill] = useState('')
  const [droppedFile, setDroppedFile] = useState<DroppedDocFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string[]>([])

  const searchRef = useRef<HTMLInputElement>(null)

  const attachedIds = useMemo(() => new Set(attached.map((d) => d.id)), [attached])

  const options = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (documents ?? [])
      .filter((d) => !attachedIds.has(d.id))
      .filter((d) => (q ? d.title.toLowerCase().includes(q) : true))
      .sort((a, b) => {
        const own = Number(b.initiative_id === task?.initiative_id) -
          Number(a.initiative_id === task?.initiative_id)
        return own !== 0 ? own : a.title.localeCompare(b.title)
      })
  }, [documents, attachedIds, query, task?.initiative_id])

  const visible = options.slice(0, MAX_RESULTS)

  useEffect(() => {
    setHighlight(0)
  }, [query, options.length])

  const initiativeName = (id: string) => initiatives?.find((i) => i.id === id)?.name ?? ''

  const withBusy = async (id: string, run: () => Promise<unknown>, fallback: string) => {
    setError(null)
    setBusy((b) => [...b, id])
    try {
      await run()
      return true
    } catch (e) {
      setError(errorMessage(e, fallback))
      return false
    } finally {
      setBusy((b) => b.filter((x) => x !== id))
    }
  }

  const attach = async (documentId: string) => {
    const ok = await withBusy(
      documentId,
      () => attachDocument.mutateAsync({ taskId, documentId }),
      'Could not attach that document.'
    )
    if (ok) {
      setQuery('')
      searchRef.current?.focus()
    }
  }

  const detach = (documentId: string) =>
    withBusy(
      documentId,
      () => detachDocument.mutateAsync({ taskId, documentId }),
      'Could not detach that document.'
    )

  const onDocumentCreated = async ({ id }: { id: string }) => {
    setBusy((b) => [...b, 'new'])
    try {
      await attachDocument.mutateAsync({ taskId, documentId: id })
    } catch (e) {
      setError(errorMessage(e, 'Saved the document, but could not attach it. Find it in Attach.'))
    } finally {
      setBusy((b) => b.filter((x) => x !== 'new'))
    }
  }

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((h) => Math.min(h + 1, visible.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const pick = visible[highlight]
      if (pick) attach(pick.id)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setPickerOpen(false)
      setQuery('')
    }
  }

  const openPicker = () => {
    setCreateOpen(false)
    setPickerOpen(true)
    requestAnimationFrame(() => searchRef.current?.focus())
  }

  const startCreating = (prefillTitle = '', file: DroppedDocFile | null = null) => {
    setPickerOpen(false)
    setCreatePrefill(prefillTitle)
    setDroppedFile(file)
    setCreateOpen(true)
  }

  const { dropProps, dropClassName } = useFileDropTarget({
    onFile: (file) => {
      setError(null)
      startCreating('', file)
    },
    onError: setError,
    disabled: !task
  })

  const recordFor = (id: string): DocumentRecord | undefined =>
    documents?.find((d) => d.id === id)

  return (
    <section {...dropProps} className={cn('-mx-1 space-y-2.5 rounded-xl p-1', dropClassName)}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Paperclip className="h-3.5 w-3.5" aria-hidden />
          Documents
          {attached.length > 0 && (
            <span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              {attached.length}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={openPicker} disabled={!task}>
            <Search className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            Attach
          </Button>
          <Button variant="ghost" size="sm" onClick={() => startCreating()} disabled={!task}>
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
            New
          </Button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="shrink-0 opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}

      {attached.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {taskLoading
            ? 'Loading…'
            : 'No documents attached yet — attach one, or drop a .md, .html or .txt file here.'}
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {attached.map((doc) => {
            const record = recordFor(doc.id)
            const pending = busy.includes(doc.id)
            return (
              <li
                key={doc.id}
                className="flex items-center gap-2 bg-white px-2.5 py-2 transition-colors hover:bg-slate-50 dark:bg-slate-900/40 dark:hover:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => openDocument(doc.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  title={`Open ${doc.title}`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                    {doc.format === 'html' ? (
                      <FileCode2 className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <FileText className="h-3.5 w-3.5" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{doc.title}</span>
                    <span className="block truncate text-[11px] text-slate-400 dark:text-slate-500">
                      {formatLabel(doc.format)}
                      {record && initiativeName(record.initiative_id)
                        ? ` · ${initiativeName(record.initiative_id)}`
                        : ''}
                    </span>
                  </span>
                </button>
                {record && (
                  <button
                    type="button"
                    onClick={() => downloadDocumentFile(record)}
                    aria-label={`Download ${doc.title}`}
                    title="Download"
                    className="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => detach(doc.id)}
                  disabled={pending}
                  aria-label={`Detach ${doc.title}`}
                  title="Detach (the document itself is kept)"
                  className="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {pending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <X className="h-3.5 w-3.5" aria-hidden />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {pickerOpen && (
        <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Search documents…"
              aria-label="Search documents to attach"
              className="h-9 pl-8 pr-16 text-sm"
            />
            <button
              type="button"
              onClick={() => {
                setPickerOpen(false)
                setQuery('')
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              Done
            </button>
          </div>

          <ul className="mt-1.5 max-h-56 overflow-y-auto">
            {visible.map((doc, i) => {
              const pending = busy.includes(doc.id)
              return (
                <li key={doc.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setHighlight(i)}
                    onClick={() => attach(doc.id)}
                    disabled={pending}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors disabled:opacity-50',
                      i === highlight && 'bg-primary/5 dark:bg-primary/10'
                    )}
                  >
                    {doc.format === 'html' ? (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm">{doc.title}</span>
                    <span className="shrink-0 truncate text-[11px] text-slate-400 dark:text-slate-500">
                      {initiativeName(doc.initiative_id)}
                    </span>
                    {pending ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" aria-hidden />
                    ) : (
                      <Plus className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />
                    )}
                  </button>
                </li>
              )
            })}
            {options.length > MAX_RESULTS && (
              <li className="px-2 py-1 text-[11px] text-slate-400 dark:text-slate-500">
                {options.length - MAX_RESULTS} more — keep typing to narrow.
              </li>
            )}
            {options.length === 0 && (
              <li className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                {query.trim() ? (
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => startCreating(query.trim())}
                  >
                    Create “{query.trim()}” as a new document
                  </button>
                ) : (
                  'Every document is already attached.'
                )}
              </li>
            )}
          </ul>
        </div>
      )}

      <NewDocumentDialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next)
          if (!next) setDroppedFile(null)
        }}
        defaultInitiativeId={task?.initiative_id}
        prefillTitle={createPrefill}
        prefillFile={droppedFile}
        submitLabel="Create & attach"
        onCreated={onDocumentCreated}
      />
    </section>
  )
}

export default TaskDocuments
