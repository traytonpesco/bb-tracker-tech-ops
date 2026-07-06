import { useCallback } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.tasks.v2'

// A stored task just needs a title and a status (any column id is valid, since
// columns are user-defined). Corrupt data falls back to an empty board.
function isValidTask(t) {
  return t && typeof t.title === 'string' && typeof t.status === 'string'
}

const validateTasks = (v) => Array.isArray(v) && v.every(isValidTask)

// Central task store. Mutations persist locally and sync to the shared
// database (when configured). Other users' edits arrive live.
export function useTasks() {
  const [tasks, setTasks] = useSharedState(STORAGE_KEY, [], { validate: validateTasks })

  const upsertTask = useCallback((task) => {
    setTasks((prev) => {
      const exists = prev.some((t) => t.id === task.id)
      if (exists) return prev.map((t) => (t.id === task.id ? task : t))
      return [task, ...prev]
    })
  }, [setTasks])

  const updateTask = useCallback((id, patch) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }, [setTasks])

  const deleteTask = useCallback((id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id))
  }, [setTasks])

  const resetTasks = useCallback(() => setTasks([]), [setTasks])

  return { tasks, upsertTask, updateTask, deleteTask, resetTasks }
}

export function createBlankTask(initiativeId, projectId) {
  return {
    id: `T-${Date.now().toString(36).toUpperCase()}`,
    initiative: initiativeId ?? 'long-term-listings',
    project: projectId ?? null,
    stage: 'bidding',
    view: 'admin-internal',
    title: '',
    description: '',
    owner: '',
    team: 'Engineering',
    status: 'not-started',
    priority: 'medium',
    startDate: '',
    dueDate: '',
    percentDone: 0,
    dependencies: '',
    linkedPRD: '',
    linkedDocId: '',
    notes: '',
    tags: []
  }
}
