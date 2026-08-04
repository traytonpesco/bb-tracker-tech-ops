import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const STORAGE_KEY = 'bbct.theme.v1'

interface ThemeValue {
  isDark: boolean
  toggle: () => void
}

const ThemeContext = createContext<ThemeValue | undefined>(undefined)

/**
 * The toggle lives in the sidebar and the canvas lives in `Shell`, so the flag
 * cannot belong to either. It is context rather than a prop chain because both
 * consumers sit on opposite branches of the tree.
 *
 * `main.tsx` has already applied the persisted class to `<html>` before the
 * first paint — this reads the same key so the two never disagree, and it does
 * not re-apply anything on mount.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'dark'
    } catch {
      return false
    }
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
    try {
      localStorage.setItem(STORAGE_KEY, isDark ? 'dark' : 'light')
    } catch {
      // Device preference only; a private-mode storage failure is not an error.
    }
  }, [isDark])

  return (
    <ThemeContext.Provider value={{ isDark, toggle: () => setIsDark((v) => !v) }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}
