import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { phaseIsComplete } from '@/data/derive'
import { useReorderPhases } from '@/data/mutations'
import { queryKeys, type PhaseRow, type TaskRow } from '@/data/queries'
import { errorMessage } from '@/components/task/fields'
import { NewPhaseDialog } from './NewPhaseDialog'

interface PhaseBarProps {
  initiativeId: string
  phases: PhaseRow[]
  tasks: TaskRow[]
  selectedPhaseId: string | null
  onSelectPhase: (phaseId: string) => void
  onError: (message: string | null) => void
}

// Mirrors PrioritiesTable's drag: `items` comes straight from props (no local
// order state to fall out of sync), and the pill itself carries the
// transform/transition — no DragOverlay — so it slides in place instead of
// floating a copy under the cursor.
export function PhaseBar({
  initiativeId,
  phases,
  tasks,
  selectedPhaseId,
  onSelectPhase,
  onError
}: PhaseBarProps) {
  const qc = useQueryClient()
  const reorder = useReorderPhases()
  const phasesQueryKey = useMemo(
    () => [...queryKeys.phases, initiativeId] as const,
    [initiativeId]
  )
  const [newPhaseOpen, setNewPhaseOpen] = useState(false)

  const ids = phases.map((p) => p.id)

  const completionById = useMemo(() => {
    const flat = tasks.flatMap((t) => [t, ...t.subtasks])
    return new Map(phases.map((p) => [p.id, phaseIsComplete(p.id, flat)]))
  }, [phases, tasks])

  const sensors = useSensors(
    // A few pixels of travel before a drag starts keeps a sloppy click on the
    // handle from lifting the pill.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from < 0 || to < 0) return

    const nextIds = arrayMove(ids, from, to)
    const byId = new Map(phases.map((p) => [p.id, p]))
    qc.setQueryData<PhaseRow[]>(
      phasesQueryKey,
      nextIds.map((id, index) => ({ ...byId.get(id)!, position: index + 1 }))
    )

    const snapshot = phases
    onError(null)
    reorder.mutate(
      { initiativeId, orderedIds: nextIds },
      {
        onError: (err) => {
          qc.setQueryData(phasesQueryKey, snapshot)
          onError(errorMessage(err))
        }
      }
    )
  }

  if (phases.length === 0) return null

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToHorizontalAxis]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
          <div
            className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Initiative phases"
          >
            {phases.map((phase) => (
              <SortablePhasePill
                key={phase.id}
                phase={phase}
                selected={phase.id === selectedPhaseId}
                complete={completionById.get(phase.id) ?? false}
                onSelect={() => onSelectPhase(phase.id)}
              />
            ))}
            <button
              type="button"
              onClick={() => setNewPhaseOpen(true)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
              aria-label="Add phase"
            >
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </SortableContext>
      </DndContext>

      <NewPhaseDialog
        open={newPhaseOpen}
        onOpenChange={setNewPhaseOpen}
        initiativeId={initiativeId}
        onCreated={onSelectPhase}
      />
    </>
  )
}

function PhasePill({
  phase,
  selected,
  complete,
  isDragging,
  dragHandleProps,
  onSelect
}: {
  phase: PhaseRow
  selected: boolean
  complete: boolean
  isDragging?: boolean
  dragHandleProps?: Record<string, unknown>
  onSelect?: () => void
}) {
  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border text-sm font-medium transition-colors',
        selected
          ? 'border-border bg-background text-foreground shadow-sm'
          : 'border-transparent bg-muted/60 text-muted-foreground hover:bg-muted',
        isDragging && 'cursor-grabbing bg-background shadow-lg ring-2 ring-primary/20'
      )}
    >
      <button
        type="button"
        className="inline-flex h-8 touch-none cursor-grab items-center px-1.5 text-muted-foreground/70 active:cursor-grabbing"
        aria-label={`Drag to reorder ${phase.name}`}
        {...dragHandleProps}
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden />
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        onClick={onSelect}
        className={cn(
          'h-8 pr-3.5 pl-0.5',
          complete && 'line-through decoration-muted-foreground/70'
        )}
      >
        {phase.name}
      </button>
    </div>
  )
}

function SortablePhasePill({
  phase,
  selected,
  complete,
  onSelect
}: {
  phase: PhaseRow
  selected: boolean
  complete: boolean
  onSelect: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: phase.id
  })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('shrink-0', isDragging && 'relative z-10')}
    >
      <PhasePill
        phase={phase}
        selected={selected}
        complete={complete}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
        onSelect={onSelect}
      />
    </div>
  )
}

export default PhaseBar
