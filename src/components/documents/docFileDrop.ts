// The "drag a file in from Finder" half of documents drag-and-drop: what counts
// as a document file, and how one becomes dialog state.
//
// A drop never writes. It loads the file and hands it to `NewDocumentDialog`,
// so creation stays on the single `useSaveDocument` path with its refusal
// handling, and nobody ends up with a row they did not confirm.

import { DOC_DRAG_MIME } from './docDrag'

/** The create dialog's `<input accept>` — the picker and a drop must take the same set. */
export const DOC_FILE_ACCEPT = '.md,.markdown,.html,.htm,text/html,text/markdown,text/plain'

const SUPPORTED_EXTENSIONS = ['.md', '.markdown', '.html', '.htm', '.txt']

// Finder gives `.md` an empty type on plenty of machines, so the extension is
// the primary test and the type is the fallback for extensionless text files.
const SUPPORTED_TYPES = ['text/markdown', 'text/x-markdown', 'text/html', 'text/plain']

// A body is a text column rendered into a textarea. Past this size the person
// wants a file store, which this app deliberately does not have.
const MAX_BYTES = 1024 * 1024

export const UNSUPPORTED_FILE_MESSAGE =
  'Only .md, .html or .txt files can be added as documents.'

export const TOO_LARGE_FILE_MESSAGE =
  'That file is larger than 1 MB — paste in the part you need instead.'

export const UNREADABLE_FILE_MESSAGE = 'Could not read that file.'

export interface DroppedDocFile {
  name: string
  title: string
  /** `null` when the extension does not say — a `.txt` leaves the chosen format alone. */
  format: 'md' | 'html' | null
  body: string
  /** Files past the first in the same drop, so a multi-file drop is not silently lossy. */
  ignored: number
}

export function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim() || 'Untitled'
}

export function formatFromFileName(name: string): 'md' | 'html' | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  return null
}

export function isSupportedDocFile(file: File): boolean {
  const lower = file.name.toLowerCase()
  if (SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true
  return SUPPORTED_TYPES.includes(file.type.toLowerCase())
}

/**
 * True only for an OS file drag. A sidebar document dragged onto a task carries
 * `DOC_DRAG_MIME` and belongs to `useDocDropTarget`; letting a file target claim
 * it would break attaching, so that drag falls through untouched.
 */
export function acceptsFileDrag(transfer: DataTransfer | null): boolean {
  if (!transfer) return false
  return transfer.types.includes('Files') && !transfer.types.includes(DOC_DRAG_MIME)
}

export async function readDocFile(file: File, ignored = 0): Promise<DroppedDocFile> {
  if (!isSupportedDocFile(file)) throw new Error(UNSUPPORTED_FILE_MESSAGE)
  if (file.size > MAX_BYTES) throw new Error(TOO_LARGE_FILE_MESSAGE)

  let body: string
  try {
    body = await file.text()
  } catch {
    throw new Error(UNREADABLE_FILE_MESSAGE)
  }

  return {
    name: file.name,
    title: titleFromFileName(file.name),
    format: formatFromFileName(file.name),
    body,
    ignored
  }
}

/** The honest half of "loaded the first one": says what the drop threw away. */
export function ignoredFilesNote(ignored: number): string {
  if (ignored < 1) return ''
  return ` · ${ignored} other file${ignored === 1 ? '' : 's'} ignored`
}
