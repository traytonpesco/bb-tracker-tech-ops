import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { AuthProvider } from './lib/auth'
import { ThemeProvider } from './lib/theme'
import AuthGate from './components/auth/AuthGate'
import './styles/index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Realtime already pushes invalidations, so polling on window focus
      // would only duplicate work the subscription has done.
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      // An RLS refusal or a bad column name will not fix itself on retry.
      retry: 1
    }
  }
})

// Apply the persisted theme preference before the first render so the login
// screen (which appears before ThemeProvider's own effect ever runs) matches
// the last chosen theme instead of flashing light mode.
try {
  const isDark = localStorage.getItem('bbct.theme.v1') === 'dark'
  document.documentElement.classList.toggle('dark', isDark)
} catch {
  // Device preference only; ignore storage errors.
}

const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing #root')

// The router sits outside AuthGate so that the return leg of the OAuth redirect
// lands on a real URL, but no route renders until the session has resolved —
// routing decisions on `/` depend on who you are (see the landing rule in App.tsx).
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <AuthGate>
              <App />
            </AuthGate>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
)
