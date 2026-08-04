// The one toggle §11.1 grants `/`. It splits the rendering, never the data:
// both views draw the same rows in the same rank order.

import { ChartGantt, Table2 } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export type PrioritiesView = 'table' | 'timeline'

interface ViewToggleProps {
  value: PrioritiesView
  onChange: (view: PrioritiesView) => void
}

const itemClass =
  'h-7 gap-1.5 rounded px-2.5 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm'

export function ViewToggle({ value, onChange }: ViewToggleProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => {
        // Radix reports '' when the active item is clicked again; "no view"
        // is not a meaningful state here.
        if (v === 'table' || v === 'timeline') onChange(v)
      }}
      aria-label="Priorities view"
      className="gap-0.5 rounded-md border border-border bg-muted/60 p-0.5"
    >
      <ToggleGroupItem value="table" aria-label="Table view" className={itemClass}>
        <Table2 className="h-3.5 w-3.5" aria-hidden />
        Table
      </ToggleGroupItem>
      <ToggleGroupItem value="timeline" aria-label="Timeline view" className={itemClass}>
        <ChartGantt className="h-3.5 w-3.5" aria-hidden />
        Timeline
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
