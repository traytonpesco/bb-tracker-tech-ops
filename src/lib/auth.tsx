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
  created_at: string
}

export interface SignInResult {
  error: string | null
  /** The address belongs to an account holding its own password. Ask for it. */
  needsPassword?: boolean
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  signInWithEmail: (email: string, password?: string) => Promise<SignInResult>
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

/**
 * Changed 2026-08-04: dropped magic-link/OTP entirely, so login needs no
 * working email delivery (Resend/SMTP) at all. Every allowed-domain email
 * shares this one password behind the scenes — the user never sees a
 * password field, so this buys nothing as a secret and is not meant to.
 * `enforce_allowed_signup_domain` (20260804150754_...sql) is what still keeps
 * this closed to the internet; within the team, typing anyone's address logs
 * you in as them, no proof of ownership required. That tradeoff was explicit
 * and requested — see the chat, not a plan section, since this reverses
 * plan_v2_snapshot.md's whole "real auth" premise.
 *
 * Narrowed 2026-08-12: an account whose password has been rotated away from
 * this one falls out of the frictionless path and must type its own. That is
 * how `can_ship` stops being one guessable address away from spending money
 * (scripts/protect-account.mjs). There is deliberately no list of protected
 * addresses in the client: the set is whichever accounts no longer answer to
 * the shared password, so protecting one is a Supabase operation and never a
 * deploy, and the client cannot be read to learn who is worth attacking.
 */
const SHARED_LOGIN_PASSWORD = 'bb-connect-shared-2026'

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

  const domainErrorMessage = () =>
    `Only ${ALLOWED_SIGNUP_DOMAINS.map((d) => '@' + d).join(' and ')} addresses can sign in. Ask an admin if you need access.`

  /**
   * GoTrue's own wording is written for whoever configured the project, not for
   * whoever is trying to get in. "Database error saving new user" is what a
   * rejection from enforce_allowed_signup_domain looks like by the time it
   * reaches the client — GoTrue does not forward the trigger's own message
   * text. The domain precheck in signInWithEmail catches this up front for the
   * normal case, so this mapping is only the fallback for anyone who bypasses
   * that (or if the two allow-lists ever drift).
   */
  const loginErrorMessage = (error: { message: string; status?: number }) => {
    const message = error.message.toLowerCase()
    if (/signups? not allowed/.test(message)) {
      return 'Sign-ins are currently disabled. Ask an admin to add you.'
    }
    if (/database error saving new user/.test(message)) {
      return domainErrorMessage()
    }
    if (error.status === 429 || /rate limit|too many/.test(message)) {
      return 'Too many attempts. Wait a minute, then try again.'
    }
    return error.message
  }

  /**
   * One box, no password field, no email round trip. Tries signing in with the
   * shared password first (the common case — the account already exists,
   * seeded or from a previous visit); a fresh email falls through to signUp,
   * which both creates the account and returns a live session in the same
   * call because `enable_confirmations = false` — no confirmation email, no
   * magic link, no dependency on SMTP/Resend being configured at all.
   * enforce_allowed_signup_domain fires on that insert exactly as it does for
   * any other signup path, so the domain restriction still holds.
   */
  const signInWithEmail = async (email: string, password?: string): Promise<SignInResult> => {
    if (!isAllowedSignupEmail(email)) {
      return { error: domainErrorMessage() }
    }

    if (password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (!error) return { error: null }
      // Staying on the password step matters: dropping back to one box would let
      // the next submit try the shared password again and read as a different
      // failure, which is how someone concludes the account is broken.
      const wrong = error.status === 400 || /invalid login credentials/i.test(error.message)
      return {
        error: wrong ? 'That password is not right.' : loginErrorMessage(error),
        needsPassword: true
      }
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: SHARED_LOGIN_PASSWORD
    })
    if (!signInError) return { error: null }

    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password: SHARED_LOGIN_PASSWORD
    })
    if (!signUpError) {
      // handle_new_user() already inserted the profile row; pull it into People
      // for this session immediately (other clients get it via realtime).
      qc.invalidateQueries({ queryKey: PROFILES_QUERY_KEY })
      return { error: null }
    }
    // The account exists but does not answer to the shared password, so it holds
    // one of its own. Not an error yet — ask for it.
    if (signUpError.status === 422 || /already registered/i.test(signUpError.message)) {
      return { error: null, needsPassword: true }
    }
    return { error: loginErrorMessage(signUpError) }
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
        signInWithEmail,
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
