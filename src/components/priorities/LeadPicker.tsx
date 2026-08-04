// The lead picker (plan §11.3) — the editing half of the gesture split.
// The avatar and the name navigate to the person's lens (§11.2); this chevron
// opens the picker. The two are siblings rendered by the caller, never nested,
// so a click on the person always navigates and a click on the picker never
// does.
//
// Admin-only by placement: callers render this only for admins, because every
// write to `initiatives` is admin-only in the database (plan §4). A refused
// write still has to be survivable — `useUpdateInitiative` routes the silent
// `200 []` through `requireRows`, and the thrown PermissionError lands in the
// caller's banner via `onError`.
//
// "No lead" is a first-class option: the column is nullable because leadless
// is a legitimate state leadership needs to see (plan §2), and without an
// unassign option it would be unreachable after the first assignment.

import { useState } from 'react'
import { Check, ChevronDown, Loader2, Plus, UserX } from 'lucide-react'
import Avatar from '@/components/Avatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { errorMessage } from '@/components/task/fields'
import { useUpdateInitiative } from '@/data/mutations'
import { useProfiles, type PersonRef } from '@/data/queries'

const rowClass =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-slate-700 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-slate-100'

interface LeadPickerProps {
  initiativeId: string
  lead: PersonRef | null
  /** Mutation failures surface in the route's single banner. */
  onError: (message: string | null) => void
}

export function LeadPicker({ initiativeId, lead, onError }: LeadPickerProps) {
  const [open, setOpen] = useState(false)
  const { data: people = [] } = useProfiles()
  const update = useUpdateInitiative()

  const choose = (ownerId: string | null) => {
    setOpen(false)
    if (ownerId === (lead?.id ?? null)) return
    onError(null)
    update.mutate(
      { id: initiativeId, patch: { owner_id: ownerId } },
      { onError: (err) => onError(errorMessage(err)) }
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {lead ? (
          // Revealed on hover of the caller's `group` wrapper, and always
          // present on keyboard focus or while open — an affordance that only
          // appears under a mouse is invisible to keyboard users.
          <button
            type="button"
            aria-label={`Change lead (currently ${lead.name || lead.email})`}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-900/5 hover:text-slate-700 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 data-[state=open]:opacity-100 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            {update.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>
        ) : (
          // No lead means nothing to navigate to, so the empty state carries
          // the whole affordance (plan §11.3) — a member gets the quiet
          // `— no lead` from `PersonCell` instead.
          <button
            type="button"
            className="flex items-center gap-1 rounded px-1 py-px text-[13px] text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-500 dark:hover:bg-white/10"
          >
            {update.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden />
            )}
            Assign lead
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-1">
        <p className="px-2 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
          Lead
        </p>
        <ul className="flex flex-col gap-px">
          <li>
            <button type="button" onClick={() => choose(null)} className={rowClass}>
              <UserX className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-left">No lead</span>
              {!lead && <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />}
            </button>
          </li>
          {people.map((person) => (
            <li key={person.id}>
              <button type="button" onClick={() => choose(person.id)} className={rowClass}>
                <Avatar name={person.name || person.email} size={20} title={person.email} />
                <span className="min-w-0 flex-1 truncate text-left">
                  {person.name || person.email}
                </span>
                {lead?.id === person.id && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                )}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

export default LeadPicker
