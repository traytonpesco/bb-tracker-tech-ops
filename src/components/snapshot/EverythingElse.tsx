import { useMemo, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from '@/components/ui/accordion'
import type { DocumentRef, SnapshotTask } from '@/data/queries'
import SnapshotRow, { SnapshotHeader } from './SnapshotRow'
import { TABLE_MIN_WIDTH } from './layout'

// EVERYTHING ELSE — the unranked remainder, grouped so question 1 ("who is
// working on what") is still answerable below the fold.

export type GroupBy = 'person' | 'initiative'

interface Group {
  key: string
  label: string
  /** Owner name for the avatar; absent for initiative groups and Unassigned. */
  avatarName?: string
  color?: string
  tasks: SnapshotTask[]
}

const UNASSIGNED = '__unassigned__'

function buildGroups(tasks: SnapshotTask[], groupBy: GroupBy): Group[] {
  const groups = new Map<string, Group>()

  for (const task of tasks) {
    const key =
      groupBy === 'person' ? (task.owner_id ?? UNASSIGNED) : (task.initiative_id ?? UNASSIGNED)
    let group = groups.get(key)
    if (!group) {
      group =
        groupBy === 'person'
          ? {
              key,
              label: task.owner?.name || 'Unassigned',
              avatarName: task.owner?.name,
              tasks: []
            }
          : {
              key,
              label: task.initiative?.name || 'No initiative',
              color: task.initiative?.color,
              tasks: []
            }
      groups.set(key, group)
    }
    group.tasks.push(task)
  }

  // Unassigned sinks to the bottom: it is a gap to fill, not a person's queue.
  return [...groups.values()].sort((a, b) => {
    if (a.key === UNASSIGNED) return 1
    if (b.key === UNASSIGNED) return -1
    return a.label.localeCompare(b.label)
  })
}

interface EverythingElseProps {
  tasks: SnapshotTask[]
  groupBy: GroupBy
  onChangeGroupBy: (groupBy: GroupBy) => void
  canRank: boolean
  emptyMessage: string
  /** True once all ten slots are taken — the promote button then asks first. */
  onPromote: (task: SnapshotTask) => void
  onOpenTask: (taskId: string) => void
  onOpenDocument: (doc: DocumentRef) => void
}

export default function EverythingElse({
  tasks,
  groupBy,
  onChangeGroupBy,
  canRank,
  emptyMessage,
  onPromote,
  onOpenTask,
  onOpenDocument
}: EverythingElseProps) {
  const groups = useMemo(() => buildGroups(tasks, groupBy), [tasks, groupBy])
  // Open by default: a collapsed screen answers none of the three questions.
  const [collapsed, setCollapsed] = useState<string[]>([])
  const open = groups.map((g) => g.key).filter((key) => !collapsed.includes(key))

  return (
    <section aria-labelledby="everything-else-heading" className="min-w-0">
      <div className="mb-1 flex items-center gap-3">
        <h2
          id="everything-else-heading"
          className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-slate-100"
        >
          Everything else
        </h2>
        <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
          {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400 dark:text-slate-500">group by</span>
          <GroupByToggle value={groupBy} onChange={onChangeGroupBy} />
        </div>
      </div>

      {tasks.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
          {emptyMessage}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div role="table" aria-label="Unranked work" className={TABLE_MIN_WIDTH}>
            <SnapshotHeader rankLabel="" />
            <Accordion
              type="multiple"
              value={open}
              onValueChange={(next) =>
                setCollapsed(groups.map((g) => g.key).filter((key) => !next.includes(key)))
              }
            >
              {groups.map((group) => (
                <AccordionItem
                  key={group.key}
                  value={group.key}
                  className="border-b-0 border-t border-slate-200/70 first:border-t-0 dark:border-slate-800/70"
                >
                  <AccordionTrigger className="justify-start gap-2 px-2 py-2 hover:bg-slate-900/[0.035] dark:hover:bg-white/[0.05]">
                    <span className="flex min-w-0 items-center gap-2">
                      {groupBy === 'person' ? (
                        <Avatar name={group.avatarName} size={20} title={group.label} />
                      ) : (
                        <span
                          aria-hidden
                          className="h-3 w-[3px] shrink-0 rounded-full"
                          style={{ background: group.color ?? 'transparent' }}
                        />
                      )}
                      <span className="truncate text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                        {group.label}
                      </span>
                      <span className="text-[12px] tabular-nums text-slate-400 dark:text-slate-500">
                        ({group.tasks.length})
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-2 pt-0">
                    <div role="rowgroup">
                      {group.tasks.map((task) => (
                        <SnapshotRow
                          key={task.id}
                          task={task}
                          onOpenTask={onOpenTask}
                          onOpenDocument={onOpenDocument}
                          action={
                            canRank ? (
                              <button
                                type="button"
                                onClick={() => onPromote(task)}
                                aria-label={`Move ${task.title} into the top ten`}
                                title="Move into the top ten"
                                className={cn(
                                  'flex h-6 w-6 items-center justify-center rounded-md text-slate-300 opacity-0 transition',
                                  'hover:bg-primary/10 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100',
                                  'dark:text-slate-600 dark:hover:bg-primary/20'
                                )}
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            ) : null
                          }
                        />
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      )}
    </section>
  )
}

function GroupByToggle({
  value,
  onChange
}: {
  value: GroupBy
  onChange: (value: GroupBy) => void
}) {
  return (
    <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
      {(['person', 'initiative'] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={value === option}
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors',
            value === option
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          )}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
