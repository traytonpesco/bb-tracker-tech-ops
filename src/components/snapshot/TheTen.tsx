import { useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { GripVertical, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DocumentRef, SnapshotTask } from '@/data/queries'
import SnapshotRow, { SnapshotHeader } from './SnapshotRow'
import { TABLE_MIN_WIDTH } from './layout'

// THE TEN — the answer to "what are the priorities". Ten slots, no more; the
// cap is a check constraint in Postgres, not a convention here.

interface TheTenProps {
  /** Ranked tasks in rank order, already narrowed by the Mine/Everyone scope. */
  tasks: SnapshotTask[]
  /** Every ranked id in rank order, ignoring the scope — what a reorder writes. */
  rankedIds: string[]
  canRank: boolean
  emptyMessage: string
  /** Reordering a filtered subset is undefined, so Mine turns dragging off. */
  reorderDisabledReason?: string
  onReorder: (orderedTaskIds: string[]) => Promise<unknown>
  onUnrank: (task: SnapshotTask) => void
  onOpenTask: (taskId: string) => void
  onOpenDocument: (doc: DocumentRef) => void
}

export default function TheTen({
  tasks,
  rankedIds,
  canRank,
  emptyMessage,
  reorderDisabledReason,
  onReorder,
  onUnrank,
  onOpenTask,
  onOpenDocument
}: TheTenProps) {
  // The drop has to land before the server answers, so the new order renders
  // from here until the refetch catches up (or the write is refused).
  const [optimisticIds, setOptimisticIds] = useState<string[] | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)

  const serverKey = rankedIds.join(',')
  useEffect(() => {
    setOptimisticIds((pending) => (pending && pending.join(',') === serverKey ? null : pending))
  }, [serverKey])

  const draggable = canRank && !reorderDisabledReason

  const ordered = useMemo(() => {
    if (!optimisticIds) return tasks
    const byId = new Map(tasks.map((t) => [t.id, t]))
    return optimisticIds.map((id) => byId.get(id)).filter((t): t is SnapshotTask => Boolean(t))
  }, [tasks, optimisticIds])

  // Rank numbers come from the authoritative order, not the row index, so a
  // scoped view still shows a task's real position (#2, #5, #7).
  const positionOf = useMemo(() => {
    const source = optimisticIds ?? rankedIds
    return new Map(source.map((id, i) => [id, i + 1]))
  }, [optimisticIds, rankedIds])

  const sensors = useSensors(
    // A few pixels of slop so clicking a row still opens the task.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over || active.id === over.id) return

    const current = optimisticIds ?? rankedIds
    const from = current.indexOf(String(active.id))
    const to = current.indexOf(String(over.id))
    if (from === -1 || to === -1) return

    const next = arrayMove(current, from, to)
    setOptimisticIds(next)
    try {
      await onReorder(next)
    } catch {
      setOptimisticIds(null)
    }
  }

  if (tasks.length === 0) {
    return (
      <section aria-labelledby="the-ten-heading">
        <TenHeading count={rankedIds.length} />
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
          {emptyMessage}
        </p>
      </section>
    )
  }

  return (
    <section aria-labelledby="the-ten-heading" className="min-w-0">
      <TenHeading count={rankedIds.length} note={canRank ? reorderDisabledReason : undefined} />
      <div className="overflow-x-auto">
        <div role="table" aria-label="The top ten priorities" className={TABLE_MIN_WIDTH}>
          <SnapshotHeader />
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis, restrictToParentElement]}
            onDragStart={(e) => setActiveId(String(e.active.id))}
            onDragCancel={() => setActiveId(null)}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={ordered.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div role="rowgroup" className="relative">
                {ordered.map((task) => (
                  <SortableTenRow
                    key={task.id}
                    task={task}
                    rank={positionOf.get(task.id) ?? null}
                    draggable={draggable}
                    canRank={canRank}
                    dragging={activeId === task.id}
                    onUnrank={onUnrank}
                    onOpenTask={onOpenTask}
                    onOpenDocument={onOpenDocument}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </div>
    </section>
  )
}

function TenHeading({ count, note }: { count: number; note?: string }) {
  return (
    <div className="mb-1 flex items-baseline gap-3">
      <h2
        id="the-ten-heading"
        className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-slate-100"
      >
        The Ten
      </h2>
      <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
        {count} of 10 slots used
      </span>
      {note && <span className="text-[11px] text-slate-400 dark:text-slate-500">{note}</span>}
    </div>
  )
}

interface SortableTenRowProps {
  task: SnapshotTask
  rank: number | null
  draggable: boolean
  canRank: boolean
  dragging: boolean
  onUnrank: (task: SnapshotTask) => void
  onOpenTask: (taskId: string) => void
  onOpenDocument: (doc: DocumentRef) => void
}

function SortableTenRow({
  task,
  rank,
  draggable,
  canRank,
  dragging,
  onUnrank,
  onOpenTask,
  onOpenDocument
}: SortableTenRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !draggable
  })

  return (
    <div
      ref={setNodeRef}
      // Vertical-only, so a plain translate covers it without pulling in
      // @dnd-kit/utilities for its scale handling.
      style={{ transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined, transition }}
      className={cn('relative', (isDragging || dragging) && 'z-10')}
    >
      <SnapshotRow
        task={task}
        rank={rank}
        dragging={isDragging}
        onOpenTask={onOpenTask}
        onOpenDocument={onOpenDocument}
        handle={
          draggable ? (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Reorder ${task.title}`}
              className="flex h-6 w-4 cursor-grab items-center justify-center rounded text-slate-300 opacity-0 transition-opacity hover:text-slate-500 focus-visible:opacity-100 group-hover:opacity-100 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400"
            >
              <GripVertical className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null
        }
        action={
          canRank ? (
            <button
              type="button"
              onClick={() => onUnrank(task)}
              aria-label={`Remove ${task.title} from the top ten`}
              title="Remove from the top ten"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 opacity-0 transition hover:bg-red-600/10 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:text-slate-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null
        }
      />
    </div>
  )
}
