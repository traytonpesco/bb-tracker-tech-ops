import { useCallback } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.prds.v1'

const genId = () => `prd-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// Normalize a single document into { id, title, markdown, html, format }.
function normalizeDoc(d) {
  return {
    id: d?.id || genId(),
    title: typeof d?.title === 'string' ? d.title : '',
    markdown: d?.markdown ?? '',
    html: d?.html ?? '',
    format: d?.format === 'html' ? 'html' : 'markdown'
  }
}

// An initiative's entry may be stored as (a) the new array of docs, (b) a legacy
// single doc object, or (c) a legacy bare markdown string. Return a doc array.
function listFor(entry) {
  if (Array.isArray(entry)) return entry.map(normalizeDoc)
  if (entry == null) return []
  // Legacy single-doc shapes get a stable id so navigation stays consistent
  // across renders until the doc is edited and persisted in the new array form.
  if (typeof entry === 'string') return entry.trim() ? [normalizeDoc({ id: 'prd-legacy', markdown: entry })] : []
  const hasContent = (entry.markdown && entry.markdown.trim()) || (entry.html && entry.html.trim())
  return hasContent ? [normalizeDoc({ ...entry, id: entry.id || 'prd-legacy' })] : []
}

// PRD documents keyed by initiative id. Each initiative can hold multiple PRDs,
// each with an optional title plus Markdown and HTML sources. Saved on every
// edit and synced to the shared database when configured.
export function usePRDs() {
  const [prds, setPrds] = useSharedState(STORAGE_KEY, {})

  const getDocs = useCallback((initiativeId) => listFor(prds[initiativeId]), [prds])

  const addDoc = useCallback((initiativeId, title = '') => {
    const doc = normalizeDoc({ id: genId(), title })
    setPrds((prev) => ({
      ...prev,
      [initiativeId]: [...listFor(prev[initiativeId]), doc]
    }))
    return doc.id
  }, [setPrds])

  const updateDoc = useCallback((initiativeId, docId, patch) => {
    setPrds((prev) => ({
      ...prev,
      [initiativeId]: listFor(prev[initiativeId]).map((d) => (d.id === docId ? { ...d, ...patch } : d))
    }))
  }, [setPrds])

  const removeDoc = useCallback((initiativeId, docId) => {
    setPrds((prev) => ({
      ...prev,
      [initiativeId]: listFor(prev[initiativeId]).filter((d) => d.id !== docId)
    }))
  }, [setPrds])

  // Re-add a PRD (from the Trash) preserving its original id and content.
  const restoreDoc = useCallback((initiativeId, doc) => {
    setPrds((prev) => {
      const list = listFor(prev[initiativeId])
      if (list.some((d) => d.id === doc.id)) return prev
      return { ...prev, [initiativeId]: [...list, normalizeDoc(doc)] }
    })
  }, [setPrds])

  return { getDocs, addDoc, updateDoc, removeDoc, restoreDoc }
}
