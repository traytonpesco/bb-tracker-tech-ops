// The hierarchy tree from plan §8 Wireframe 0 — initiative → task → subtask,
// plus a `Documents (n)` node per initiative — rendered inside `Sidebar`'s
// nav. The collapse mechanism and width tokens stay in `Sidebar.tsx`; nothing
// here touches them.
//
// Expansion is a device preference keyed by node id (initiative id, task id,
// or `docs:<initiativeId>`), persisted like the rail's collapsed state. The
// one default that is not `false`: the initiative you are currently inside
// auto-expands (plan §8 Journey 3 — the tree must not make you re-find your
// place on every navigation). An explicit toggle always wins over that
// default, so collapsing the current initiative sticks.

import { useEffect, useMemo, useState } from 'react'
import { matchPath, NavLink, useLocation } from 'react-router-dom'
import { ChevronRight, FileText, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { byDueDate } from '@/data/derive'
import {
  useAllTasks,
  useInitiativeOverview,
  useProfiles,
  type InitiativeRow,
  type PersonRef,
  type TaskRow
} from '@/data/queries'
import { WORK_AREAS, workAreaPath } from '@/data/workAreas'
import { useTaskPanel } from '@/components/task/TaskPanelProvider'
import { useDocumentPanel } from '@/components/documents/DocumentPanelProvider'
import { NewDocumentDialog } from '@/components/documents/NewDocumentDialog'
import { DeleteDocumentControl } from '@/components/documents/DeleteDocumentControl'
import { setDocDragData } from '@/components/documents/docDrag'
import { useDocDropTarget } from '@/components/documents/useDocDropTarget'
import type { DroppedDocFile } from '@/components/documents/docFileDrop'
import { useFileDropTarget } from '@/components/documents/useFileDropTarget'

const EXPANDED_KEY = 'bbct.sidebar.expanded.v1'

interface Expansion {
  isOpen: (id: string, fallback?: boolean) => boolean
  toggle: (id: string, fallback?: boolean) => void
}

function readExpanded(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY)
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

function useExpansion(): Expansion {
  const [stored, setStored] = useState<Record<string, boolean>>(readExpanded)

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_KEY, JSON.stringify(stored))
    } catch {
      // Device preference only.
    }
  }, [stored])

  return {
    isOpen: (id, fallback = false) => stored[id] ?? fallback,
    toggle: (id, fallback = false) => setStored((m) => ({ ...m, [id]: !(m[id] ?? fallback) }))
  }
}

interface InitiativeTree {
  topLevel: TaskRow[]
  childrenOf: Map<string, TaskRow[]>
}

const EMPTY_TREE: InitiativeTree = { topLevel: [], childrenOf: new Map() }

function buildTree(tasks: TaskRow[] | undefined): Map<string, InitiativeTree> {
  const byInitiative = new Map<string, InitiativeTree>()
  if (!tasks) return byInitiative
  for (const task of tasks) {
    let tree = byInitiative.get(task.initiative_id)
    if (!tree) {
      tree = { topLevel: [], childrenOf: new Map() }
      byInitiative.set(task.initiative_id, tree)
    }
    if (task.parent_task_id) {
      const list = tree.childrenOf.get(task.parent_task_id)
      if (list) list.push(task)
      else tree.childrenOf.set(task.parent_task_id, [task])
    } else {
      tree.topLevel.push(task)
    }
  }
  // The query orders by due date without a tiebreak; `byDueDate` adds the
  // title tiebreak so the tree cannot reshuffle between refetches.
  for (const tree of byInitiative.values()) {
    tree.topLevel.sort(byDueDate)
    for (const list of tree.childrenOf.values()) list.sort(byDueDate)
  }
  return byInitiative
}

const rowIdle =
  'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100'
const rowCurrent = 'bg-primary/10 font-medium text-primary'

function Disclosure({
  open,
  controls,
  label,
  onToggle
}: {
  open: boolean
  controls: string
  label: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-white/5 dark:hover:text-slate-200"
    >
      <ChevronRight
        className={cn('h-3.5 w-3.5 transition-transform duration-200', open && 'rotate-90')}
        aria-hidden
      />
    </button>
  )
}

function SubtaskRow({ task }: { task: TaskRow }) {
  const { openTask, openTaskId } = useTaskPanel()
  const { dropProps, dropClassName } = useDocDropTarget(task)

  return (
    <li className="pl-11 pr-1.5">
      <button
        type="button"
        onClick={() => openTask(task.id)}
        title={task.title}
        {...dropProps}
        className={cn(
          'flex min-w-0 w-full items-center rounded-md px-1.5 py-1 text-left text-[12.5px] transition-colors',
          openTaskId === task.id ? rowCurrent : rowIdle,
          dropClassName
        )}
      >
        <span className="truncate">{task.title}</span>
      </button>
    </li>
  )
}

function TaskNode({
  task,
  childrenOf,
  expansion
}: {
  task: TaskRow
  childrenOf: Map<string, TaskRow[]>
  expansion: Expansion
}) {
  const { openTask, openTaskId } = useTaskPanel()
  const { dropProps, dropClassName } = useDocDropTarget(task)
  const subtasks = childrenOf.get(task.id) ?? []
  const hasSubtasks = subtasks.length > 0
  const open = expansion.isOpen(task.id)
  const listId = `tree-task-${task.id}`

  return (
    <li>
      <div className="flex items-center gap-0.5 pl-6 pr-1.5">
        {hasSubtasks ? (
          <Disclosure
            open={open}
            controls={listId}
            label={`${open ? 'Collapse' : 'Expand'} ${task.title}`}
            onToggle={() => expansion.toggle(task.id)}
          />
        ) : (
          <span className="w-5 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          onClick={() => openTask(task.id)}
          title={task.title}
          {...dropProps}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12.5px] transition-colors',
            openTaskId === task.id ? rowCurrent : rowIdle,
            dropClassName
          )}
        >
          <span className="truncate">{task.title}</span>
          {hasSubtasks && (
            <span className="ml-auto shrink-0 tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
              {task.subDone}/{task.subTotal}
            </span>
          )}
        </button>
      </div>
      {hasSubtasks && open && (
        <ul id={listId} className="flex flex-col gap-px pb-0.5">
          {subtasks.map((sub) => (
            <SubtaskRow key={sub.id} task={sub} />
          ))}
        </ul>
      )}
    </li>
  )
}

function DocumentsNode({
  initiative,
  expansion
}: {
  initiative: InitiativeRow
  expansion: Expansion
}) {
  const { openDocument, openDocumentId, close } = useDocumentPanel()
  const docs = initiative.documents
  const nodeId = `docs:${initiative.id}`
  const open = expansion.isOpen(nodeId)
  const listId = `tree-docs-${initiative.id}`
  const [createOpen, setCreateOpen] = useState(false)
  const [draggingDocId, setDraggingDocId] = useState<string | null>(null)
  const [droppedFile, setDroppedFile] = useState<DroppedDocFile | null>(null)
  const [dropError, setDropError] = useState<string | null>(null)

  const startCreating = (file: DroppedDocFile | null = null) => {
    setDropError(null)
    setDroppedFile(file)
    setCreateOpen(true)
  }

  const { dropProps, dropClassName } = useFileDropTarget({
    onFile: startCreating,
    onError: setDropError
  })

  return (
    <li {...dropProps} className={cn('rounded-md pl-6 pr-1.5', dropClassName)}>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => expansion.toggle(nodeId)}
          aria-expanded={open}
          aria-controls={listId}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[12.5px] transition-colors',
            'text-slate-500 hover:bg-slate-900/5 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200'
          )}
        >
          <ChevronRight
            className={cn('h-3.5 w-3.5 shrink-0 transition-transform duration-200', open && 'rotate-90')}
            aria-hidden
          />
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">Documents ({docs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => startCreating()}
          aria-label={`New document in ${initiative.name}`}
          title="New document — or drop a .md, .html or .txt file on this folder"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-primary dark:hover:bg-white/5"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      {dropError && (
        <p
          role="alert"
          className="flex items-start gap-1 px-1.5 py-1 text-[11.5px] leading-snug text-red-600 dark:text-red-400"
        >
          <span className="flex-1">{dropError}</span>
          <button
            type="button"
            onClick={() => setDropError(null)}
            aria-label="Dismiss error"
            className="shrink-0 opacity-60 hover:opacity-100"
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </p>
      )}
      {open && (
        <ul id={listId} className="flex flex-col gap-px pb-0.5">
          {docs.length === 0 ? (
            <li className="pl-5 px-1.5 py-1 text-[12px] text-slate-400 dark:text-slate-500">
              No documents yet.{' '}
              <button
                type="button"
                onClick={() => startCreating()}
                className="text-primary hover:underline"
              >
                Add one
              </button>
            </li>
          ) : (
            docs.map((doc) => (
              <li key={doc.id} className="group/doc pl-5">
                <div className="relative flex items-center gap-0.5">
                  <button
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      setDocDragData(event.dataTransfer, {
                        docId: doc.id,
                        initiativeId: initiative.id
                      })
                      setDraggingDocId(doc.id)
                      event.stopPropagation()
                    }}
                    onDragEnd={() => setDraggingDocId(null)}
                    onClick={() => openDocument(doc.id)}
                    title={`${doc.title} — drag onto a task to attach`}
                    className={cn(
                      'flex min-w-0 flex-1 cursor-grab items-center rounded-md px-1.5 py-1 text-left text-[12.5px] transition-colors active:cursor-grabbing',
                      openDocumentId === doc.id ? rowCurrent : rowIdle,
                      draggingDocId === doc.id && 'opacity-40'
                    )}
                  >
                    <span className="truncate">{doc.title}</span>
                  </button>
                  <DeleteDocumentControl
                    documentId={doc.id}
                    title={doc.title}
                    variant="icon"
                    onDeleted={() => {
                      if (openDocumentId === doc.id) close()
                    }}
                  />
                </div>
              </li>
            ))
          )}
        </ul>
      )}
      <NewDocumentDialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next)
          if (!next) setDroppedFile(null)
        }}
        defaultInitiativeId={initiative.id}
        prefillFile={droppedFile}
        onCreated={(doc) => openDocument(doc.id)}
      />
    </li>
  )
}

function InitiativeNode({
  initiative,
  tree,
  isCurrent,
  expansion
}: {
  initiative: InitiativeRow
  tree: InitiativeTree
  isCurrent: boolean
  expansion: Expansion
}) {
  // Every initiative exposes a Documents folder, even when it is empty.
  const hasChildren = true
  const open = expansion.isOpen(initiative.id, isCurrent)
  const listId = `tree-init-${initiative.id}`

  return (
    <li>
      <div className="flex items-center gap-0.5 pl-1 pr-1.5">
        {hasChildren ? (
          <Disclosure
            open={open}
            controls={listId}
            label={`${open ? 'Collapse' : 'Expand'} ${initiative.name}`}
            onToggle={() => expansion.toggle(initiative.id, isCurrent)}
          />
        ) : (
          <span className="w-5 shrink-0" aria-hidden />
        )}
        <NavLink
          to={`/i/${initiative.id}`}
          title={initiative.name}
          className={({ isActive }) =>
            cn(
              'flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition-colors',
              isActive
                ? rowCurrent
                : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-slate-100'
            )
          }
        >
          <span
            className="h-3.5 w-[3px] shrink-0 rounded-full"
            style={{ background: initiative.color }}
            aria-hidden
          />
          <span className="truncate">{initiative.name}</span>
        </NavLink>
      </div>
      {hasChildren && open && (
        <ul id={listId} className="flex flex-col gap-px pb-1">
          {tree.topLevel.map((task) => (
            <TaskNode key={task.id} task={task} childrenOf={tree.childrenOf} expansion={expansion} />
          ))}
          <DocumentsNode initiative={initiative} expansion={expansion} />
        </ul>
      )}
    </li>
  )
}

/**
 * The `PEOPLE` section (plan §11.2): every teammate with their open-task
 * count, each linking to their lens. This is the browse entry point for "who
 * is on what" when there is no row in front of you. Flat on purpose — unlike
 * the initiative nodes there is nothing underneath a person to disclose.
 */
function PeopleSection({
  collapsed,
  people,
  openCounts
}: {
  collapsed: boolean
  people: PersonRef[]
  openCounts: Map<string, number>
}) {
  if (people.length === 0) return null

  if (collapsed) {
    return (
      <ul
        aria-label="People"
        className="flex flex-col items-center gap-1.5 border-t border-slate-200 pt-2 dark:border-slate-800"
      >
        {people.map((person) => {
          const name = person.name || person.email
          return (
            <li key={person.id}>
              <NavLink
                to={`/who/${person.id}`}
                title={name}
                aria-label={name}
                className={({ isActive }) =>
                  cn(
                    'block rounded-full opacity-80 transition hover:scale-110 hover:opacity-100',
                    isActive &&
                      'opacity-100 ring-2 ring-primary ring-offset-1 ring-offset-white dark:ring-offset-slate-950'
                  )
                }
              >
                <Avatar name={name} size={20} title={name} />
              </NavLink>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="mt-1">
      <div className="mx-1.5 border-t border-slate-200 dark:border-slate-800" aria-hidden />
      <h2 className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
        People
      </h2>
      <ul className="flex flex-col gap-px">
        {people.map((person) => {
          const name = person.name || person.email
          const open = openCounts.get(person.id) ?? 0
          return (
            <li key={person.id} className="pl-1 pr-1.5">
              <NavLink
                to={`/who/${person.id}`}
                title={`${name}'s work`}
                className={({ isActive }) =>
                  cn(
                    'flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition-colors',
                    isActive
                      ? rowCurrent
                      : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-slate-100'
                  )
                }
              >
                <Avatar name={name} size={18} title={name} />
                <span className="truncate">{name}</span>
                {open > 0 && (
                  <span className="ml-auto shrink-0 tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                    {open}
                  </span>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * The `WORK AREAS` section (PRD §7.1): four flat lenses over the shared data.
 * This is a filter, not a permission — every signed-in account can open any
 * area, and the count beside each is that area's open tasks regardless of who
 * owns them. The account's default area only decides which one it lands on
 * first; it never hides the other three.
 */
function WorkAreasSection({
  collapsed,
  openCounts,
  urgentCounts
}: {
  collapsed: boolean
  openCounts: Map<string, number>
  urgentCounts: Map<string, number>
}) {
  if (collapsed) {
    return (
      <ul
        aria-label="Work areas"
        className="flex flex-col items-center gap-1.5 border-t border-slate-200 pt-2 dark:border-slate-800"
      >
        {WORK_AREAS.map((area) => (
          <li key={area.id} className="relative">
            <NavLink
              to={workAreaPath(area.id)}
              title={area.label}
              aria-label={area.label}
              className={({ isActive }) =>
                cn(
                  'flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-bold uppercase tracking-wide transition',
                  isActive
                    ? 'bg-primary/10 text-primary ring-1 ring-primary/40'
                    : 'text-slate-500 hover:bg-slate-900/5 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200'
                )
              }
            >
              {area.short.slice(0, 2)}
            </NavLink>
            {(urgentCounts.get(area.id) ?? 0) > 0 && (
              <span
                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-red-500"
                aria-label={`${urgentCounts.get(area.id)} urgent`}
              />
            )}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="mt-1">
      <div className="mx-1.5 border-t border-slate-200 dark:border-slate-800" aria-hidden />
      <h2 className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
        Work areas
      </h2>
      <ul className="flex flex-col gap-px">
        {WORK_AREAS.map((area) => {
          const open = openCounts.get(area.id) ?? 0
          const urgent = urgentCounts.get(area.id) ?? 0
          return (
            <li key={area.id} className="pl-1 pr-1.5">
              <NavLink
                to={workAreaPath(area.id)}
                title={area.blurb}
                className={({ isActive }) =>
                  cn(
                    'flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition-colors',
                    isActive
                      ? rowCurrent
                      : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-slate-100'
                  )
                }
              >
                <span className="truncate">{area.label}</span>
                {urgent > 0 && (
                  <span
                    className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-1.5 py-px text-[10.5px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-400"
                    title={`${urgent} urgent`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden />
                    {urgent}
                  </span>
                )}
                {urgent === 0 && open > 0 && (
                  <span className="ml-auto shrink-0 tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                    {open}
                  </span>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function SidebarTree({ collapsed }: { collapsed: boolean }) {
  const { data: initiatives } = useInitiativeOverview()
  const { data: tasks } = useAllTasks()
  const { data: people = [] } = useProfiles()
  const { pathname } = useLocation()
  // `Sidebar` sits outside `<Routes>`, so `useParams` is empty here.
  const currentInitiativeId =
    matchPath('/i/:initiativeId', pathname)?.params.initiativeId ?? null
  const expansion = useExpansion()
  const treeByInitiative = useMemo(() => buildTree(tasks), [tasks])

  // One person's open work, counted across both tiers — a subtask is where an
  // assignment actually lands (plan §11.2), so the count cannot skip them.
  const openCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const task of tasks ?? []) {
      if (!task.owner_id || task.status === 'done') continue
      counts.set(task.owner_id, (counts.get(task.owner_id) ?? 0) + 1)
    }
    return counts
  }, [tasks])

  // The work-area counts group by the task's area, not its owner — the whole
  // point of the lens is work by organisational area independent of who holds
  // it (PRD §6). Urgent is counted separately so it can outrank the open count.
  const { areaOpenCounts, areaUrgentCounts } = useMemo(() => {
    const open = new Map<string, number>()
    const urgent = new Map<string, number>()
    for (const task of tasks ?? []) {
      if (task.status === 'done') continue
      open.set(task.work_area, (open.get(task.work_area) ?? 0) + 1)
      if (task.urgent) urgent.set(task.work_area, (urgent.get(task.work_area) ?? 0) + 1)
    }
    return { areaOpenCounts: open, areaUrgentCounts: urgent }
  }, [tasks])

  // People must still render when the workspace has no initiatives yet —
  // otherwise a fresh/empty database hides the whole person lens entry point.
  const initiativeRows = initiatives ?? []
  if (initiativeRows.length === 0 && people.length === 0) return null

  if (collapsed) {
    // The 36px rail keeps the colour bars: which initiatives exist stays
    // readable and each is still one click away (plan §8 Wireframe 0).
    return (
      <div className="mt-1 flex flex-col gap-1.5">
        {initiativeRows.length > 0 && (
          <ul
            aria-label="Initiatives"
            className="flex flex-col items-center gap-1.5 border-t border-slate-200 pt-2 dark:border-slate-800"
          >
            {initiativeRows.map((initiative) => (
              <li key={initiative.id}>
                <NavLink
                  to={`/i/${initiative.id}`}
                  title={initiative.name}
                  aria-label={initiative.name}
                  style={{ background: initiative.color }}
                  className={({ isActive }) =>
                    cn(
                      'block h-5 w-3 rounded-full opacity-70 transition hover:scale-110 hover:opacity-100',
                      isActive &&
                        'opacity-100 ring-2 ring-primary ring-offset-1 ring-offset-white dark:ring-offset-slate-950'
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
        <WorkAreasSection collapsed openCounts={areaOpenCounts} urgentCounts={areaUrgentCounts} />
        <PeopleSection collapsed people={people} openCounts={openCounts} />
      </div>
    )
  }

  return (
    <div className="connect-slide-in-sidebar mt-1">
      {initiativeRows.length > 0 && (
        <>
          <div className="mx-1.5 border-t border-slate-200 dark:border-slate-800" aria-hidden />
          <h2 className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
            Initiatives
          </h2>
          <ul className="flex flex-col gap-px">
            {initiativeRows.map((initiative) => (
              <InitiativeNode
                key={initiative.id}
                initiative={initiative}
                tree={treeByInitiative.get(initiative.id) ?? EMPTY_TREE}
                isCurrent={initiative.id === currentInitiativeId}
                expansion={expansion}
              />
            ))}
          </ul>
        </>
      )}
      <WorkAreasSection collapsed={false} openCounts={areaOpenCounts} urgentCounts={areaUrgentCounts} />
      <PeopleSection collapsed={false} people={people} openCounts={openCounts} />
    </div>
  )
}
