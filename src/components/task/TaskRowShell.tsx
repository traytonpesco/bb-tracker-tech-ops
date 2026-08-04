import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Bordered row shell — matches cloud's `ReviewSkuRow` / `connectTileCls` pattern. */
export function taskRowShellClass(className?: string) {
  return cn(
    'rounded-xl border border-slate-200/80 bg-white px-4 py-3 transition-colors dark:border-slate-800/80 dark:bg-slate-950/40',
    className
  )
}

export function TaskRowShell({
  className,
  children,
  ...rest
}: {
  className?: string
  children: ReactNode
} & ComponentProps<'div'>) {
  return (
    <div className={taskRowShellClass(className)} {...rest}>
      {children}
    </div>
  )
}
