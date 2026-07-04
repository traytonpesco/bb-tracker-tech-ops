import { initials, avatarColor } from '../utils/format'
import { cn } from '@/lib/utils'

const baseClass = 'inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide text-white'

// Small circular avatar showing owner initials.
export default function Avatar({ name, size = 24, title }) {
  if (!name) {
    return (
      <span
        className={cn(
          baseClass,
          'border border-dashed border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500'
        )}
        style={{ width: size, height: size, fontSize: size * 0.42 }}
        title={title ?? 'Unassigned'}
      >
        ?
      </span>
    )
  }
  return (
    <span
      className={cn(baseClass, 'dark:invert')}
      style={{ width: size, height: size, fontSize: size * 0.4, background: avatarColor(name) }}
      title={title ?? name}
    >
      {initials(name)}
    </span>
  )
}
