import { useMemo, useState, useEffect } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ErrorBanner } from '@/components/task/fields'
import NewTaskDialog from '@/components/task/NewTaskDialog'
import { InitiativeHeader } from '@/components/initiative/InitiativeHeader'
import { PhaseBar } from '@/components/initiative/PhaseBar'
import {
  type InitiativeView
} from '@/components/initiative/InitiativeViewToggle'
import { TaskKanban } from '@/components/initiative/TaskKanban'
import { TaskTable } from '@/components/initiative/TaskTable'
import {
  useInitiative,
  useInitiativePhases,
  useInitiativeTasks,
  useProfiles,
  type PersonRef,
  type TaskRow
} from '@/data/queries'
import { PageState, errorText } from './cells'

const VIEW_KEY = 'bbct.initiative.view.v1'

function readView(): InitiativeView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'kanban' ? 'kanban' : 'table'
  } catch {
    return 'table'
  }
}

/**
 * `/i/:initiativeId` — the tasks inside one initiative (plan §8 Journey 2, and
 * Journey 3's default landing for a dev lead who owns exactly one).
 *
 * Table is the default: Bob arrives asking "what is the holdup," and a table
 * sorted by date with a status column answers that in one scan. Kanban is the
 * alternate view — same tasks, status columns, drag to move. Subtasks expand
 * inline under their parent in table view; there is no third route and no
 * separate editor — a subtask opens the same slide-over as a task.
 *
 * `useInitiativeTasks()` returns top-level tasks with subtasks nested and both
 * tiers in due-date order, and `useInitiative()` returns the same row `/`
 * renders, so the header and the overview cannot disagree.
 *
 * `?owner=<id>` is the transient owner scope (plan §11.2): linkable through
 * the URL, and deliberately not persisted anywhere — opening the route clean
 * shows everyone.
 */
export default function Initiative() {
  const { initiativeId } = useParams<{ initiativeId: string }>()
  const navigate = useNavigate()
  const initiative = useInitiative(initiativeId)
  const tasks = useInitiativeTasks(initiativeId)
  const phases = useInitiativePhases(initiativeId)
  const profiles = useProfiles()
  const [searchParams, setSearchParams] = useSearchParams()
  const scopedOwnerId = searchParams.get('owner')
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [view, setView] = useState<InitiativeView>(readView)
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null)
  // One banner for every row- and header-level write failure: a write refused
  // by RLS comes back as a thrown PermissionError, and it has to land
  // somewhere visible rather than dying in the mutation.
  const [actionError, setActionError] = useState<string | null>(null)

  const rows = useMemo(() => tasks.data ?? [], [tasks.data])
  const phaseRows = useMemo(() => phases.data ?? [], [phases.data])

  // Default to the first phase once they load; keep the selection if it still exists.
  useEffect(() => {
    if (phaseRows.length === 0) {
      setSelectedPhaseId(null)
      return
    }
    setSelectedPhaseId((current) =>
      current && phaseRows.some((p) => p.id === current) ? current : phaseRows[0].id
    )
  }, [phaseRows])

  const owners = useMemo(() => {
    const byId = new Map<string, PersonRef>()
    for (const task of rows) {
      for (const owner of [task.owner, ...task.subtasks.map((s) => s.owner)]) {
        if (owner && !byId.has(owner.id)) byId.set(owner.id, owner)
      }
    }
    return [...byId.values()]
  }, [rows])

  // A top-level task survives the scope when the person owns it or owns at
  // least one of its subtasks; a surviving task shows only that person's
  // subtasks, because the scope's whole point is one owner's slice. The SUB
  // count stays the task's true `done/total` — it describes the task, not the
  // scope — so a kept parent never loses the roll-up that warns of a holdup
  // inside it.
  const visibleRows = useMemo<TaskRow[]>(() => {
    if (!scopedOwnerId) return rows
    return rows.flatMap((task) => {
      const own = task.owner_id === scopedOwnerId
      const subs = task.subtasks.filter((s) => s.owner_id === scopedOwnerId)
      if (!own && subs.length === 0) return []
      return [{ ...task, subtasks: subs }]
    })
  }, [rows, scopedOwnerId])

  const phaseFilteredRows = useMemo<TaskRow[]>(() => {
    if (!selectedPhaseId) return visibleRows
    return visibleRows.filter((task) => task.phase_id === selectedPhaseId)
  }, [visibleRows, selectedPhaseId])

  const chooseView = (next: InitiativeView) => {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // Device preference only.
    }
  }

  const setScope = (ownerId: string | null) => {
    // `replace`: scoping is a lens on the current view, not a navigation —
    // the Back button should leave the page, not step through scope clicks.
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (ownerId) next.set('owner', ownerId)
        else next.delete('owner')
        return next
      },
      { replace: true }
    )
  }

  if (initiative.isLoading || tasks.isLoading || phases.isLoading) return <PageState>Loading…</PageState>
  if (initiative.error) return <PageState>{errorText(initiative.error)}</PageState>
  if (tasks.error) return <PageState>{errorText(tasks.error)}</PageState>
  if (phases.error) return <PageState>{errorText(phases.error)}</PageState>
  if (!initiative.data) {
    return (
      <PageState>
        That initiative no longer exists.{' '}
        <Link to="/" className="text-primary hover:underline">
          Back to Priorities
        </Link>
      </PageState>
    )
  }

  const row = initiative.data
  const scopedName = scopedOwnerId
    ? (profiles.data?.find((p) => p.id === scopedOwnerId)?.name ?? null)
    : null
  const ownerScopeEmpty = Boolean(scopedOwnerId) && visibleRows.length === 0
  // Phases always exist once loaded; render the board even when the selected
  // phase has no tasks yet (e.g. a phase just created).
  const showTaskBoard = !ownerScopeEmpty && phaseRows.length > 0

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <InitiativeHeader
        initiative={row}
        owners={owners}
        scopedOwnerId={scopedOwnerId}
        onScope={setScope}
        view={view}
        onViewChange={chooseView}
        showViewToggle={showTaskBoard}
        onDeleted={() => navigate('/', { replace: true })}
        onError={setActionError}
      />

      {actionError && (
        <div className="mb-4">
          <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
        </div>
      )}

      {phaseRows.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <PhaseBar
            initiativeId={row.id}
            phases={phaseRows}
            tasks={rows}
            selectedPhaseId={selectedPhaseId}
            onSelectPhase={setSelectedPhaseId}
            onError={setActionError}
          />
          <Button
            size="sm"
            className="h-8 shrink-0 gap-1.5 rounded-full"
            onClick={() => setNewTaskOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add task
          </Button>
        </div>
      )}

      {ownerScopeEmpty ? (
        <PageState>
          Nothing here is assigned to {scopedName ?? 'that person'}.{' '}
          <button type="button" onClick={() => setScope(null)} className="text-primary hover:underline">
            Show everyone
          </button>
        </PageState>
      ) : showTaskBoard ? (
        <div key={view} className="connect-pop">
          {view === 'table' ? (
            <TaskTable rows={phaseFilteredRows} onError={setActionError} />
          ) : (
            <TaskKanban rows={phaseFilteredRows} onError={setActionError} />
          )}
        </div>
      ) : (
        <PageState>No tasks in this initiative yet.</PageState>
      )}

      <NewTaskDialog
        open={newTaskOpen}
        onOpenChange={setNewTaskOpen}
        defaultInitiativeId={row.id}
        defaultPhaseId={selectedPhaseId ?? undefined}
      />
    </div>
  )
}
