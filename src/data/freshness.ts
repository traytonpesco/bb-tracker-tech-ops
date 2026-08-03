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
