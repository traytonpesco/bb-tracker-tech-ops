import { useCallback, useEffect, useState } from 'react'
import type { DragEvent } from 'react'
import { cn } from '@/lib/utils'
import { errorMessage } from './docFile'
import {
  acceptsFileDrag,
  readDocFile,
  UNREADABLE_FILE_MESSAGE,
  type DroppedDocFile
} from './docFileDrop'

export interface FileDropTargetOptions {
  /** Called with the loaded file; the caller decides which dialog it fills. */
  onFile: (file: DroppedDocFile) => void
  onError: (message: string) => void
  disabled?: boolean
}

/**
 * Accepts an OS file drag on any documents surface, in the same shape as
 * `useDocDropTarget` so the two can sit on nested elements: each ignores the
 * other's drag entirely — no `preventDefault`, no `stopPropagation` — which is
 * what stops one from stealing the other's drops.
 */
export function useFileDropTarget({ onFile, onError, disabled = false }: FileDropTargetOptions) {
  const [over, setOver] = useState(false)

  const onDragOver = useCallback(
    (event: DragEvent) => {
      if (disabled || !acceptsFileDrag(event.dataTransfer)) return
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'copy'
    },
    [disabled]
  )

  const onDragEnter = useCallback(
    (event: DragEvent) => {
      if (disabled || !acceptsFileDrag(event.dataTransfer)) return
      event.preventDefault()
      event.stopPropagation()
      setOver(true)
    },
    [disabled]
  )

  const onDragLeave = useCallback((event: DragEvent) => {
    const next = event.relatedTarget as Node | null
    if (next && event.currentTarget.contains(next)) return
    setOver(false)
  }, [])

  const onDrop = useCallback(
    (event: DragEvent) => {
      if (disabled || !acceptsFileDrag(event.dataTransfer)) return
      event.preventDefault()
      event.stopPropagation()
      setOver(false)

      // The list is gone once this handler returns, so read it before awaiting.
      const [first, ...rest] = Array.from(event.dataTransfer.files)
      if (!first) {
        onError(UNREADABLE_FILE_MESSAGE)
        return
      }

      readDocFile(first, rest.length)
        .then(onFile)
        .catch((err) => onError(errorMessage(err, UNREADABLE_FILE_MESSAGE)))
    },
    [disabled, onFile, onError]
  )

  return {
    dropOver: over,
    dropProps: { onDragOver, onDragEnter, onDragLeave, onDrop },
    dropClassName: cn(
      over && 'ring-2 ring-inset ring-primary/35 bg-primary/5 dark:bg-primary/10'
    )
  }
}

/**
 * A file dropped anywhere but a real target would otherwise navigate the tab to
 * `file://…`, losing the SPA. Only file drags are swallowed, and only the ones
 * that bubble this far — every real target stops propagation before here.
 */
export function useWindowFileDropGuard(): void {
  useEffect(() => {
    const guard = (event: globalThis.DragEvent) => {
      if (!acceptsFileDrag(event.dataTransfer)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
    }
    window.addEventListener('dragover', guard)
    window.addEventListener('drop', guard)
    return () => {
      window.removeEventListener('dragover', guard)
      window.removeEventListener('drop', guard)
    }
  }, [])
}
