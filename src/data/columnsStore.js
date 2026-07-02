import { useCallback, useMemo } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.columns.v1'

// Board columns (formerly fixed statuses). Fully editable: add, rename, delete.
// The default set preserves the original status ids so existing tasks keep
// their place. The rightmost column is treated as "done" for progress math.
export const DEFAULT_COLUMNS = [
  { id: 'not-started', name: 'Backlog' },
  { id: 'in-progress', name: 'In Progress' },
  { id: 'done', name: 'Done' }
]

// Greyscale ramp: leftmost light, rightmost dark (further along = darker),
// so color stays reserved for initiative progress only.
const RAMP_START = [0xb8, 0xbf, 0xc9]
const RAMP_END = [0x11, 0x18, 0x27]

export function columnColor(index, total) {
  const t = total <= 1 ? 1 : index / (total - 1)
  const c = RAMP_START.map((s, i) => Math.round(s + (RAMP_END[i] - s) * t))
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`
}

// Module-level mirror of the current columns so plain helpers (format.js) can
// answer "is this task done?" without threading props through every component.
let META = new Map()
let DONE_ID = DEFAULT_COLUMNS[DEFAULT_COLUMNS.length - 1].id

function syncMeta(list) {
  META = new Map(
    list.map((c, i) => [c.id, { ...c, color: columnColor(i, list.length), index: i }])
  )
  DONE_ID = list[list.length - 1]?.id ?? DONE_ID
}
syncMeta(DEFAULT_COLUMNS)

export function columnMeta(id) {
  return META.get(id) || { id, name: id, color: '#94a3b8', index: 0 }
}

export function getDoneColumnId() {
  return DONE_ID
}

const sanitize = (value) => (Array.isArray(value) && value.length ? value : DEFAULT_COLUMNS)

export function useColumns() {
  const [stored, setStored] = useSharedState(STORAGE_KEY, DEFAULT_COLUMNS)
  const list = sanitize(stored)

  // Keep the module mirror current for helpers used elsewhere in this render.
  syncMeta(list)

  const columns = useMemo(
    () => list.map((c, i) => ({ ...c, color: columnColor(i, list.length) })),
    [list]
  )

  const addColumn = useCallback((name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `col-${Date.now().toString(36)}`
    setStored((prev) => [...sanitize(prev), { id, name: trimmed }])
    return id
  }, [setStored])

  const renameColumn = useCallback((id, name) => {
    const trimmed = name.trim()
    if (!trimmed) return
    setStored((prev) => sanitize(prev).map((c) => (c.id === id ? { ...c, name: trimmed } : c)))
  }, [setStored])

  const removeColumn = useCallback((id) => {
    setStored((prev) => {
      const next = sanitize(prev).filter((c) => c.id !== id)
      return next.length ? next : sanitize(prev)
    })
  }, [setStored])

  return { columns, addColumn, renameColumn, removeColumn }
}
