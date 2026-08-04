import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { DocumentViewer } from './DocumentViewer'

interface DocumentPanelValue {
  openDocumentId: string | null
  openDocument: (id: string) => void
  close: () => void
}

const DocumentPanelContext = createContext<DocumentPanelValue | undefined>(undefined)

/**
 * Doc chips are clickable on the initiative row, on the task row and in the
 * sidebar (plan §8 Journey 5), so the viewer is mounted once over the whole app
 * for the same reason the task panel is.
 *
 * `DocumentViewer` reads the cached `useDocuments()` list, so opening one is a
 * re-render rather than a round trip.
 */
export function DocumentPanelProvider({ children }: { children: ReactNode }) {
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null)

  const openDocument = useCallback((id: string) => setOpenDocumentId(id), [])
  const close = useCallback(() => setOpenDocumentId(null), [])

  const value = useMemo(
    () => ({ openDocumentId, openDocument, close }),
    [openDocumentId, openDocument, close]
  )

  return (
    <DocumentPanelContext.Provider value={value}>
      {children}
      <DocumentViewer documentId={openDocumentId} onClose={close} />
    </DocumentPanelContext.Provider>
  )
}

export function useDocumentPanel() {
  const ctx = useContext(DocumentPanelContext)
  if (!ctx) throw new Error('useDocumentPanel must be used within a DocumentPanelProvider')
  return ctx
}
