// The controlled vocabulary the Technical Operations extension navigates by
// (PRD §1, §8.2, §8.4). Four work areas, two regions, four handoff states, four
// issue categories — every one of them mirrored by a check constraint in
// 20260817120000_work_areas_handoffs_procedures.sql.
//
// The database is the authority; this is the client's copy of the same closed
// list, kept here rather than inlined so a fifth value cannot appear in one
// screen's dropdown and nowhere else. Tailwind class maps live beside their
// labels for the same reason `freshnessDotClass` lives in `freshness.ts`: the
// visual language is part of the vocabulary, and two copies of it drift.

export type WorkArea = 'backend' | 'visionaries' | 'project_managers' | 'operations'

export interface WorkAreaMeta {
  id: WorkArea
  label: string
  /** Room for a sidebar row and a chip; the full label is the title attribute. */
  short: string
  blurb: string
}

export const WORK_AREAS: WorkAreaMeta[] = [
  {
    id: 'backend',
    label: 'Backend Developers',
    short: 'Backend',
    blurb: 'Wire a finished app or initiative into the bb cloud and ecosystem so sales can sell it.'
  },
  {
    id: 'visionaries',
    label: 'Visionaries',
    short: 'Visionaries',
    blurb: 'Direction, commercial decisions and the routing org chart.'
  },
  {
    id: 'project_managers',
    label: 'Project Managers',
    short: 'Project mgmt',
    blurb: 'Sequencing, dates and who is waiting on whom.'
  },
  {
    id: 'operations',
    label: 'Operations',
    short: 'Operations',
    blurb: 'Machines, venues, campaigns and urgent physical issues.'
  }
]

const WORK_AREA_IDS = WORK_AREAS.map((a) => a.id)

export function isWorkArea(value: string | null | undefined): value is WorkArea {
  return typeof value === 'string' && (WORK_AREA_IDS as string[]).includes(value)
}

export function workAreaMeta(id: string | null | undefined): WorkAreaMeta | null {
  return WORK_AREAS.find((a) => a.id === id) ?? null
}

export function workAreaLabel(id: string | null | undefined): string {
  return workAreaMeta(id)?.label ?? 'No work area'
}

/** The lens URL. One spelling, so nothing hand-builds `/areas/...`. */
export function workAreaPath(id: WorkArea): string {
  return `/areas/${id}`
}

// ---------------------------------------------------------------------------
// Regions
// ---------------------------------------------------------------------------

export type Region = 'uk' | 'us'

export const REGIONS: Array<{ id: Region; label: string; timeZone: string }> = [
  { id: 'uk', label: 'UK', timeZone: 'Europe/London' },
  { id: 'us', label: 'US', timeZone: 'America/New_York' }
]

export function regionLabel(id: string | null | undefined): string {
  return REGIONS.find((r) => r.id === id)?.label ?? '—'
}

export function regionTimeZone(id: string | null | undefined): string {
  return REGIONS.find((r) => r.id === id)?.timeZone ?? 'UTC'
}

// ---------------------------------------------------------------------------
// Handoff states
//
// Handoff states, not task statuses. PRD §6 rules out "waiting for UK" and
// "with Design" as statuses precisely because they belong here.
// ---------------------------------------------------------------------------

export type HandoffState = 'sent' | 'accepted' | 'needs_clarification' | 'completed'

export interface HandoffStateMeta {
  id: HandoffState
  label: string
  /** Chip treatment; light and dark both required. */
  chip: string
  dot: string
}

export const HANDOFF_STATES: HandoffStateMeta[] = [
  {
    id: 'sent',
    label: 'Sent',
    chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    dot: 'bg-amber-500'
  },
  {
    id: 'accepted',
    label: 'Accepted',
    chip: 'bg-primary/10 text-primary',
    dot: 'bg-primary'
  },
  {
    id: 'needs_clarification',
    label: 'Needs clarification',
    chip: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    dot: 'bg-red-500'
  },
  {
    id: 'completed',
    label: 'Completed',
    chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    dot: 'bg-emerald-500'
  }
]

export function handoffStateMeta(id: string | null | undefined): HandoffStateMeta {
  return HANDOFF_STATES.find((s) => s.id === id) ?? HANDOFF_STATES[0]
}

/** `sent` and `needs_clarification` are the two that are somebody's turn. */
export function isHandoffOpen(state: string): boolean {
  return state === 'sent' || state === 'needs_clarification'
}

// ---------------------------------------------------------------------------
// Issue categories (PRD §8.4)
//
// The user picks one and the org chart proposes a destination. This is
// organisational routing and not diagnosis: nothing here infers a fault.
// ---------------------------------------------------------------------------

export type IssueCategory =
  | 'hardware_troubleshooting'
  | 'pcb_power_electrical'
  | 'commercial_decision'
  | 'other'

export const ISSUE_CATEGORIES: Array<{ id: IssueCategory; label: string; hint: string }> = [
  {
    id: 'hardware_troubleshooting',
    label: 'Hardware troubleshooting',
    hint: 'Mechanical or general hardware fault the routine did not clear.'
  },
  {
    id: 'pcb_power_electrical',
    label: 'PCB, power, electrical or embedded',
    hint: 'Board, supply, wiring or firmware.'
  },
  {
    id: 'commercial_decision',
    label: 'Commercial, venue, schedule or cost',
    hint: 'Needs a business decision rather than a repair.'
  },
  {
    id: 'other',
    label: 'Something else',
    hint: 'No category fits — routes to the Technical Operations Lead.'
  }
]

export function issueCategoryLabel(id: string | null | undefined): string {
  return ISSUE_CATEGORIES.find((c) => c.id === id)?.label ?? 'Uncategorised'
}

// ---------------------------------------------------------------------------
// Component failure log
//
// A task can record which physical component failed. The point is the pattern,
// not the repair: a row per failure lets Operations say to the factory "the
// HDMI board is the point of failure" with dates and venues attached.
// ---------------------------------------------------------------------------

export type ComponentFailure =
  | 'smartmaster_board'
  | 'hdmi_board'
  | 'power_supply'
  | 'cable'
  | 'display'
  | 'seal'
  | 'other'

export const COMPONENT_FAILURES: Array<{ id: ComponentFailure; label: string }> = [
  { id: 'smartmaster_board', label: 'SmartMaster board' },
  { id: 'hdmi_board', label: 'HDMI board' },
  { id: 'power_supply', label: 'Power supply' },
  { id: 'cable', label: 'Cable / harness' },
  { id: 'display', label: 'Display' },
  { id: 'seal', label: 'Door / seal' },
  { id: 'other', label: 'Other' }
]

export function componentFailureLabel(id: string | null | undefined): string {
  return COMPONENT_FAILURES.find((c) => c.id === id)?.label ?? 'Unspecified'
}

// ---------------------------------------------------------------------------
// Flow scale
//
// The team-update and org-chart pages speak in colour, not words. A green row
// is moving; a red row is stuck. The scale is deliberately coarse — five steps
// is enough to see where work is piling up without pretending to a precision
// the data does not have.
// ---------------------------------------------------------------------------

export type FlowLevel = 'flowing' | 'steady' | 'slowing' | 'stuck' | 'frozen'

export interface FlowMeta {
  id: FlowLevel
  label: string
  /** Tailwind classes for the bar / dot. */
  bar: string
  text: string
}

export const FLOW_LEVELS: FlowMeta[] = [
  { id: 'flowing', label: 'Flowing', bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  { id: 'steady', label: 'Steady', bar: 'bg-lime-500', text: 'text-lime-700 dark:text-lime-300' },
  { id: 'slowing', label: 'Slowing', bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
  { id: 'stuck', label: 'Stuck', bar: 'bg-orange-500', text: 'text-orange-700 dark:text-orange-300' },
  { id: 'frozen', label: 'Frozen', bar: 'bg-red-500', text: 'text-red-700 dark:text-red-300' }
]

export function flowMeta(id: FlowLevel): FlowMeta {
  return FLOW_LEVELS.find((f) => f.id === id) ?? FLOW_LEVELS[0]
}

/**
 * A task's flow is its freshness plus its status. Blocked is the one word we
 * keep, and it means exactly one thing: the owner cannot do any more on this
 * until someone else acts. Anything else is a date problem, not a blockage.
 */
export function flowOf(task: {
  status: string
  due_date: string | null
  due_confirmed_at: string | null
}): FlowLevel {
  if (task.status === 'blocked') return 'frozen'
  if (!task.due_date) return 'steady'
  const age = daysSince(task.due_confirmed_at)
  if (age === null) return 'slowing'
  if (age <= 7) return 'flowing'
  if (age <= 21) return 'steady'
  return 'stuck'
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return null
  return Math.floor((Date.now() - then) / 86_400_000)
}
