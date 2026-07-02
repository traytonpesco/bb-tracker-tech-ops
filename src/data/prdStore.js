import { useCallback } from 'react'
import { useSharedState } from './remote'

const STORAGE_KEY = 'bbct.prds.v1'

// Normalize a stored entry into { markdown, html, format }. Older versions
// stored a bare markdown string, so migrate those transparently.
function normalize(entry) {
  if (typeof entry === 'string') return { markdown: entry, html: '', format: 'markdown' }
  return {
    markdown: entry?.markdown ?? '',
    html: entry?.html ?? '',
    format: entry?.format === 'html' ? 'html' : 'markdown'
  }
}

// PRD documents keyed by initiative id. Each holds markdown and HTML sources
// plus the currently selected format. Saved on every edit and synced to the
// shared database when configured.
export function usePRDs() {
  const [prds, setPrds] = useSharedState(STORAGE_KEY, {})

  const getDoc = useCallback((initiativeId) => normalize(prds[initiativeId]), [prds])

  const updateDoc = useCallback((initiativeId, patch) => {
    setPrds((prev) => ({
      ...prev,
      [initiativeId]: { ...normalize(prev[initiativeId]), ...patch }
    }))
  }, [setPrds])

  return { getDoc, updateDoc }
}
