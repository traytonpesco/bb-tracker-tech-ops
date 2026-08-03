import { FileCode2, FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DocumentRef } from '@/data/queries'

// The Docs column of a Snapshot row (plan §2). A task can carry any number of
// documents — this is the whole point of replacing the old single `linkedDocId`
// — so the chips stack horizontally and overflow into a +N.
//
// Shared boundary: the Snapshot renders this, the documents module owns
// everything behind `onOpen`. Keep it presentational so neither side has to
// know about the other's state.

const MAX_INLINE = 3

interface DocChipsProps {
  documents: DocumentRef[]
  onOpen: (doc: DocumentRef) => void
  /** Overflow chip reveals the rest; the row itself decides what that means. */
  onOpenAll?: () => void
  className?: string
}

export default function DocChips({ documents, onOpen, onOpenAll, className }: DocChipsProps) {
  // An em dash rather than an empty slot: the column should stay quiet when
  // there is nothing attached instead of leaving a hole in the table.
  if (documents.length === 0) {
    return <span className={cn('text-slate-300 dark:text-slate-600', className)}>—</span>
  }

  const inline = documents.slice(0, MAX_INLINE)
  const overflow = documents.length - inline.length

  return (
    <div className={cn('flex items-center gap-1', className)}>
      {inline.map((doc) => (
        <button
          key={doc.id}
          type="button"
          title={doc.title}
          aria-label={`Open ${doc.title}`}
          onClick={(e) => {
            e.stopPropagation()
            onOpen(doc)
          }}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
        >
          {doc.format === 'html' ? (
            <FileCode2 className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <FileText className="h-3.5 w-3.5" aria-hidden />
          )}
        </button>
      ))}
      {overflow > 0 && (
        <button
          type="button"
          title={documents
            .slice(MAX_INLINE)
            .map((d) => d.title)
            .join('\n')}
          onClick={(e) => {
            e.stopPropagation()
            onOpenAll?.()
          }}
          className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1 text-[11px] font-medium text-slate-500 transition hover:border-primary/40 hover:text-primary dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
        >
          +{overflow}
        </button>
      )}
    </div>
  )
}
