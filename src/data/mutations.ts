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

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { queryKeys } from './queries'

export class PermissionError extends Error {
  constructor(action: string) {
    super(`You do not have permission to ${action}.`)
    this.name = 'PermissionError'
  }
}

/** Deleting a task that holds a rank trips `priorities_task_id_fkey`. */
export class RankedTaskError extends Error {
  constructor() {
    super('This task is in the top ten. Remove it from the rank before deleting it.')
    this.name = 'RankedTaskError'
  }
}

const FK_VIOLATION = '23503'

function requireRows<T>(
  rows: T[] | null,
  error: { message: string; code?: string } | null,
  action: string
): T[] {
  if (error) {
    if (error.code === FK_VIOLATION) throw new RankedTaskError()
    throw new Error(error.message)
  }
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
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      qc.invalidateQueries({ queryKey: queryKeys.archivedTasks })
    }
  })
}

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (task: { title: string; initiative_id: string } & TaskPatch) => {
      const { data, error } = await supabase.from('tasks').insert(task).select('id')
      return requireRows(data, error, 'create tasks')[0]
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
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
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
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
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      qc.invalidateQueries({ queryKey: queryKeys.archivedTasks })
    }
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('tasks').delete().eq('id', id).select('id')
      return requireRows(data, error, 'delete tasks')[0]
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      qc.invalidateQueries({ queryKey: queryKeys.archivedTasks })
    }
  })
}

// ---------------------------------------------------------------------------
// Ranking — admin only, enforced by RLS on `priorities`
// ---------------------------------------------------------------------------

export function useSetRank() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ taskId, position }: { taskId: string; position: number }) => {
      const { data, error } = await supabase
        .from('priorities')
        .upsert({ task_id: taskId, position }, { onConflict: 'task_id' })
        .select('task_id')
      return requireRows(data, error, 'change the priority ranking')[0]
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
  })
}

export function useUnrank() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (taskId: string) => {
      const { data, error } = await supabase
        .from('priorities')
        .delete()
        .eq('task_id', taskId)
        .select('task_id')
      return requireRows(data, error, 'change the priority ranking')[0]
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
  })
}

/**
 * Rewrite the whole rank in one call.
 *
 * `position` is UNIQUE, so an in-place reorder would collide the moment two
 * rows briefly share a slot. The constraint is DEFERRABLE INITIALLY DEFERRED,
 * but PostgREST runs each request in its own transaction and an upsert of
 * overlapping positions can still conflict mid-statement — so this clears the
 * table and reinserts, which is trivially cheap at ten rows.
 *
 * The delete is what enforces admin-only: RLS filters it to zero rows for a
 * member, and `requireRows` on the reinsert turns that into a visible refusal
 * rather than a silent no-op.
 */
export function useReorderRank() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (orderedTaskIds: string[]) => {
      if (orderedTaskIds.length > 10) {
        throw new Error('The top ten holds ten tasks. Remove one before adding another.')
      }
      const { error: clearError } = await supabase
        .from('priorities')
        .delete()
        .in('task_id', orderedTaskIds)
      if (clearError) throw new Error(clearError.message)

      const rows = orderedTaskIds.map((task_id, i) => ({ task_id, position: i + 1 }))
      if (rows.length === 0) return []
      const { data, error } = await supabase.from('priorities').insert(rows).select('task_id')
      return requireRows(data, error, 'change the priority ranking')
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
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
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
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
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.tasks })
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
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
    }
  })
}
