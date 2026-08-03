import { useCallback, useEffect, useRef, useState } from 'react'

// Forced off. This module is the legacy sync layer, awaiting deletion with the
// screens that still use it, and it must not reach the network again:
//
//  - it built a SECOND GoTrue client on the default storage key, so it and
//    `lib/supabase.ts` raced each other refreshing the same session token, and
//  - it reads a `workspace` table that no longer exists.
//
// The remaining consumers degrade to the pure-localStorage path they already
// had, which is how this app actually ran for its whole life.
export const remoteEnabled = false

const supabase = null

// Every collection (tasks, initiative names, projects, prds, ...) is stored as a
// single row in this table, keyed by its storage key, with the value in `data`.
const TABLE = 'workspace'
const DEBOUNCE_MS = 300

// --- in-memory shared cache -------------------------------------------------
// One source of truth per key. Components subscribe via useSharedState and are
// notified whenever the value changes locally or arrives from the database.
const cache = new Map()
const listeners = new Map() // key -> Set<fn>
const timers = new Map() // key -> debounce timeout
const lastSent = new Map() // key -> JSON string we last upserted (to ignore echoes)
const lastSentAt = new Map() // key -> ISO timestamp we last upserted
const pendingKeys = new Set() // keys with a local edit not yet flushed to the DB

function readLocal(key) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return undefined
    try {
      return JSON.parse(raw)
    } catch {
      return raw // legacy values stored as a bare string
    }
  } catch {
    return undefined
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore write failures (private mode, quota, etc).
  }
}

// Current value for a key: memory cache, then localStorage, then the fallback.
function getValue(key, fallback) {
  if (cache.has(key)) return cache.get(key)
  const local = readLocal(key)
  if (local !== undefined) {
    cache.set(key, local)
    return local
  }
  return fallback
}

function notify(key) {
  const set = listeners.get(key)
  if (!set) return
  const value = cache.get(key)
  set.forEach((fn) => fn(value))
}

function subscribeKey(key, fn) {
  if (!listeners.has(key)) listeners.set(key, new Set())
  listeners.get(key).add(fn)
  return () => listeners.get(key)?.delete(fn)
}

// Apply an incoming database value: update cache + local mirror and fan out to
// subscribers. Ignored when it is our own echo or when we still have an unsent
// local edit for this key (local wins until it flushes), which prevents a
// stale broadcast from clobbering fresher local state.
function applyRemote(key, data, updatedAt) {
  if (pendingKeys.has(key)) return
  // Ignore our own echo and any broadcast older than our last write.
  const sentAt = lastSentAt.get(key)
  if (updatedAt && sentAt && updatedAt <= sentAt) return
  const incoming = JSON.stringify(data)
  if (lastSent.get(key) === incoming) return
  if (JSON.stringify(cache.get(key)) === incoming) return
  cache.set(key, data)
  writeLocal(key, data)
  notify(key)
}

// Persist locally right away, then debounce a write to the shared database.
function pushRemote(key, value) {
  writeLocal(key, value)
  if (!remoteEnabled) return
  pendingKeys.add(key)
  if (timers.has(key)) clearTimeout(timers.get(key))
  timers.set(
    key,
    setTimeout(async () => {
      timers.delete(key)
      const payload = JSON.stringify(value)
      const at = new Date().toISOString()
      lastSent.set(key, payload)
      lastSentAt.set(key, at)
      try {
        const { error } = await supabase
          .from(TABLE)
          .upsert({ key, data: value, updated_at: at })
        if (error) throw error
      } catch (err) {
        console.error('[sync] failed to save', key, err)
        setSyncState('error')
      } finally {
        pendingKeys.delete(key)
      }
    }, DEBOUNCE_MS)
  )
}

// --- connection status ------------------------------------------------------
let syncState = remoteEnabled ? 'connecting' : 'local'
const syncListeners = new Set()

function setSyncState(next) {
  if (next === syncState) return
  syncState = next
  syncListeners.forEach((fn) => fn(next))
}

export function getSyncState() {
  return syncState
}

export function subscribeSync(fn) {
  syncListeners.add(fn)
  return () => syncListeners.delete(fn)
}

// --- boot -------------------------------------------------------------------
// Load every row once, then subscribe to realtime changes so edits from other
// people show up live. Safe to call multiple times (guarded).
let booted = false

export function bootRemote() {
  if (!remoteEnabled || booted) return
  booted = true
  ;(async () => {
    try {
      const { data, error } = await supabase.from(TABLE).select('key,data,updated_at')
      if (error) throw error
      data?.forEach((row) => applyRemote(row.key, row.data, row.updated_at))
      setSyncState('ready')
    } catch (err) {
      console.error('[sync] initial load failed', err)
      setSyncState('error')
    }

    supabase
      .channel('workspace-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, (payload) => {
        const row = payload.new
        if (row && row.key) applyRemote(row.key, row.data, row.updated_at)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setSyncState('ready')
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setSyncState('error')
      })
  })()
}

// --- hook -------------------------------------------------------------------
// Drop-in replacement for useState that keeps the value in the shared cache,
// persists it to localStorage, and (when configured) syncs it to Supabase and
// listens for changes from other users. `opts.validate` rejects malformed data.
export function useSharedState(key, fallback, opts = {}) {
  const fallbackRef = useRef(fallback)
  const validateRef = useRef(opts.validate)

  const readInitial = () => {
    const value = getValue(key, fallbackRef.current)
    if (validateRef.current && !validateRef.current(value)) return fallbackRef.current
    return value
  }

  const [value, setValue] = useState(readInitial)

  useEffect(() => {
    const listener = (next) => {
      if (validateRef.current && !validateRef.current(next)) return
      setValue(next)
    }
    const unsubscribe = subscribeKey(key, listener)
    // Catch up in case the boot load finished between render and mount.
    listener(getValue(key, fallbackRef.current))
    return unsubscribe
  }, [key])

  const set = useCallback(
    (updater) => {
      const prev = getValue(key, fallbackRef.current)
      const next = typeof updater === 'function' ? updater(prev) : updater
      cache.set(key, next)
      pushRemote(key, next)
      notify(key)
    },
    [key]
  )

  return [value, set]
}
