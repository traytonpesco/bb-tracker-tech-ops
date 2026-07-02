// Core domain constants for Bright.Blue Connect Tracker.

export const INITIATIVES = [
  { id: 'long-term-listings', name: 'Long-Term Listings', color: '#2563eb' },
  { id: 'retail-media', name: 'Retail Media', color: '#7c3aed' },
  { id: 'exclusive-storefront', name: 'Exclusive Storefront', color: '#0891b2' },
  { id: 'boost-my-listing', name: 'Boost My Listing', color: '#db2777' },
  { id: 'media-only', name: 'Media Only', color: '#ea580c' },
  { id: 'local-small-business', name: 'Local & Small Business', color: '#16a34a' },
  { id: 'platform-infra', name: 'Platform & Infra', color: '#4b5563' }
]

// Each initiative moves through three stages.
// Greyscale by design: color is reserved for initiative progress only.
export const STAGES = [
  { id: 'bidding', name: 'Bidding', color: '#9ca3af' },
  { id: 'acceptance-go-live', name: 'Acceptance & Go-Live', color: '#6b7280' },
  { id: 'post-go-live', name: 'Post Go-Live', color: '#374151' }
]

// Board columns. Darker grey signals further progress.
export const STATUSES = [
  { id: 'not-started', name: 'Backlog', color: '#b8bfc9' },
  { id: 'in-progress', name: 'In Progress', color: '#6b7280' },
  { id: 'done', name: 'Done', color: '#111827' }
]

// Darker grey signals higher priority.
export const PRIORITIES = [
  { id: 'low', name: 'Low', color: '#cbd5e1' },
  { id: 'medium', name: 'Medium', color: '#94a3b8' },
  { id: 'high', name: 'High', color: '#4b5563' },
  { id: 'urgent', name: 'Urgent', color: '#0f172a' }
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

// People available to assign as task owners.
export const PEOPLE = [
  { name: 'Priya Shah', team: 'Product' },
  { name: 'Marcus Lee', team: 'Engineering' },
  { name: 'Dana Ortiz', team: 'Engineering' },
  { name: 'Sofia Ramos', team: 'Data' },
  { name: 'Jordan Kim', team: 'Design' }
]

// Lookup helpers.
export const byId = (list, id) => list.find((item) => item.id === id)

export const initiativeName = (id) => byId(INITIATIVES, id)?.name ?? id
export const initiativeColor = (id) => byId(INITIATIVES, id)?.color ?? '#6b7280'
export const stageMeta = (id) => byId(STAGES, id) ?? { id, name: id, color: '#94a3b8' }
export const statusMeta = (id) => byId(STATUSES, id) ?? { id, name: id, color: '#94a3b8' }
export const priorityMeta = (id) => byId(PRIORITIES, id) ?? { id, name: id, color: '#94a3b8' }
export const viewName = (id) => byId(VIEWS, id)?.name ?? id
