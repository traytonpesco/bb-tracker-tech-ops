import { useEffect, useState } from 'react'
import { getSyncState, subscribeSync, remoteEnabled } from '../data/remote'
import { cn } from '@/lib/utils'

const LABELS = {
  local: 'Local only',
  connecting: 'Connecting',
  ready: 'Synced',
  error: 'Offline'
}

const DOT_COLORS = {
  local: 'bg-slate-400',
  connecting: 'bg-amber-400',
  ready: 'bg-emerald-500',
  error: 'bg-red-400'
}

// Small status pill so users know whether they are connected to the shared
// database (multiplayer) or running local-only.
export default function SyncStatus() {
  const [state, setState] = useState(getSyncState())

  useEffect(() => subscribeSync(setState), [])

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[60] inline-flex select-none items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] text-slate-500 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-950/85 dark:text-slate-400"
      title={remoteEnabled ? 'Connected to the shared database' : 'No database configured, changes stay in this browser'}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', DOT_COLORS[state] || DOT_COLORS.local)} />
      {LABELS[state] || state}
    </div>
  )
}
