// What survived the demolition: the two helpers Avatar needs.
//
// Everything else here derived from fields the v2 model deleted — `percentDone`
// drove the progress rings, `tags` drove the filter bar, and `isDone` asked a
// user-defined column whether it meant "done". Dates now live in
// `data/freshness.ts`, which reasons about confirmation as well as the date.
export { avatarColor } from './colors'

export function initials(name) {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
