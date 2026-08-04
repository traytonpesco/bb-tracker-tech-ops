import { Link } from 'react-router-dom'
import { CalendarCheck2, ChevronLeft, Loader2, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import DocChips from '@/components/documents/DocChips'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { LeadPicker } from '@/components/priorities/LeadPicker'
import { useAuth } from '@/lib/auth'
import { useConfirmInitiativeDueDate } from '@/data/mutations'
import { formatDue } from '@/data/freshness'
import type { InitiativeRow, PersonRef } from '@/data/queries'
import { errorMessage } from '@/components/task/fields'
import { DueCell, PersonCell, RiskCell } from '@/routes/cells'

interface InitiativeHeaderProps {
  initiative: InitiativeRow
  /** Everyone who owns at least one task or subtask in this initiative. */
  owners: PersonRef[]
  /** The transient owner scope (`?owner=`): scopes the table to one person. */
  scopedOwnerId: string | null
  onScope: (ownerId: string | null) => void
  onNewTask: () => void
  /** Mutation failures surface in the route's single banner, above the table. */
  onError: (message: string | null) => void
}

/** The `/i/:id` header block (plan §8 Journey 2): identity on the first line,
 *  accountability, progress, date, documents and risk on the second. */
export function InitiativeHeader({
  initiative: row,
  owners,
  scopedOwnerId,
  onScope,
  onNewTask,
  onError
}: InitiativeHeaderProps) {
  const { profile } = useAuth()
  const { openDocument } = useDocumentPanel()
  const confirmDue = useConfirmInitiativeDueDate()
  const isAdmin = Boolean(profile?.is_admin)

  // Every write on `initiatives` is admin-only in the database, so a member
  // never sees the confirm affordance — offering it would be offering a
  // guaranteed refusal.
  const canConfirm = isAdmin && Boolean(row.due_date)

  const confirm = () => {
    onError(null)
    confirmDue.mutate(row.id, { onError: (err) => onError(errorMessage(err)) })
  }

  return (
    <header className="mb-5">
      <Link
        to="/"
        className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary hover:underline"
      >
        <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
        Priorities
      </Link>

      <div className="mt-2 flex items-start justify-between gap-4">
        <h1 className="flex min-w-0 items-center gap-2 text-xl font-bold tracking-tight">
          <span
            className="h-5 w-1.5 shrink-0 rounded-full"
            style={{ background: row.color }}
            aria-hidden
          />
          <span className="truncate">{row.name}</span>
        </h1>
        <Button size="sm" className="h-9 shrink-0 gap-1.5 rounded-full" onClick={onNewTask}>
          <Plus className="h-4 w-4" aria-hidden />
          Task
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-slate-600 dark:text-slate-400">
        <span className="flex items-center gap-2">
          <span className="text-slate-400 dark:text-slate-500">Lead</span>
          {isAdmin ? (
            row.lead ? (
              // Same split as the `/` LEAD cell (plan §11.3): the person
              // navigates, the chevron edits, siblings never nested.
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
        </span>
        <span className="tabular-nums">
          {row.tasksDone} of {row.tasksTotal} done
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-slate-400 dark:text-slate-500">due</span>
          <DueCell due_date={row.due_date} due_confirmed_at={row.due_confirmed_at} />
          {canConfirm && (
            <button
              type="button"
              onClick={confirm}
              disabled={confirmDue.isPending}
              title={`Re-confirm ${formatDue(row.due_date)} without changing it`}
              className="flex items-center gap-1 rounded px-1 py-px text-[11px] font-semibold uppercase tracking-wide text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 disabled:opacity-50 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-300"
            >
              {confirmDue.isPending ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : (
                <CalendarCheck2 className="h-3 w-3" aria-hidden />
              )}
              Confirm
            </button>
          )}
        </span>
        <span className="flex items-center gap-2">
          <DocChips
            documents={row.documents}
            onOpen={(doc) => openDocument(doc.id)}
            onOpenAll={() => {
              const first = row.documents[3]
              if (first) openDocument(first.id)
            }}
          />
          {row.documents.length > 0 && (
            <span className="tabular-nums text-slate-400 dark:text-slate-500">
              {row.documents.length} doc{row.documents.length === 1 ? '' : 's'}
            </span>
          )}
        </span>
        <RiskCell
          count={row.riskCount}
          done={row.tasksTotal > 0 && row.tasksDone === row.tasksTotal}
        />
      </div>

      {/* The transient owner scope (plan §11.2): a scope you pick up and put
          down, not a filter you save — it lives in `?owner=` so it is
          linkable, and is deliberately not persisted. */}
      {(owners.length > 0 || scopedOwnerId) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Scope tasks to one owner">
          {owners.map((owner) => {
            const active = scopedOwnerId === owner.id
            const name = owner.name || owner.email
            return (
              <button
                key={owner.id}
                type="button"
                onClick={() => onScope(active ? null : owner.id)}
                aria-pressed={active}
                aria-label={active ? `Clear the scope — show everyone's work` : `Only ${name}'s work`}
                title={active ? `Clear the scope — show everyone's work` : `Only ${name}'s work`}
                className={cn(
                  'rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'ring-2 ring-primary ring-offset-1 ring-offset-white dark:ring-offset-slate-950'
                    : 'opacity-70 hover:opacity-100'
                )}
              >
                <Avatar name={name} size={24} title={name} />
              </button>
            )
          })}
          {scopedOwnerId && (
            <button
              type="button"
              onClick={() => onScope(null)}
              className="flex items-center gap-1 rounded-full px-2 py-1 text-[12px] text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200"
            >
              <X className="h-3 w-3" aria-hidden />
              Clear
            </button>
          )}
        </div>
      )}
    </header>
  )
}

export default InitiativeHeader
