import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Shell } from '@/components/layout/Shell'
import { Sidebar, useCollapsedSidebar, SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_WIDTH } from '@/components/layout/Sidebar'
import { TaskPanelProvider } from '@/components/task/TaskPanelProvider'
import { DocumentPanelProvider } from '@/components/documents/DocumentPanelProvider'
import { useWindowFileDropGuard } from '@/components/documents/useFileDropTarget'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/lib/theme'
import { useInitiativeOverview, useRealtimeSync } from '@/data/queries'
import Priorities from '@/routes/Priorities'
import Initiative from '@/routes/Initiative'
import Who from '@/routes/Who'
import Area from '@/routes/Area'
import Routing from '@/routes/Routing'
import Update from '@/routes/Update'
import Docs from '@/routes/Docs'
import Features from '@/routes/Features'
import { isWorkArea, workAreaPath } from '@/data/workAreas'
import { FeatureRequestWidget } from '@/components/feedback/FeatureRequestWidget'

const LANDED_KEY = 'bbct.landed.v1'

/**
 * "Lead exactly one initiative and you land on it, otherwise you land on `/`"
 * (plan §7, §8 Journey 3).
 *
 * Implemented as a **once-per-session** redirect rather than a rule on `/`,
 * which is the whole subtlety. A permanent redirect would mean the dev lead
 * could never look at the overview at all — every click on Priorities would
 * bounce straight back into his own initiative — and it would fight the Back
 * button. A session flag keyed to the user id fires on the first arrival after
 * sign-in and then gets out of the way, so `/` stays a place you can choose to
 * be. The key carries the user id so signing in as somebody else on the same
 * tab still gets their own landing.
 *
 * It also only acts from `/`: a deep link is an explicit destination and must
 * not be hijacked.
 */
function useLandingRedirect() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: initiatives } = useInitiativeOverview()

  useEffect(() => {
    if (!user || !initiatives) return

    const key = `${LANDED_KEY}:${user.id}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // Without session storage the redirect would fire on every render, which
      // is worse than never firing — so treat storage as required.
      return
    }

    if (location.pathname !== '/') return
    // The account's default work area is the first landing (PRD §7.1): an
    // Operations account opens on Operations. The single-led-initiative rule
    // still applies to accounts with no area set, so neither change surprises
    // the people the original rule was written for.
    if (isWorkArea(profile?.default_work_area)) {
      navigate(workAreaPath(profile.default_work_area), { replace: true })
      return
    }
    const led = initiatives.filter((i) => i.lead?.id === user.id)
    if (led.length === 1) navigate(`/i/${led[0].id}`, { replace: true })
  }, [user, profile, initiatives, location.pathname, navigate])
}

export default function App() {
  // One subscription for the whole app; every table invalidates its queries.
  useRealtimeSync()
  useLandingRedirect()
  useWindowFileDropGuard()

  const { isDark } = useTheme()
  const { collapsed, toggle } = useCollapsedSidebar()

  return (
    <Shell isDark={isDark}>
      {/* DocumentPanelProvider is outermost so the task slide-over (rendered by
          TaskPanelProvider, outside `children`) can also open the one viewer. */}
      <DocumentPanelProvider>
        <TaskPanelProvider>
          <Sidebar collapsed={collapsed} onToggle={toggle} />
          <main
            className="flex h-screen min-h-0 flex-col overflow-y-auto transition-[padding] duration-300 ease-out"
            style={{ paddingLeft: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH }}
          >
            <Routes>
              <Route path="/" element={<Priorities />} />
              <Route path="/i/:initiativeId" element={<Initiative />} />
              {/* `/who/me` aliases the signed-in user inside the route (plan
                  §11.2) — one screen, two stable spellings. */}
              <Route path="/who/:personId" element={<Who />} />
              <Route path="/areas/:workArea" element={<Area />} />
              <Route path="/routing" element={<Routing />} />
              <Route path="/update" element={<Update />} />
              <Route path="/docs" element={<Docs />} />
              <Route path="/features" element={<Features />} />
              {/* `/calendar`, `/archive` and `/people` are deferred (plan §7),
                  and `/my-work` is served by `/who/me`, so an old bookmark
                  lands on the overview rather than on a blank screen. */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </TaskPanelProvider>
      </DocumentPanelProvider>
      <FeatureRequestWidget />
    </Shell>
  )
}
