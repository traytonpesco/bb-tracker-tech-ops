import { useState, type FormEvent } from 'react'
import { Loader2, LogIn } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { cn } from '@/lib/utils'

type Status = 'idle' | 'sending' | 'error'

// Replaces the old shared-access-code Gate. Sign-in is instant (no magic
// link, no email round trip — see signInWithEmail in lib/auth.tsx), so this
// is a single form with no "check your inbox" step: submitting either drops
// straight into the app (AuthGate swaps in once the session is set) or shows
// an inline error.
//
// A password field appears only for the accounts that hold their own password.
// Which those are is not known until the address has been tried, and that is on
// purpose — see the note on SHARED_LOGIN_PASSWORD.
export default function LoginScreen() {
  const { signInWithEmail } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || status === 'sending') return
    if (needsPassword && !password) return
    setStatus('sending')
    setError('')

    const result = await signInWithEmail(trimmed, needsPassword ? password : undefined)

    if (result.needsPassword) setNeedsPassword(true)
    if (result.error) {
      setError(result.error)
      setStatus('error')
      return
    }
    if (result.needsPassword) {
      setStatus('idle')
      return
    }
    // Success falls through to AuthGate re-rendering on the new session;
    // nothing else to do here.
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

        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Work email</Label>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              placeholder="you@bright.blue"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                // A different address is a different question, so the password
                // step does not carry over.
                setNeedsPassword(false)
                setPassword('')
                if (status === 'error') setStatus('idle')
              }}
              aria-invalid={status === 'error'}
              className={cn(status === 'error' && 'border-destructive focus-visible:ring-destructive')}
            />
            {status === 'error' && !needsPassword && (
              <div className="text-xs text-destructive">{error || 'Something went wrong. Please try again.'}</div>
            )}
          </div>

          {needsPassword && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (status === 'error') setStatus('idle')
                }}
                aria-invalid={status === 'error'}
                className={cn(status === 'error' && 'border-destructive focus-visible:ring-destructive')}
              />
              {status === 'error' ? (
                <div className="text-xs text-destructive">{error || 'Something went wrong. Please try again.'}</div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  This account is password-protected.
                </div>
              )}
            </div>
          )}

          <Button
            type="submit"
            disabled={!email.trim() || (needsPassword && !password) || status === 'sending'}
            className="gap-2"
          >
            {status === 'sending' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Signing in…
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden />
                Continue
              </>
            )}
          </Button>
          <p className="text-center text-[12px] text-muted-foreground">
            First time? Just enter your work email — your account is created automatically.
          </p>
        </form>
      </div>
    </div>
  )
}
