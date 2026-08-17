import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck2, ChevronLeft, LayoutTemplate, Loader2, Plus, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import DocChips from '@/components/documents/DocChips'
import { NewDocumentDialog } from '@/components/documents/NewDocumentDialog'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { LeadPicker } from '@/components/priorities/LeadPicker'
import { CampaignTemplateDialog } from '@/components/initiative/CampaignTemplateDialog'
import {
  InitiativeViewToggle,
  type InitiativeView
} from '@/components/initiative/InitiativeViewToggle'
import { useAuth } from '@/lib/auth'
import { useConfirmInitiativeDueDate, useDeleteInitiative } from '@/data/mutations'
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
  view: InitiativeView
  onViewChange: (view: InitiativeView) => void
  /** Hide Table/Kanban when there is nothing to render yet. */
  showViewToggle?: boolean
  /** Called after a successful hard delete so the route can leave `/i/:id`. */
  onDeleted: () => void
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
  view,
  onViewChange,
  showViewToggle = true,
  onDeleted,
  onError
}: InitiativeHeaderProps) {
  const { profile } = useAuth()
  const { openDocument } = useDocumentPanel()
  const confirmDue = useConfirmInitiativeDueDate()
  const deleteInitiative = useDeleteInitiative()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [createDocOpen, setCreateDocOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const isAdmin = Boolean(profile?.is_admin)

  // Every write on `initiatives` is admin-only in the database, so a member
  // never sees the confirm affordance — offering it would be offering a
  // guaranteed refusal.
  const canConfirm = isAdmin && Boolean(row.due_date)

  const confirm = () => {
    onError(null)
    confirmDue.mutate(row.id, { onError: (err) => onError(errorMessage(err)) })
  }

  const remove = () => {
    onError(null)
    deleteInitiative.mutate(row.id, {
      onSuccess: () => {
        setConfirmingDelete(false)
        onDeleted()
      },
      onError: (err) => {
        setConfirmingDelete(false)
        onError(errorMessage(err))
      }
    })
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
        <div className="flex shrink-0 items-center gap-2">
          {/* The campaign template (PRD §8.5) writes ordinary phases, tasks and
              subtasks — nothing a member could not have typed — so any member
              may run it. It is a template, not a ninth kind of record. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 gap-1.5 rounded-full"
            onClick={() => setTemplateOpen(true)}
            title="Create the campaign, planogram and Design coordination tasks"
          >
            <LayoutTemplate className="h-4 w-4" aria-hidden />
            Campaign template
          </Button>
          {isAdmin && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
              onClick={() => {
                onError(null)
                setConfirmingDelete(true)
              }}
              aria-label={`Delete ${row.name}`}
              title="Delete initiative"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          )}
          {showViewToggle && (
            <InitiativeViewToggle value={view} onChange={onViewChange} />
          )}
        </div>
      </div>

      {confirmingDelete && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          <span className="min-w-0 flex-1">
            Delete “{row.name}” permanently? This also deletes its tasks
            {row.tasksTotal > 0 ? ` (${row.tasksTotal})` : ''} and documents
            {row.documents.length > 0 ? ` (${row.documents.length})` : ''}.
          </span>
          <div className="flex shrink-0 gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 rounded-lg"
              disabled={deleteInitiative.isPending}
              onClick={() => setConfirmingDelete(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-8 gap-1.5 rounded-lg"
              disabled={deleteInitiative.isPending}
              onClick={remove}
            >
              {deleteInitiative.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              )}
              Delete
            </Button>
          </div>
        </div>
      )}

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
          <button
            type="button"
            onClick={() => setCreateDocOpen(true)}
            aria-label={`New document in ${row.name}`}
            title="New document"
            className="flex items-center gap-1 rounded px-1 py-px text-[12px] font-medium text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-500 dark:hover:bg-white/10"
          >
            <Plus className="h-3 w-3" aria-hidden />
            {row.documents.length === 0 ? 'Add document' : 'New'}
          </button>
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
      <NewDocumentDialog
        open={createDocOpen}
        onOpenChange={setCreateDocOpen}
        defaultInitiativeId={row.id}
        onCreated={(doc) => openDocument(doc.id)}
      />
      <CampaignTemplateDialog
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        initiativeId={row.id}
        onError={onError}
      />
    </header>
  )
}

export default InitiativeHeader
