import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { Lightbulb, Loader2 } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSubmitFeatureRequest } from '@/data/mutations'
import { errorText } from '@/routes/cells'

/**
 * Bottom-right entry point for product ideas. Submissions land in
 * `feature_requests` for manual review — no in-app queue yet.
 */
export function FeatureRequestWidget() {
  const location = useLocation()
  const submit = useSubmitFeatureRequest()

  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [useCase, setUseCase] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const reset = () => {
    setTitle('')
    setDescription('')
    setUseCase('')
    setError(null)
    setSent(false)
  }

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) reset()
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()
    if (!trimmedTitle || !trimmedDescription || submit.isPending) return

    setError(null)
    submit.mutate(
      {
        title: trimmedTitle,
        description: trimmedDescription,
        use_case: useCase.trim() || null,
        page_path: location.pathname
      },
      {
        onSuccess: () => setSent(true),
        onError: (err) => setError(errorText(err))
      }
    )
  }

  return (
    <>
      <div className="pointer-events-none fixed bottom-4 right-4 z-40">
        <Button
          type="button"
          size="sm"
          className="pointer-events-auto h-9 gap-2 shadow-md"
          onClick={() => setOpen(true)}
          aria-label="Request a feature"
        >
          <Lightbulb className="h-4 w-4" aria-hidden />
          Feature request
        </Button>
      </div>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          {sent ? (
            <>
              <DialogHeader>
                <DialogTitle>Thanks — got it</DialogTitle>
                <DialogDescription>
                  Your idea is saved. We review these manually, so you will not see
                  status updates in the app yet.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Request a feature</DialogTitle>
                <DialogDescription>
                  Tell us what would make Connect more useful. Include enough detail
                  that we could act on it later.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="feature-title">Title</Label>
                  <Input
                    id="feature-title"
                    autoFocus
                    placeholder="Short summary"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={120}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="feature-description">What should it do?</Label>
                  <Textarea
                    id="feature-description"
                    placeholder="Describe the feature and how it should behave"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="feature-use-case">
                    When would you use it? <span className="font-normal text-slate-400">(optional)</span>
                  </Label>
                  <Textarea
                    id="feature-use-case"
                    placeholder="The situation or workflow this would help with"
                    value={useCase}
                    onChange={(e) => setUseCase(e.target.value)}
                    rows={2}
                  />
                </div>
                {error && (
                  <p className="text-[13px] text-red-600 dark:text-red-400" role="alert">
                    {error}
                  </p>
                )}
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={!title.trim() || !description.trim() || submit.isPending}
                  >
                    {submit.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                        Sending…
                      </>
                    ) : (
                      'Submit'
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
