import { useCallback } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.savedFilters.v1'

// Saved tag filters: each is { id, name, tags: [] }. Synced to the shared DB.
export function useSavedFilters() {
  const [filters, setFilters] = useSharedState(STORAGE_KEY, [])

  const addFilter = useCallback((name, tags) => {
    const trimmed = name.trim()
    if (!trimmed || !tags.length) return
    const id = `flt-${Date.now().toString(36)}`
    setFilters((prev) => [...prev, { id, name: trimmed, tags: [...tags] }])
  }, [setFilters])

  const removeFilter = useCallback((id) => {
    setFilters((prev) => prev.filter((f) => f.id !== id))
  }, [setFilters])

  return { filters, addFilter, removeFilter }
}
