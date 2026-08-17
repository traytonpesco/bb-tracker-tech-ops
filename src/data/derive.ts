// The rollups that `/`, `/i/:id` and the sidebar all have to agree on.
//
// Progress and risk are computed on read — there is no percentage column and
// there must never be one (plan §2). That makes them derivations, and a
// derivation duplicated across three screens is a derivation that drifts. So
// they live here, once, and `data/freshness.ts` stays the single source for the
// date rules underneath them.
//
// Everything below takes structural arguments rather than importing `TaskRow`,
// so `queries.ts` can call into this file while building that very type.

import { freshnessOf } from './freshness'

export interface RiskFields {
  status: string
  due_date: string | null
  due_confirmed_at: string | null
}

/**
 * Blocked, past due, or stale-dated (plan §2 RISK).
 *
 * Two boundaries worth stating, because both are places the obvious code is
 * wrong:
 *
 *  - **Done is never at risk.** `freshnessOf` reports a completed-but-overdue
 *    task as `stale`, correctly, because it is describing the date. Risk is
 *    describing the work, and finished work carries none.
 *  - **Undated is not at risk.** `freshnessOf` returns `none`, not `stale`, when
 *    there is no date at all. An undated task is a planning gap rather than a
 *    slip, and counting it here would put a permanent `!n` on any initiative
 *    with a backlog, which is how a risk count stops being read.
 */
export function isAtRisk(task: RiskFields): boolean {
  if (task.status === 'done') return false
  if (task.status === 'blocked') return true
  return freshnessOf(task) === 'stale'
}

/**
 * A top-level task is at risk when it is, **or when one of its subtasks is**.
 * Rolling the child's problem up to the parent is the point of the column:
 * the overview shows `!1` without anything being expanded, and the bug is two
 * clicks away (plan §2, §8 Journey 2).
 */
export function isTopLevelAtRisk(task: RiskFields & { subtasks?: RiskFields[] }): boolean {
  return isAtRisk(task) || (task.subtasks ?? []).some(isAtRisk)
}

/** Count of at-risk top-level tasks — an initiative's RISK cell. */
export function riskCount(topLevel: Array<RiskFields & { subtasks?: RiskFields[] }>): number {
  return topLevel.reduce((n, t) => n + (isTopLevelAtRisk(t) ? 1 : 0), 0)
}

/**
 * `done / total` over the rows handed in. Callers pass **top-level, non-archived
 * tasks only**: subtasks are excluded so a task with nine of them cannot
 * outweigh eight sibling tasks, and archived tasks are excluded so archiving is
 * a real way to take work off the board (plan §6).
 */
export function progressOf(tasks: Array<{ status: string }>): { done: number; total: number } {
  return {
    done: tasks.reduce((n, t) => n + (t.status === 'done' ? 1 : 0), 0),
    total: tasks.length
  }
}

/** True when every non-archived top-level task in the phase is done. Empty phases are not complete. */
export function phaseIsComplete(
  phaseId: string,
  tasks: Array<{ phase_id: string | null; status: string; parent_task_id: string | null }>
): boolean {
  const inPhase = tasks.filter((t) => t.parent_task_id === null && t.phase_id === phaseId)
  return inPhase.length > 0 && inPhase.every((t) => t.status === 'done')
}

/**
 * The timeline bar's two edges (plan §11.1). A typed `start_date` / `due_date`
 * wins on its own side; a missing side falls back to the earliest / latest due
 * date among the initiative's non-archived top-level tasks, so the bar draws
 * before anybody types anything. `null` when neither the initiative nor any of
 * its tasks carries a date — the row then draws no bar rather than a
 * zero-width artifact.
 *
 * `date` columns compare correctly as strings, so nothing here is parsed.
 */
export interface InitiativeSpan {
  start: string
  end: string
}

export function initiativeSpan(
  initiative: { start_date: string | null; due_date: string | null },
  topLevelTasks: Array<{ due_date: string | null }>
): InitiativeSpan | null {
  const dates = topLevelTasks
    .map((t) => t.due_date)
    .filter((d): d is string => d !== null)
    .sort()
  const start = initiative.start_date ?? dates[0] ?? null
  const end = initiative.due_date ?? dates[dates.length - 1] ?? null
  if (!start && !end) return null
  const a = start ?? end!
  const b = end ?? start!
  // A typed start can land after the derived end (and vice versa); the bar
  // spans the two known dates either way rather than inventing a width.
  return a <= b ? { start: a, end: b } : { start: b, end: a }
}

/**
 * Due date ascending with undated last, at both tiers (plan §2). `due_date` is
 * a `date` column, so its string form sorts correctly without parsing; ties
 * break by title so the order is stable across refetches.
 */
export function byDueDate<T extends { due_date: string | null; title: string }>(a: T, b: T): number {
  if (a.due_date !== b.due_date) {
    if (!a.due_date) return 1
    if (!b.due_date) return -1
    return a.due_date < b.due_date ? -1 : 1
  }
  return a.title.localeCompare(b.title)
}

/** Initiative `position` ascending, ties by name — the `/` rank order (plan §4). */
export function byInitiativeRank<
  T extends { position: number; name: string }
>(a: T, b: T): number {
  if (a.position !== b.position) return a.position - b.position
  return a.name.localeCompare(b.name)
}

/**
 * Person-lens ordering (plan §11.2): initiative rank first, then due date
 * within the same initiative.
 */
export function byInitiativeRankThenDueDate<
  T extends { initiativePosition: number; initiativeName: string; due_date: string | null; title: string }
>(a: T, b: T): number {
  const rank = byInitiativeRank(
    { position: a.initiativePosition, name: a.initiativeName },
    { position: b.initiativePosition, name: b.initiativeName }
  )
  if (rank !== 0) return rank
  return byDueDate(a, b)
}

/**
 * Personal-queue ordering for `/who`. A row somebody has dragged carries a
 * position and manual order wins outright; unordered rows fall back to the
 * implicit rule — urgent first (oldest urgent leads), then due date — so a
 * queue nobody has touched still reads in a sensible order.
 */
export function byQueue<
  T extends {
    queue_position: number | null
    urgent: boolean
    urgent_at: string | null
    due_date: string | null
    title: string
  }
>(a: T, b: T): number {
  if (a.queue_position !== b.queue_position) {
    if (a.queue_position === null) return 1
    if (b.queue_position === null) return -1
    return a.queue_position - b.queue_position
  }
  if (a.queue_position !== null) return a.title.localeCompare(b.title)
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1
  if (a.urgent && b.urgent) return (a.urgent_at ?? '').localeCompare(b.urgent_at ?? '')
  return byDueDate(a, b)
}
