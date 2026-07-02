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
  const { initiatives, nameOf, renameInitiative, addInitiative, priorityId, togglePriority } = useInitiatives()
  const { projectsFor, addProject, renameProject, removeProject } = useProjects()
  const { columns, addColumn, renameColumn, removeColumn } = useColumns()
  const { getDoc, updateDoc } = usePRDs()
  const { filters: savedFilters, addFilter, removeFilter } = useSavedFilters()

  const [screen, setScreen] = useState('workspace') // 'workspace' | 'dashboard'
  const [selectedInitiative, setSelectedInitiative] = useState('all')
  const [initiativeSection, setInitiativeSection] = useState('dashboard') // 'dashboard' | 'prd' | projectId
  const [view, setView] = useState('board') // 'board' | 'list' (All Initiatives only)
  const [activeTaskId, setActiveTaskId] = useState(null)
  const [isNewDraft, setIsNewDraft] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [activeTags, setActiveTags] = useState([])

  const isAll = selectedInitiative === 'all'
  const isInitiative = screen === 'workspace' && !isAll

  const projects = useMemo(
    () => (isInitiative ? projectsFor(selectedInitiative) : []),
    [isInitiative, projectsFor, selectedInitiative]
  )
  const sectionProject = projects.find((p) => p.id === initiativeSection) || null

  // Tasks scoped to the current view (all, whole initiative, or a single kanban).
  const scopedTasks = useMemo(() => {
    if (isAll) return tasks
    const initTasks = tasks.filter((t) => t.initiative === selectedInitiative)
    if (sectionProject) return initTasks.filter((t) => resolveProjectId(t) === sectionProject.id)
    return initTasks
  }, [tasks, isAll, selectedInitiative, sectionProject])

  const availableTags = useMemo(() => uniqueTags(scopedTasks), [scopedTasks])
  const allTags = useMemo(() => uniqueTags(tasks), [tasks])

  const visibleTasks = useMemo(() => {
    if (!activeTags.length) return scopedTasks
    return scopedTasks.filter((t) => taskTags(t).some((tag) => activeTags.includes(tag)))
  }, [scopedTasks, activeTags])

  const toggleTag = (tag) =>
    setActiveTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))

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
    setMobileNavOpen(false)
    setInitiativeSection('dashboard')
    setActiveTags([])
  }

  const openDashboard = () => {
    setScreen('dashboard')
    setMobileNavOpen(false)
  }

  const changeSection = (key) => {
    setInitiativeSection(key)
    setActiveTags([])
  }

  // Navigate directly to a section of any initiative (used by the sidebar tree).
  const selectSection = (initiativeId, key) => {
    setSelectedInitiative(initiativeId)
    setScreen('workspace')
    setInitiativeSection(key)
    setActiveTags([])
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

  const handleAddKanban = (initiativeId, name) => {
    const id = addProject(initiativeId, name)
    if (id) selectSection(initiativeId, id)
  }

  const currentSectionLabel =
    initiativeSection === 'dashboard' ? 'Dashboard'
      : initiativeSection === 'prd' ? 'PRD'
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
    if (initiativeSection === 'prd') {
      return (
        <div className="main-body">
          <PrdView doc={getDoc(selectedInitiative)} onChange={(patch) => updateDoc(selectedInitiative, patch)} />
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
          savedFilters={savedFilters}
          onToggleTag={toggleTag}
          onClear={() => setActiveTags([])}
          onApplySaved={(f) => setActiveTags(f.tags)}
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
        onSelectInitiative={selectInitiative}
        onSelectSection={selectSection}
        onAddKanban={handleAddKanban}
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
              savedFilters={savedFilters}
              onToggleTag={toggleTag}
              onClear={() => setActiveTags([])}
              onApplySaved={(f) => setActiveTags(f.tags)}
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
