import { useState } from 'react'
import { Loader2, Pencil, Trash2 } from 'lucide-react'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/lib/auth'
import { useTaskNotes, type TaskNote } from '@/data/queries'
import { useAddNote, useDeleteNote, useUpdateNote } from '@/data/mutations'
import { ErrorBanner, errorMessage, fieldLabelClass } from './fields'

/** `2h ago`, `yesterday`, then a plain date once the exact day stops mattering. */
function noteAge(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60_000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  const d = new Date(then)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  })
}

/**
 * The attributed thread (plan §8 Journey 4), and the reason this panel exists.
 * Append-only in the UI: no threading, no reactions, no mentions. Edit and
 * delete are offered only on your own notes; the database policy is the real
 * gate, so if someone reaches past the UI the refusal comes back as a thrown
 * PermissionError and is shown in the banner rather than as a fake success.
 */
export function TaskNotes({ taskId }: { taskId: string }) {
  const { user } = useAuth()
  const { data: notes = [], isLoading } = useTaskNotes(taskId)
  const addNote = useAddNote()

  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const post = () => {
    const body = draft.trim()
    if (!body || addNote.isPending) return
    setError(null)
    addNote.mutate(
      { taskId, body },
      {
        // The draft clears only on a landed write.
        onSuccess: () => setDraft(''),
        onError: (err) => setError(errorMessage(err))
      }
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Notes">
      <header className="flex items-baseline justify-between gap-2">
        <h3 className={fieldLabelClass}>Notes</h3>
        {notes.length > 0 && (
          <span className="text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
            {notes.length}
          </span>
        )}
      </header>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {isLoading ? (
        <p className="text-[12.5px] text-slate-400 dark:text-slate-500">Loading…</p>
      ) : notes.length === 0 ? (
        <p className="text-[12.5px] text-slate-400 dark:text-slate-500">
          No notes yet. Who said what starts here.
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {notes.map((note) => (
            <NoteItem key={note.id} note={note} mine={note.author_id === user?.id} onError={setError} />
          ))}
        </ol>
      )}

      <div className="flex flex-col gap-2">
        <Textarea
          value={draft}
          placeholder="Write a note…"
          aria-label="Write a note"
          className="min-h-[68px] resize-y rounded-lg border-slate-300 text-[13.5px] leading-relaxed dark:border-slate-700 dark:bg-slate-900"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              post()
            }
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-slate-400 dark:text-slate-500">⌘Enter to post</span>
          <Button
            size="sm"
            className="h-8 gap-1.5 rounded-full px-3.5"
            disabled={!draft.trim() || addNote.isPending}
            onClick={post}
          >
            {addNote.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            Post
          </Button>
        </div>
      </div>
    </section>
  )
}

function NoteItem({
  note,
  mine,
  onError
}: {
  note: TaskNote
  mine: boolean
  onError: (message: string | null) => void
}) {
  const updateNote = useUpdateNote()
  const deleteNote = useDeleteNote()

  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState(note.body)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const edited = note.updated_at > note.created_at
  const authorName = note.author?.name || note.author?.email || 'Unknown'

  const saveEdit = () => {
    const body = editDraft.trim()
    if (!body || updateNote.isPending) return
    onError(null)
    updateNote.mutate(
      { id: note.id, body },
      {
        onSuccess: () => setEditing(false),
        onError: (err) => onError(errorMessage(err))
      }
    )
  }

  const remove = () => {
    if (deleteNote.isPending) return
    onError(null)
    deleteNote.mutate(note.id, {
      onError: (err) => {
        setConfirmingDelete(false)
        onError(errorMessage(err))
      }
    })
  }

  return (
    <li className="group flex gap-2.5">
      <Avatar name={note.author?.name} size={24} title={authorName} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-[12.5px] font-semibold text-slate-800 dark:text-slate-200">
            {authorName}
          </span>
          <span
            className="shrink-0 text-[11.5px] text-slate-400 dark:text-slate-500"
            title={new Date(note.created_at).toLocaleString()}
          >
            {noteAge(note.created_at)}
            {edited && ' · edited'}
          </span>
          {mine && !editing && !confirmingDelete && (
            <span className="ml-auto flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <button
                type="button"
                aria-label="Edit note"
                title="Edit note"
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                onClick={() => {
                  setEditDraft(note.body)
                  setEditing(true)
                }}
              >
                <Pencil className="h-3 w-3" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Delete note"
                title="Delete note"
                className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 dark:hover:text-red-400"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 className="h-3 w-3" aria-hidden />
              </button>
            </span>
          )}
        </div>

        {editing ? (
          <div className="mt-1 flex flex-col gap-2">
            <Textarea
              autoFocus
              value={editDraft}
              aria-label="Edit note"
              className="min-h-[60px] resize-y rounded-lg border-slate-300 text-[13px] leading-relaxed dark:border-slate-700 dark:bg-slate-900"
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  saveEdit()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  e.stopPropagation()
                  setEditing(false)
                }
              }}
            />
            <div className="flex justify-end gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 rounded-full text-[12px]"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="h-7 gap-1 rounded-full text-[12px]"
                disabled={!editDraft.trim() || updateNote.isPending}
                onClick={saveEdit}
              >
                {updateNote.isPending && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}
                Save
              </Button>
            </div>
          </div>
        ) : confirmingDelete ? (
          <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[12px] text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            <span>Delete this note?</span>
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                className="rounded px-1.5 py-0.5 font-medium transition-colors hover:bg-red-100 dark:hover:bg-red-900/60"
                onClick={() => setConfirmingDelete(false)}
              >
                Keep
              </button>
              <button
                type="button"
                className="rounded px-1.5 py-0.5 font-semibold transition-colors hover:bg-red-100 disabled:opacity-60 dark:hover:bg-red-900/60"
                disabled={deleteNote.isPending}
                onClick={remove}
              >
                {deleteNote.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                ) : (
                  'Delete'
                )}
              </button>
            </span>
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
            {note.body}
          </p>
        )}
      </div>
    </li>
  )
}

export default TaskNotes
