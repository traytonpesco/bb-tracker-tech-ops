import { useCallback, useMemo } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.projects.v1'

// Every initiative has an implicit default kanban so existing tasks always
// have a home. Its id is derived from the initiative id.
export const defaultProjectId = (initiativeId) => `${initiativeId}::general`

// A task belongs to its stored project, or the initiative default if unset.
export const resolveProjectId = (task) => task.project || defaultProjectId(task.initiative)

// Projects are the kanbans inside an initiative. Each initiative starts with a
// built-in "General" kanban; users can add more, which sync to the shared DB.
export function useProjects() {
  const [custom, setCustom] = useSharedState(STORAGE_KEY, [])

  const projectsFor = useCallback((initiativeId) => {
    const base = { id: defaultProjectId(initiativeId), initiative: initiativeId, name: 'General', isDefault: true }
    const extras = custom.filter((p) => p.initiative === initiativeId)
    return [base, ...extras]
  }, [custom])

  const projectName = useCallback((id, initiativeId) => {
    if (id === defaultProjectId(initiativeId)) return 'General'
    return custom.find((p) => p.id === id)?.name ?? 'General'
  }, [custom])

  const addProject = useCallback((initiativeId, name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `prj-${Date.now().toString(36)}`
    setCustom((prev) => [...prev, { id, initiative: initiativeId, name: trimmed }])
    return id
  }, [setCustom])

  const renameProject = useCallback((id, name) => {
    const trimmed = name.trim()
    if (!trimmed) return
    setCustom((prev) => prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p)))
  }, [setCustom])

  const removeProject = useCallback((id) => {
    setCustom((prev) => prev.filter((p) => p.id !== id))
  }, [setCustom])

  // Re-add a kanban (from the Trash) using its original id and initiative.
  const restoreProject = useCallback((project) => {
    setCustom((prev) => (prev.some((p) => p.id === project.id) ? prev : [...prev, project]))
  }, [setCustom])

  return useMemo(
    () => ({ projectsFor, projectName, addProject, renameProject, removeProject, restoreProject }),
    [projectsFor, projectName, addProject, renameProject, removeProject, restoreProject]
  )
}
