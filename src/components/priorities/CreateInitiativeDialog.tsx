// The `+ Initiative` dialog. A member never sees the button that opens this
// (plan §6): INSERT on `initiatives` is the one place RLS fails loudly with a
// real 403, so the error text below exists for the API, not for the button.

import { useState, type FormEvent } from 'react'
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
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { UNASSIGNED, controlClass, fieldLabelClass } from '@/components/task/fields'
import { useCreateInitiative } from '@/data/mutations'
import { useProfiles } from '@/data/queries'
import { errorText } from '@/routes/cells'

interface CreateInitiativeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CreateInitiativeDialog({ open, onOpenChange }: CreateInitiativeDialogProps) {
  const createInitiative = useCreateInitiative()
  const { data: people = [] } = useProfiles()
  const [name, setName] = useState('')
  // Optional (plan §11.3): a new initiative can arrive with somebody
  // accountable for it — but leadless is a legitimate state, not a mistake,
  // so "No lead" is the default rather than a validation error.
  const [leadId, setLeadId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const selected = people.find((p) => p.id === leadId) ?? null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setError(null)
    createInitiative.mutate(
      { name: trimmed, owner_id: leadId },
      {
        onSuccess: () => {
          setName('')
          setLeadId(null)
          onOpenChange(false)
        },
        onError: (mutationError) => setError(errorText(mutationError))
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>New initiative</DialogTitle>
          <DialogDescription>
            It lands at the bottom of the ranking; drag it into place from there.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input
            autoFocus
            placeholder="Initiative name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabelClass}>Lead (optional)</span>
            <Select
              value={leadId ?? UNASSIGNED}
              onValueChange={(next) => setLeadId(next === UNASSIGNED ? null : next)}
            >
              {/* A div, not a span: the trigger's `[&>span]:line-clamp-1`
                  collapses flex rows (same Radix quirk fields.tsx works
                  around). */}
              <SelectTrigger className={cn(controlClass, 'gap-2')} aria-label="Lead (optional)">
                <div className="flex min-w-0 items-center gap-2 truncate">
                  <Avatar name={selected?.name} size={20} title={selected?.name ?? 'No lead'} />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNASSIGNED}>No lead</SelectItem>
                {people.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name || p.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || createInitiative.isPending}>
              Create initiative
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
