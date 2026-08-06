import { cn } from '@/lib/utils'

/** Circular bright.blue "<b" mark — same asset as bright.blue/cloud (`BSymbol.svg`). */
const LOGO_SRC = '/BSymbol.svg'

interface BrandLogoProps {
  /** Hide the Tracker wordmark; show the mark only. */
  markOnly?: boolean
  className?: string
  markClassName?: string
  wordmarkClassName?: string
}

export function BrandLogo({
  markOnly = false,
  className,
  markClassName,
  wordmarkClassName
}: BrandLogoProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <img
        src={LOGO_SRC}
        alt="bright.blue"
        className={cn('h-7 w-7 shrink-0 rounded-lg', markClassName)}
      />
      {!markOnly && (
        <span
          className={cn(
            'truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100',
            wordmarkClassName
          )}
        >
          Tracker
        </span>
      )}
    </div>
  )
}
