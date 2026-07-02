import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

// Supabase credentials come from Vite env vars. When they are absent the app
// runs exactly as before: pure localStorage, single browser, no sharing.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

export const remoteEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

const supabase = remoteEnabled ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null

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
// subscribers. No-ops if the value is identical to avoid render churn / echoes.
function applyRemote(key, data) {
  if (JSON.stringify(cache.get(key)) === JSON.stringify(data)) return
  cache.set(key, data)
  writeLocal(key, data)
  notify(key)
}

// Persist locally right away, then debounce a write to the shared database.
function pushRemote(key, value) {
  writeLocal(key, value)
  if (!remoteEnabled) return
  if (timers.has(key)) clearTimeout(timers.get(key))
  timers.set(
    key,
    setTimeout(async () => {
      timers.delete(key)
      try {
        const { error } = await supabase
          .from(TABLE)
          .upsert({ key, data: value, updated_at: new Date().toISOString() })
        if (error) throw error
      } catch (err) {
        console.error('[sync] failed to save', key, err)
        setSyncState('error')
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
      const { data, error } = await supabase.from(TABLE).select('key,data')
      if (error) throw error
      data?.forEach((row) => applyRemote(row.key, row.data))
      setSyncState('ready')
    } catch (err) {
      console.error('[sync] initial load failed', err)
      setSyncState('error')
    }

    supabase
      .channel('workspace-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, (payload) => {
        const row = payload.new
        if (row && row.key) applyRemote(row.key, row.data)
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
