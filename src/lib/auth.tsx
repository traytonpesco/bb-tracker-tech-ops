import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'

export interface Profile {
  id: string
  email: string
  name: string
  is_admin: boolean
  created_at: string
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  signInWithOtp: (email: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    console.error('[auth] failed to load profile', error)
    return null
  }
  return data as Profile | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  // Discards a profile fetch that resolves after a newer session has already
  // superseded it (e.g. rapid sign-out/sign-in).
  const requestId = useRef(0)

  useEffect(() => {
    let mounted = true

    const applySession = async (nextSession: Session | null) => {
      const id = ++requestId.current
      setSession(nextSession)
      if (!nextSession?.user) {
        setProfile(null)
        return
      }
      const nextProfile = await fetchProfile(nextSession.user.id)
      if (!mounted || id !== requestId.current) return
      setProfile(nextProfile)
    }

    // Resolve the persisted session before rendering anything gated on auth,
    // so a page refresh never flashes the login screen while this resolves.
    supabase.auth.getSession().then(async ({ data: { session: initial } }) => {
      if (!mounted) return
      await applySession(initial)
      if (mounted) setLoading(false)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      applySession(nextSession)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  /**
   * GoTrue's own wording is written for whoever configured the project, not for
   * whoever is trying to get in. `shouldCreateUser: false` plus an address that
   * is not seeded answers "Signups not allowed for otp" — which a colleague
   * reads as "this app is refusing me" when the real meaning is "you typed an
   * address that is not on the team." That distinction matters here because the
   * seed roster and the live roster have already drifted once (the admin was
   * seeded as will@bright.blue and lives at will@secretlab.com), so entering a
   * plausible-but-wrong work address is the likely first attempt, not an edge
   * case.
   */
  const loginErrorMessage = (error: { message: string; status?: number }) => {
    const message = error.message.toLowerCase()
    if (/signups? not allowed|user not found/.test(message)) {
      return 'That address is not on the team yet. Check for a typo, or ask an admin to add you.'
    }
    if (error.status === 429 || /rate limit|too many/.test(message)) {
      return 'Too many links requested. Wait a minute, then try again.'
    }
    return error.message
  }

  const signInWithOtp = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Public signup is disabled by design (see plan_v2_snapshot.md §4) —
        // accounts are seeded/invited, not self-served from the login screen.
        shouldCreateUser: false,
        // Without this, GoTrue falls back to the server's configured
        // site_url for the link's redirect, which won't match wherever this
        // app is actually being served from (localhost port, Vercel preview,
        // custom domain, ...).
        emailRedirectTo: window.location.origin
      }
    })
    return { error: error ? loginErrorMessage(error) : null }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        signInWithOtp,
        signOut
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
