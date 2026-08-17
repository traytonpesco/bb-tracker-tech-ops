// `/routing` — the org chart (PRD §8.4, §16). Everyone on the team, the role
// they are recorded as holding, and where open work is piling up.
//
// The chart proposes; accepting a handoff is what moves the work. Nothing here
// auto-assigns a task, and nothing here ranks people — "helping other areas" is
// credit, and an area under load is a hiring signal, not a scoreboard.

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
import { useSetOrgRole } from '@/data/mutations'
import { useAllTasks, useProfiles, type TeamMember } from '@/data/queries'
import {
  FLOW_LEVELS,
  WORK_AREAS,
  flowMeta,
  flowOf,
  workAreaLabel,
  type FlowLevel,
  type WorkArea
} from '@/data/workAreas'
import { ErrorBanner, errorMessage, fieldLabelClass } from '@/components/task/fields'
import { PageState, errorText } from './cells'

export default function Routing() {
  const { profile } = useAuth()
  const profiles = useProfiles()
  const tasks = useAllTasks()
  const [error, setError] = useState<string | null>(null)
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null)

  if (profiles.isLoading || tasks.isLoading) return <PageState>Loading…</PageState>
  if (profiles.error) return <PageState>{errorText(profiles.error)}</PageState>
  if (tasks.error) return <PageState>{errorText(tasks.error)}</PageState>

  const people = profiles.data ?? []
  // The guard the database enforces: Visionaries (by default area) and admins.
  const canEdit = Boolean(profile?.is_admin) || profile?.default_work_area === 'visionaries'

  return (
    <div className="connect-rise px-4 py-5 md:px-6">
      <header className="mb-5">
        <h1 className="truncate text-xl font-bold tracking-tight">Routing org chart</h1>
        <p className="text-[13px] text-slate-500 dark:text-slate-400">
          Everyone, the role they are recorded as holding, and where open work is piling up. The
          chart proposes; accepting a handoff is what moves the work.
        </p>
      </header>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      <AreaSignals people={people} />

      <PeopleDirectory
        people={people}
        canEdit={canEdit}
        editingPersonId={editingPersonId}
        onEdit={setEditingPersonId}
        onError={setError}
      />

      {!canEdit && (
        <p className="mt-4 text-[12.5px] text-slate-400 dark:text-slate-500">
          Only Visionaries and admins can change the chart.{' '}
          <Link to="/areas/operations" className="text-primary hover:underline">
            Open Operations
          </Link>
        </p>
      )}
    </div>
  )
}

interface PersonLoad {
  inRole: number
  helping: number
  frozen: number
}

interface AreaLoad {
  open: number
  urgent: number
  frozen: number
  people: number
  flow: FlowLevel
}

function AreaSignals({ people }: { people: TeamMember[] }) {
  const { data: tasks = [] } = useAllTasks()

  const byArea = useMemo(() => {
    const loads = new Map<WorkArea, AreaLoad>()
    for (const area of WORK_AREAS) {
      loads.set(area.id, { open: 0, urgent: 0, frozen: 0, people: 0, flow: 'flowing' })
    }
    for (const person of people) {
      if (!person.default_work_area) continue
      const load = loads.get(person.default_work_area)
      if (load) load.people += 1
    }
    for (const task of tasks) {
      if (task.status === 'done') continue
      const load = loads.get(task.work_area)
      if (!load) continue
      load.open += 1
      if (task.urgent) load.urgent += 1
      if (task.status === 'blocked') load.frozen += 1
    }
    for (const load of loads.values()) {
      const perPerson = load.people > 0 ? load.open / load.people : load.open
      if (load.frozen > 0) load.flow = 'frozen'
      else if (load.urgent > 0) load.flow = 'stuck'
      else if (perPerson >= 4) load.flow = 'slowing'
      else if (perPerson >= 2) load.flow = 'steady'
      else load.flow = 'flowing'
    }
    return loads
  }, [people, tasks])

  return (
    <section className="mb-6">
      <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
        Areas under load
      </h2>
      <p className="mb-3 px-1 text-[12.5px] text-slate-500 dark:text-slate-400">
        Open work per person is a hiring signal, not a score. An area with more work than people is
        where the next hire goes.
      </p>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {WORK_AREAS.map((area) => {
          const load = byArea.get(area.id) ?? { open: 0, urgent: 0, frozen: 0, people: 0, flow: 'flowing' }
          const flow = flowMeta(load.flow)
          return (
            <Link
              key={area.id}
              to={`/areas/${area.id}`}
              className="rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-primary/40 dark:border-slate-800"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {area.label}
                </span>
                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', flow.text)}>
                  {flow.label}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-3 text-[12.5px] text-slate-600 dark:text-slate-400">
                <span>{load.open} open</span>
                <span>{load.people} people</span>
                {load.urgent > 0 && <span className="text-red-600 dark:text-red-400">{load.urgent} urgent</span>}
                {load.frozen > 0 && <span>{load.frozen} frozen</span>}
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function PeopleDirectory({
  people,
  canEdit,
  editingPersonId,
  onEdit,
  onError
}: {
  people: TeamMember[]
  canEdit: boolean
  editingPersonId: string | null
  onEdit: (id: string | null) => void
  onError: (message: string | null) => void
}) {
  const { data: tasks = [] } = useAllTasks()
  const loadById = useMemo(() => {
    const loads = new Map<string, PersonLoad>()
    const areaOf = new Map(people.map((p) => [p.id, p.default_work_area]))
    for (const task of tasks) {
      if (!task.owner_id || task.status === 'done') continue
      const current = loads.get(task.owner_id) ?? { inRole: 0, helping: 0, frozen: 0 }
      const home = areaOf.get(task.owner_id)
      if (home && task.work_area === home) current.inRole += 1
      else current.helping += 1
      if (task.status === 'blocked') current.frozen += 1
      loads.set(task.owner_id, current)
    }
    return loads
  }, [people, tasks])

  return (
    <section className="mb-2">
      <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
        People
      </h2>
      <p className="mb-3 px-1 text-[12.5px] text-slate-500 dark:text-slate-400">
        Recorded role versus open work. Helping another area is credit — it is not a ranking.
      </p>
      <ul className="flex flex-col gap-2">
        {people.map((person) => (
          <PersonCard
            key={person.id}
            person={person}
            load={loadById.get(person.id) ?? { inRole: 0, helping: 0, frozen: 0 }}
            canEdit={canEdit}
            editing={editingPersonId === person.id}
            onEdit={() => onEdit(person.id)}
            onDone={() => onEdit(null)}
            onError={onError}
          />
        ))}
      </ul>
    </section>
  )
}

function PersonCard({
  person,
  load,
  canEdit,
  editing,
  onEdit,
  onDone,
  onError
}: {
  person: TeamMember
  load: PersonLoad
  canEdit: boolean
  editing: boolean
  onEdit: () => void
  onDone: () => void
  onError: (message: string | null) => void
}) {
  const setRole = useSetOrgRole()
  const [label, setLabel] = useState(person.role_label ?? '')
  const [description, setDescription] = useState(person.role_description ?? '')
  const [area, setArea] = useState<WorkArea | null>(person.default_work_area)

  const total = load.inRole + load.helping
  const flow = load.frozen > 0 ? 'frozen' : total >= 5 ? 'stuck' : total >= 3 ? 'slowing' : total >= 1 ? 'steady' : 'flowing'
  const flowStyle = flowMeta(flow)

  return (
    <li className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
      <div className="flex items-start gap-3">
        <Avatar name={person.name || person.email} size={32} title={person.email} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                {person.name || person.email}
              </p>
              <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                {person.role_label || 'No role recorded'}
                {person.default_work_area && ` · ${workAreaLabel(person.default_work_area)}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', flowStyle.text)}>
                {flowStyle.label}
              </span>
              {canEdit && !editing && (
                <Button size="sm" variant="ghost" className="h-7 rounded-full px-2.5 text-[12px]" onClick={onEdit}>
                  Edit
                </Button>
              )}
            </div>
          </div>
          {person.role_description && !editing && (
            <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">
              {person.role_description}
            </p>
          )}
          <div className="mt-2 flex items-baseline gap-3 text-[12.5px] text-slate-600 dark:text-slate-400">
            <span>{load.inRole} in role</span>
            <span>{load.helping} helping</span>
            {load.frozen > 0 && <span className="text-red-600 dark:text-red-400">{load.frozen} frozen</span>}
          </div>
        </div>
      </div>

      {editing && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <label className="flex flex-col gap-1">
            <span className={fieldLabelClass}>Role label</span>
            <Input
              className="h-8 text-[13px]"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Project lead, Trainers app"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={fieldLabelClass}>Role description</span>
            <Textarea
              className="min-h-[60px] text-[13px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this person is responsible for"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={fieldLabelClass}>Default work area</span>
            <Select
              value={area ?? '__none__'}
              onValueChange={(next) => setArea(next === '__none__' ? null : (next as WorkArea))}
            >
              <SelectTrigger className="h-8 text-[13px]">
                <SelectValue placeholder="No default area" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No default area</SelectItem>
                {WORK_AREAS.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-8 rounded-full"
              disabled={setRole.isPending}
              onClick={() => {
                setRole.mutate(
                  {
                    profileId: person.id,
                    role_label: label.trim() || null,
                    role_description: description.trim() || null,
                    default_work_area: area
                  },
                  {
                    onSuccess: onDone,
                    onError: (e) => onError(errorMessage(e))
                  }
                )
              }}
            >
              Save
            </Button>
            <Button size="sm" variant="ghost" className="h-8 rounded-full" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}
