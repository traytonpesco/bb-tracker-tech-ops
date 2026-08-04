// The Journey 1 table itself (plan §8). Two row flavours: a member gets a
// static read, an admin gets the drag handle in RK — ranking is the one
// privileged verb in the product (plan §1), and it lives entirely in that
// column. Everything else on the row is identical for both, so the cells are
// shared below rather than forked per role.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import DocChips from '@/components/documents/DocChips'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { LeadPicker } from '@/components/priorities/LeadPicker'
import type { InitiativeRow } from '@/data/queries'
import {
  DueCell,
  PersonCell,
  ProgressBar,
  RiskCell,
  cellClass,
  headClass
} from '@/routes/cells'

// More air than the shared scaffold: this table is read from across a room,
// not scanned like the task table one click in (plan §8).
const rowCell = cn(cellClass, 'py-4')

interface PrioritiesTableProps {
  rows: InitiativeRow[]
  isAdmin: boolean
  dragDisabled: boolean
  onReorder: (orderedIds: string[]) => void
  /** Lead-write failures surface in the route's single banner. */
  onError: (message: string | null) => void
}

export function PrioritiesTable({ rows, isAdmin, dragDisabled, onReorder, onError }: PrioritiesTableProps) {
  const ids = rows.map((row) => row.id)
  const sensors = useSensors(
    // A few pixels of travel before a drag starts keeps a sloppy click on the
    // handle from lifting the row.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from < 0 || to < 0) return
    onReorder(arrayMove(ids, from, to))
  }

  const header = (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead className={cn(headClass, 'w-14')}>RK</TableHead>
        <TableHead className={headClass}>Initiative</TableHead>
        <TableHead className={headClass}>Lead</TableHead>
        <TableHead className={headClass}>Tasks</TableHead>
        <TableHead className={headClass}>Due</TableHead>
        <TableHead className={headClass}>Docs</TableHead>
        <TableHead className={cn(headClass, 'text-right')}>Risk</TableHead>
      </TableRow>
    </TableHeader>
  )

  if (!isAdmin) {
    return (
      <Table>
        {header}
        <TableBody>
          {rows.map((row, index) => (
            <PriorityRow key={row.id} row={row} rank={index + 1} />
          ))}
        </TableBody>
      </Table>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <Table>
          {header}
          <TableBody>
            {rows.map((row, index) => (
              <SortablePriorityRow
                key={row.id}
                row={row}
                rank={index + 1}
                disabled={dragDisabled}
                onError={onError}
              />
            ))}
          </TableBody>
        </Table>
      </SortableContext>
    </DndContext>
  )
}

// The stored `position` can tie or skip — it has no unique constraint (plan
// §4) — so RK shows the rendered order, never the stored number.
function RankCell({ rank, handle }: { rank: number; handle?: ReactNode }) {
  return (
    <TableCell className={cn(rowCell, 'tabular-nums text-slate-400 dark:text-slate-500')}>
      <span className="flex items-center gap-1">
        {handle}
        {rank}
      </span>
    </TableCell>
  )
}

function PriorityRow({ row, rank }: { row: InitiativeRow; rank: number }) {
  return (
    <TableRow>
      <RankCell rank={rank} />
      <Cells row={row} />
    </TableRow>
  )
}

function SortablePriorityRow({
  row,
  rank,
  disabled,
  onError
}: {
  row: InitiativeRow
  rank: number
  disabled?: boolean
  onError: (message: string | null) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: row.id,
    disabled
  })

  const handle = (
    <button
      type="button"
      aria-label={`Drag to reorder ${row.name}`}
      className="-ml-1 cursor-grab rounded p-0.5 text-slate-300 transition-colors hover:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400"
      {...attributes}
      {...listeners}
    >
      <GripVertical className="h-3.5 w-3.5" aria-hidden />
    </button>
  )

  return (
    <TableRow
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && 'relative z-10 bg-background shadow-md hover:bg-transparent')}
    >
      <RankCell rank={rank} handle={handle} />
      {/* The sortable listeners live on the drag handle alone, so the lead
          picker's chevron below is an ordinary button: it can neither start
          a drag nor be swallowed by one. */}
      <Cells row={row} isAdmin onError={onError} />
    </TableRow>
  )
}

function Cells({
  row,
  isAdmin = false,
  onError
}: {
  row: InitiativeRow
  isAdmin?: boolean
  onError?: (message: string | null) => void
}) {
  const { openDocument } = useDocumentPanel()
  return (
    <>
      <TableCell className={rowCell}>
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-4 w-1 shrink-0 rounded-full"
            style={{ background: row.color }}
            aria-hidden
          />
          <Link
            to={`/i/${row.id}`}
            className="truncate font-medium text-primary hover:underline"
          >
            {row.name}
          </Link>
        </span>
      </TableCell>
      <TableCell className={rowCell}>
        {isAdmin && onError ? (
          row.lead ? (
            // One target, one gesture (plan §11.3): the person navigates, the
            // chevron edits, and the two are siblings in a `group` so the
            // chevron can appear on hover without ever nesting inside the link.
            <span className="group flex min-w-0 items-center gap-1">
              <PersonCell person={row.lead} fallback="no lead" />
              <LeadPicker initiativeId={row.id} lead={row.lead} onError={onError} />
            </span>
          ) : (
            <LeadPicker initiativeId={row.id} lead={null} onError={onError} />
          )
        ) : (
          <PersonCell person={row.lead} fallback="no lead" />
        )}
      </TableCell>
      <TableCell className={cn(rowCell, 'whitespace-nowrap')}>
        <ProgressBar done={row.tasksDone} total={row.tasksTotal} />
      </TableCell>
      <TableCell className={cn(rowCell, 'whitespace-nowrap')}>
        <DueCell due_date={row.due_date} due_confirmed_at={row.due_confirmed_at} />
      </TableCell>
      <TableCell className={rowCell}>
        <DocChips
          documents={row.documents}
          onOpen={(doc) => openDocument(doc.id)}
          onOpenAll={() => {
            // +N opens the first document that did not fit inline.
            const first = row.documents[3]
            if (first) openDocument(first.id)
          }}
        />
      </TableCell>
      <TableCell className={cn(rowCell, 'whitespace-nowrap text-right')}>
        <RiskCell
          count={row.riskCount}
          done={row.tasksTotal > 0 && row.tasksDone === row.tasksTotal}
        />
      </TableCell>
    </>
  )
}
