import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Loader2, Paperclip } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useSaveDocument } from '@/data/mutations'
import { useInitiatives } from '@/data/queries'
import { errorMessage } from './docFile'
import {
  DOC_FILE_ACCEPT,
  ignoredFilesNote,
  readDocFile,
  UNREADABLE_FILE_MESSAGE,
  type DroppedDocFile
} from './docFileDrop'
import { useFileDropTarget } from './useFileDropTarget'

export interface NewDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pre-selects the initiative folder this document belongs in. */
  defaultInitiativeId?: string
  prefillTitle?: string
  /**
   * A file dropped on the surface that opened this dialog. Must be held in the
   * caller's state — a fresh object each render would reset the form under the
   * person filling it in.
   */
  prefillFile?: DroppedDocFile | null
  submitLabel?: string
  onCreated?: (doc: { id: string }) => void
}

/**
 * Create a document in an initiative's folder. Used from the sidebar tree, the
 * `/docs` screen, and the task panel — one form, one mutation path.
 */
export function NewDocumentDialog({
  open,
  onOpenChange,
  defaultInitiativeId,
  prefillTitle = '',
  prefillFile = null,
  submitLabel = 'Create document',
  onCreated
}: NewDocumentDialogProps) {
  const saveDocument = useSaveDocument()
  const { data: initiatives = [] } = useInitiatives()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [format, setFormat] = useState<'md' | 'html'>('md')
  const [body, setBody] = useState('')
  const [initiativeId, setInitiativeId] = useState('')
  const [loadedFile, setLoadedFile] = useState<{ name: string; ignored: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTitle(prefillTitle || prefillFile?.title || '')
    setFormat(prefillFile?.format ?? 'md')
    setBody(prefillFile?.body ?? '')
    setInitiativeId(defaultInitiativeId ?? initiatives[0]?.id ?? '')
    setLoadedFile(prefillFile ? { name: prefillFile.name, ignored: prefillFile.ignored } : null)
    setError(null)
  }, [open, prefillTitle, prefillFile, defaultInitiativeId, initiatives])

  const applyFile = (file: DroppedDocFile) => {
    setError(null)
    setBody(file.body)
    setLoadedFile({ name: file.name, ignored: file.ignored })
    if (file.format) setFormat(file.format)
    if (!title.trim()) setTitle(file.title)
  }

  const { dropProps, dropClassName } = useFileDropTarget({
    onFile: applyFile,
    onError: setError
  })

  const onFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      readDocFile(file)
        .then(applyFile)
        .catch((err) => setError(errorMessage(err, UNREADABLE_FILE_MESSAGE)))
    }
    // Same file can be picked twice in a row.
    event.target.value = ''
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || !initiativeId || saveDocument.isPending) return

    setError(null)
    saveDocument.mutate(
      { initiative_id: initiativeId, title: trimmed, format, body },
      {
        onSuccess: (row) => {
          onCreated?.(row)
          onOpenChange(false)
        },
        onError: (err) => setError(errorMessage(err, 'Could not save that document.'))
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('max-w-md', dropClassName)} {...dropProps}>
        <DialogHeader>
          <DialogTitle>New document</DialogTitle>
          <DialogDescription>
            Saved in the initiative&apos;s Documents folder. Drop a .md, .html or .txt file
            anywhere on this dialog to load it, and link it to tasks from the task panel
            when you need to.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-doc-title">Title</Label>
            <Input
              id="new-doc-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled"
            />
          </div>

          <div className="flex gap-2">
            <div className="w-36 space-y-1.5">
              <Label>Format</Label>
              <Select value={format} onValueChange={(v) => setFormat(v as 'md' | 'html')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="md">Markdown</SelectItem>
                  <SelectItem value="html">HTML</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label>Initiative</Label>
              <Select value={initiativeId} onValueChange={setInitiativeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose an initiative" />
                </SelectTrigger>
                <SelectContent>
                  {initiatives.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="new-doc-body">Body</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                Add file
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept={DOC_FILE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={onFileInputChange}
              />
            </div>
            {loadedFile && (
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Loaded {loadedFile.name}
                {ignoredFilesNote(loadedFile.ignored)}
              </p>
            )}
            <textarea
              id="new-doc-body"
              value={body}
              onChange={(e) => {
                setBody(e.target.value)
                setLoadedFile(null)
              }}
              placeholder={
                format === 'html'
                  ? '<h1>Wireframe</h1>'
                  : '# Notes\n\nWrite the doc, or paste it in.'
              }
              className="h-36 w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-mono text-[13px] leading-relaxed outline-none ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>

          {error && (
            <p className="text-[13px] text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || !initiativeId || saveDocument.isPending}>
              {saveDocument.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                submitLabel
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
