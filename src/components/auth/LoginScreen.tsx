import { useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Mail } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Status = 'idle' | 'sending' | 'sent' | 'error'

// Replaces the old shared-access-code Gate with a real magic-link login.
// Visual language (centered card, radial brand glow, DM Sans) carries over
// from Gate.jsx, but the tokens are theme-aware instead of hardcoded dark.
export default function LoginScreen() {
  const { signInWithOtp } = useAuth()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || status === 'sending') return
    setStatus('sending')
    setError('')
    const { error: sendError } = await signInWithOtp(trimmed)
    if (sendError) {
      setError(sendError)
      setStatus('error')
      return
    }
    setStatus('sent')
  }

  const sent = status === 'sent'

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
          <div className="text-lg font-semibold tracking-tight text-foreground">
            bright.blue <span className="font-normal text-muted-foreground">Connect</span>
          </div>
          <div className="text-[13px] text-muted-foreground">
            {sent ? 'One more step.' : 'Sign in to see who is working on what.'}
          </div>
        </div>

        {sent ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div className="flex flex-col gap-1">
                <div className="text-sm font-medium text-foreground">Check your inbox</div>
                <div className="text-[13px] leading-relaxed text-muted-foreground">
                  We sent a sign-in link to <span className="font-medium text-foreground">{email.trim()}</span>.
                  Open it on this device to continue.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="self-start text-[13px] font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => {
                setStatus('idle')
                setError('')
              }}
            >
              Use a different email
            </button>
          </div>
        ) : (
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
                  if (status === 'error') setStatus('idle')
                }}
                aria-invalid={status === 'error'}
                className={cn(status === 'error' && 'border-destructive focus-visible:ring-destructive')}
              />
              {status === 'error' && (
                <div className="text-xs text-destructive">{error || 'Something went wrong. Please try again.'}</div>
              )}
            </div>
            <Button type="submit" disabled={!email.trim() || status === 'sending'} className="gap-2">
              {status === 'sending' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Sending link…
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" aria-hidden />
                  Email me a link
                </>
              )}
            </Button>
            <p className="text-center text-[12px] text-muted-foreground">
              No password needed — we'll email you a one-time sign-in link.
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
