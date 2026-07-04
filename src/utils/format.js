// Small formatting and derivation helpers shared across views.
import { getDoneColumnId } from '../data/columnsStore'

export function initials(name) {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

// Deterministic avatar shade derived from the owner name. Greyscale only.
const AVATAR_COLORS = [
  '#1f2937', '#374151', '#4b5563', '#111827',
  '#52525b', '#2d2d33', '#3f3f46', '#27272a'
]

export function avatarColor(name) {
  if (!name) return '#b8bfc9'
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

export function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// A task is complete when it sits in the final (rightmost) board column.
export function isDone(task) {
  return task?.status === getDoneColumnId()
}

export function isOverdue(task) {
  if (!task.dueDate || isDone(task)) return false
  const due = new Date(task.dueDate + 'T23:59:59')
  return due.getTime() < Date.now()
}

// Progress used for rings and bars. Done counts as complete regardless of stored percent.
export function taskProgress(task) {
  if (isDone(task)) return 100
  return Math.max(0, Math.min(100, Number(task.percentDone) || 0))
}

export function avgProgress(tasks) {
  if (!tasks.length) return 0
  const total = tasks.reduce((sum, t) => sum + taskProgress(t), 0)
  return Math.round(total / tasks.length)
}

export function taskTags(task) {
  return Array.isArray(task?.tags) ? task.tags : []
}

// Unique, sorted list of every tag used across the given tasks.
export function uniqueTags(tasks) {
  const set = new Set()
  tasks.forEach((t) => taskTags(t).forEach((tag) => set.add(tag)))
  return [...set].sort((a, b) => a.localeCompare(b))
}

// Download a document as a .md or .html file, named after its title.
// Shared by the task panel's linked-doc row and the Documents view toolbar.
export function downloadDoc(doc) {
  if (!doc) return
  const isHtml = doc.format === 'html'
  const content = isHtml ? (doc.html || '') : (doc.markdown || '')
  const base = (doc.title || '').trim().replace(/[\\/:*?"<>|]/g, '-') || 'document'
  const blob = new Blob([content], { type: isHtml ? 'text/html' : 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = base + (isHtml ? '.html' : '.md')
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
