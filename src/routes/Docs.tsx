// `/docs` — the flat, searchable list, for when you know a document's name and
// not its home (plan §8 Journey 5). The one-click paths — a chip on a row, the
// sidebar tree — are how documents usually open; this screen is the fallback,
// which is why the search field is the primary affordance and the list is flat
// rather than a folder browser.
//
// Rows open through `useDocumentPanel()`, the same viewer every other surface
// uses, so there is exactly one rendering path: HTML in the opaque-origin
// sandbox, markdown sanitized inline (plan §3). Delete archives the document
// and unlinks it from every task — the only safe delete path (Update 4).

import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AlertCircle, FileCode2, FileText, Plus, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NewDocumentDialog } from '@/components/documents/NewDocumentDialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useDocuments, useInitiatives, type DocumentRecord } from '@/data/queries'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { DeleteDocumentControl } from '@/components/documents/DeleteDocumentControl'
import { formatUpdatedAt } from '@/components/documents/docFile'
import type { DroppedDocFile } from '@/components/documents/docFileDrop'
import { useFileDropTarget } from '@/components/documents/useFileDropTarget'
import { PageState, cellClass, errorText, headClass } from './cells'

export default function Docs() {
  const { data, isLoading, error } = useDocuments()
  const { data: initiatives } = useInitiatives()
  const { openDocument } = useDocumentPanel()

  const [query, setQuery] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [droppedFile, setDroppedFile] = useState<DroppedDocFile | null>(null)
  const [dropError, setDropError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const startCreating = (file: DroppedDocFile | null = null) => {
    setDropError(null)
    setDroppedFile(file)
    setCreateOpen(true)
  }

  const { dropProps, dropClassName } = useFileDropTarget({
    onFile: startCreating,
    onError: setDropError
  })

  const initiativeById = useMemo(
    () => new Map((initiatives ?? []).map((i) => [i.id, i])),
    [initiatives]
  )

  // Title matches lead, body matches trail: this screen exists for "I know the
  // name", so a hit in the title always outranks one buried in the text. Both
  // partitions keep the query's title ordering.
  const filtered = useMemo(() => {
    const docs = data ?? []
    const q = query.trim().toLowerCase()
    if (!q) return docs
    const titleHits: DocumentRecord[] = []
    const bodyHits: DocumentRecord[] = []
    for (const doc of docs) {
      if (doc.title.toLowerCase().includes(q)) titleHits.push(doc)
      else if (doc.body.toLowerCase().includes(q)) bodyHits.push(doc)
    }
    return [...titleHits, ...bodyHits]
  }, [data, query])

  const total = data?.length ?? 0
  const hasDocs = total > 0
  const searching = query.trim().length > 0

  const clearSearch = () => {
    setQuery('')
    searchRef.current?.focus()
  }

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && filtered.length > 0) {
      e.preventDefault()
      openDocument(filtered[0].id)
    } else if (e.key === 'Escape' && searching) {
      // Clearing consumed the key; it must not also close a panel above us.
      e.preventDefault()
      e.stopPropagation()
      setQuery('')
    }
  }

  return (
    <div
      {...dropProps}
      className={cn('connect-rise min-h-full px-4 py-5 md:px-6', dropClassName)}
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-xl font-bold tracking-tight">Documents</h1>
          {hasDocs && (
            <span className="tabular-nums text-sm text-slate-400 dark:text-slate-500">
              {searching ? `${filtered.length} of ${total}` : total}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => startCreating()}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden />
            New document
          </Button>
          {hasDocs && (
            <div className="relative w-full max-w-xs">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <Input
              ref={searchRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Search documents…"
              aria-label="Search documents"
              className="h-9 pl-8 pr-8 text-sm"
            />
            {searching && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>
          )}
        </div>
      </header>

      {dropError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">{dropError}</span>
          <button
            type="button"
            onClick={() => setDropError(null)}
            aria-label="Dismiss error"
            className="shrink-0 opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}

      <NewDocumentDialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) setDroppedFile(null)
        }}
        prefillFile={droppedFile}
        onCreated={(doc) => openDocument(doc.id)}
      />

      {isLoading ? (
        <PageState>Loading…</PageState>
      ) : error ? (
        <PageState>{errorText(error)}</PageState>
      ) : !hasDocs ? (
        <PageState>
          No documents yet.{' '}
          <button
            type="button"
            onClick={() => startCreating()}
            className="text-primary hover:underline"
          >
            Create the first one
          </button>
          , add one from an initiative&apos;s Documents folder in the sidebar, or drop a
          .md, .html or .txt file onto this page.
        </PageState>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No documents match “{query.trim()}”.
          </p>
          <button
            type="button"
            onClick={clearSearch}
            className="mt-2 text-sm text-primary hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : (
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={headClass}>Document</TableHead>
              <TableHead className={cn(headClass, 'w-64')}>Initiative</TableHead>
              <TableHead className={cn(headClass, 'w-20')}>Format</TableHead>
              <TableHead className={cn(headClass, 'w-28 text-right')}>Updated</TableHead>
              <TableHead className={cn(headClass, 'w-16')} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((doc) => {
              const initiative = initiativeById.get(doc.initiative_id) ?? null
              return (
                <TableRow
                  key={doc.id}
                  className="group/doc cursor-pointer"
                  onClick={() => openDocument(doc.id)}
                >
                  <TableCell className={cellClass}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="shrink-0 text-slate-400 dark:text-slate-500"
                        aria-hidden
                      >
                        {doc.format === 'html' ? (
                          <FileCode2 className="h-4 w-4" />
                        ) : (
                          <FileText className="h-4 w-4" />
                        )}
                      </span>
                      <button
                        type="button"
                        className="min-w-0 truncate rounded-sm text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {doc.title}
                      </button>
                    </span>
                  </TableCell>
                  <TableCell className={cn(cellClass, 'text-slate-600 dark:text-slate-300')}>
                    {initiative ? (
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3.5 w-1 shrink-0 rounded-full"
                          style={{ background: initiative.color }}
                          aria-hidden
                        />
                        <span className="truncate">{initiative.name}</span>
                      </span>
                    ) : (
                      // Reachable when the document's initiative is archived:
                      // `useInitiatives` drops archived rows, documents do not
                      // cascade that way.
                      <span className="text-slate-300 dark:text-slate-600">—</span>
                    )}
                  </TableCell>
                  <TableCell className={cellClass}>
                    <span className="font-mono text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                      {doc.format}
                    </span>
                  </TableCell>
                  <TableCell
                    className={cn(
                      cellClass,
                      'whitespace-nowrap text-right tabular-nums text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {formatUpdatedAt(doc.updated_at)}
                  </TableCell>
                  <TableCell className={cn(cellClass, 'text-right')} onClick={(e) => e.stopPropagation()}>
                    <DeleteDocumentControl documentId={doc.id} title={doc.title} variant="icon" />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
