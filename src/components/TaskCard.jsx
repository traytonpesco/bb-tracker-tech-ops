import { useState } from 'react'
import { Paperclip } from 'lucide-react'
import { priorityMeta, initiativeColor } from '../data/constants'
import { stageMeta } from '../data/optionsStore'
import { taskProgress, isOverdue, formatDate, taskTags } from '../utils/format'
import { cn } from '@/lib/utils'
import Avatar from './Avatar'

const DOC_MIME = 'application/x-bbct-doc'

// Board card: title, stage tag, priority dot, owner avatar, and a mini progress
// bar. Also a drop target for sidebar documents (application/x-bbct-doc),
// distinct from task-move drags (text/plain).
export default function TaskCard({ task, onOpen, onDragStart, onDragEnd, dragging, onLinkDoc }) {
  const stage = stageMeta(task.stage)
  const priority = priorityMeta(task.priority)
  const progress = taskProgress(task)
  const overdue = isOverdue(task)
  const barColor = initiativeColor(task.initiative)
  const tags = taskTags(task)
  const [docOver, setDocOver] = useState(false)

  return (
    <article
      className={cn(
        'relative cursor-pointer rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-all',
        'hover:-translate-y-px hover:border-slate-300 hover:shadow-md',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
        'dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700',
        dragging && 'opacity-45 shadow-lg',
        docOver && 'border-primary ring-2 ring-primary/30'
      )}
      draggable
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        if (!onLinkDoc || !e.dataTransfer.types.includes(DOC_MIME)) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'link'
        setDocOver(true)
      }}
      onDragLeave={() => setDocOver(false)}
      onDrop={(e) => {
        const docId = e.dataTransfer.getData(DOC_MIME)
        if (!onLinkDoc || !docId) return
        e.preventDefault()
        e.stopPropagation()
        setDocOver(false)
        onLinkDoc(task.id, docId)
      }}
      onClick={() => onOpen(task)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(task)
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span
          className="rounded-md px-2 py-0.5 text-[11px] font-semibold dark:invert"
          style={{ color: stage.color, background: `${stage.color}1a` }}
        >
          {stage.name}
        </span>
        <span
          className="h-2 w-2 shrink-0 rounded-full dark:invert"
          style={{ background: priority.color }}
          title={`${priority.name} priority`}
        />
      </div>

      <h3 className="mb-3 text-[13.5px] font-medium leading-snug">{task.title || 'Untitled task'}</h3>

      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-slate-200 bg-slate-900/5 px-2 py-px text-[10.5px] text-slate-500 dark:border-slate-700 dark:bg-white/10 dark:text-slate-400"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Avatar name={task.owner} size={22} />
          {task.dueDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[11.5px]',
                overdue ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
              )}
            >
              {overdue && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
              {formatDate(task.dueDate)}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
          {task.linkedDocId && <Paperclip className="h-3 w-3" aria-hidden title="Has a linked document" />}
          {task.id}
        </span>
      </div>

      {progress > 0 && (
        <div
          className="mt-2.5 h-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
          title={`${progress}% done`}
        >
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{ width: `${progress}%`, background: barColor }}
          />
        </div>
      )}
    </article>
  )
}
