// The campaign template dialog (PRD §8.5). It shows exactly what it is about to
// create — the eight steps, each task with the area that owns its next action —
// because a template that writes twenty rows you have not seen is a template
// nobody runs twice. Everything it writes is an ordinary phase, task or subtask
// that a member could have typed; that is what keeps it a template rather than
// a ninth kind of record.

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { CAMPAIGN_TEMPLATE, useCreateCampaignFromTemplate } from '@/data/mutations'
import { useProfiles } from '@/data/queries'
import { workAreaLabel } from '@/data/workAreas'
import { ErrorBanner, errorMessage, fieldLabelClass } from '@/components/task/fields'

const NO_OWNER = '__none__'

interface CampaignTemplateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initiativeId: string
  onError: (message: string | null) => void
}

export function CampaignTemplateDialog({
  open,
  onOpenChange,
  initiativeId,
  onError
}: CampaignTemplateDialogProps) {
  const { data: people = [] } = useProfiles()
  const createCampaign = useCreateCampaignFromTemplate()
  const [ownerId, setOwnerId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const totalTasks = CAMPAIGN_TEMPLATE.reduce((n, s) => n + s.tasks.length, 0)

  const run = () => {
    setError(null)
    createCampaign.mutate(
      { initiativeId, ownerId },
      {
        onSuccess: () => onOpenChange(false),
        onError: (err) => {
          const message = errorMessage(err)
          setError(message)
          onError(message)
        }
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px] gap-4 rounded-2xl">
        <DialogHeader>
          <DialogTitle>Campaign template</DialogTitle>
          <DialogDescription>
            Creates {CAMPAIGN_TEMPLATE.length} phases and {totalTasks} tasks for the campaign,
            planogram and Design coordination work. Subtasks are included. You can edit or delete
            any of them afterwards.
          </DialogDescription>
        </DialogHeader>

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div className="max-h-[46vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
          {CAMPAIGN_TEMPLATE.map((step) => (
            <div key={step.phase} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
              <div className="bg-slate-50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                {step.phase}
              </div>
              <ul className="flex flex-col px-3.5 py-2">
                {step.tasks.map((task) => (
                  <li key={task.title} className="flex items-baseline gap-2 py-1 text-[13px]">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{task.title}</span>
                      {task.subtasks && (
                        <span className="block text-[12px] text-slate-400 dark:text-slate-500">
                          {task.subtasks.join(' · ')}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {workAreaLabel(task.work_area)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabelClass}>Assign every task to (optional)</span>
          <Select value={ownerId ?? NO_OWNER} onValueChange={(v) => setOwnerId(v === NO_OWNER ? null : v)}>
            <SelectTrigger className="h-9 rounded-lg border-slate-300 text-[13.5px] dark:border-slate-700 dark:bg-slate-900" aria-label="Assign every task to">
              <SelectValue placeholder="Leave unassigned" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_OWNER}>Leave unassigned</SelectItem>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name || p.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 rounded-full"
            disabled={createCampaign.isPending}
            onClick={run}
          >
            {createCampaign.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            Create {totalTasks} tasks
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default CampaignTemplateDialog
