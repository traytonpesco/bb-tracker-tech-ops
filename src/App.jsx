import { useEffect, useMemo, useState } from 'react'
import { bootRemote } from './data/remote'
import { useTasks, createBlankTask } from './data/store'
import { useInitiatives } from './data/initiativesStore'
import { useProjects, defaultProjectId, resolveProjectId } from './data/projectsStore'
import { useColumns } from './data/columnsStore'
import { usePRDs } from './data/prdStore'
import { useSavedFilters } from './data/filtersStore'
import { uniqueTags, taskTags } from './utils/format'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import InitiativeHeader from './components/InitiativeHeader'
import FilterBar from './components/FilterBar'
import Board from './components/Board'
import ListView from './components/ListView'
import CalendarView from './components/CalendarView'
import TaskDetail from './components/TaskDetail'
import Dashboard from './components/Dashboard'
import InitiativeDashboard from './components/InitiativeDashboard'
import PrdView from './components/PrdView'
import KanbanToolbar from './components/KanbanToolbar'
import SyncStatus from './components/SyncStatus'

export default function App() {
  // Connect to the shared database (no-op when no credentials are set).
  useEffect(() => { bootRemote() }, [])

  const { tasks, upsertTask, updateTask, deleteTask } = useTasks()
  const { initiatives, nameOf, renameInitiative, addInitiative, removeInitiative, priorityId, togglePriority } = useInitiatives()
  const { projectsFor, addProject, renameProject, removeProject } = useProjects()
  const { columns, addColumn, renameColumn, removeColumn } = useColumns()
  const { getDocs: getPrdDocs, addDoc: addPrdDoc, updateDoc: updatePrdDoc, removeDoc: removePrdDoc } = usePRDs()
  const { filters: savedFilters, addFilter, removeFilter } = useSavedFilters()

  const [screen, setScreen] = useState('workspace') // 'workspace' | 'dashboard'
  const [selectedInitiative, setSelectedInitiative] = useState('all')
  const [initiativeSection, setInitiativeSection] = useState('dashboard') // 'dashboard' | 'prd' | projectId
  const [view, setView] = useState('board') // 'board' | 'list' (All Initiatives only)
  const [activeTaskId, setActiveTaskId] = useState(null)
  const [isNewDraft, setIsNewDraft] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [activeTags, setActiveTags] = useState([])
  const [activePeople, setActivePeople] = useState([])

  const isAll = selectedInitiative === 'all'
  const isInitiative = screen === 'workspace' && !isAll

  const projects = useMemo(
    () => (isInitiative ? projectsFor(selectedInitiative) : []),
    [isInitiative, projectsFor, selectedInitiative]
  )
  const sectionProject = projects.find((p) => p.id === initiativeSection) || null
  const currentPrd = isInitiative
    ? getPrdDocs(selectedInitiative).find((d) => d.id === initiativeSection) || null
    : null

  // Tasks scoped to the current view (all, whole initiative, or a single kanban).
  const scopedTasks = useMemo(() => {
    if (isAll) return tasks
    const initTasks = tasks.filter((t) => t.initiative === selectedInitiative)
    if (sectionProject) return initTasks.filter((t) => resolveProjectId(t) === sectionProject.id)
    return initTasks
  }, [tasks, isAll, selectedInitiative, sectionProject])

  const availableTags = useMemo(() => uniqueTags(scopedTasks), [scopedTasks])
  const allTags = useMemo(() => uniqueTags(tasks), [tasks])

  // People with at least one task in the current view, for the assignee filter.
  const availablePeople = useMemo(
    () => [...new Set(scopedTasks.map((t) => t.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [scopedTasks]
  )

  const visibleTasks = useMemo(() => {
    return scopedTasks.filter((t) => {
      const tagOk = !activeTags.length || taskTags(t).some((tag) => activeTags.includes(tag))
      const personOk = !activePeople.length || activePeople.includes(t.owner)
      return tagOk && personOk
    })
  }, [scopedTasks, activeTags, activePeople])

  const toggleTag = (tag) =>
    setActiveTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))

  const togglePerson = (name) =>
    setActivePeople((prev) => (prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]))

  const clearFilters = () => {
    setActiveTags([])
    setActivePeople([])
  }

  const activeTask = tasks.find((t) => t.id === activeTaskId) ?? null

  const openTask = (task) => {
    setActiveTaskId(task.id)
    setIsNewDraft(false)
  }

  const newTask = (statusId) => {
    const initiativeId = isAll ? undefined : selectedInitiative
    const projectId = sectionProject
      ? sectionProject.id
      : (initiativeId ? defaultProjectId(initiativeId) : null)
    const blank = createBlankTask(initiativeId, projectId)
    blank.status = typeof statusId === 'string' ? statusId : (columns[0]?.id ?? blank.status)
    upsertTask(blank)
    setActiveTaskId(blank.id)
    setIsNewDraft(true)
  }

  // Deleting a column reassigns its tasks to the first remaining column so no
  // work is orphaned, then removes the column.
  const handleRemoveColumn = (columnId) => {
    const fallback = columns.find((c) => c.id !== columnId)?.id
    if (fallback) {
      tasks
        .filter((t) => t.status === columnId)
        .forEach((t) => updateTask(t.id, { status: fallback }))
    }
    removeColumn(columnId)
  }

  const closeDetail = () => {
    if (isNewDraft && activeTask && !activeTask.title.trim()) {
      deleteTask(activeTask.id)
    }
    setActiveTaskId(null)
    setIsNewDraft(false)
  }

  const handleDelete = (id) => {
    deleteTask(id)
    setActiveTaskId(null)
    setIsNewDraft(false)
  }

  const selectInitiative = (id) => {
    setSelectedInitiative(id)
    setScreen('workspace')
    setInitiativeSection('dashboard')
    clearFilters()
    // Selecting a specific initiative expands its tree; keep the mobile nav
    // open so the user can then drill into a kanban or PRD. Only the flat
    // "All Initiatives" destination closes the nav.
    if (id === 'all') setMobileNavOpen(false)
  }

  const openDashboard = () => {
    setScreen('dashboard')
    setMobileNavOpen(false)
  }

  const changeSection = (key) => {
    setInitiativeSection(key)
    clearFilters()
  }

  // Navigate directly to a section of any initiative (used by the sidebar tree).
  const selectSection = (initiativeId, key) => {
    setSelectedInitiative(initiativeId)
    setScreen('workspace')
    setInitiativeSection(key)
    clearFilters()
    setMobileNavOpen(false)
  }

  const handleAddInitiative = (name) => {
    const id = addInitiative(name)
    if (id) {
      setSelectedInitiative(id)
      setScreen('workspace')
      setInitiativeSection('dashboard')
    }
  }

  const handleDeleteInitiative = (id) => {
    const name = nameOf(id)
    const count = tasks.filter((t) => t.initiative === id).length
    const detail = count ? ` This also deletes its ${count} ${count === 1 ? 'task' : 'tasks'}.` : ''
    if (!window.confirm(`Delete "${name}"?${detail} This cannot be undone.`)) return
    tasks.filter((t) => t.initiative === id).forEach((t) => deleteTask(t.id))
    removeInitiative(id)
    setActiveTaskId(null)
    setIsNewDraft(false)
    setSelectedInitiative('all')
    setScreen('dashboard')
    setInitiativeSection('dashboard')
    clearFilters()
  }

  const handleAddKanban = (initiativeId, name) => {
    const id = addProject(initiativeId, name)
    if (id) selectSection(initiativeId, id)
  }

  const handleAddPrd = (initiativeId, title) => {
    const id = addPrdDoc(initiativeId, title)
    if (id) selectSection(initiativeId, id)
  }

  const handleDeletePrd = (docId) => {
    removePrdDoc(selectedInitiative, docId)
    setInitiativeSection('dashboard')
  }

  const currentSectionLabel =
    initiativeSection === 'dashboard' ? 'Dashboard'
      : currentPrd ? (currentPrd.title.trim() || 'PRD')
        : (projects.find((p) => p.id === initiativeSection)?.name ?? 'Dashboard')

  const handleDeleteKanban = (projectId) => {
    const fallback = defaultProjectId(selectedInitiative)
    tasks
      .filter((t) => t.initiative === selectedInitiative && resolveProjectId(t) === projectId)
      .forEach((t) => updateTask(t.id, { project: fallback }))
    removeProject(projectId)
    setInitiativeSection('dashboard')
  }

  const renderInitiativeSection = () => {
    if (initiativeSection === 'dashboard') {
      const initiative = initiatives.find((i) => i.id === selectedInitiative)
      return (
        <InitiativeDashboard
          tasks={tasks.filter((t) => t.initiative === selectedInitiative)}
          projects={projects}
          columns={columns}
          color={initiative?.color || '#6b7280'}
          onOpenTask={openTask}
          onOpenProject={changeSection}
        />
      )
    }
    if (currentPrd) {
      return (
        <div className="main-body">
          <PrdView
            doc={currentPrd}
            onChange={(patch) => updatePrdDoc(selectedInitiative, currentPrd.id, patch)}
            onDelete={() => handleDeletePrd(currentPrd.id)}
          />
        </div>
      )
    }
    // A kanban section.
    return (
      <>
        {sectionProject && !sectionProject.isDefault && (
          <KanbanToolbar project={sectionProject} onRename={renameProject} onDelete={handleDeleteKanban} />
        )}
        <FilterBar
          availableTags={availableTags}
          activeTags={activeTags}
          availablePeople={availablePeople}
          activePeople={activePeople}
          savedFilters={savedFilters}
          onToggleTag={toggleTag}
          onTogglePerson={togglePerson}
          onClear={clearFilters}
          onApplySaved={(f) => { setActiveTags(f.tags); setActivePeople([]) }}
          onSaveFilter={(name) => addFilter(name, activeTags)}
          onRemoveSaved={removeFilter}
        />
        <div className="main-body">
          <Board
            columns={columns}
            tasks={visibleTasks}
            onOpenTask={openTask}
            onChangeStatus={(id, status) => updateTask(id, { status })}
            onAddTask={newTask}
            onRenameColumn={renameColumn}
            onAddColumn={addColumn}
            onRemoveColumn={handleRemoveColumn}
          />
        </div>
      </>
    )
  }

  return (
    <div className="app">
      <Sidebar
        tasks={tasks}
        initiatives={initiatives}
        selectedInitiative={selectedInitiative}
        activeScreen={screen}
        initiativeSection={initiativeSection}
        mobileOpen={mobileNavOpen}
        priorityId={priorityId}
        projectsFor={projectsFor}
        prdsFor={getPrdDocs}
        onSelectInitiative={selectInitiative}
        onSelectSection={selectSection}
        onAddKanban={handleAddKanban}
        onAddPrd={handleAddPrd}
        onOpenDashboard={openDashboard}
        onAddInitiative={handleAddInitiative}
        onCloseMobileNav={() => setMobileNavOpen(false)}
      />

      {mobileNavOpen && (
        <div className="mobile-nav-scrim" onClick={() => setMobileNavOpen(false)} />
      )}

      <main className="main">
        <div className="mobile-topbar">
          <button
            className="hamburger"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 6h14M3 10h14M3 14h14" strokeLinecap="round" />
            </svg>
          </button>
          <span className="mobile-brand">Bright.Blue Connect</span>
        </div>

        {screen === 'dashboard' ? (
          <Dashboard
            tasks={tasks}
            initiatives={initiatives}
            columns={columns}
            nameOf={nameOf}
            onOpenTask={openTask}
            onOpenInitiative={selectInitiative}
          />
        ) : isInitiative ? (
          <>
            <InitiativeHeader
              title={nameOf(selectedInitiative)}
              onRename={(name) => renameInitiative(selectedInitiative, name)}
              isPriority={selectedInitiative === priorityId}
              onTogglePriority={() => togglePriority(selectedInitiative)}
              onDelete={() => handleDeleteInitiative(selectedInitiative)}
              sectionLabel={currentSectionLabel}
              showNewTask={Boolean(sectionProject)}
              onNewTask={newTask}
              taskCount={visibleTasks.length}
            />
            {renderInitiativeSection()}
          </>
        ) : (
          <>
            <TopBar
              title="All Initiatives"
              canRename={false}
              view={view}
              onChangeView={setView}
              onNewTask={newTask}
              taskCount={visibleTasks.length}
            />
            <FilterBar
              availableTags={availableTags}
              activeTags={activeTags}
              availablePeople={availablePeople}
              activePeople={activePeople}
              savedFilters={savedFilters}
              onToggleTag={toggleTag}
              onTogglePerson={togglePerson}
              onClear={clearFilters}
              onApplySaved={(f) => { setActiveTags(f.tags); setActivePeople([]) }}
              onSaveFilter={(name) => addFilter(name, activeTags)}
              onRemoveSaved={removeFilter}
            />
            <div className="main-body">
              {view === 'board' ? (
                <Board
                  columns={columns}
                  tasks={visibleTasks}
                  onOpenTask={openTask}
                  onChangeStatus={(id, status) => updateTask(id, { status })}
                  onAddTask={newTask}
                  onRenameColumn={renameColumn}
                  onAddColumn={addColumn}
                  onRemoveColumn={handleRemoveColumn}
                />
              ) : view === 'calendar' ? (
                <CalendarView
                  tasks={visibleTasks}
                  onOpenTask={openTask}
                  nameOf={nameOf}
                />
              ) : (
                <ListView
                  tasks={visibleTasks}
                  onOpenTask={openTask}
                  showInitiative
                  nameOf={nameOf}
                />
              )}
            </div>
          </>
        )}
      </main>

      <SyncStatus />

      {activeTask && (
        <TaskDetail
          task={activeTask}
          isNew={isNewDraft}
          initiatives={initiatives}
          columns={columns}
          allTags={allTags}
          projectsFor={projectsFor}
          onChange={(patch) => updateTask(activeTask.id, patch)}
          onClose={closeDetail}
          onDelete={handleDelete}
        />
      )}
    </div>
  )
}
