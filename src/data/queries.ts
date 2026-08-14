// Read side of the data layer. Replaces remote.js (cache map, listener sets,
// debounce timers, echo suppression, tombstones) with TanStack Query plus a
// Realtime subscription that just invalidates.
//
// Two rules the whole file exists to enforce:
//
//  1. Every shape a screen renders is assembled here, in one request per screen,
//     so a table never shows a mix of stale and fresh fields.
//  2. Derived numbers come from `data/derive.ts` and date rules from
//     `data/freshness.ts`. No component recomputes either.

import { useEffect } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { byDueDate, byInitiativeRankThenDueDate, progressOf, riskCount } from './derive'

export interface PersonRef {
  id: string
  name: string
  email: string
}

export interface InitiativeRef {
  id: string
  name: string
  color: string
}

export interface DocumentRef {
  id: string
  title: string
  format: 'md' | 'html'
}

export interface InitiativeRow {
  id: string
  name: string
  color: string
  position: number
  lead: PersonRef | null
  start_date: string | null
  due_date: string | null
  due_confirmed_at: string | null
  tasksDone: number
  tasksTotal: number
  riskCount: number
  documents: DocumentRef[]
}

export interface TaskNote {
  id: string
  task_id: string
  author_id: string
  body: string
  created_at: string
  updated_at: string
  author: PersonRef | null
}

export interface PhaseRow {
  id: string
  initiative_id: string
  name: string
  position: number
}

export interface TaskRow {
  id: string
  title: string
  notes: string
  status: 'todo' | 'doing' | 'blocked' | 'done'
  due_date: string | null
  due_confirmed_at: string | null
  archived_at: string | null
  initiative_id: string
  phase_id: string | null
  parent_task_id: string | null
  owner_id: string | null
  owner: PersonRef | null
  assigned_by: string | null
  assignedBy: PersonRef | null
  initiative: InitiativeRef | null
  documents: DocumentRef[]
  /** Always `[]` on a subtask — depth stops at two tiers of task (plan §4). */
  subtasks: TaskRow[]
  subDone: number
  subTotal: number
}

export interface DocumentRecord extends DocumentRef {
  initiative_id: string
  body: string
  updated_at: string
}

// Prefixes are load-bearing. `overview` sits under `initiatives`, and a single
// initiative sits under `overview`, so invalidating the shortest key that could
// have been affected reaches everything derived from it — the `/` table and the
// `/i/:id` header cannot end up showing different numbers for the same row.
export const queryKeys = {
  overview: ['initiatives', 'overview'] as const,
  initiative: (id: string) => ['initiatives', 'overview', id] as const,
  tasks: ['tasks'] as const,
  archivedTasks: ['tasks', 'archived'] as const,
  // Its own root, so a task edit does not drag the whole thread back over the
  // wire; a note changing is the only thing that invalidates a note list.
  notes: (taskId: string) => ['task_notes', taskId] as const,
  profiles: ['profiles'] as const,
  initiatives: ['initiatives'] as const,
  phases: ['initiative_phases'] as const,
  documents: ['documents'] as const,
  featureRequests: ['feature_requests'] as const
}

// ---------------------------------------------------------------------------
// Initiatives
// ---------------------------------------------------------------------------

// The overview row needs the lead, the initiative's own documents, and enough
// of every task to derive progress and roll up risk — so it is one request with
// three embeds rather than three requests stitched together in a component.
//
// Subtasks arrive in the same `tasks` embed: the depth trigger forces a subtask
// into its parent's initiative, so `initiative_id` is set on both tiers and the
// two are told apart by `parent_task_id` below.
const OVERVIEW_SELECT = `
  id, name, color, position, start_date, due_date, due_confirmed_at,
  lead:profiles!initiatives_owner_id_fkey(id, name, email),
  documents(id, title, format, archived_at),
  tasks(id, title, parent_task_id, status, due_date, due_confirmed_at, archived_at)
` as const

interface RawOverviewRow {
  id: string
  name: string
  color: string
  position: number
  start_date: string | null
  due_date: string | null
  due_confirmed_at: string | null
  lead: PersonRef | null
  documents: Array<DocumentRef & { archived_at: string | null }> | null
  tasks: Array<{
    id: string
    title: string
    parent_task_id: string | null
    status: string
    due_date: string | null
    due_confirmed_at: string | null
    archived_at: string | null
  }> | null
}

function toInitiativeRow(row: RawOverviewRow): InitiativeRow {
  const live = (row.tasks ?? []).filter((t) => t.archived_at === null)
  const children = new Map<string, typeof live>()
  for (const t of live) {
    if (!t.parent_task_id) continue
    const list = children.get(t.parent_task_id)
    if (list) list.push(t)
    else children.set(t.parent_task_id, [t])
  }
  const topLevel = live
    .filter((t) => t.parent_task_id === null)
    .map((t) => ({ ...t, subtasks: children.get(t.id) ?? [] }))

  const { done, total } = progressOf(topLevel)

  return {
    id: row.id,
    name: row.name,
    color: row.color,
    position: row.position,
    lead: row.lead,
    start_date: row.start_date,
    due_date: row.due_date,
    due_confirmed_at: row.due_confirmed_at,
    tasksDone: done,
    tasksTotal: total,
    riskCount: riskCount(topLevel),
    documents: (row.documents ?? [])
      // Archiving a document does not remove its `task_documents` links or its
      // place under the initiative, so an unfiltered chip opens to a dead end.
      .filter((d) => d.archived_at === null)
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(({ id, title, format }) => ({ id, title, format }))
  }
}

/**
 * The `/` table. Ordered by the admin's ranking, ties broken by name —
 * `position` deliberately carries no unique constraint (plan §4), so two
 * initiatives sharing a slot must still come back in a stable order.
 */
export function useInitiativeOverview() {
  return useQuery({
    queryKey: queryKeys.overview,
    queryFn: async (): Promise<InitiativeRow[]> => {
      const { data, error } = await supabase
        .from('initiatives')
        .select(OVERVIEW_SELECT)
        .is('archived_at', null)
        .order('position', { ascending: true })
        .order('name', { ascending: true })
      if (error) throw error
      return (data as unknown as RawOverviewRow[]).map(toInitiativeRow)
    }
  })
}

/** The `/i/:id` header. Same row as the overview, so the two cannot disagree. */
export function useInitiative(initiativeId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.initiative(initiativeId ?? ''),
    enabled: Boolean(initiativeId),
    queryFn: async (): Promise<InitiativeRow | null> => {
      const { data, error } = await supabase
        .from('initiatives')
        .select(OVERVIEW_SELECT)
        .eq('id', initiativeId!)
        .maybeSingle()
      if (error) throw error
      return data ? toInitiativeRow(data as unknown as RawOverviewRow) : null
    }
  })
}

/** The initiative picker's shape: id, name, colour and nothing else. */
export function useInitiatives() {
  return useQuery({
    queryKey: queryKeys.initiatives,
    queryFn: async (): Promise<InitiativeRef[]> => {
      const { data, error } = await supabase
        .from('initiatives')
        .select('id, name, color')
        .is('archived_at', null)
        .order('position')
      if (error) throw error
      return data as InitiativeRef[]
    },
    staleTime: 5 * 60 * 1000
  })
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

// `tasks` references `profiles` three times (owner_id, created_by, assigned_by),
// so every embed must name its constraint or PostgREST refuses the request as
// an ambiguous relationship. Learned the hard way; do not shorten any back to
// `profiles(...)`.
const TASK_SELECT = `
  id, title, notes, status, due_date, due_confirmed_at, archived_at,
  initiative_id, phase_id, parent_task_id, owner_id, assigned_by,
  owner:profiles!tasks_owner_id_fkey(id, name, email),
  assignedBy:profiles!tasks_assigned_by_fkey(id, name, email),
  initiative:initiatives!tasks_initiative_id_fkey(id, name, color),
  task_documents(linked_at, document:documents(id, title, format, archived_at))
` as const

interface RawTaskRow {
  id: string
  title: string
  notes: string
  status: string
  due_date: string | null
  due_confirmed_at: string | null
  archived_at: string | null
  initiative_id: string
  phase_id: string | null
  parent_task_id: string | null
  owner_id: string | null
  owner: PersonRef | null
  assigned_by: string | null
  assignedBy: PersonRef | null
  initiative: InitiativeRef | null
  task_documents: Array<{
    linked_at: string
    document: (DocumentRef & { archived_at: string | null }) | null
  }> | null
}

function toTaskRow(row: RawTaskRow): TaskRow {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    status: row.status as TaskRow['status'],
    due_date: row.due_date,
    due_confirmed_at: row.due_confirmed_at,
    archived_at: row.archived_at,
    initiative_id: row.initiative_id,
    phase_id: row.phase_id,
    parent_task_id: row.parent_task_id,
    owner_id: row.owner_id,
    owner: row.owner,
    assigned_by: row.assigned_by,
    assignedBy: row.assignedBy,
    initiative: row.initiative,
    documents: (row.task_documents ?? [])
      // Attachment order is what the stacked chips render, and it is the only
      // stable order available — documents carry no per-task rank.
      .sort((a, b) => a.linked_at.localeCompare(b.linked_at))
      .map((link) => link.document)
      .filter((d): d is DocumentRef & { archived_at: string | null } => d !== null && d.archived_at === null)
      .map(({ id, title, format }) => ({ id, title, format })),
    subtasks: [],
    subDone: 0,
    subTotal: 0
  }
}

/** Attaches children to parents and fills in the SUB column's `done/total`. */
function nest(rows: TaskRow[]): TaskRow[] {
  const children = new Map<string, TaskRow[]>()
  for (const row of rows) {
    if (!row.parent_task_id) continue
    const list = children.get(row.parent_task_id)
    if (list) list.push(row)
    else children.set(row.parent_task_id, [row])
  }
  return rows
    .filter((row) => row.parent_task_id === null)
    .map((row) => withSubtasks(row, children.get(row.id) ?? []))
    .sort(byDueDate)
}

function withSubtasks(parent: TaskRow, subtasks: TaskRow[]): TaskRow {
  const sorted = [...subtasks].sort(byDueDate)
  return {
    ...parent,
    subtasks: sorted,
    subDone: sorted.reduce((n, s) => n + (s.status === 'done' ? 1 : 0), 0),
    subTotal: sorted.length
  }
}

/**
 * The `/i/:id` table: top-level tasks with their subtasks nested, both tiers in
 * due-date order with undated last. Archived rows are dropped here rather than
 * in the component — a member can archive anything, and an archived task has to
 * leave the progress denominator as well as the table.
 */
export function useInitiativeTasks(initiativeId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.tasks, 'initiative', initiativeId ?? ''] as const,
    enabled: Boolean(initiativeId),
    queryFn: async (): Promise<TaskRow[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_SELECT)
        .eq('initiative_id', initiativeId!)
        .is('archived_at', null)
      if (error) throw error
      return nest((data as unknown as RawTaskRow[]).map(toTaskRow))
    }
  })
}

/** Ordered phases for the `/i/:id` phase bar. */
export function useInitiativePhases(initiativeId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.phases, initiativeId ?? ''] as const,
    enabled: Boolean(initiativeId),
    queryFn: async (): Promise<PhaseRow[]> => {
      const { data, error } = await supabase
        .from('initiative_phases')
        .select('id, initiative_id, name, position')
        .eq('initiative_id', initiativeId!)
        .order('position', { ascending: true })
        .order('name', { ascending: true })
      if (error) throw error
      return data as PhaseRow[]
    }
  })
}

/**
 * One task for the slide-over, with its subtasks.
 *
 * Deliberately does **not** filter `archived_at`: the panel outlives archiving,
 * and blanking out the moment someone archives from inside it would take the
 * Restore button away with it. Archived *subtasks* are still dropped, so the
 * SUB count matches the table.
 */
export function useTask(taskId: string | null | undefined) {
  return useQuery({
    queryKey: [...queryKeys.tasks, 'one', taskId ?? ''] as const,
    enabled: Boolean(taskId),
    queryFn: async (): Promise<TaskRow | null> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_SELECT)
        .or(`id.eq.${taskId},parent_task_id.eq.${taskId}`)
      if (error) throw error
      const rows = (data as unknown as RawTaskRow[]).map(toTaskRow)
      const task = rows.find((r) => r.id === taskId)
      if (!task) return null
      return withSubtasks(
        task,
        rows.filter((r) => r.parent_task_id === taskId && r.archived_at === null)
      )
    }
  })
}

/**
 * Every non-archived task, flat, for the sidebar tree — which builds its own
 * hierarchy from `parent_task_id` and so wants the rows, not a shape. `subtasks`
 * is therefore empty on every row here; `subDone`/`subTotal` are still filled in
 * on parents, because the tree shows the count without expanding.
 */
export function useAllTasks() {
  return useQuery({
    queryKey: queryKeys.tasks,
    queryFn: async (): Promise<TaskRow[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_SELECT)
        .is('archived_at', null)
        .order('due_date', { ascending: true, nullsFirst: false })
      if (error) throw error
      const rows = (data as unknown as RawTaskRow[]).map(toTaskRow)
      const counts = new Map<string, { done: number; total: number }>()
      for (const row of rows) {
        if (!row.parent_task_id) continue
        const c = counts.get(row.parent_task_id) ?? { done: 0, total: 0 }
        c.total += 1
        if (row.status === 'done') c.done += 1
        counts.set(row.parent_task_id, c)
      }
      return rows.map((row) => {
        const c = counts.get(row.id)
        return c ? { ...row, subDone: c.done, subTotal: c.total } : row
      })
    }
  })
}

export function useArchivedTasks() {
  return useQuery({
    queryKey: queryKeys.archivedTasks,
    queryFn: async (): Promise<TaskRow[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_SELECT)
        .not('archived_at', 'is', null)
        .order('archived_at', { ascending: false })
      if (error) throw error
      return (data as unknown as RawTaskRow[]).map(toTaskRow)
    }
  })
}

// ---------------------------------------------------------------------------
// The person lens
// ---------------------------------------------------------------------------

export interface PersonWorkTask extends TaskRow {
  /** Set on a subtask only — a bare subtask title is context-free (plan §11.2). */
  parentTitle: string | null
  /** Admin rank from `initiatives.position` — drives lens ordering (plan §11.2). */
  initiativePosition: number
  initiativeName: string
  /** 1-based rank on `/`, ties broken by name — shown beside the initiative label. */
  initiativeRank: number
}

// `TASK_SELECT` plus the two things the lens needs beyond a row: the parent's
// title for a subtask, and the initiative's `position` so groups land in rank
// order rather than fetch order.
//
// The parent is a self-join, and it is the one embed here that cannot use the
// constraint-name convention — all three plausible spellings behave differently
// and only one is right (each verified over HTTP against this project):
//
//   parent:tasks!tasks_parent_task_id_fkey(...) → PGRST200, no such relationship
//   parent:tasks!parent_task_id(...)            → `[]`, the *children* direction
//   parent:parent_task_id(...)                  → the parent row, to-one
//
// The middle one is the trap: it is not an error, it just quietly answers a
// different question and every `parent.title` comes back undefined. Embedding
// through the foreign-key column names the to-one direction unambiguously.
const PERSON_WORK_SELECT = `
  id, title, notes, status, due_date, due_confirmed_at, archived_at,
  initiative_id, parent_task_id, owner_id, assigned_by,
  owner:profiles!tasks_owner_id_fkey(id, name, email),
  assignedBy:profiles!tasks_assigned_by_fkey(id, name, email),
  initiative:initiatives!tasks_initiative_id_fkey(id, name, color, position),
  parent:parent_task_id(id, title),
  task_documents(linked_at, document:documents(id, title, format, archived_at))
` as const

interface RawPersonWorkRow extends Omit<RawTaskRow, 'initiative'> {
  initiative: (InitiativeRef & { position: number }) | null
  parent: { id: string; title: string } | null
}

/**
 * `/who/:personId` — everything one person owns across every initiative,
 * subtasks included: a subtask is frequently where an assignment actually
 * lands, and a lens that hid them would be wrong about what somebody is doing
 * (plan §11.2). Returned flat in initiative rank order, then due date within
 * the same initiative — the same ordering `/` uses.
 */
export function usePersonWork(personId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.tasks, 'person', personId ?? ''] as const,
    enabled: Boolean(personId),
    queryFn: async (): Promise<PersonWorkTask[]> => {
      const [{ data, error }, { data: ranks, error: rankError }] = await Promise.all([
        supabase
          .from('tasks')
          .select(PERSON_WORK_SELECT)
          .eq('owner_id', personId!)
          .is('archived_at', null),
        supabase
          .from('initiatives')
          .select('id, position, name')
          .is('archived_at', null)
          .order('position', { ascending: true })
          .order('name', { ascending: true })
      ])
      if (error) throw error
      if (rankError) throw rankError

      const rankById = new Map((ranks ?? []).map((row) => [row.id, row.position]))
      const displayRankById = new Map((ranks ?? []).map((row, index) => [row.id, index + 1]))

      const tasks: PersonWorkTask[] = []
      for (const raw of data as unknown as RawPersonWorkRow[]) {
        if (!raw.initiative) continue
        const { id, name, color, position } = raw.initiative
        const initiativePosition = rankById.get(id) ?? position
        tasks.push({
          ...toTaskRow(raw as unknown as RawTaskRow),
          initiative: { id, name, color },
          parentTitle: raw.parent?.title ?? null,
          initiativePosition,
          initiativeName: name,
          initiativeRank: displayRankById.get(id) ?? initiativePosition
        })
      }

      return tasks.sort(byInitiativeRankThenDueDate)
    }
  })
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

/**
 * The attributed thread (plan §8 Journey 4). Oldest first: it reads as a
 * conversation, and the composer sits at the bottom.
 *
 * `task_notes.author_id` is a single reference so the embed is unambiguous, but
 * the constraint is named anyway — every embed in this file names its
 * constraint, and an exception is a thing someone has to think about later.
 */
export function useTaskNotes(taskId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.notes(taskId ?? ''),
    enabled: Boolean(taskId),
    queryFn: async (): Promise<TaskNote[]> => {
      const { data, error } = await supabase
        .from('task_notes')
        .select(
          'id, task_id, author_id, body, created_at, updated_at, author:profiles!task_notes_author_id_fkey(id, name, email)'
        )
        .eq('task_id', taskId!)
        .order('created_at', { ascending: true })
      if (error) throw error
      return data as unknown as TaskNote[]
    }
  })
}

// ---------------------------------------------------------------------------
// People and documents
// ---------------------------------------------------------------------------

export function useProfiles() {
  return useQuery({
    queryKey: queryKeys.profiles,
    queryFn: async (): Promise<PersonRef[]> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, email')
        .order('name')
      if (error) throw error
      return data as PersonRef[]
    },
    // New signups mirror into profiles via handle_new_user; keep this list
    // fresh so People updates for everyone already in the app (realtime
    // invalidates the key; a short poll covers a missed event).
    staleTime: 15_000,
    refetchInterval: 30_000
  })
}

export function useDocuments() {
  return useQuery({
    queryKey: queryKeys.documents,
    queryFn: async (): Promise<DocumentRecord[]> => {
      const { data, error } = await supabase
        .from('documents')
        .select('id, title, format, initiative_id, body, updated_at')
        .is('archived_at', null)
        .order('title')
      if (error) throw error
      return data as DocumentRecord[]
    }
  })
}

// ---------------------------------------------------------------------------
// Feature requests
// ---------------------------------------------------------------------------

export type FeatureRequestVote = -1 | 1

export type FeatureRequestResolution = 'shipped' | 'declined'

/**
 * `queued` and `running` are live; the rest are terminal. Mirrors the check
 * constraint on feature_request_runs — the database is the authority, this is the
 * client's copy of the same list.
 */
export type FeatureRunStatus =
  | 'queued'
  | 'running'
  | 'awaiting_review'
  | 'needs_attention'
  | 'shipped'
  | 'failed'
  | 'cancelled'

export interface FeatureRequestRun {
  id: string
  status: FeatureRunStatus
  attempt: number
  model: string | null
  branch: string | null
  pr_url: string | null
  summary: string | null
  qa_notes: string | null
  error: string | null
  created_at: string
  finished_at: string | null
}

export function isRunActive(run: FeatureRequestRun | null): boolean {
  return run?.status === 'queued' || run?.status === 'running'
}

export interface FeatureRequestRow {
  id: string
  title: string
  description: string
  use_case: string | null
  page_path: string | null
  created_at: string
  resolution: FeatureRequestResolution | null
  resolved_at: string | null
  author: PersonRef
  upCount: number
  downCount: number
  myVote: FeatureRequestVote | null
  /** The most recent agent run, or null if this request was never accepted. */
  run: FeatureRequestRun | null
}

interface RawFeatureRequest {
  id: string
  title: string
  description: string
  use_case: string | null
  page_path: string | null
  created_at: string
  resolution: FeatureRequestResolution | null
  resolved_at: string | null
  author: PersonRef | null
  runs: FeatureRequestRun[] | null
}

interface RawFeatureRequestVote {
  feature_request_id: string
  voter_id: string
  vote: number
}

export function useFeatureRequests() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.featureRequests,
    queryFn: async (): Promise<FeatureRequestRow[]> => {
      const [requestsRes, votesRes] = await Promise.all([
        supabase
          .from('feature_requests')
          .select(
            'id, title, description, use_case, page_path, created_at, resolution, resolved_at, author:profiles!feature_requests_author_id_fkey(id, name, email), runs:feature_request_runs(id, status, attempt, model, branch, pr_url, summary, qa_notes, error, created_at, finished_at)'
          )
          .order('created_at', { ascending: false }),
        supabase.from('feature_request_votes').select('feature_request_id, voter_id, vote')
      ])
      if (requestsRes.error) throw requestsRes.error
      if (votesRes.error) throw votesRes.error

      const votes = (votesRes.data ?? []) as RawFeatureRequestVote[]
      const tallies = new Map<string, { up: number; down: number; myVote: FeatureRequestVote | null }>()

      for (const row of votes) {
        let tally = tallies.get(row.feature_request_id)
        if (!tally) {
          tally = { up: 0, down: 0, myVote: null }
          tallies.set(row.feature_request_id, tally)
        }
        if (row.vote === 1) tally.up += 1
        else if (row.vote === -1) tally.down += 1
        if (user && row.voter_id === user.id) tally.myVote = row.vote === 1 ? 1 : -1
      }

      return ((requestsRes.data ?? []) as RawFeatureRequest[]).map((row) => {
        const tally = tallies.get(row.id) ?? { up: 0, down: 0, myVote: null }
        // A request can only have one open run, but it keeps every past one; the
        // card speaks for the latest.
        const runs = [...(row.runs ?? [])].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        return {
          id: row.id,
          title: row.title,
          description: row.description,
          use_case: row.use_case,
          page_path: row.page_path,
          created_at: row.created_at,
          resolution: row.resolution,
          resolved_at: row.resolved_at,
          author: row.author ?? { id: '', name: '', email: '' },
          upCount: tally.up,
          downCount: tally.down,
          myVote: tally.myVote,
          run: runs[0] ?? null
        }
      })
    }
  })
}

/**
 * Drives the server's poll of Cursor while someone who may spend on it is watching
 * a live run.
 *
 * The status of a remote VM does not arrive on its own: Realtime tells the page
 * when the runs table changes, but something has to make it change. A cron would
 * do it too, and should on a plan that allows a sub-daily one — this exists so the
 * pipeline also works without one, on the reasonable assumption that the person
 * who accepted a request is looking at it.
 *
 * `can_ship` gates it because the endpoint gates it: advancing a run buys Cursor
 * calls, so `/api/agents/sync` refuses anyone else and a member's tick would be a
 * guaranteed 401 every twenty seconds. Members still watch the card move — the row
 * arrives over Realtime the moment whoever holds the flag, or the cron, advances
 * it. Nobody with the flag watching means nothing advances, which is the price of
 * not leaving a paid endpoint open to the whole team.
 */
export function useFeatureRunSync(active: boolean) {
  const { profile } = useAuth()
  const canShip = Boolean(profile?.can_ship)
  const qc = useQueryClient()
  useEffect(() => {
    if (!active || !canShip) return
    let cancelled = false

    const tick = async () => {
      const { error: userErr } = await supabase.auth.getUser()
      if (userErr || cancelled) return
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token || cancelled) return
      // A failed tick is not worth surfacing: the next one is 20 seconds away and
      // the card already shows the last known state.
      await fetch('/api/agents/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: token })
      }).catch(() => {})
      if (!cancelled) qc.invalidateQueries({ queryKey: queryKeys.featureRequests })
    }

    void tick()
    const timer = setInterval(tick, 20_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [active, canShip, qc])
}

// ---------------------------------------------------------------------------
// Realtime
// ---------------------------------------------------------------------------

/**
 * Live updates. One channel for the whole app: at this data size a targeted
 * cache patch per event buys nothing over refetching the affected query, and
 * invalidation cannot drift out of sync with the server the way a patch can.
 */
export function useRealtimeSync() {
  const qc = useQueryClient()
  useEffect(() => {
    const channel = supabase
      .channel('workspace')
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
        invalidateFor(qc, payload.table, payload)
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [qc])
}

function invalidateFor(qc: QueryClient, table: string, payload: { new?: unknown; old?: unknown }) {
  switch (table) {
    // Almost anything about a task can move a progress bar or a risk count, so
    // `tasks` and its link table both invalidate the overview as well.
    case 'tasks':
    case 'task_documents':
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      qc.invalidateQueries({ queryKey: queryKeys.overview })
      break
    case 'documents':
      qc.invalidateQueries({ queryKey: queryKeys.documents })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      // A document archived elsewhere has to lose its chip on the initiative row.
      qc.invalidateQueries({ queryKey: queryKeys.overview })
      break
    case 'initiatives':
      qc.invalidateQueries({ queryKey: queryKeys.initiatives })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      break
    case 'profiles':
      qc.invalidateQueries({ queryKey: queryKeys.profiles })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      // A renamed person is the lead on somebody's overview row.
      qc.invalidateQueries({ queryKey: queryKeys.overview })
      break
    case 'task_notes': {
      // Only this task's thread, which is why `notes` is keyed by task id. The
      // payload's `old` carries the id on a delete, where `new` is empty.
      const taskId = noteTaskId(payload.new) ?? noteTaskId(payload.old)
      if (taskId) qc.invalidateQueries({ queryKey: queryKeys.notes(taskId) })
      break
    }
    case 'feature_requests':
    case 'feature_request_votes':
    case 'feature_request_runs':
      qc.invalidateQueries({ queryKey: queryKeys.featureRequests })
      break
  }
}

function noteTaskId(row: unknown): string | null {
  if (!row || typeof row !== 'object') return null
  const value = (row as { task_id?: unknown }).task_id
  return typeof value === 'string' ? value : null
}
