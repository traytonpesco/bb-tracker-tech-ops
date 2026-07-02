import { useCallback, useMemo } from 'react'
import { INITIATIVES } from './constants'
import { useSharedState } from './remote'

const NAMES_KEY = 'bbct.initiativeNames.v1'
const CUSTOM_KEY = 'bbct.customInitiatives.v1'
const PRIORITY_KEY = 'bbct.priorityInitiative.v1'
const REMOVED_KEY = 'bbct.removedInitiatives.v1'

// Colors assigned to newly added initiatives, cycled in order.
const NEW_COLORS = ['#0d9488', '#c026d3', '#ca8a04', '#dc2626', '#4f46e5', '#65a30d', '#0284c7', '#9333ea']

// Initiatives combine the fixed built-in set with any user-added ones.
// Names are editable for both; custom initiatives also carry their own color.
// All three pieces sync to the shared database when configured.
export function useInitiatives() {
  const [overrides, setOverrides] = useSharedState(NAMES_KEY, {})
  const [custom, setCustom] = useSharedState(CUSTOM_KEY, [])
  // "No priority" is stored as an empty string, never null: the shared database
  // column is NOT NULL, so writing null is rejected and the old value sticks.
  const [priorityId, setPriorityId] = useSharedState(PRIORITY_KEY, '')
  const [removed, setRemoved] = useSharedState(REMOVED_KEY, [])

  // Only one initiative can be top priority; selecting the current one clears it.
  const togglePriority = useCallback((id) => {
    setPriorityId((prev) => (prev === id ? '' : id))
  }, [setPriorityId])

  const initiatives = useMemo(
    () => [...INITIATIVES, ...custom]
      .filter((i) => !removed.includes(i.id))
      .map((i) => ({ ...i, name: overrides[i.id]?.trim() || i.name })),
    [overrides, custom, removed]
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

  // Removing a built-in initiative hides it via the removed set; custom ones
  // are dropped from the custom list. Any leftover name override is cleared.
  const removeInitiative = useCallback((id) => {
    const isBuiltIn = INITIATIVES.some((i) => i.id === id)
    if (isBuiltIn) {
      setRemoved((prev) => (prev.includes(id) ? prev : [...prev, id]))
    } else {
      setCustom((prev) => prev.filter((i) => i.id !== id))
    }
    setOverrides((prev) => {
      if (!prev[id]) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
    setPriorityId((prev) => (prev === id ? '' : prev))
  }, [setRemoved, setCustom, setOverrides, setPriorityId])

  // Bring a previously removed initiative back (from the Trash). Built-in ones
  // are un-hidden and their custom name restored; custom ones are re-added with
  // their original id so their tasks, PRDs and kanbans reconnect.
  const restoreInitiative = useCallback((entry) => {
    const { id, name, color, isBuiltIn, wasPriority } = entry
    if (isBuiltIn) {
      setRemoved((prev) => prev.filter((x) => x !== id))
      const original = INITIATIVES.find((i) => i.id === id)?.name
      if (name && name !== original) setOverrides((prev) => ({ ...prev, [id]: name }))
    } else {
      setCustom((prev) => (prev.some((i) => i.id === id) ? prev : [...prev, { id, name, color }]))
    }
    if (wasPriority) setPriorityId(id)
  }, [setRemoved, setOverrides, setCustom, setPriorityId])

  // Guard against a stale priority id (e.g. a removed custom initiative).
  const validPriorityId = initiatives.some((i) => i.id === priorityId) ? priorityId : null

  return { initiatives, nameOf, renameInitiative, addInitiative, removeInitiative, restoreInitiative, priorityId: validPriorityId, togglePriority }
}
