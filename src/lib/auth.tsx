import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'

// Same key as `queryKeys.profiles` — kept inline so this module does not import
// `data/queries` (that file already imports `useAuth`).
const PROFILES_QUERY_KEY = ['profiles'] as const

export interface Profile {
  id: string
  email: string
  name: string
  is_admin: boolean
  can_ship: boolean
  /**
   * Which work area this account enters first and creates into (PRD §6). An
   * admin-managed permission, not a preference — `enforce_profiles_is_admin_guard`
   * refuses a member's attempt to set their own. Null until somebody says, and
   * the app shows that as unknown rather than guessing.
   */
  default_work_area: string | null
  created_at: string
}

export interface SignInResult {
  error: string | null
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  /** Hands the browser to Google. Resolves only if the redirect never happened. */
  signInWithGoogle: () => Promise<SignInResult>
  signInWithPassword: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
  /** A refusal from the OAuth callback, which arrives as a URL and not a response. */
  authError: string | null
  clearAuthError: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

/**
 * An account-picker hint and nothing else. Google honours it by pre-filtering the
 * chooser to bright.blue accounts, which is a real kindness on a personal laptop
 * signed into three Googles — but it rides in a query parameter on a URL the
 * browser fully controls, so anyone who wants to can strip it and come back with
 * a personal account. `enforce_verified_google_signup` is what decides; this only
 * decides what the chooser looks like. Never reason about it as a restriction.
 */
const GOOGLE_HOSTED_DOMAIN_HINT = 'bright.blue'

/**
 * GoTrue cannot return a response to a redirect, so a callback it refused comes
 * back as the app's own URL with the failure written into it — in the query
 * string under PKCE, in the fragment under the implicit flow. Reading both is
 * cheaper than depending on which flow @supabase/supabase-js defaults to this
 * major version. Cleared from the address bar on the way out so a refresh, or a
 * pasted link, does not resurrect an error about something that already happened.
 */
function consumeCallbackError(): string | null {
  if (typeof window === 'undefined') return null
  const query = new URLSearchParams(window.location.search)
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const description = query.get('error_description') ?? fragment.get('error_description')
  const code = query.get('error') ?? fragment.get('error')
  if (!description && !code) return null

  window.history.replaceState({}, '', window.location.pathname)
  return description ?? code
}

/**
 * Read at module load rather than from a `useState` initializer, because reading
 * is destructive — it strips the parameters from the address bar — and React
 * deliberately runs those initializers twice under StrictMode to expose exactly
 * this kind of impurity. The second run found a URL the first had already
 * cleaned, so the error rendered as nothing at all and a rejected user was
 * returned to an unchanged login screen with no idea why.
 */
const CALLBACK_ERROR = consumeCallbackError()

/**
 * The boundary refuses an outside-domain user by raising inside a trigger, and by
 * the time that reaches the browser GoTrue has flattened it to its own wording
 * for whoever configured the project. "Database error saving new user" is what a
 * rejection from `enforce_verified_google_signup` looks like from here — the
 * trigger's message text does not survive the trip — so it has to be recognised
 * by shape and translated back into the thing that actually went wrong.
 */
function readableAuthError(raw: string): string {
  const message = raw.toLowerCase()
  if (/database error (saving|granting)|unexpected_failure/.test(message)) {
    return `That Google account is not an @${GOOGLE_HOSTED_DOMAIN_HINT} address. Sign in with your work account.`
  }
  if (/signups? not allowed|access_denied/.test(message)) {
    return 'Sign-in was cancelled or is not permitted for that account.'
  }
  if (/rate limit|too many/.test(message)) {
    return 'Too many attempts. Wait a minute, then try again.'
  }
  return raw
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
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState<string | null>(
    CALLBACK_ERROR ? readableAuthError(CALLBACK_ERROR) : null
  )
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
      // Signup mirrors into profiles in the same transaction; refresh People so
      // the new teammate (and everyone already signed in via realtime) shows up.
      qc.invalidateQueries({ queryKey: PROFILES_QUERY_KEY })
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
  }, [qc])

  /**
   * The only door for a human. Nothing is checked here — not the domain, not
   * whether an account exists — because a check in this file is a check the
   * attacker edits out. The browser leaves for Google and comes back holding a
   * session or holding a refusal; either way the decision was made server-side.
   *
   * `prompt: 'select_account'` because the alternative silently reuses whichever
   * Google the browser last used, which on a shared machine signs you in as your
   * colleague and looks like a bug in the app.
   */
  const signInWithGoogle = async (): Promise<SignInResult> => {
    setAuthError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { hd: GOOGLE_HOSTED_DOMAIN_HINT, prompt: 'select_account' }
      }
    })
    // Only reached if the redirect never started; success navigates away.
    return { error: error ? readableAuthError(error.message) : null }
  }

  /**
   * Break glass, and the headless path. Deliberately not the primary action and
   * deliberately not removed: `will@secretlab.com` is not an @bright.blue address
   * so Google cannot let it in at all, and it is the account that has to work on
   * the day the OAuth app is the thing that is broken. `agent-qa@bright.blue`
   * uses the same grant from Node, where there is no browser to redirect.
   *
   * Every password reaching here is unique to one account — the shared one is
   * gone — so this is a real credential check rather than a formality.
   */
  const signInWithPassword = async (email: string, password: string): Promise<SignInResult> => {
    setAuthError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error) return { error: null }
    const wrong = error.status === 400 || /invalid login credentials/i.test(error.message)
    return { error: wrong ? 'That email and password do not match an account.' : readableAuthError(error.message) }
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
        signInWithGoogle,
        signInWithPassword,
        signOut,
        authError,
        clearAuthError: () => setAuthError(null)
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
