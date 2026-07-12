// Core domain constants for Bright.Blue Connect Tracker.
import { columnColor, priorityColor, stageColor } from '../utils/colors'

export const INITIATIVES = [
  { id: 'long-term-listings', name: 'Long-Term Listings', color: '#2563eb' },
  { id: 'retail-media', name: 'Retail Media', color: '#7c3aed' },
  { id: 'exclusive-storefront', name: 'Exclusive Storefront', color: '#0891b2' },
  { id: 'boost-my-listing', name: 'Boost My Listing', color: '#db2777' },
  { id: 'media-only', name: 'Media Only', color: '#ea580c' },
  { id: 'local-small-business', name: 'Local & Small Business', color: '#16a34a' },
  { id: 'platform-infra', name: 'Platform & Infra', color: '#4b5563' }
]

// Default lifecycle stages for initiatives (custom stages can still be added via "+").
export const STAGES = [
  { id: 'bidding', name: 'Bidding', color: stageColor('bidding') },
  { id: 'acceptance-go-live', name: 'Acceptance & Go-Live', color: stageColor('acceptance-go-live') },
  { id: 'post-go-live', name: 'Post Go-Live', color: stageColor('post-go-live') },
  { id: 'renewal', name: 'Renewal', color: stageColor('renewal') },
  { id: 'post-campaign', name: 'Post Campaign', color: stageColor('post-campaign') }
]

// Default board columns (colors match the kanban progression ramp).
export const STATUSES = [
  { id: 'not-started', name: 'Backlog', color: columnColor(0, 3) },
  { id: 'in-progress', name: 'In Progress', color: columnColor(1, 3) },
  { id: 'done', name: 'Done', color: columnColor(2, 3) }
]

export const PRIORITIES = [
  { id: 'low', name: 'Low', color: priorityColor('low') },
  { id: 'medium', name: 'Medium', color: priorityColor('medium') },
  { id: 'high', name: 'High', color: priorityColor('high') },
  { id: 'urgent', name: 'Urgent', color: priorityColor('urgent') }
]

export const VIEWS = [
  { id: 'admin-internal', name: 'Admin/Internal' },
  { id: 'customer-facing', name: 'Customer-facing' },
  { id: 'both', name: 'Both' }
]

export const TEAMS = [
  'Engineering',
  'Product',
  'Design',
  'Data',
  'Go-to-Market',
  'Operations'
]

// People available to assign as task owners. Add your own via the "+" on the
// Assignee field; this list starts empty.
export const PEOPLE = []

// Lookup helpers.
export const byId = (list, id) => list.find((item) => item.id === id)

export const initiativeName = (id) => byId(INITIATIVES, id)?.name ?? id
export const initiativeColor = (id) => byId(INITIATIVES, id)?.color ?? '#6b7280'
export const stageMeta = (id) => byId(STAGES, id) ?? { id, name: id, color: '#94a3b8' }
export const statusMeta = (id) => byId(STATUSES, id) ?? { id, name: id, color: '#94a3b8' }
export const priorityMeta = (id) => byId(PRIORITIES, id) ?? { id, name: id, color: '#94a3b8' }
export const viewName = (id) => byId(VIEWS, id)?.name ?? id
