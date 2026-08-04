import { Columns3, Table2 } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export type InitiativeView = 'table' | 'kanban'

interface InitiativeViewToggleProps {
  value: InitiativeView
  onChange: (view: InitiativeView) => void
}

const itemClass =
  'h-7 gap-1.5 rounded px-2.5 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm'

export function InitiativeViewToggle({ value, onChange }: InitiativeViewToggleProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => {
        if (v === 'table' || v === 'kanban') onChange(v)
      }}
      aria-label="Initiative view"
      className="gap-0.5 rounded-md border border-border bg-muted/60 p-0.5"
    >
      <ToggleGroupItem value="table" aria-label="Table view" className={itemClass}>
        <Table2 className="h-3.5 w-3.5" aria-hidden />
        Table
      </ToggleGroupItem>
      <ToggleGroupItem value="kanban" aria-label="Kanban view" className={itemClass}>
        <Columns3 className="h-3.5 w-3.5" aria-hidden />
        Kanban
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

export default InitiativeViewToggle
