import { initials, avatarColor } from '../utils/format'

// Small circular avatar showing owner initials.
export default function Avatar({ name, size = 24, title }) {
  if (!name) {
    return (
      <span
        className="avatar avatar-empty"
        style={{ width: size, height: size, fontSize: size * 0.42 }}
        title={title ?? 'Unassigned'}
      >
        ?
      </span>
    )
  }
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.4, background: avatarColor(name) }}
      title={title ?? name}
    >
      {initials(name)}
    </span>
  )
}
