import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ChevronLeft, ChevronRight, FileText, Lightbulb, ListOrdered, Megaphone, Moon, Network, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/lib/theme'
import { BrandLogo } from './BrandLogo'
import { SidebarTree } from './SidebarTree'

const STORAGE_KEY = 'bbct.sidebar.collapsed.v1'

export const SIDEBAR_WIDTH = 248
export const SIDEBAR_COLLAPSED_WIDTH = 36

/**
 * Owned by `App` rather than by this component, because the content area's left
 * padding has to transition in step with the rail's width (plan §7) and both
 * need the same boolean.
 */
export function useCollapsedSidebar() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0')
    } catch {
      // Device preference only.
    }
  }, [collapsed])

  return { collapsed, toggle: () => setCollapsed((v) => !v) }
}

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

const linkClass =
  (collapsed: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center rounded-lg py-1.5 text-[13.5px] transition-colors',
      collapsed ? 'justify-center' : 'gap-2.5 px-2.5',
      isActive
        ? 'bg-primary/10 font-medium text-primary'
        : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100'
    )

/**
 * The shell nav: the destinations, the hierarchy tree, the person, the theme
 * toggle, and the collapse. The tree itself (plan §8 Wireframe 0) lives in
 * `SidebarTree.tsx`; this file owns the collapse mechanism and the width
 * tokens, and the tree changes neither.
 */
export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const { profile, signOut } = useAuth()
  const { isDark, toggle: toggleTheme } = useTheme()

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-30 flex h-screen shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white/80 backdrop-blur transition-[width] duration-300 ease-out dark:border-slate-800 dark:bg-slate-950/70'
      )}
      style={{ width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH }}
      aria-label="Main navigation"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-1 px-1.5">
        {!collapsed && <BrandLogo className="pl-0.5" />}
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden />
          )}
        </button>
      </div>

      {/* Collapsed is a 36px icon rail, not zero width, so one click restores it. */}
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1.5 pb-2">
        <NavLink to="/" className={linkClass(collapsed)} title="Priorities">
          <ListOrdered className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <span className="truncate">Priorities</span>}
        </NavLink>
        <NavLink to="/docs" className={linkClass(collapsed)} title="Documents">
          <FileText className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <span className="truncate">Documents</span>}
        </NavLink>
        <NavLink to="/features" className={linkClass(collapsed)} title="Feature requests">
          <Lightbulb className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <span className="truncate">Feature requests</span>}
        </NavLink>
        <NavLink to="/routing" className={linkClass(collapsed)} title="Routing org chart">
          <Network className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <span className="truncate">Routing</span>}
        </NavLink>
        <NavLink to="/update" className={linkClass(collapsed)} title="Team update">
          <Megaphone className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <span className="truncate">Team update</span>}
        </NavLink>

        <SidebarTree collapsed={collapsed} />
      </nav>

      <div className="flex shrink-0 items-center gap-2 border-t border-slate-200 px-1.5 py-2 dark:border-slate-800">
        <Avatar name={profile?.name} size={24} title={profile?.name ?? profile?.email} />
        {!collapsed && (
          <>
            <button
              type="button"
              onClick={() => signOut()}
              className="min-w-0 flex-1 truncate text-left text-[12.5px] text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              title="Sign out"
            >
              {profile?.name || profile?.email || 'Signed in'}
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden />
              ) : (
                <Moon className="h-4 w-4" aria-hidden />
              )}
            </Button>
          </>
        )}
      </div>
    </aside>
  )
}

export default Sidebar
