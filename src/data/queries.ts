// Read side of the data layer. Replaces remote.js (cache map, listener sets,
// debounce timers, echo suppression, tombstones) with TanStack Query plus a
// Realtime subscription that just invalidates.
//
// Everything the Snapshot needs arrives in ONE request. The three questions are
// three columns of one table (plan §2), so splitting them across queries would
// mean the rank, the owner and the date could each render a different instant.

import { useEffect } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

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

export interface SnapshotTask {
  id: string
  title: string
  notes: string
  status: 'todo' | 'doing' | 'blocked' | 'done'
  due_date: string | null
  due_confirmed_at: string | null
  archived_at: string | null
  initiative_id: string
  owner_id: string | null
  owner: PersonRef | null
  initiative: InitiativeRef | null
  /** Rank position 1-10, or null when unranked. */
  position: number | null
  documents: DocumentRef[]
}

// `priorities` embeds as an object rather than an array because its primary key
// IS the foreign key to tasks, so PostgREST knows the relationship is to-one.
// `tasks` points at `profiles` twice (owner_id, created_by), so the owner embed
// must name its constraint or the request 300s on an ambiguous relationship.
const SNAPSHOT_SELECT = `
  id, title, notes, status, due_date, due_confirmed_at, archived_at,
  initiative_id, owner_id,
  owner:profiles!tasks_owner_id_fkey(id, name, email),
  initiative:initiatives!tasks_initiative_id_fkey(id, name, color),
  priority:priorities(position),
  task_documents(linked_at, document:documents(id, title, format, archived_at))
` as const

interface RawSnapshotRow {
  id: string
  title: string
  notes: string
  status: string
  due_date: string | null
  due_confirmed_at: string | null
  archived_at: string | null
  initiative_id: string
  owner_id: string | null
  owner: PersonRef | null
  initiative: InitiativeRef | null
  priority: { position: number } | null
  task_documents: Array<{
    linked_at: string
    document: (DocumentRef & { archived_at: string | null }) | null
  }> | null
}

function toSnapshotTask(row: RawSnapshotRow): SnapshotTask {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    status: row.status as SnapshotTask['status'],
    due_date: row.due_date,
    due_confirmed_at: row.due_confirmed_at,
    archived_at: row.archived_at,
    initiative_id: row.initiative_id,
    owner_id: row.owner_id,
    owner: row.owner,
    initiative: row.initiative,
    position: row.priority?.position ?? null,
    documents: (row.task_documents ?? [])
      // Attachment order is what the stacked chips render, and it is the only
      // stable order available — documents themselves carry no per-task rank.
      .sort((a, b) => a.linked_at.localeCompare(b.linked_at))
      .map((link) => link.document)
      // Archiving a document does not remove its links, so without this an
      // archived doc keeps its chip on the row and opens to a dead end.
      .filter((d): d is DocumentRef & { archived_at: string | null } => d !== null && d.archived_at === null)
      .map(({ id, title, format }) => ({ id, title, format }))
  }
}

export const queryKeys = {
  tasks: ['tasks'] as const,
  archivedTasks: ['tasks', 'archived'] as const,
  profiles: ['profiles'] as const,
  initiatives: ['initiatives'] as const,
  documents: ['documents'] as const
}

/**
 * Every unarchived task, ranked ones carrying their position.
 *
 * Archived tasks are excluded here rather than in the component: a member can
 * archive a ranked task (that is an UPDATE, which RLS allows), so without this
 * filter an archived task would keep occupying a slot in THE TEN.
 */
export function useSnapshot() {
  return useQuery({
    queryKey: queryKeys.tasks,
    queryFn: async (): Promise<SnapshotTask[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(SNAPSHOT_SELECT)
        .is('archived_at', null)
        .order('due_date', { ascending: true, nullsFirst: false })
      if (error) throw error
      return (data as unknown as RawSnapshotRow[]).map(toSnapshotTask)
    }
  })
}

export function useArchivedTasks() {
  return useQuery({
    queryKey: queryKeys.archivedTasks,
    queryFn: async (): Promise<SnapshotTask[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(SNAPSHOT_SELECT)
        .not('archived_at', 'is', null)
        .order('archived_at', { ascending: false })
      if (error) throw error
      return (data as unknown as RawSnapshotRow[]).map(toSnapshotTask)
    }
  })
}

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
    // The team changes about never; re-fetching it on every focus is noise.
    staleTime: 5 * 60 * 1000
  })
}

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

export interface DocumentRecord extends DocumentRef {
  initiative_id: string
  body: string
  updated_at: string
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

/** THE TEN, in rank order. Derived from the same fetch the table already made. */
export function rankedTasks(tasks: SnapshotTask[]): SnapshotTask[] {
  return tasks
    .filter((t) => t.position !== null)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
}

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
        invalidateFor(qc, payload.table)
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [qc])
}

function invalidateFor(qc: QueryClient, table: string) {
  switch (table) {
    // A rank change or a document (de)attachment both alter a Snapshot row
    // without touching `tasks`, so they have to invalidate the task query too.
    case 'tasks':
    case 'priorities':
    case 'task_documents':
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      break
    case 'documents':
      qc.invalidateQueries({ queryKey: queryKeys.documents })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      break
    case 'initiatives':
      qc.invalidateQueries({ queryKey: queryKeys.initiatives })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      break
    case 'profiles':
      qc.invalidateQueries({ queryKey: queryKeys.profiles })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
      break
  }
}
