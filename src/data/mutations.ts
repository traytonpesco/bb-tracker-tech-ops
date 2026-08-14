// Write side of the data layer.
//
// THE RULE THAT GOVERNS THIS FILE: a write blocked by RLS is not an error.
// Postgres filters the rows out, so PostgREST answers `200 []` — a success with
// nothing changed. Any mutation that trusts the HTTP status will cheerfully
// report "saved" for a write the database refused.
//
// So every mutation here ends in `.select()` (which asks for the affected rows
// back) and routes through `requireRows`, which turns an empty result into a
// thrown PermissionError. Do not add a write to this file that skips it.
//
// This bites hardest on `initiatives`, where *every* write is admin-only (plan
// §4): a member who reaches a rename, a reorder or a lead reassignment gets a
// silent success unless `requireRows` is in the way. Only INSERT is loud, and
// only on `initiatives` — creating one returns a real 403.

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { queryKeys } from './queries'

export class PermissionError extends Error {
  constructor(action: string) {
    super(`You do not have permission to ${action}.`)
    this.name = 'PermissionError'
  }
}

function requireRows<T>(
  rows: T[] | null,
  error: { message: string; code?: string } | null,
  action: string
): T[] {
  if (error) throw new Error(error.message)
  if (!rows || rows.length === 0) throw new PermissionError(action)
  return rows
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export interface TaskPatch {
  title?: string
  notes?: string
  owner_id?: string | null
  status?: 'todo' | 'doing' | 'blocked' | 'done'
  due_date?: string | null
  due_confirmed_at?: string | null
  initiative_id?: string
  phase_id?: string | null
  parent_task_id?: string | null
  archived_at?: string | null
}

export function useUpdateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TaskPatch }) => {
      const { data, error } = await supabase
        .from('tasks')
        .update(patch)
        .eq('id', id)
        .select('id')
      return requireRows(data, error, 'change this task')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

/**
 * A top-level task needs `initiative_id`; a subtask needs `parent_task_id` and
 * must **not** send `initiative_id` — `enforce_task_depth()` overwrites it from
 * the parent, so passing one is at best ignored and at worst looks like the
 * insert was mangled. Neither is required by the type because the two cases are
 * exclusive and the database is the thing that knows.
 */
export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (task: { title: string } & TaskPatch) => {
      // The generated Insert type demands `initiative_id`, which is exactly the
      // field a subtask must leave out, so the row is asserted here instead.
      const row = task as { title: string; initiative_id: string }
      const { data, error } = await supabase.from('tasks').insert(row).select('id')
      return requireRows(data, error, 'create tasks')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

/**
 * Confirming a date is its own verb, not a date edit. Re-affirming today's
 * plan is the common case and must not require retyping the date — that
 * friction is exactly why dates go stale in the tool we are replacing.
 */
export function useConfirmDueDate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('tasks')
        .update({ due_confirmed_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
      return requireRows(data, error, 'confirm this date')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

/** Archive is the reversible delete; `useDeleteTask` is the admin-only purge. */
export function useArchiveTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { data, error } = await supabase
        .from('tasks')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id)
        .select('id')
      return requireRows(data, error, archived ? 'archive this task' : 'restore this task')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('tasks').delete().eq('id', id).select('id')
      return requireRows(data, error, 'delete tasks')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

// ---------------------------------------------------------------------------
// Initiatives — admin-only in the database, every verb
// ---------------------------------------------------------------------------

export interface InitiativePatch {
  name?: string
  color?: string
  owner_id?: string | null
  due_date?: string | null
  due_confirmed_at?: string | null
  archived_at?: string | null
}

export function useUpdateInitiative() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: InitiativePatch }) => {
      const { data, error } = await supabase
        .from('initiatives')
        .update(patch)
        .eq('id', id)
        .select('id')
      return requireRows(data, error, 'change this initiative')[0]
    },
    onSettled: () => invalidateInitiatives(qc)
  })
}

/**
 * Writes a clean `1..n` sequence over the ids as given.
 *
 * One request per row, fired together. PostgREST can only set a different value
 * per row via `upsert`, and an upsert here would have to carry `name` — which is
 * `NOT NULL` — so it would either fail or make a reorder responsible for
 * round-tripping fields it has no business touching.
 *
 * No swap dance and no temporary slots: `position` has no unique constraint
 * (plan §4), precisely so that writing the sequence straight through is legal.
 * A member's attempt is `200 []` on every row, so `requireRows` is what turns a
 * silently ignored drag into a visible refusal.
 */
export function useReorderInitiatives() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (orderedIds: string[]) => {
      await Promise.all(
        orderedIds.map(async (id, index) => {
          const { data, error } = await supabase
            .from('initiatives')
            .update({ position: index + 1 })
            .eq('id', id)
            .select('id')
          return requireRows(data, error, 'reorder initiatives')[0]
        })
      )
      return orderedIds
    },
    onSettled: () => invalidateInitiatives(qc)
  })
}

/**
 * Appends at the end of the order. The tail has to be read first because
 * `position` has no sequence behind it; two people creating at once produce a
 * tie rather than a conflict, and ties break by name (plan §4), so the race is
 * not worth a lock.
 *
 * This is the one write in the file where RLS is loud — INSERT on `initiatives`
 * returns a real 403 for a member. The affordance should not be shown to one at
 * all; this error path exists for the API.
 */
export function useCreateInitiative() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      name,
      color,
      owner_id
    }: {
      name: string
      color?: string
      // Optional so a new initiative can arrive with somebody accountable for it
      // instead of being created leadless and corrected in a second pass (§11.3).
      // Still nullable, because leadless is a legitimate state and not a mistake.
      owner_id?: string | null
    }) => {
      const { data: last, error: readError } = await supabase
        .from('initiatives')
        .select('position')
        .order('position', { ascending: false })
        .limit(1)
      if (readError) throw new Error(readError.message)

      const position = (last?.[0]?.position ?? 0) + 1
      const { data, error } = await supabase
        .from('initiatives')
        .insert({ name, position, ...(color ? { color } : {}), ...(owner_id ? { owner_id } : {}) })
        .select('id')
      return requireRows(data, error, 'create initiatives')[0]
    },
    onSettled: () => invalidateInitiatives(qc)
  })
}

export function useConfirmInitiativeDueDate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('initiatives')
        .update({ due_confirmed_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
      return requireRows(data, error, 'confirm this date')[0]
    },
    onSettled: () => invalidateInitiatives(qc)
  })
}

// ---------------------------------------------------------------------------
// Initiative phases — any signed-in member may add and reorder
// ---------------------------------------------------------------------------

export function useCreatePhase() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ initiativeId, name }: { initiativeId: string; name: string }) => {
      const { data: last, error: readError } = await supabase
        .from('initiative_phases')
        .select('position')
        .eq('initiative_id', initiativeId)
        .order('position', { ascending: false })
        .limit(1)
      if (readError) throw new Error(readError.message)

      const position = (last?.[0]?.position ?? 0) + 1
      const { data, error } = await supabase
        .from('initiative_phases')
        .insert({ initiative_id: initiativeId, name: name.trim(), position })
        .select('id')
      return requireRows(data, error, 'create phases')[0]
    },
    onSettled: (_row, _err, vars) => invalidatePhases(qc, vars.initiativeId)
  })
}

export function useReorderPhases() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      initiativeId,
      orderedIds
    }: {
      initiativeId: string
      orderedIds: string[]
    }) => {
      await Promise.all(
        orderedIds.map(async (id, index) => {
          const { data, error } = await supabase
            .from('initiative_phases')
            .update({ position: index + 1 })
            .eq('id', id)
            .eq('initiative_id', initiativeId)
            .select('id')
          return requireRows(data, error, 'reorder phases')[0]
        })
      )
      return orderedIds
    },
    onSettled: (_row, _err, vars) => invalidatePhases(qc, vars.initiativeId)
  })
}

/** Admin-only hard delete. Cascades tasks and documents with the initiative. */
export function useDeleteInitiative() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('initiatives').delete().eq('id', id).select('id')
      return requireRows(data, error, 'delete initiatives')[0]
    },
    onSettled: () => {
      invalidateInitiatives(qc)
      invalidateTasks(qc)
    }
  })
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

/**
 * `author_id` comes from the session, not from a caller's argument, and the
 * database checks it (`with check (author_id = auth.uid())`). Sending it is not
 * the app deciding who wrote the note — it is the app stating a claim the
 * database refuses if it is false. Attribution is the whole point of this table
 * (plan §4), so it must not be a value a caller can choose.
 */
export function useAddNote() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async ({ taskId, body }: { taskId: string; body: string }) => {
      if (!user) throw new PermissionError('post notes')
      const { data, error } = await supabase
        .from('task_notes')
        .insert({ task_id: taskId, author_id: user.id, body })
        .select('id, task_id')
      return requireRows(data, error, 'post notes')[0]
    },
    onSettled: (row, _error, variables) => {
      qc.invalidateQueries({ queryKey: queryKeys.notes(row?.task_id ?? variables.taskId) })
    }
  })
}

/** Only the author may edit; for anyone else the policy makes this `200 []`. */
export function useUpdateNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      const { data, error } = await supabase
        .from('task_notes')
        .update({ body })
        .eq('id', id)
        .select('id, task_id')
      return requireRows(data, error, 'edit this note')[0]
    },
    onSettled: (row) => invalidateNote(qc, row?.task_id)
  })
}

export function useDeleteNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('task_notes')
        .delete()
        .eq('id', id)
        .select('id, task_id')
      return requireRows(data, error, 'delete this note')[0]
    },
    onSettled: (row) => invalidateNote(qc, row?.task_id)
  })
}

// ---------------------------------------------------------------------------
// Feature requests
// ---------------------------------------------------------------------------

export function useSubmitFeatureRequest() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      title: string
      description: string
      use_case?: string | null
      page_path?: string | null
    }) => {
      if (!user) throw new PermissionError('submit feature requests')
      const { data, error } = await supabase
        .from('feature_requests')
        .insert({
          author_id: user.id,
          title: input.title,
          description: input.description,
          use_case: input.use_case?.trim() || null,
          page_path: input.page_path ?? null
        })
        .select('id')
      return requireRows(data, error, 'submit feature requests')[0]
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.featureRequests })
  })
}

export function useResolveFeatureRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      resolution
    }: {
      id: string
      resolution: 'shipped' | 'declined' | null
    }) => {
      const patch =
        resolution === null
          ? { resolution: null, resolved_at: null }
          : { resolution, resolved_at: new Date().toISOString() }
      const { data, error } = await supabase
        .from('feature_requests')
        .update(patch)
        .eq('id', id)
        .select('id')
      return requireRows(
        data,
        error,
        resolution ? 'resolve this feature request' : 'reopen this feature request'
      )[0]
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.featureRequests })
  })
}

/**
 * Accept a request and hand it to a cloud agent.
 *
 * The one write in this file that does not go through PostgREST, because the thing
 * it starts is not a row: it needs the Cursor key, which must never reach the
 * bundle. `requireRows` has nothing to guard here — the capability check runs
 * server-side in `/api/agents/launch` against `profiles.can_ship`, so hiding the
 * button is a courtesy and the endpoint is the permission.
 */
export function useAcceptFeatureRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      // getUser revalidates (and refreshes) so we do not send an expired access
      // token. The JWT goes in the body: Vercel Authentication on *.vercel.app
      // overwrites `Authorization` with its own session, which GoTrue then rejects.
      const { error: userErr } = await supabase.auth.getUser()
      if (userErr) throw new PermissionError('accept feature requests')
      const { data: sessionRes } = await supabase.auth.getSession()
      const token = sessionRes.session?.access_token
      if (!token) throw new PermissionError('accept feature requests')

      const res = await fetch('/api/agents/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ featureRequestId: id, accessToken: token })
      })

      const payload = (await res.json().catch(() => ({}))) as { error?: string; runId?: string }
      if (!res.ok) {
        if (res.status === 403) throw new PermissionError('accept feature requests')
        throw new Error(payload.error || `The agent could not be started (${res.status}).`)
      }
      return payload
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.featureRequests })
  })
}

export function useVoteFeatureRequest() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      requestId,
      vote
    }: {
      requestId: string
      vote: -1 | 1 | null
    }) => {
      if (!user) throw new PermissionError('vote on feature requests')

      if (vote === null) {
        const { error } = await supabase
          .from('feature_request_votes')
          .delete()
          .eq('feature_request_id', requestId)
          .eq('voter_id', user.id)
        if (error) throw new Error(error.message)
        return { feature_request_id: requestId }
      }

      const { data, error } = await supabase
        .from('feature_request_votes')
        .upsert(
          { feature_request_id: requestId, voter_id: user.id, vote },
          { onConflict: 'feature_request_id,voter_id' }
        )
        .select('feature_request_id')
      return requireRows(data, error, 'vote on feature requests')[0]
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.featureRequests })
  })
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export function useAttachDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ taskId, documentId }: { taskId: string; documentId: string }) => {
      const { data, error } = await supabase
        .from('task_documents')
        .insert({ task_id: taskId, document_id: documentId })
        .select('task_id')
      return requireRows(data, error, 'attach documents')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

export function useDetachDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ taskId, documentId }: { taskId: string; documentId: string }) => {
      const { data, error } = await supabase
        .from('task_documents')
        .delete()
        .eq('task_id', taskId)
        .eq('document_id', documentId)
        .select('task_id')
      return requireRows(data, error, 'detach documents')[0]
    },
    onSettled: () => invalidateTasks(qc)
  })
}

export function useSaveDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (doc: {
      id?: string
      initiative_id: string
      title: string
      format: 'md' | 'html'
      body: string
    }) => {
      const { data, error } = doc.id
        ? await supabase
            .from('documents')
            .update({ title: doc.title, body: doc.body, format: doc.format })
            .eq('id', doc.id)
            .select('id')
        : await supabase.from('documents').insert(doc).select('id')
      return requireRows(data, error, 'save documents')[0]
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.documents })
      invalidateTasks(qc)
    }
  })
}

/**
 * Archive is the reversible delete; hard DELETE is admin-only in the database.
 * Unlinking every task on archive matches Update 4 — chips disappear because
 * `task_documents` rows go away, not because the UI filters around them.
 */
export function useArchiveDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { data, error } = await supabase
        .from('documents')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id)
        .select('id')
      const row = requireRows(
        data,
        error,
        archived ? 'delete this document' : 'restore this document'
      )[0]

      if (archived) {
        const { error: unlinkError } = await supabase
          .from('task_documents')
          .delete()
          .eq('document_id', id)
        if (unlinkError) throw new Error(unlinkError.message)
      }

      return row
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.documents })
      invalidateTasks(qc)
    }
  })
}

/** Admin-only hard delete. Cascades every `task_documents` link with the row. */
export function useDeleteDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('documents').delete().eq('id', id).select('id')
      return requireRows(data, error, 'delete documents')[0]
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.documents })
      invalidateTasks(qc)
    }
  })
}

// ---------------------------------------------------------------------------

type Client = ReturnType<typeof useQueryClient>

// A task change can move a progress bar or a risk count, so the overview goes
// with it. `queryKeys.tasks` is the prefix of the per-initiative and single-task
// keys, and `archivedTasks` sits under it too.
function invalidateTasks(qc: Client) {
  qc.invalidateQueries({ queryKey: queryKeys.tasks })
  qc.invalidateQueries({ queryKey: queryKeys.overview })
}

// `queryKeys.overview` is nested under `queryKeys.initiatives`, so one
// invalidation covers the pickers, the `/` table and every `/i/:id` header.
function invalidateInitiatives(qc: Client) {
  qc.invalidateQueries({ queryKey: queryKeys.initiatives })
}

function invalidatePhases(qc: Client, initiativeId: string) {
  qc.invalidateQueries({ queryKey: [...queryKeys.phases, initiativeId] })
}

function invalidateNote(qc: Client, taskId: string | undefined) {
  if (taskId) qc.invalidateQueries({ queryKey: queryKeys.notes(taskId) })
}
