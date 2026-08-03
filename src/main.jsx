import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App.jsx'
import { AuthProvider } from './lib/auth.tsx'
import AuthGate from './components/auth/AuthGate.tsx'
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
// screen (which appears before App.jsx's own theme effect ever runs)
// matches the last chosen theme instead of flashing light mode.
try {
  const isDark = localStorage.getItem('bbct.theme.v1') === 'dark'
  document.documentElement.classList.toggle('dark', isDark)
} catch {
  // Device preference only; ignore storage errors.
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthGate>
          <App />
        </AuthGate>
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>
)
