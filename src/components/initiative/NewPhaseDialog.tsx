import { useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useCreatePhase } from '@/data/mutations'
import { errorMessage } from '@/components/task/fields'

interface NewPhaseDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initiativeId: string
  onCreated?: (phaseId: string) => void
}

export function NewPhaseDialog({
  open,
  onOpenChange,
  initiativeId,
  onCreated
}: NewPhaseDialogProps) {
  const createPhase = useCreatePhase()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed || createPhase.isPending) return
    setError(null)
    createPhase.mutate(
      { initiativeId, name: trimmed },
      {
        onSuccess: (row) => {
          setName('')
          onOpenChange(false)
          onCreated?.(row.id)
        },
        onError: (err) => setError(errorMessage(err))
      }
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setName('')
          setError(null)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>New phase</DialogTitle>
        </DialogHeader>
        <Input
          autoFocus
          placeholder="Phase name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={!name.trim() || createPhase.isPending}>
            {createPhase.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default NewPhaseDialog
