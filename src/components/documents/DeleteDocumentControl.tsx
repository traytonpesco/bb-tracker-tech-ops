import { useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useArchiveDocument } from '@/data/mutations'
import { errorMessage } from './docFile'

export interface DeleteDocumentControlProps {
  documentId: string
  title: string
  /** Called after a successful archive — e.g. close the viewer. */
  onDeleted?: () => void
  /** `button` for the doc viewer header; `icon` for compact rows. */
  variant?: 'button' | 'icon'
  className?: string
}

/**
 * The only delete affordance for documents (plan Update 4): archives the row
 * and sweeps every task link. Tasks may only detach; they never reach here.
 */
export function DeleteDocumentControl({
  documentId,
  title,
  onDeleted,
  variant = 'button',
  className
}: DeleteDocumentControlProps) {
  const archiveDocument = useArchiveDocument()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pending = archiveDocument.isPending

  const runDelete = () => {
    setError(null)
    archiveDocument.mutate(
      { id: documentId, archived: true },
      {
        onSuccess: () => {
          setConfirming(false)
          onDeleted?.()
        },
        onError: (err) => {
          setError(errorMessage(err, 'Could not delete that document.'))
          if (variant !== 'icon') setConfirming(false)
        }
      }
    )
  }

  const confirmationBar = (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300',
        variant === 'button' && cn('w-full max-w-md text-[13px]', className)
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="min-w-0 flex-1" title={title}>
        {variant === 'icon' ? (
          <>Delete “{title}”?</>
        ) : (
          <>Delete this document? It will be unlinked from every task.</>
        )}
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 shrink-0 px-2"
        disabled={pending}
        onClick={() => {
          setConfirming(false)
          setError(null)
        }}
      >
        Cancel
      </Button>
      <Button
        variant="destructive"
        size="sm"
        className="h-7 shrink-0 px-2"
        disabled={pending}
        onClick={runDelete}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : 'Delete'}
      </Button>
    </div>
  )

  if (variant === 'icon') {
    return (
      <div className={cn(className)} onClick={(e) => e.stopPropagation()}>
        <Popover
          open={confirming}
          onOpenChange={(open) => {
            setConfirming(open)
            if (!open) setError(null)
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Delete ${title}`}
              title="Delete document"
              disabled={pending}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 opacity-0 transition-all hover:bg-red-50 hover:text-red-600 group-hover/doc:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100 dark:hover:bg-red-950 dark:hover:text-red-400"
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="bottom"
            className="w-auto min-w-[12rem] p-0 shadow-md"
            onClick={(e) => e.stopPropagation()}
          >
            {confirmationBar}
            {error && (
              <p className="border-t border-red-200 px-2 py-1.5 text-[11px] text-red-700 dark:border-red-900 dark:text-red-300">
                {error}
              </p>
            )}
          </PopoverContent>
        </Popover>
      </div>
    )
  }

  if (confirming) {
    return confirmationBar
  }

  return (
    <div className={cn('flex flex-col items-end gap-1.5', className)}>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
        onClick={() => {
          setError(null)
          setConfirming(true)
        }}
      >
        <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
        Delete
      </Button>
      {error && <p className="max-w-xs text-right text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}

export default DeleteDocumentControl
