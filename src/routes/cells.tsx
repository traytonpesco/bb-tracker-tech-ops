// Scaffolding for the three MVP routes: the cells they share, kept in one place
// so `/` and `/i/:id` render a date, a lead and a progress bar identically.
//
// Deliberately plain. These exist so the routes are correct and readable while
// the real visual design (plan §8's density, the ranked-table treatment) is
// built on top; replacing the markup here should not require touching a query.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { formatDue, freshnessDotClass, freshnessLabel, freshnessOf } from '@/data/freshness'
import type { PersonRef } from '@/data/queries'

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <span className="flex items-center gap-2">
      <span
        className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        role="img"
        aria-label={`${done} of ${total} done`}
      >
        <span
          className="block h-full rounded-full bg-slate-900 dark:bg-slate-100"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="tabular-nums text-slate-600 dark:text-slate-400">
        {done}/{total}
      </span>
    </span>
  )
}

/**
 * A date is never shown without its freshness — that pairing is the point of
 * `due_confirmed_at` (plan §1). `blocked` replaces the date entirely, because a
 * blocked task's date is not a prediction.
 */
export function DueCell({
  status,
  due_date,
  due_confirmed_at
}: {
  status?: string | null
  due_date: string | null
  due_confirmed_at: string | null
}) {
  const target = { status, due_date, due_confirmed_at }
  const freshness = freshnessOf(target)

  if (freshness === 'blocked') {
    return (
      <span className="rounded px-1 py-px text-[10px] font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
        blocked
      </span>
    )
  }
  if (!due_date) return <span className="text-slate-300 dark:text-slate-600">—</span>

  return (
    <span className="flex items-center gap-1.5" title={freshnessLabel(target)}>
      <span className={cn('h-2 w-2 shrink-0 rounded-full', freshnessDotClass(freshness))} aria-hidden />
      <span className="tabular-nums">{formatDue(due_date)}</span>
    </span>
  )
}

/** `— no lead` rather than a blank: an initiative with nobody in charge of it is
 *  a thing leadership needs to be able to see (plan §2).
 *
 *  The avatar and the name are one link to the person's lens (plan §11.2) —
 *  never a nested control. An editing affordance (the admin's lead picker,
 *  plan §11.3) is rendered by the caller as a *sibling*, so a click on the
 *  person always navigates and a click on the picker never does. */
export function PersonCell({ person, fallback }: { person: PersonRef | null; fallback: string }) {
  if (!person) {
    return <span className="text-slate-400 dark:text-slate-500">— {fallback}</span>
  }
  const name = person.name || person.email
  return (
    <Link
      to={`/who/${person.id}`}
      title={`${name}'s work`}
      className="flex min-w-0 items-center gap-2 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Avatar name={name} size={20} title={person.email} />
      <span className="truncate">{name}</span>
    </Link>
  )
}

/** Quiet when zero — a risk count that is always on stops being read. */
export function RiskCell({ count, done }: { count: number; done?: boolean }) {
  if (count > 0) {
    return (
      <span className="font-semibold text-red-600 dark:text-red-400">
        !{count} <span className="font-normal">at risk</span>
      </span>
    )
  }
  if (done) return <span className="text-emerald-600 dark:text-emerald-400">done</span>
  return <span className="text-slate-300 dark:text-slate-600">—</span>
}

export function PageState({ children }: { children: ReactNode }) {
  return (
    <p className="px-6 py-10 text-sm text-slate-500 dark:text-slate-400">{children}</p>
  )
}

export function errorText(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Something went wrong.'
}

export const headClass =
  'h-9 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500'
export const cellClass = 'px-3 py-2.5 align-middle text-[13.5px]'

/** Muted rank number — matches the RK column on `/` (plan §8). */
export function RankMark({ rank }: { rank: number }) {
  return (
    <span className="inline-flex w-5 shrink-0 justify-center tabular-nums text-slate-400 dark:text-slate-500">
      {rank}
    </span>
  )
}
