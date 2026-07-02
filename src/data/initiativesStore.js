import { useCallback, useMemo } from 'react'
import { INITIATIVES } from './constants'
import { useSharedState } from './remote'

const NAMES_KEY = 'bbct.initiativeNames.v1'
const CUSTOM_KEY = 'bbct.customInitiatives.v1'
const PRIORITY_KEY = 'bbct.priorityInitiative.v1'

// Colors assigned to newly added initiatives, cycled in order.
const NEW_COLORS = ['#0d9488', '#c026d3', '#ca8a04', '#dc2626', '#4f46e5', '#65a30d', '#0284c7', '#9333ea']

// Initiatives combine the fixed built-in set with any user-added ones.
// Names are editable for both; custom initiatives also carry their own color.
// All three pieces sync to the shared database when configured.
export function useInitiatives() {
  const [overrides, setOverrides] = useSharedState(NAMES_KEY, {})
  const [custom, setCustom] = useSharedState(CUSTOM_KEY, [])
  const [priorityId, setPriorityId] = useSharedState(PRIORITY_KEY, null)

  // Only one initiative can be top priority; selecting the current one clears it.
  const togglePriority = useCallback((id) => {
    setPriorityId((prev) => (prev === id ? null : id))
  }, [setPriorityId])

  const initiatives = useMemo(
    () => [...INITIATIVES, ...custom].map((i) => ({ ...i, name: overrides[i.id]?.trim() || i.name })),
    [overrides, custom]
  )

  const nameOf = useCallback(
    (id) => initiatives.find((i) => i.id === id)?.name ?? id,
    [initiatives]
  )

  const renameInitiative = useCallback((id, name) => {
    const isBuiltIn = INITIATIVES.some((i) => i.id === id)
    if (isBuiltIn) {
      setOverrides((prev) => {
        const next = { ...prev }
        const trimmed = name.trim()
        const original = INITIATIVES.find((i) => i.id === id)?.name
        if (!trimmed || trimmed === original) delete next[id]
        else next[id] = trimmed
        return next
      })
    } else {
      setCustom((prev) => prev.map((i) => (i.id === id ? { ...i, name: name.trim() || i.name } : i)))
      setOverrides((prev) => {
        if (!prev[id]) return prev
        const next = { ...prev }
        delete next[id]
        return next
      })
    }
  }, [setOverrides, setCustom])

  const addInitiative = useCallback((name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `custom-${Date.now().toString(36)}`
    const color = NEW_COLORS[custom.length % NEW_COLORS.length]
    setCustom((prev) => [...prev, { id, name: trimmed, color }])
    return id
  }, [custom.length, setCustom])

  // Guard against a stale priority id (e.g. a removed custom initiative).
  const validPriorityId = initiatives.some((i) => i.id === priorityId) ? priorityId : null

  return { initiatives, nameOf, renameInitiative, addInitiative, priorityId: validPriorityId, togglePriority }
}
