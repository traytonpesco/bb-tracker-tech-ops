// The operational half of the task panel (PRD §8.3, §9): the urgent flag, the
// minimal machine facts, the routine to follow, and the issue category that
// drives routing.
//
// Progressive disclosure is the whole design. An ordinary non-Operations task
// must stay as simple as it was before this extension existed (PRD §12.14), so
// the section renders collapsed as a single quiet row until the work is
// physical or urgent — and it opens on its own the moment any of those fields
// is set, because a task that is already urgent should not hide the fact.

import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, ChevronRight, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useDocuments } from '@/data/queries'
import type { TaskPatch } from '@/data/mutations'
import type { TaskRow } from '@/data/queries'
import { daysSince, shortAge } from '@/data/freshness'
import { COMPONENT_FAILURES, ISSUE_CATEGORIES, type IssueCategory } from '@/data/workAreas'
import { controlClass, fieldLabelClass } from './fields'

const NO_CATEGORY = '__none__'
const NO_COMPONENT = '__none__'
const NO_DOCUMENT = '__none__'

interface TaskOperationsProps {
  task: TaskRow
  onSave: (patch: TaskPatch) => void
  onError: (message: string | null) => void
}

export function TaskOperations({ task, onSave, onError }: TaskOperationsProps) {
  // Open when there is anything operational to show; otherwise collapsed so a
  // plain task stays plain. The user can still open it to record machine facts.
  const hasContent =
    task.urgent ||
    Boolean(task.unit_id || task.location || task.model_type || task.routine_name || task.issue_category)
  const [open, setOpen] = useState(hasContent)
  useEffect(() => {
    if (hasContent) setOpen(true)
  }, [hasContent])

  const { data: documents = [] } = useDocuments()

  const [reasonDraft, setReasonDraft] = useState<string | null>(null)
  const [routineDraft, setRoutineDraft] = useState<string | null>(null)
  const pending = useRef<TaskPatch>({})
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = () => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    const patch = pending.current
    pending.current = {}
    if (Object.keys(patch).length > 0) onSave(patch)
  }

  const queue = (patch: TaskPatch) => {
    pending.current = { ...pending.current, ...patch }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, 600)
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const setUrgent = (next: boolean) => {
    onError(null)
    if (next) {
      // The database refuses an urgent flag with no reason
      // (`tasks_urgent_needs_reason`), so raising it opens the section and puts
      // focus on the reason rather than firing a write that can only fail.
      setOpen(true)
      if ((reasonDraft ?? task.urgent_reason ?? '').trim().length > 0) {
        onSave({ urgent: true, urgent_reason: (reasonDraft ?? task.urgent_reason)!.trim() })
      } else {
        onSave({ urgent: true })
      }
      return
    }
    onSave({ urgent: false })
  }

  const age = daysSince(task.urgent_at)

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left"
      >
        <ChevronRight
          className={cn('h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform', open && 'rotate-90')}
          aria-hidden
        />
        <span className={fieldLabelClass}>Operations</span>
        {task.urgent && (
          <span className="ml-auto flex shrink-0 items-center gap-1.5 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-400">
            <AlertTriangle className="h-3 w-3" aria-hidden />
            Urgent{age !== null ? ` · ${shortAge(age)}` : ''}
          </span>
        )}
        {!task.urgent && hasContent && (
          <span className="ml-auto shrink-0 text-[11px] text-slate-400 dark:text-slate-500">recorded</span>
        )}
      </button>

      {open && (
        <div className="flex flex-col gap-3.5 border-t border-slate-200 px-3.5 py-3.5 dark:border-slate-800">
          {/* Urgent flag + the reason it requires (PRD §8.3). */}
          <div className="flex flex-col gap-2">
            <label
              className={cn(
                'flex items-center gap-2.5 rounded-lg border px-3 py-2 transition-colors',
                task.urgent
                  ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40'
                  : 'border-slate-200 dark:border-slate-700'
              )}
            >
              <input
                type="checkbox"
                checked={task.urgent}
                onChange={(e) => setUrgent(e.target.checked)}
                className="h-4 w-4 accent-red-600"
                aria-label="Mark as urgent"
              />
              <span
                className={cn(
                  'text-[13px] font-medium',
                  task.urgent ? 'text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-400'
                )}
              >
                Urgent physical issue
              </span>
            </label>
            {task.urgent && (
              <Textarea
                className="min-h-[60px] resize-y rounded-lg border-red-200 text-[13px] dark:border-red-900 dark:bg-slate-900"
                value={reasonDraft ?? task.urgent_reason ?? ''}
                placeholder="Why is this urgent? The flag cannot stay set without a reason."
                aria-label="Urgent reason"
                onChange={(e) => {
                  setReasonDraft(e.target.value)
                  queue({ urgent_reason: e.target.value })
                }}
                onBlur={flush}
              />
            )}
          </div>

          {/* Minimal machine facts (PRD §9) — only what helps coordinate. */}
          <div className="grid grid-cols-3 gap-2.5 max-[420px]:grid-cols-1">
            <label className="flex flex-col gap-1">
              <span className={fieldLabelClass}>Unit / machine ID</span>
              <Input
                className={cn(controlClass, 'h-8 text-[13px]')}
                defaultValue={task.unit_id ?? ''}
                placeholder="e.g. 1042"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v !== (task.unit_id ?? '')) onSave({ unit_id: v || null })
                }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={fieldLabelClass}>Location</span>
              <Input
                className={cn(controlClass, 'h-8 text-[13px]')}
                defaultValue={task.location ?? ''}
                placeholder="Venue / site"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v !== (task.location ?? '')) onSave({ location: v || null })
                }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={fieldLabelClass}>Model / type</span>
              <Input
                className={cn(controlClass, 'h-8 text-[13px]')}
                defaultValue={task.model_type ?? ''}
                placeholder="Optional"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v !== (task.model_type ?? '')) onSave({ model_type: v || null })
                }}
              />
            </label>
          </div>

          {/* The routine to follow and the document behind it (PRD §8.4). The
              MVP stores the name and a link — no checklist engine. */}
          <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
            <label className="flex flex-col gap-1">
              <span className={fieldLabelClass}>Routine</span>
              <Input
                className={cn(controlClass, 'h-8 text-[13px]')}
                value={routineDraft ?? task.routine_name ?? ''}
                placeholder="Name of the routine to follow"
                onChange={(e) => {
                  setRoutineDraft(e.target.value)
                  queue({ routine_name: e.target.value.trim() || null })
                }}
                onBlur={flush}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={fieldLabelClass}>Procedure document</span>
              <Select
                value={task.routine_document_id ?? NO_DOCUMENT}
                onValueChange={(next) => onSave({ routine_document_id: next === NO_DOCUMENT ? null : next })}
              >
                <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="Procedure document">
                  <SelectValue placeholder="None linked" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_DOCUMENT}>None linked</SelectItem>
                  {documents.map((doc) => (
                    <SelectItem key={doc.id} value={doc.id}>
                      {doc.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          {/* The category the org chart routes on (PRD §8.4). */}
          <label className="flex flex-col gap-1">
            <span className={fieldLabelClass}>Issue category</span>
            <Select
              value={task.issue_category ?? NO_CATEGORY}
              onValueChange={(next) =>
                onSave({ issue_category: next === NO_CATEGORY ? null : (next as IssueCategory) })
              }
            >
              <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="Issue category">
                <SelectValue placeholder="Uncategorised" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CATEGORY}>Uncategorised</SelectItem>
                {ISSUE_CATEGORIES.map((c) => (
                  <SelectItem key={c.id} value={c.id} title={c.hint}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          {/* The component that failed, when this is a hardware issue (PRD §9).
              One controlled column so the pattern is countable. */}
          <label className="flex flex-col gap-1">
            <span className={fieldLabelClass}>Component that failed</span>
            <Select
              value={task.component_failure ?? NO_COMPONENT}
              onValueChange={(next) => onSave({ component_failure: next === NO_COMPONENT ? null : next })}
            >
              <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="Component that failed">
                <SelectValue placeholder="None recorded" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_COMPONENT}>None recorded</SelectItem>
                {COMPONENT_FAILURES.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
      )}
    </section>
  )
}
