import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import LoginScreen from './LoginScreen'

function LoadingScreen() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-background"
      style={{ fontFamily: '"DM Sans", sans-serif' }}
    >
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden />
    </div>
  )
}

// Replaces the old shared-access-code Gate. Shows a loading state while the
// persisted session is resolved (so a refresh never flashes the login
// screen), then either LoginScreen or the app, keyed off the real session.
export default function AuthGate({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!session) return <LoginScreen />
  return <>{children}</>
}
