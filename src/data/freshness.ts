// The "when is it going to be done" half of the product thesis.
//
// A due date on its own is worthless once it goes unexamined — everyone has
// seen a board full of dates nobody has looked at since the quarter started.
// What makes the date trustworthy is how recently a human confirmed it, so
// every date in the UI is rendered together with its freshness.
//
// Thresholds come from plan_v2_snapshot.md §2. Keep this the single source:
// the Snapshot table and the calendar must speak the same visual language, and
// they will drift the moment either one inlines its own copy of these rules.

export type Freshness = 'confirmed' | 'aging' | 'stale' | 'blocked' | 'none'

export const FRESH_DAYS = 7
export const AGING_DAYS = 21

const DAY_MS = 86_400_000

/** Whole days between `iso` and now. Negative means `iso` is in the future. */
export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return null
  return Math.floor((Date.now() - then) / DAY_MS)
}

/** Whole days until a `date` column (midnight-anchored). Negative means overdue. */
export function daysUntilDue(due: string | null | undefined): number | null {
  if (!due) return null
  const target = new Date(`${due}T00:00:00`).getTime()
  if (Number.isNaN(target)) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target - today.getTime()) / DAY_MS)
}

/**
 * Blocked outranks everything: a blocked task's date is not a prediction, and
 * showing it a reassuring green because someone touched it yesterday would be
 * a lie about the thing the column exists to communicate.
 *
 * Past due is stale regardless of confirmation, for the same reason — a date
 * that has already gone by is not "confirmed", it is wrong.
 */
export function freshnessOf(task: {
  status?: string | null
  due_date?: string | null
  due_confirmed_at?: string | null
}): Freshness {
  if (task.status === 'blocked') return 'blocked'
  if (!task.due_date) return 'none'

  const until = daysUntilDue(task.due_date)
  if (until !== null && until < 0) return 'stale'

  const age = daysSince(task.due_confirmed_at)
  if (age === null) return 'stale'
  if (age <= FRESH_DAYS) return 'confirmed'
  if (age <= AGING_DAYS) return 'aging'
  return 'stale'
}

const DOT: Record<Freshness, string> = {
  confirmed: 'bg-emerald-500',
  aging: 'bg-amber-500',
  stale: 'bg-red-500',
  blocked: 'bg-red-500',
  none: 'bg-slate-300 dark:bg-slate-600'
}

export const freshnessDotClass = (f: Freshness) => DOT[f]

/** Short humanised age, e.g. `2d`, `3wk`, `5mo`. */
export function shortAge(days: number): string {
  if (days <= 0) return 'today'
  if (days < 7) return `${days}d`
  if (days < 30) return `${Math.floor(days / 7)}wk`
  if (days < 365) return `${Math.floor(days / 30)}mo`
  return `${Math.floor(days / 365)}y`
}

/** The text beside the dot, e.g. `confirmed 2d`, `stale 3wk`, `never confirmed`. */
export function freshnessLabel(task: {
  status?: string | null
  due_date?: string | null
  due_confirmed_at?: string | null
}): string {
  const f = freshnessOf(task)
  if (f === 'blocked') return 'blocked'
  if (f === 'none') return 'no date'

  const until = daysUntilDue(task.due_date)
  if (until !== null && until < 0) return `overdue ${shortAge(-until)}`

  const age = daysSince(task.due_confirmed_at)
  if (age === null) return 'never confirmed'
  return `${f === 'confirmed' ? 'confirmed' : f} ${shortAge(age)}`
}

/**
 * A handoff's deadline as both regions see it, e.g.
 * `Aug 18, 09:00 UK · 04:00 US`.
 *
 * Two clocks rather than one, because "due before the next working period" is
 * the question a UK/US handoff is actually asking (PRD §8.2) and a single
 * viewer-local time makes the other side do the arithmetic — which is where an
 * overnight gap starts getting read as somebody being late.
 *
 * Lives here with the rest of the date reasoning rather than in
 * `data/workAreas.ts`: `INVARIANTS.md` names this module the single place date
 * rules are allowed to be, and a second timestamp formatter somewhere else is
 * how the app ends up disagreeing with itself about what day it is.
 */
export function formatRegionTime(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return '—'
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return '—'
  return at.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone
  })
}

export function formatRegionDate(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return '—'
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return '—'
  return at.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone
  })
}

/** `2h from now`, `3d from now`, `4h ago` — the urgency of a handoff deadline. */
export function relativeToNow(iso: string | null | undefined): string | null {
  if (!iso) return null
  const at = new Date(iso).getTime()
  if (Number.isNaN(at)) return null
  const diffMinutes = Math.round((at - Date.now()) / 60_000)
  const magnitude = Math.abs(diffMinutes)
  const amount =
    magnitude < 60
      ? `${magnitude}m`
      : magnitude < 60 * 24
        ? `${Math.round(magnitude / 60)}h`
        : `${Math.round(magnitude / (60 * 24))}d`
  if (magnitude < 2) return 'now'
  return diffMinutes >= 0 ? `in ${amount}` : `${amount} overdue`
}

/** `Aug 12` / `Aug 12 2027` when the year differs from today's. */
export function formatDue(due: string | null | undefined): string {
  if (!due) return '—'
  const d = new Date(`${due}T00:00:00`)
  if (Number.isNaN(d.getTime())) return '—'
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  })
}
