import { useCallback, useState } from 'react'
import type { DragEvent } from 'react'
import { cn } from '@/lib/utils'
import { useAttachDocument } from '@/data/mutations'
import type { TaskRow } from '@/data/queries'
import { errorMessage } from './docFile'
import { acceptsDocDrag, readDocDragData } from './docDrag'

type TaskTarget = Pick<TaskRow, 'id' | 'initiative_id' | 'documents'>

export function useDocDropTarget(
  task: TaskTarget,
  options?: { onError?: (message: string) => void }
) {
  const attach = useAttachDocument()
  const [over, setOver] = useState(false)

  const onDragOver = useCallback((event: DragEvent) => {
    if (!acceptsDocDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
  }, [])

  const onDragEnter = useCallback((event: DragEvent) => {
    if (!acceptsDocDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    setOver(true)
  }, [])

  const onDragLeave = useCallback((event: DragEvent) => {
    const next = event.relatedTarget as Node | null
    if (next && event.currentTarget.contains(next)) return
    setOver(false)
  }, [])

  const onDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      setOver(false)

      const payload = readDocDragData(event.dataTransfer)
      if (!payload) return

      if (payload.initiativeId && payload.initiativeId !== task.initiative_id) {
        options?.onError?.('Documents can only link to tasks in the same initiative.')
        return
      }
      if (task.documents.some((doc) => doc.id === payload.docId)) return

      attach.mutate(
        { taskId: task.id, documentId: payload.docId },
        {
          onError: (err) =>
            options?.onError?.(errorMessage(err, 'Could not attach that document.'))
        }
      )
    },
    [attach, options, task]
  )

  return {
    dropOver: over,
    dropProps: { onDragOver, onDragEnter, onDragLeave, onDrop },
    dropClassName: cn(
      over && 'ring-2 ring-inset ring-primary/35 bg-primary/5 dark:bg-primary/10'
    )
  }
}
