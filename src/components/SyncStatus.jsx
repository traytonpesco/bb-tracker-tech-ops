import { useEffect, useState } from 'react'
import { getSyncState, subscribeSync, remoteEnabled } from '../data/remote'

const LABELS = {
  local: 'Local only',
  connecting: 'Connecting',
  ready: 'Synced',
  error: 'Offline'
}

// Small status pill so users know whether they are connected to the shared
// database (multiplayer) or running local-only.
export default function SyncStatus() {
  const [state, setState] = useState(getSyncState())

  useEffect(() => subscribeSync(setState), [])

  return (
    <div
      className={`sync-status sync-${state}`}
      title={remoteEnabled ? 'Connected to the shared database' : 'No database configured, changes stay in this browser'}
    >
      <span className="sync-dot" />
      {LABELS[state] || state}
    </div>
  )
}
