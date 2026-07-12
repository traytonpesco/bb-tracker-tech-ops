import { useCallback, useMemo } from 'react'
import { useSharedState } from './remote'
import { PEOPLE, VIEWS, STAGES, TEAMS } from './constants'
import { stageColor } from '../utils/colors'

// User-extendable option lists (assignees, views, stages, teams). Built-in
// defaults come from constants; custom additions are stored here and synced to
// the shared database, so everyone sees the same options.
const PEOPLE_KEY = 'bbct.people.v1'
const VIEWS_KEY = 'bbct.views.v1'
const STAGES_KEY = 'bbct.stages.v1'
const TEAMS_KEY = 'bbct.teams.v1'

const asArray = (v) => (Array.isArray(v) ? v : [])
const dedupe = (arr) => [...new Set(arr)]
const builtInStageNames = new Set(STAGES.map((s) => s.name.toLowerCase()))

// Skip custom stages that duplicate a built-in name (e.g. added via "+" before
// the stage was promoted to a default).
function mergeCustomStages(custom) {
  return asArray(custom).filter((s) => !builtInStageNames.has(s.name?.toLowerCase()))
}

// Module mirrors so plain lookups (used by cards/list without the hook) can
// resolve custom stage/view metadata during the same render.
let STAGE_META = new Map(STAGES.map((s) => [s.id, s]))
let VIEW_META = new Map(VIEWS.map((v) => [v.id, v]))

function syncStageMeta(list) {
  STAGE_META = new Map(list.map((s) => [s.id, s]))
}
function syncViewMeta(list) {
  VIEW_META = new Map(list.map((v) => [v.id, v]))
}

export function stageMeta(id) {
  return STAGE_META.get(id) || { id, name: id, color: stageColor(id) }
}
export function viewName(id) {
  return VIEW_META.get(id)?.name ?? id
}

export function useOptions() {
  const [customPeople, setCustomPeople] = useSharedState(PEOPLE_KEY, [])
  const [customViews, setCustomViews] = useSharedState(VIEWS_KEY, [])
  const [customStages, setCustomStages] = useSharedState(STAGES_KEY, [])
  const [customTeams, setCustomTeams] = useSharedState(TEAMS_KEY, [])

  const people = useMemo(
    () => dedupe([...PEOPLE.map((p) => p.name), ...asArray(customPeople)]),
    [customPeople]
  )
  const views = useMemo(() => [...VIEWS, ...asArray(customViews)], [customViews])
  const stages = useMemo(() => [...STAGES, ...mergeCustomStages(customStages)], [customStages])
  const teams = useMemo(() => dedupe([...TEAMS, ...asArray(customTeams)]), [customTeams])

  // Keep the module mirrors current for card/list lookups.
  syncStageMeta(stages)
  syncViewMeta(views)

  const addPerson = useCallback((name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    setCustomPeople((prev) => {
      const list = asArray(prev)
      const exists = [...PEOPLE.map((p) => p.name), ...list].some(
        (n) => n.toLowerCase() === trimmed.toLowerCase()
      )
      return exists ? list : [...list, trimmed]
    })
    return trimmed
  }, [setCustomPeople])

  const addTeam = useCallback((name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    setCustomTeams((prev) => {
      const list = asArray(prev)
      const exists = [...TEAMS, ...list].some((n) => n.toLowerCase() === trimmed.toLowerCase())
      return exists ? list : [...list, trimmed]
    })
    return trimmed
  }, [setCustomTeams])

  const addView = useCallback((name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `view-${Date.now().toString(36)}`
    setCustomViews((prev) => [...asArray(prev), { id, name: trimmed }])
    return id
  }, [setCustomViews])

  const addStage = useCallback((name) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `stage-${Date.now().toString(36)}`
    setCustomStages((prev) => [...asArray(prev), { id, name: trimmed, color: stageColor(id) }])
    return id
  }, [setCustomStages])

  return { people, views, stages, teams, addPerson, addView, addStage, addTeam }
}
