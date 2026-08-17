// Field controls shared by the slide-over and the create dialog, so a task
// looks the same wherever it is being edited.

import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { InitiativeRef, PersonRef } from '@/data/queries'
import { WORK_AREAS, workAreaMeta, type WorkArea } from '@/data/workAreas'

export type TaskStatus = 'todo' | 'doing' | 'blocked' | 'done'

export const STATUSES: Array<{ id: TaskStatus; label: string; dot: string; active: string }> = [
  {
    id: 'todo',
    label: 'To do',
    dot: 'bg-slate-400',
    active: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
  },
  {
    id: 'doing',
    label: 'Doing',
    dot: 'bg-primary',
    active: 'bg-primary text-primary-foreground'
  },
  {
    id: 'done',
    label: 'Done',
    dot: 'bg-emerald-500',
    active: 'bg-emerald-600 text-white'
  },
  {
    id: 'blocked',
    label: 'Blocked',
    dot: 'bg-red-500',
    active: 'bg-red-600 text-white'
  }
]

export const statusMeta = (id: string) => STATUSES.find((s) => s.id === id) ?? STATUSES[0]

/** Radix Select rejects an empty string value, so "nobody" needs a sentinel. */
export const UNASSIGNED = '__unassigned__'

export const fieldLabelClass =
  'text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400'

export const controlClass =
  'h-9 rounded-lg border-slate-300 text-[13.5px] dark:border-slate-700 dark:bg-slate-900'

export function StatusPicker({
  value,
  onChange,
  disabled
}: {
  value: TaskStatus
  onChange: (next: TaskStatus) => void
  disabled?: boolean
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Status"
      className="inline-flex w-full gap-1 rounded-xl border border-slate-200 bg-slate-900/[0.035] p-1 dark:border-slate-800 dark:bg-white/[0.045]"
    >
      {STATUSES.map((s) => {
        const selected = s.id === value
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-60',
              selected
                ? cn(s.active, 'shadow-sm')
                : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
            )}
            onClick={() => onChange(s.id)}
          >
            <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', selected ? 'bg-current' : s.dot)} />
            {s.label}
          </button>
        )
      })}
    </div>
  )
}

export function OwnerSelect({
  value,
  people,
  onChange,
  disabled,
  compact,
  allowUnassigned = true
}: {
  value: string | null
  people: PersonRef[]
  onChange: (next: string | null) => void
  disabled?: boolean
  /** Smaller trigger for inline rows (subtask list, add composer). */
  compact?: boolean
  /** When false, the picker requires a person — used for new subtasks. */
  allowUnassigned?: boolean
}) {
  const selected = people.find((p) => p.id === value) ?? null
  return (
    <Select
      value={value ?? UNASSIGNED}
      disabled={disabled}
      onValueChange={(next) => onChange(next === UNASSIGNED ? null : next)}
    >
      {/* A div, not a span: the trigger's `[&>span]:line-clamp-1` would turn a
          span wrapper into a -webkit-box and collapse the flex row. */}
      <SelectTrigger
        className={cn(
          controlClass,
          'gap-2',
          compact && 'h-8 w-[9.5rem] shrink-0 px-2 text-[13px]'
        )}
        aria-label="Owner"
      >
        <div className="flex min-w-0 items-center gap-2 truncate">
          <Avatar name={selected?.name} size={20} title={selected?.name ?? 'Unassigned'} />
          {!compact && <SelectValue />}
          {compact && (
            <span className="truncate">{selected?.name || selected?.email || 'Owner'}</span>
          )}
        </div>
      </SelectTrigger>
      <SelectContent>
        {allowUnassigned && <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>}
        {people.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name || p.email}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function InitiativeSelect({
  value,
  initiatives,
  onChange,
  disabled,
  placeholder = 'Pick an initiative'
}: {
  value: string | null
  initiatives: InitiativeRef[]
  onChange: (next: string) => void
  disabled?: boolean
  placeholder?: string
}) {
  const selected = initiatives.find((i) => i.id === value) ?? null
  return (
    <Select value={value ?? undefined} disabled={disabled} onValueChange={onChange}>
      <SelectTrigger className={cn(controlClass, 'gap-2')} aria-label="Initiative">
        <div className="flex min-w-0 items-center gap-2 truncate">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: selected?.color ?? '#cbd5e1' }}
          />
          {/* Explicit children: otherwise Radix echoes the item's own markup
              and the trigger renders a second colour dot. */}
          <SelectValue placeholder={placeholder}>{selected?.name}</SelectValue>
        </div>
      </SelectTrigger>
      <SelectContent>
        {initiatives.map((i) => (
          <SelectItem key={i.id} value={i.id}>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: i.color }} />
              {i.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * The controlled work-area vocabulary (PRD §6). Any member may move a task
 * between areas, and doing so never touches the owner — so this is a plain
 * select beside Owner, not a guarded control. A task always has an area (the
 * column is NOT NULL), so there is no "unset" sentinel here.
 */
export function WorkAreaSelect({
  value,
  onChange,
  disabled,
  compact
}: {
  value: WorkArea
  onChange: (next: WorkArea) => void
  disabled?: boolean
  compact?: boolean
}) {
  const selected = workAreaMeta(value)
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as WorkArea)}>
      <SelectTrigger
        className={cn(controlClass, 'gap-2', compact && 'h-8 px-2 text-[13px]')}
        aria-label="Work area"
      >
        <SelectValue>{selected?.short}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {WORK_AREAS.map((area) => (
          <SelectItem key={area.id} value={area.id} title={area.blurb}>
            {area.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Mutations reject an RLS-blocked write as PermissionError rather than letting
 * a `200 []` read as success, so every caller has something real to show.
 */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Something went wrong. Try again.'
}

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
    >
      <span className="min-w-0 flex-1">{message}</span>
      <button
        type="button"
        className="shrink-0 text-[11px] font-semibold uppercase tracking-wide opacity-70 hover:opacity-100"
        onClick={onDismiss}
      >
        Dismiss
      </button>
    </div>
  )
}
