// `/` — the ranked initiative overview (plan §8 Journey 1). No tasks, no
// filter bar. RK answers "what matters", LEAD "who is accountable",
// DUE + RISK "when will it be done", and DOCS is the fourth thing Bob asked
// for, sitting on the row.
//
// The `Table | Timeline` toggle is §11.1's one exception to "no toggle": it
// splits only the rendering — both views draw the same `InitiativeRow[]` in
// the same rank order, so neither is quietly a different dataset.
//
// Owned by the Priorities screen agent. Ordering, progress and the risk
// roll-up are decided in `useInitiativeOverview()` and `data/derive.ts` — this
// file stays a rendering of `InitiativeRow[]` plus the two admin verbs
// (reorder, create).

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { queryKeys, useInitiativeOverview, type InitiativeRow } from '@/data/queries'
import { useReorderInitiatives } from '@/data/mutations'
import { PrioritiesTable } from '@/components/priorities/PrioritiesTable'
import { Timeline } from '@/components/priorities/Timeline'
import { ViewToggle, type PrioritiesView } from '@/components/priorities/ViewToggle'
import { CreateInitiativeDialog } from '@/components/priorities/CreateInitiativeDialog'
import { PageState, errorText } from './cells'

// Device preference, keyed like `bbct.theme.v1` and `bbct.sidebar.collapsed.v1`.
const VIEW_KEY = 'bbct.priorities.view.v1'

function readView(): PrioritiesView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'timeline' ? 'timeline' : 'table'
  } catch {
    return 'table'
  }
}

// Wireframe header date: `Mon Aug 3`. en-US inserts a comma after the weekday,
// which the reference does not have.
const today = new Date()
  .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  .replace(',', '')

export default function Priorities() {
  const { data, isLoading, error } = useInitiativeOverview()
  const { profile } = useAuth()
  const isAdmin = Boolean(profile?.is_admin)

  const qc = useQueryClient()
  const reorder = useReorderInitiatives()
  // One banner for every admin-verb failure (reorder, lead assignment): a
  // refused write on `initiatives` is a silent `200 []` until `requireRows`
  // throws (plan §6), and it has to land somewhere visible.
  const [actionError, setActionError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [view, setView] = useState<PrioritiesView>(readView)

  const chooseView = (next: PrioritiesView) => {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // Device preference only; a private-mode storage failure is not an error.
    }
  }

  // Optimistic by necessity: the row has to stay where it was dropped. But a
  // refused write comes back `200 []`, not an error — `requireRows` throws on
  // it (plan §6) — so a failure both restores the previous order and says so
  // out loud. A silent snap-back would read as the drag not working.
  const handleReorder = (orderedIds: string[]) => {
    if (!data) return
    const byId = new Map(data.map((row) => [row.id, row]))
    qc.setQueryData<InitiativeRow[]>(
      queryKeys.overview,
      orderedIds.map((id, index) => ({ ...byId.get(id)!, position: index + 1 }))
    )
    setActionError(null)
    reorder.mutate(orderedIds, {
      onError: (mutationError) => {
        qc.setQueryData(queryKeys.overview, data)
        setActionError(errorText(mutationError))
      }
    })
  }

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <header className="mb-4 flex items-baseline justify-between gap-4">
        <h1 className="text-xl font-bold tracking-tight">Priorities</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-400 dark:text-slate-500">{today}</span>
          <ViewToggle value={view} onChange={chooseView} />
          {isAdmin && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus className="mr-1 h-4 w-4" aria-hidden />
              Initiative
            </Button>
          )}
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {actionError}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setActionError(null)}
            className="rounded p-0.5 transition-colors hover:text-red-900 dark:hover:text-red-100"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      {isLoading ? (
        <PageState>Loading…</PageState>
      ) : error ? (
        <PageState>{errorText(error)}</PageState>
      ) : !data || data.length === 0 ? (
        <PageState>No initiatives yet.</PageState>
      ) : (
        // `key` remounts on a switch so the change of view reads as a
        // transition, not a page reload.
        <div key={view} className="connect-pop">
          {view === 'table' ? (
            <PrioritiesTable
              rows={data}
              isAdmin={isAdmin}
              dragDisabled={reorder.isPending}
              onReorder={handleReorder}
              onError={setActionError}
            />
          ) : (
            <Timeline rows={data} />
          )}
        </div>
      )}

      {isAdmin && <CreateInitiativeDialog open={creating} onOpenChange={setCreating} />}
    </div>
  )
}
