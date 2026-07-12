// Shared color palette for urgency, progression, and user avatars.

export const PRIORITY_COLORS = {
  low: '#22c55e',
  medium: '#3b82f6',
  high: '#f59e0b',
  urgent: '#ef4444'
}

export const STAGE_COLORS = {
  bidding: '#8b5cf6',
  'acceptance-go-live': '#0ea5e9',
  'post-go-live': '#10b981',
  renewal: '#f59e0b',
  'post-campaign': '#ec4899'
}

export const STAGE_PALETTE = [
  '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b',
  '#ec4899', '#6366f1', '#14b8a6', '#f97316'
]

export const AVATAR_COLORS = [
  '#2563eb', '#7c3aed', '#0891b2', '#db2777',
  '#ea580c', '#16a34a', '#ca8a04', '#dc2626',
  '#6366f1', '#0d9488', '#c026d3', '#4f46e5'
]

const COLUMN_STOPS = [
  [148, 163, 184],
  [59, 130, 246],
  [34, 197, 94]
]

function hashString(str) {
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash)
  return Math.abs(hash)
}

function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`
}

export function priorityColor(id) {
  return PRIORITY_COLORS[id] ?? '#94a3b8'
}

export function stageColor(id) {
  return STAGE_COLORS[id] ?? STAGE_PALETTE[hashString(id) % STAGE_PALETTE.length]
}

export function avatarColor(name) {
  if (!name) return '#b8bfc9'
  return AVATAR_COLORS[hashString(name) % AVATAR_COLORS.length]
}

// Kanban columns: slate (backlog) → blue (active) → green (done).
export function columnColor(index, total) {
  const t = total <= 1 ? 1 : index / (total - 1)
  const scaled = t * (COLUMN_STOPS.length - 1)
  const i = Math.floor(scaled)
  const frac = scaled - i
  const a = COLUMN_STOPS[Math.min(i, COLUMN_STOPS.length - 1)]
  const b = COLUMN_STOPS[Math.min(i + 1, COLUMN_STOPS.length - 1)]
  const c = a.map((s, j) => Math.round(s + (b[j] - s) * frac))
  return rgbToHex(c)
}
