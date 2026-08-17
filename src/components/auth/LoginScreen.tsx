import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { cn } from '@/lib/utils'

type Status = 'idle' | 'sending' | 'error'

/** Google's mark, from their branding guidelines. lucide ships no brand icons. */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden focusable="false">
      <path
        fill="#4285F4"
        d="M23.06 12.25c0-.85-.08-1.67-.22-2.45H12v4.64h6.2a5.3 5.3 0 0 1-2.3 3.48v2.9h3.72c2.18-2 3.44-4.96 3.44-8.57Z"
      />
      <path
        fill="#34A853"
        d="M12 23.5c3.1 0 5.71-1.03 7.62-2.79l-3.72-2.89c-1.03.69-2.35 1.1-3.9 1.1-3 0-5.54-2.02-6.45-4.75H1.71v2.98A11.5 11.5 0 0 0 12 23.5Z"
      />
      <path
        fill="#FBBC05"
        d="M5.55 14.17a6.9 6.9 0 0 1 0-4.34V6.85H1.71a11.5 11.5 0 0 0 0 10.3l3.84-2.98Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.69 0 3.2.58 4.4 1.72l3.3-3.3C17.7 1.29 15.1.25 12 .25A11.5 11.5 0 0 0 1.71 6.85l3.84 2.98C6.46 7.1 9 4.75 12 4.75Z"
      />
    </svg>
  )
}

/**
 * One primary action, because there is one way in. The password form underneath
 * is folded away rather than absent: it serves the break-glass administrator,
 * whose address is not @bright.blue and so cannot use Google at all, and it has
 * to be reachable on the day the OAuth app itself is what has broken. Keeping it
 * one click down is the whole design — visible enough to save that day, quiet
 * enough that nobody reaches for it by habit.
 *
 * Local Docker is the exception. There is no Google client on 127.0.0.1, so
 * Continue with Google is a guaranteed `invalid_client`. The password form
 * opens first and Google stays hidden — production login is unchanged.
 */
const LOCAL_SUPABASE = /localhost|127\.0\.0\.1/.test(import.meta.env.VITE_SUPABASE_URL ?? '')

export default function LoginScreen() {
  const { signInWithGoogle, signInWithPassword, authError, clearAuthError } = useAuth()
  const [showPassword, setShowPassword] = useState(LOCAL_SUPABASE)
  const [email, setEmail] = useState(LOCAL_SUPABASE ? 'trayton@bright.blue' : '')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  // A refusal from the callback is about the Google attempt, not about this form,
  // so it opens on the Google side of the screen rather than the password side.
  useEffect(() => {
    if (!authError) return
    setError(authError)
    setStatus('error')
    setShowPassword(false)
  }, [authError])

  const clearError = () => {
    if (status === 'error') setStatus('idle')
    if (authError) clearAuthError()
  }

  const continueWithGoogle = async () => {
    if (status === 'sending') return
    setStatus('sending')
    setError('')
    clearAuthError()
    const result = await signInWithGoogle()
    // Success navigates to Google and never gets here.
    if (result.error) {
      setError(result.error)
      setStatus('error')
    }
  }

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || !password || status === 'sending') return
    setStatus('sending')
    setError('')
    clearAuthError()

    const result = await signInWithPassword(trimmed, password)
    if (result.error) {
      setError(result.error)
      setStatus('error')
      return
    }
    // Success falls through to AuthGate re-rendering on the new session.
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-6"
      style={{ fontFamily: '"DM Sans", sans-serif' }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[150vw] w-[150vw] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, hsl(var(--primary) / 0.22) 0%, hsl(var(--primary) / 0.12) 30%, hsl(var(--primary) / 0.04) 55%, hsl(var(--primary) / 0) 75%)'
        }}
      />

      <div className="relative flex w-full max-w-[380px] flex-col gap-6 rounded-3xl border border-border bg-card/90 p-8 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-300">
        <div className="flex flex-col gap-1.5">
          <BrandLogo
            markClassName="h-9 w-9 rounded-xl"
            wordmarkClassName="text-lg text-foreground"
          />
          <div className="text-[13px] text-muted-foreground">Sign in to see who is working on what.</div>
        </div>

        <div className="flex flex-col gap-3">
          {!LOCAL_SUPABASE && (
            <Button
              type="button"
              variant="outline"
              onClick={continueWithGoogle}
              disabled={status === 'sending'}
              className="h-11 gap-2.5 text-[14px] font-medium"
            >
              {status === 'sending' && !showPassword ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <GoogleMark className="h-[18px] w-[18px]" />
              )}
              Continue with Google
            </Button>
          )}

          {status === 'error' && !showPassword && (
            <div role="alert" className="text-xs text-destructive">
              {error || 'Something went wrong. Please try again.'}
            </div>
          )}

          <p className="text-center text-[12px] leading-relaxed text-muted-foreground">
            {LOCAL_SUPABASE
              ? 'Local copy — Google is not configured. Sign in with a seeded account; password is localdev.'
              : 'Use your @bright.blue work account. First time here? Your account is created automatically.'}
          </p>
        </div>

        {showPassword ? (
          <>
            <Separator />
            <form className="flex flex-col gap-4" onSubmit={submitPassword}>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    clearError()
                  }}
                  aria-invalid={status === 'error'}
                  className={cn(status === 'error' && 'border-destructive focus-visible:ring-destructive')}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    clearError()
                  }}
                  aria-invalid={status === 'error'}
                  className={cn(status === 'error' && 'border-destructive focus-visible:ring-destructive')}
                />
                {status === 'error' && (
                  <div role="alert" className="text-xs text-destructive">
                    {error || 'Something went wrong. Please try again.'}
                  </div>
                )}
              </div>

              <Button type="submit" disabled={!email.trim() || !password || status === 'sending'} className="gap-2">
                {status === 'sending' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Sign in
              </Button>
            </form>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setShowPassword(true)
              clearError()
            }}
            className="text-center text-[12px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Sign in with a password instead
          </button>
        )}
      </div>
    </div>
  )
}
