import { priorityMeta, initiativeName, initiativeColor } from '../data/constants'
import { columnMeta } from '../data/columnsStore'
import { useOptions } from '../data/optionsStore'
import { taskProgress, isOverdue, formatDate } from '../utils/format'
import { cn } from '@/lib/utils'
import Avatar from './Avatar'

// Compact list, grouped by stage, for scanning everything quickly.
export default function ListView({ tasks, onOpenTask, showInitiative, nameOf = initiativeName }) {
  const { stages } = useOptions()
  const groups = stages.map((stage) => ({
    stage,
    items: tasks.filter((t) => t.stage === stage.id)
  })).filter((g) => g.items.length > 0)

  if (tasks.length === 0) {
    return (
      <div className="p-14 text-center text-sm text-slate-400 dark:text-slate-500">
        No tasks yet. Create one with the New Task button.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ stage, items }) => (
        <section key={stage.id}>
          <header className="mb-2 flex items-center gap-2.5 px-1">
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-semibold dark:invert"
              style={{ color: stage.color, background: `${stage.color}1a` }}
            >
              {stage.name}
            </span>
            <span className="text-xs text-slate-400 dark:text-slate-500">{items.length}</span>
          </header>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {items.map((task) => {
              const status = columnMeta(task.status)
              const priority = priorityMeta(task.priority)
              const progress = taskProgress(task)
              const overdue = isOverdue(task)
              return (
                <button
                  key={task.id}
                  className="grid w-full grid-cols-[16px_16px_1fr_26px] items-center gap-2.5 border-b border-slate-200 px-3.5 py-3 text-left transition-colors last:border-b-0 hover:bg-slate-900/[0.03] md:grid-cols-[22px_20px_1fr_auto_150px_96px_30px] md:gap-3 md:px-4 dark:border-slate-800 dark:hover:bg-white/5"
                  onClick={() => onOpenTask(task)}
                >
                  <span className="inline-block h-2 w-2 rounded-full dark:invert" style={{ background: status.color }} />
                  <span title={`${priority.name} priority`}>
                    <span className="inline-block h-2 w-2 rounded-full dark:invert" style={{ background: priority.color }} />
                  </span>
                  <span className="truncate text-[13.5px] font-medium">{task.title || 'Untitled task'}</span>
                  {showInitiative && (
                    <span className="hidden whitespace-nowrap rounded-full bg-slate-900/5 px-2.5 py-0.5 text-[11.5px] text-slate-500 md:inline dark:bg-white/10 dark:text-slate-400">
                      {nameOf(task.initiative)}
                    </span>
                  )}
                  <span className={cn('hidden items-center gap-2 md:inline-flex', !showInitiative && 'md:col-start-5')}>
                    <span className="h-1.5 w-[100px] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${progress}%`, background: initiativeColor(task.initiative) }}
                      />
                    </span>
                    <span className="w-[30px] text-[11.5px] tabular-nums text-slate-500 dark:text-slate-400">{progress}%</span>
                  </span>
                  <span
                    className={cn(
                      'hidden items-center justify-end gap-1.5 text-xs md:inline-flex',
                      overdue ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {overdue && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                    {formatDate(task.dueDate) || 'No date'}
                  </span>
                  <span className="flex justify-end">
                    <Avatar name={task.owner} size={22} />
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
