import { useCallback } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.trash.v1'

const genId = () => `trash-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// A soft-delete recycle bin. Every destructive action drops a snapshot here so
// it can be fully restored later. Each entry carries enough payload to rebuild
// the thing that was removed (an initiative also snapshots its tasks, PRDs and
// kanbans). Synced to the shared database like everything else.
export function useTrash() {
  const [items, setItems] = useSharedState(STORAGE_KEY, [])

  // Newest first.
  const addToTrash = useCallback((entry) => {
    const record = { id: genId(), deletedAt: new Date().toISOString(), ...entry }
    setItems((prev) => [record, ...prev])
    return record.id
  }, [setItems])

  const removeFromTrash = useCallback((trashId) => {
    setItems((prev) => prev.filter((e) => e.id !== trashId))
  }, [setItems])

  const clearTrash = useCallback(() => setItems([]), [setItems])

  return { items, addToTrash, removeFromTrash, clearTrash }
}
