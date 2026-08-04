/** Sidebar → task linking. Distinct from any future task-move drag (`text/plain`). */
export const DOC_DRAG_MIME = 'application/x-bbct-doc'

export interface DocDragPayload {
  docId: string
  initiativeId: string
}

export function setDocDragData(transfer: DataTransfer, payload: DocDragPayload) {
  transfer.setData(DOC_DRAG_MIME, JSON.stringify(payload))
  transfer.effectAllowed = 'copy'
}

export function readDocDragData(transfer: DataTransfer): DocDragPayload | null {
  const raw = transfer.getData(DOC_DRAG_MIME)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as DocDragPayload
    if (parsed?.docId && parsed?.initiativeId) return parsed
  } catch {
    // Plain id fallback — initiative check skipped.
    return { docId: raw, initiativeId: '' }
  }
  return null
}

export function acceptsDocDrag(transfer: DataTransfer): boolean {
  return transfer.types.includes(DOC_DRAG_MIME)
}
