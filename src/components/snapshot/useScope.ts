import { useCallback, useEffect, useState } from 'react'

// The Mine/Everyone toggle is a device preference, not account state (plan §2):
// which machine you are sitting at is what decides whether you want the CEO
// view or your own queue, and syncing it would make one choice fight the other.

export type Scope = 'mine' | 'everyone'

const KEY = 'bbct.snapshot.scope.v1'

function read(): Scope | null {
  try {
    const stored = localStorage.getItem(KEY)
    return stored === 'mine' || stored === 'everyone' ? stored : null
  } catch {
    return null
  }
}

/**
 * Admins land on Everyone, members on Mine — an IC should see their own work
 * already in the CEO's rank order before touching anything. The default only
 * applies until the user chooses, after which their choice sticks.
 */
export function useScope(isAdmin: boolean | undefined): [Scope, (next: Scope) => void] {
  const [stored, setStored] = useState<Scope | null>(read)

  const setScope = useCallback((next: Scope) => {
    setStored(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Device preference only; an unwritable store just means it won't persist.
    }
  }, [])

  // `isAdmin` arrives one render after the profile loads, so the default has to
  // be applied then rather than at initialisation.
  useEffect(() => {
    if (stored === null && isAdmin !== undefined) setStored(isAdmin ? 'everyone' : 'mine')
  }, [stored, isAdmin])

  return [stored ?? (isAdmin ? 'everyone' : 'mine'), setScope]
}
