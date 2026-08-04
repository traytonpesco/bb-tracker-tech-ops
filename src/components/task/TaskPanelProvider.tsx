import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { TaskDetail } from './TaskDetail'

interface TaskPanelValue {
  openTaskId: string | null
  openTask: (id: string) => void
  close: () => void
}

const TaskPanelContext = createContext<TaskPanelValue | undefined>(undefined)

/**
 * The task slide-over opens over any route, from the `/` and `/i/:id` tables and
 * from the sidebar tree, so which task is open is app state rather than screen
 * state. Mounted once in `App` — prop-drilling an `onOpenTask` through three
 * levels of table and a nav tree is what this replaces.
 *
 * A subtask opens this same panel. It has no route and no separate editor
 * (plan §2, §8), which is what keeps the third tier from becoming a third page.
 */
export function TaskPanelProvider({ children }: { children: ReactNode }) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)

  const openTask = useCallback((id: string) => setOpenTaskId(id), [])
  const close = useCallback(() => setOpenTaskId(null), [])

  const value = useMemo(() => ({ openTaskId, openTask, close }), [openTaskId, openTask, close])

  return (
    <TaskPanelContext.Provider value={value}>
      {children}
      <TaskDetail taskId={openTaskId} onClose={close} />
    </TaskPanelContext.Provider>
  )
}

export function useTaskPanel() {
  const ctx = useContext(TaskPanelContext)
  if (!ctx) throw new Error('useTaskPanel must be used within a TaskPanelProvider')
  return ctx
}
