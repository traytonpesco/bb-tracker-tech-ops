import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Loader2, Paperclip } from 'lucide-react'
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

export interface NewDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pre-selects the initiative folder this document belongs in. */
  defaultInitiativeId?: string
  prefillTitle?: string
  submitLabel?: string
  onCreated?: (doc: { id: string }) => void
}

function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim() || 'Untitled'
}

function formatFromFileName(name: string): 'md' | 'html' | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  return null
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
  const [loadedFile, setLoadedFile] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTitle(prefillTitle)
    setFormat('md')
    setBody('')
    setInitiativeId(defaultInitiativeId ?? initiatives[0]?.id ?? '')
    setLoadedFile(null)
    setError(null)
  }, [open, prefillTitle, defaultInitiativeId, initiatives])

  const loadFile = async (file: File) => {
    setError(null)
    try {
      const text = await file.text()
      setBody(text)
      setLoadedFile(file.name)
      const inferred = formatFromFileName(file.name)
      if (inferred) setFormat(inferred)
      if (!title.trim()) setTitle(titleFromFileName(file.name))
    } catch {
      setError('Could not read that file.')
    }
  }

  const onFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void loadFile(file)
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New document</DialogTitle>
          <DialogDescription>
            Saved in the initiative&apos;s Documents folder. Link it to tasks from the task
            panel when you need to.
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
                accept=".md,.markdown,.html,.htm,text/html,text/markdown,text/plain"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={onFileInputChange}
              />
            </div>
            {loadedFile && (
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Loaded {loadedFile}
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
