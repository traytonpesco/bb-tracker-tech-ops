import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import type { SnapshotTask } from '@/data/queries'

// The ten-slot cap made visible.
//
// Postgres will not accept an eleventh row, so the only honest way to promote
// into a full ten is to name what comes off. Dropping #10 automatically would
// be the same list with the tradeoff hidden, which is the failure mode the cap
// exists to prevent.

interface PromoteDialogProps {
  /** The task being promoted; null closes the dialog. */
  incoming: SnapshotTask | null
  /** The current ten, in rank order. */
  ranked: SnapshotTask[]
  pending: boolean
  onCancel: () => void
  onConfirm: (displacedTaskId: string) => void
}

export default function PromoteDialog({
  incoming,
  ranked,
  pending,
  onCancel,
  onConfirm
}: PromoteDialogProps) {
  const lastId = ranked[ranked.length - 1]?.id ?? null
  const [selectedId, setSelectedId] = useState<string | null>(lastId)

  // #10 is the default answer, but only a default — reopening for a different
  // task should not inherit whatever was picked last time.
  useEffect(() => {
    if (incoming) setSelectedId(lastId)
  }, [incoming, lastId])

  return (
    <Dialog open={Boolean(incoming)} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>The top ten is full. Choose what comes off.</DialogTitle>
          <DialogDescription>
            {incoming ? (
              <>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {incoming.title}
                </span>{' '}
                takes the freed slot. The task you remove stays exactly as it is — it just
                stops being one of the ten.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <div
          role="radiogroup"
          aria-label="Task to remove from the top ten"
          className="max-h-[46vh] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800"
        >
          {ranked.map((task, index) => {
            const selected = selectedId === task.id
            return (
              <button
                key={task.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedId(task.id)}
                className={cn(
                  'flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left text-sm transition-colors last:border-b-0 dark:border-slate-800/70',
                  selected
                    ? 'bg-primary/10 dark:bg-primary/20'
                    : 'hover:bg-slate-900/[0.035] dark:hover:bg-white/[0.05]'
                )}
              >
                <span
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 rounded-full border',
                    selected
                      ? 'border-[4px] border-primary'
                      : 'border-slate-300 dark:border-slate-600'
                  )}
                  aria-hidden
                />
                <span className="w-5 shrink-0 text-right text-[13px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-900 dark:text-slate-100">
                  {task.title}
                </span>
                <Avatar name={task.owner?.name} size={20} title={task.owner?.email} />
              </button>
            )
          })}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!selectedId || pending}
            onClick={() => selectedId && onConfirm(selectedId)}
          >
            {pending ? 'Swapping…' : 'Swap them'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
