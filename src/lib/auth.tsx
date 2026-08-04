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

// Mirrors the allow-list enforced server-side by the enforce_allowed_signup_domain
// trigger (20260804150754_restrict_signup_email_domains.sql). Keep the two in
// step: this copy only saves a round trip for the common case (wrong domain);
// the trigger is what actually blocks anyone who skips this and hits the API
// directly, so it is safe for this list to be visible in client code.
const ALLOWED_SIGNUP_DOMAINS = ['bright.blue', 'secretlab.com']

function isAllowedSignupEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase()
  return Boolean(domain) && ALLOWED_SIGNUP_DOMAINS.includes(domain)
}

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
   * whoever is trying to get in. These are the cases worth translating; everything
   * else falls through to the raw message.
   *
   * "Database error saving new user" is what a rejection from
   * enforce_allowed_signup_domain looks like by the time it reaches the client —
   * GoTrue does not forward the trigger's own message text. The domain precheck
   * in signInWithOtp catches this up front for the normal case, so a real
   * off-domain address never reaches the network; this mapping is the fallback
   * for anyone who bypasses that (or if the two allow-lists ever drift).
   */
  const loginErrorMessage = (error: { message: string; status?: number }) => {
    const message = error.message.toLowerCase()
    if (/signups? not allowed/.test(message)) {
      return 'Sign-ups are currently disabled. Ask an admin to add you.'
    }
    if (/database error saving new user/.test(message)) {
      return `Only ${ALLOWED_SIGNUP_DOMAINS.map((d) => '@' + d).join(' and ')} addresses can sign up. Ask an admin if you need access.`
    }
    if (/error sending magic link|error sending confirmation/.test(message)) {
      return 'Could not send the sign-in email right now. Email delivery may be misconfigured — ask an admin to check it.'
    }
    if (error.status === 429 || /rate limit|too many/.test(message)) {
      return 'Too many links requested. Wait a minute, then try again.'
    }
    return error.message
  }

  const signInWithOtp = async (email: string) => {
    if (!isAllowedSignupEmail(email)) {
      return {
        error: `Only ${ALLOWED_SIGNUP_DOMAINS.map((d) => '@' + d).join(' and ')} addresses can sign up. Ask an admin if you need access.`
      }
    }

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Open signup (changed 2026-08-04, reversing plan_v2_snapshot.md §4):
        // any allowed-domain email can self-register through the login screen.
        // The matching server-side switches are `[auth] enable_signup` plus the
        // enforce_allowed_signup_domain trigger — both must agree with this, or
        // this flips to "Signups not allowed for otp" / a trigger rejection.
        shouldCreateUser: true,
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
