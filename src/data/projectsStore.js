import { useCallback, useMemo } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.projects.v1'

const GENERAL_SUFFIX = '::general'

// The id every initiative's General board has always used. Kept stable so
// existing task.project values (and unset ones resolved via the fallback
// below) keep pointing at the same board across the materialization.
export const defaultProjectId = (initiativeId) => `${initiativeId}${GENERAL_SUFFIX}`

const initiativeOfGeneralId = (id) =>
  typeof id === 'string' && id.endsWith(GENERAL_SUFFIX) ? id.slice(0, -GENERAL_SUFFIX.length) : null

// A task belongs to its stored project, or the initiative default if unset.
// The fallback survives the General materialization on purpose: legacy tasks
// with project unset still resolve to `${initiative}::general`.
export const resolveProjectId = (task) => task.project || defaultProjectId(task.initiative)

// Projects are the boards inside an initiative. General is a normal, stored,
// deletable board. Migration is on read: an initiative with no stored row for
// its General id gets one synthesized (legacy id preserved). A deleted General
// is kept as a `hidden: true` tombstone row — that is what distinguishes
// "deleted" from "not yet materialized", so it cannot resurrect.
export function useProjects() {
  const [stored, setStored] = useSharedState(STORAGE_KEY, [])

  // Boards for an initiative, General first. Synthesizes General when the
  // initiative has no row (visible or tombstone) for it.
  const projectsFor = useCallback((initiativeId) => {
    const generalId = defaultProjectId(initiativeId)
    const rows = stored.filter((p) => p.initiative === initiativeId)
    const generalRow = rows.find((p) => p.id === generalId)
    const others = rows.filter((p) => p.id !== generalId && !p.hidden)
    if (generalRow) {
      return generalRow.hidden ? others : [generalRow, ...others]
    }
    return [{ id: generalId, initiative: initiativeId, name: 'General' }, ...others]
  }, [stored])

  const projectName = useCallback((id, initiativeId) => {
    const row = stored.find((p) => p.id === id)
    if (row) return row.name
    if (id === defaultProjectId(initiativeId)) return 'General'
    return 'General'
  }, [stored])

  const addProject = useCallback((initiativeId, name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `prj-${Date.now().toString(36)}`
    setStored((prev) => [...prev, { id, initiative: initiativeId, name: trimmed }])
    return id
  }, [setStored])

  // Renaming a still-synthesized General materializes its row first.
  const renameProject = useCallback((id, name) => {
    const trimmed = name.trim()
    if (!trimmed) return
    setStored((prev) => {
      if (prev.some((p) => p.id === id)) {
        return prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p))
      }
      const initiativeId = initiativeOfGeneralId(id)
      if (initiativeId) return [...prev, { id, initiative: initiativeId, name: trimmed }]
      return prev
    })
  }, [setStored])

  // Custom boards are removed outright; General becomes a tombstone so the
  // on-read migration does not re-synthesize it.
  const removeProject = useCallback((id) => {
    setStored((prev) => {
      const initiativeId = initiativeOfGeneralId(id)
      if (!initiativeId) return prev.filter((p) => p.id !== id)
      if (prev.some((p) => p.id === id)) {
        return prev.map((p) => (p.id === id ? { ...p, hidden: true } : p))
      }
      return [...prev, { id, initiative: initiativeId, name: 'General', hidden: true }]
    })
  }, [setStored])

  // Re-add a board (from the Archive) using its original id and initiative.
  // A tombstoned General is unhidden instead of duplicated.
  const restoreProject = useCallback((project) => {
    setStored((prev) => {
      const existing = prev.find((p) => p.id === project.id)
      if (existing) {
        if (!existing.hidden) return prev
        return prev.map((p) =>
          p.id === project.id ? { ...p, hidden: false, name: project.name ?? p.name } : p
        )
      }
      return [...prev, { id: project.id, initiative: project.initiative, name: project.name }]
    })
  }, [setStored])

  return useMemo(
    () => ({ projectsFor, projectName, addProject, renameProject, removeProject, restoreProject }),
    [projectsFor, projectName, addProject, renameProject, removeProject, restoreProject]
  )
}
