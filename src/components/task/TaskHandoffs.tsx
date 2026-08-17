// The handoffs on one task (PRD §8.2): how work crosses a person, a work area
// or a region without losing context.
//
// The composer is where the org chart meets the task. Picking an issue category
// proposes a destination from `work_area_routes` and says why (PRD §8.4); the
// sender can correct the person and area before sending, because the chart
// proposes and the human decides. Accepting applies the requested owner/area as
// a second write to the task — the database refuses a forged transfer, and the
// mutation orders the two writes so a refused task change never leaves an
// "accepted" handoff behind.

import { useMemo, useState } from 'react'
import { ArrowRightLeft, Loader2, Send } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useAuth } from '@/lib/auth'
import {
  useCreateHandoff,
  useRespondToHandoff,
  useWithdrawHandoff,
  type HandoffDraft
} from '@/data/mutations'
import {
  proposeRoute,
  useHandoffs,
  useWorkAreaRoutes,
  type HandoffRow,
  type TaskRow,
  type TeamMember
} from '@/data/queries'
import { formatRegionDate, formatRegionTime, relativeToNow } from '@/data/freshness'
import {
  HANDOFF_STATES,
  ISSUE_CATEGORIES,
  REGIONS,
  WORK_AREAS,
  handoffStateMeta,
  isHandoffOpen,
  isWorkArea,
  regionTimeZone,
  workAreaLabel,
  type IssueCategory,
  type Region,
  type WorkArea
} from '@/data/workAreas'
import { controlClass, errorMessage, fieldLabelClass } from './fields'

const NO_PERSON = '__none__'
const NO_CATEGORY = '__none__'

interface TaskHandoffsProps {
  task: TaskRow
  people: TeamMember[]
  onError: (message: string | null) => void
}

export function TaskHandoffs({ task, people, onError }: TaskHandoffsProps) {
  const { user } = useAuth()
  const { data: allHandoffs = [] } = useHandoffs()
  const [composing, setComposing] = useState(false)

  const handoffs = useMemo(
    () =>
      allHandoffs
        .filter((h) => h.task_id === task.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [allHandoffs, task.id]
  )

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <span className={fieldLabelClass}>Handoffs</span>
        {!composing && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 rounded-full px-2 text-[12px]"
            onClick={() => setComposing(true)}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden />
            Hand off
          </Button>
        )}
      </div>

      {composing && (
        <HandoffComposer
          task={task}
          people={people}
          senderId={user?.id ?? ''}
          onDone={() => setComposing(false)}
          onError={onError}
        />
      )}

      {handoffs.length === 0 && !composing ? (
        <p className="px-1 text-[12.5px] text-slate-400 dark:text-slate-500">
          No handoffs yet. Handing off moves the next action to another person, area or region with
          the context to continue.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {handoffs.map((handoff) => (
            <HandoffCard key={handoff.id} handoff={handoff} people={people} viewerId={user?.id ?? ''} onError={onError} />
          ))}
        </ul>
      )}
    </section>
  )
}

function HandoffComposer({
  task,
  people,
  senderId,
  onDone,
  onError
}: {
  task: TaskRow
  people: TeamMember[]
  senderId: string
  onDone: () => void
  onError: (message: string | null) => void
}) {
  const { data: routes = [] } = useWorkAreaRoutes()
  const createHandoff = useCreateHandoff()

  const sender = people.find((p) => p.id === senderId)
  const fromArea: WorkArea = task.work_area
  const fromRegion: Region = 'us'

  const [category, setCategory] = useState<IssueCategory | null>(
    (task.issue_category as IssueCategory | null) ?? null
  )
  const [toArea, setToArea] = useState<WorkArea>(task.work_area)
  const [toPersonId, setToPersonId] = useState<string | null>(null)
  const [toRegion, setToRegion] = useState<Region>(fromRegion === 'us' ? 'uk' : 'us')
  const [context, setContext] = useState('')
  const [requestedAction, setRequestedAction] = useState('')
  const [openQuestions, setOpenQuestions] = useState('')
  const [links, setLinks] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [routeReason, setRouteReason] = useState('')
  const [routeId, setRouteId] = useState<string | null>(null)
  const [applyOwner, setApplyOwner] = useState(true)
  const [applyWorkArea, setApplyWorkArea] = useState(true)

  // The org chart proposes; the human decides. Recompute the proposal whenever
  // the category changes, and pre-fill the destination — every field stays
  // editable afterwards.
  const proposal = useMemo(() => proposeRoute(routes, category), [routes, category])

  const applyProposal = (cat: IssueCategory | null) => {
    setCategory(cat)
    const p = proposeRoute(routes, cat)
    if (p) {
      setToArea(p.route.work_area)
      setToPersonId(p.ownerId)
      setRouteId(p.route.id)
      setRouteReason(p.reason)
    } else {
      setRouteId(null)
      setRouteReason('')
    }
  }

  const canSend = requestedAction.trim().length > 0 && !createHandoff.isPending

  const send = () => {
    onError(null)
    const draft: HandoffDraft = {
      task_id: task.id,
      to_profile_id: toPersonId,
      from_work_area: fromArea,
      to_work_area: toArea,
      from_region: fromRegion,
      to_region: toRegion,
      context: context.trim(),
      requested_action: requestedAction.trim(),
      open_questions: openQuestions.trim(),
      links: links.trim(),
      procedure_id: null,
      route_id: routeId,
      route_reason: routeReason,
      issue_category: category,
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      apply_owner: applyOwner,
      apply_work_area: applyWorkArea
    }
    createHandoff.mutate(draft, {
      onSuccess: onDone,
      onError: (err) => onError(errorMessage(err))
    })
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
      <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>Issue category</span>
          <Select
            value={category ?? NO_CATEGORY}
            onValueChange={(next) => applyProposal(next === NO_CATEGORY ? null : (next as IssueCategory))}
          >
            <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="Issue category">
              <SelectValue placeholder="Pick a category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CATEGORY}>Pick a category</SelectItem>
              {ISSUE_CATEGORIES.map((c) => (
                <SelectItem key={c.id} value={c.id} title={c.hint}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <div className="flex flex-col gap-1">
          <span className={fieldLabelClass}>Proposed route</span>
          <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[12px] leading-snug text-slate-600 dark:bg-slate-900 dark:text-slate-400">
            {proposal ? proposal.reason : 'Pick a category and the org chart proposes a destination.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>To person</span>
          <Select value={toPersonId ?? NO_PERSON} onValueChange={(v) => setToPersonId(v === NO_PERSON ? null : v)}>
            <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="To person">
              <SelectValue placeholder="Unassigned" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PERSON}>Unassigned</SelectItem>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name || p.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>To work area</span>
          <Select value={toArea} onValueChange={(v) => setToArea(v as WorkArea)}>
            <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="To work area">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WORK_AREAS.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>To region</span>
          <Select value={toRegion} onValueChange={(v) => setToRegion(v as Region)}>
            <SelectTrigger className={cn(controlClass, 'h-8 text-[13px]')} aria-label="To region">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REGIONS.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>Due (both regions)</span>
          <Input
            type="datetime-local"
            className={cn(controlClass, 'h-8 text-[13px]')}
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            aria-label="Due time"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className={fieldLabelClass}>Current state</span>
        <Textarea
          className="min-h-[54px] resize-y rounded-lg border-slate-300 text-[13px] dark:border-slate-700 dark:bg-slate-900"
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="Where things stand, concisely."
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={fieldLabelClass}>Requested next action</span>
        <Textarea
          className="min-h-[54px] resize-y rounded-lg border-slate-300 text-[13px] dark:border-slate-700 dark:bg-slate-900"
          value={requestedAction}
          onChange={(e) => setRequestedAction(e.target.value)}
          placeholder="What the receiving side should do next."
        />
      </label>
      <div className="grid grid-cols-2 gap-2.5 max-[420px]:grid-cols-1">
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>Open questions</span>
          <Textarea
            className="min-h-[44px] resize-y rounded-lg border-slate-300 text-[13px] dark:border-slate-700 dark:bg-slate-900"
            value={openQuestions}
            onChange={(e) => setOpenQuestions(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabelClass}>Links / evidence</span>
          <Textarea
            className="min-h-[44px] resize-y rounded-lg border-slate-300 text-[13px] dark:border-slate-700 dark:bg-slate-900"
            value={links}
            onChange={(e) => setLinks(e.target.value)}
          />
        </label>
      </div>

      <div className="flex items-center gap-4 text-[12.5px] text-slate-600 dark:text-slate-400">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={applyOwner}
            onChange={(e) => setApplyOwner(e.target.checked)}
            className="h-3.5 w-3.5 accent-primary"
          />
          Transfer owner
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={applyWorkArea}
            onChange={(e) => setApplyWorkArea(e.target.checked)}
            className="h-3.5 w-3.5 accent-primary"
          />
          Transfer work area
        </label>
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" className="h-8 rounded-full" onClick={onDone}>
          Cancel
        </Button>
        <Button type="button" size="sm" className="h-8 gap-1.5 rounded-full" disabled={!canSend} onClick={send}>
          {createHandoff.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden />
          )}
          Send handoff
        </Button>
      </div>
    </div>
  )
}

function HandoffCard({
  handoff,
  people,
  viewerId,
  onError
}: {
  handoff: HandoffRow
  people: TeamMember[]
  viewerId: string
  onError: (message: string | null) => void
}) {
  const respond = useRespondToHandoff()
  const withdraw = useWithdrawHandoff()
  const [note, setNote] = useState('')
  const [responding, setResponding] = useState(false)

  const state = handoffStateMeta(handoff.state)
  const from = people.find((p) => p.id === handoff.from_profile_id)
  const to = people.find((p) => p.id === handoff.to_profile_id)
  const isRecipient = viewerId === handoff.to_profile_id
  const isSender = viewerId === handoff.from_profile_id
  const open = isHandoffOpen(handoff.state)

  const act = (next: 'accepted' | 'needs_clarification' | 'completed') => {
    onError(null)
    respond.mutate(
      { handoff, state: next, note },
      {
        onSuccess: () => {
          setResponding(false)
          setNote('')
        },
        onError: (err) => onError(errorMessage(err))
      }
    )
  }

  return (
    <li className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', state.chip)}>
          {state.label}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px]">
          <span className="font-medium">{from?.name || from?.email || 'Someone'}</span>
          <span className="text-slate-400"> → </span>
          <span className="font-medium">{to?.name || to?.email || workAreaLabel(handoff.to_work_area)}</span>
        </span>
        <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
          {workAreaLabel(handoff.from_work_area)} → {workAreaLabel(handoff.to_work_area)}
        </span>
      </div>

      {handoff.requested_action && (
        <p className="mt-1.5 text-[12.5px] text-slate-600 dark:text-slate-400">{handoff.requested_action}</p>
      )}
      {handoff.route_reason && (
        <p className="mt-1 text-[11.5px] italic text-slate-400 dark:text-slate-500">{handoff.route_reason}</p>
      )}

      {handoff.due_at && (
        <p className="mt-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
          Due {formatRegionDate(handoff.due_at, regionTimeZone(handoff.from_region))}{' '}
          {formatRegionTime(handoff.due_at, regionTimeZone(handoff.from_region))} UK ·{' '}
          {formatRegionTime(handoff.due_at, regionTimeZone(handoff.to_region))} US
          {relativeToNow(handoff.due_at) ? ` (${relativeToNow(handoff.due_at)})` : ''}
        </p>
      )}

      {open && (isRecipient || isSender) && (
        <div className="mt-2.5 flex flex-col gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/60">
          {responding && (
            <Textarea
              className="min-h-[44px] resize-y rounded-lg border-slate-300 text-[12.5px] dark:border-slate-700 dark:bg-slate-900"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note (optional)"
            />
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {isRecipient && (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 rounded-full px-2.5 text-[12px]"
                  disabled={respond.isPending}
                  onClick={() => act('accepted')}
                >
                  Accept
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-full px-2.5 text-[12px]"
                  disabled={respond.isPending}
                  onClick={() => (responding ? act('needs_clarification') : setResponding(true))}
                >
                  Ask for clarification
                </Button>
              </>
            )}
            {isRecipient && handoff.state === 'accepted' && (
              <Button
                type="button"
                size="sm"
                className="h-7 rounded-full px-2.5 text-[12px]"
                disabled={respond.isPending}
                onClick={() => act('completed')}
              >
                Mark complete
              </Button>
            )}
            {isSender && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 rounded-full px-2.5 text-[12px] text-slate-500"
                disabled={withdraw.isPending}
                onClick={() => {
                  onError(null)
                  withdraw.mutate(handoff.id, { onError: (err) => onError(errorMessage(err)) })
                }}
              >
                Withdraw
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}
