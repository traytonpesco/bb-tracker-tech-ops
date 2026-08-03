import { useEffect, useMemo, useState } from 'react'
import { Menu } from 'lucide-react'
import { Shell } from '@/components/layout/Shell'
import { useAuth } from '@/lib/auth'
import { bootRemote } from './data/remote'
import { INITIATIVES } from './data/constants'
import { useTasks, createBlankTask } from './data/store'
import { useInitiatives } from './data/initiativesStore'
import { useProjects, defaultProjectId, resolveProjectId } from './data/projectsStore'
import { useColumns } from './data/columnsStore'
import { usePRDs } from './data/prdStore'
import { useSavedFilters } from './data/filtersStore'
import { useTrash } from './data/trashStore'
import { uniqueTags, taskTags } from './utils/format'
import { useRealtimeSync } from './data/queries'
import Snapshot from './components/snapshot/Snapshot'
// Aliased: the legacy TaskDetail below still serves the old Board screens until
// they are deleted, and the two cannot share a name in the meantime.
import { TaskDetail as SnapshotTaskDetail } from './components/task'
import { DocumentViewer } from './components/documents'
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
import TrashPanel from './components/TrashPanel'

export default function App() {
  // Connect to the shared database (no-op when no credentials are set).
  useEffect(() => { bootRemote() }, [])

  // One subscription for the whole app; every table invalidates its query.
  useRealtimeSync()

  const { profile, signOut } = useAuth()

  const { tasks, upsertTask, updateTask, deleteTask } = useTasks()
  const { initiatives, nameOf, renameInitiative, addInitiative, removeInitiative, restoreInitiative, priorityId, togglePriority } = useInitiatives()
  const { projectsFor, addProject, renameProject, removeProject, restoreProject } = useProjects()
  const { columns, addColumn, renameColumn, removeColumn } = useColumns()
  const { getDocs: getPrdDocs, addDoc: addPrdDoc, updateDoc: updatePrdDoc, removeDoc: removePrdDoc, restoreDoc: restorePrdDoc } = usePRDs()
  const { filters: savedFilters, addFilter, removeFilter } = useSavedFilters()
  const { items: trashItems, addToTrash, removeFromTrash } = useTrash()

  const [screen, setScreen] = useState('snapshot') // 'snapshot' | 'workspace' | 'dashboard'
  const [selectedInitiative, setSelectedInitiative] = useState('all')
  const [initiativeSection, setInitiativeSection] = useState('dashboard') // 'dashboard' | 'prd' | projectId
  const [view, setView] = useState('board') // 'board' | 'list' (All Initiatives only)
  const [activeTaskId, setActiveTaskId] = useState(null)
  const [isNewDraft, setIsNewDraft] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [trashOpen, setTrashOpen] = useState(false)
  // Stand-ins for the task panel and the document viewer, which are being built
  // separately. Swap these two handlers for the real ones.
  const [snapshotTaskId, setSnapshotTaskId] = useState(null)
  const [snapshotDoc, setSnapshotDoc] = useState(null)
  const [activeTags, setActiveTags] = useState([])
  const [activePeople, setActivePeople] = useState([])

  // Light/dark theme (device preference, mirrors cloud's toggle).
  const [isDark, setIsDark] = useState(() => {
    try { return localStorage.getItem('bbct.theme.v1') === 'dark' } catch { return false }
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
    try { localStorage.setItem('bbct.theme.v1', isDark ? 'dark' : 'light') } catch { /* device pref only */ }
  }, [isDark])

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
      : (initiativeId ? (projects[0]?.id ?? defaultProjectId(initiativeId)) : null)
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
    const task = tasks.find((t) => t.id === id)
    if (task) {
      addToTrash({
        type: 'task',
        label: task.title?.trim() || 'Untitled task',
        context: nameOf(task.initiative),
        payload: { task }
      })
    }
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

  const openSnapshot = () => {
    setScreen('snapshot')
    setSelectedInitiative('all')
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
    const scoped = tasks.filter((t) => t.initiative === id)
    const count = scoped.length
    const detail = count
      ? ` This removes the initiative, its ${count} ${count === 1 ? 'task' : 'tasks'}, and any of its PRDs.`
      : ' This removes the initiative and any of its PRDs.'
    // Require typing the exact initiative name to guard against accidental
    // deletion of a whole initiative (and everything under it).
    const answer = window.prompt(
      `${detail}\n\nYou can restore it later from the Archive.\n\nType the initiative name to confirm:\n${name}`
    )
    if (answer == null) return
    if (answer.trim() !== name.trim()) {
      window.alert('The name did not match, so nothing was deleted.')
      return
    }
    // Snapshot everything under the initiative so it can be fully restored.
    addToTrash({
      type: 'initiative',
      label: name,
      payload: {
        initiative: { id, name, color: initiatives.find((i) => i.id === id)?.color || '#6b7280' },
        isBuiltIn: INITIATIVES.some((i) => i.id === id),
        wasPriority: priorityId === id,
        tasks: scoped,
        prds: getPrdDocs(id),
        projects: projectsFor(id)
      }
    })
    scoped.forEach((t) => deleteTask(t.id))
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

  // Documents are deleted only from the Documents folder / document view;
  // tasks can merely unlink. Deleting archives the doc and sweeps every
  // task's linkedDocId so no task points at a missing document.
  const handleDeletePrd = (initiativeId, docId) => {
    if (!window.confirm('Delete this document? Linked tasks keep their other data; the link is removed. You can restore the document from the Archive.')) return
    const doc = getPrdDocs(initiativeId).find((d) => d.id === docId)
    if (doc) {
      addToTrash({
        type: 'prd',
        label: doc.title?.trim() || 'Untitled document',
        context: nameOf(initiativeId),
        payload: { initiativeId, doc }
      })
    }
    removePrdDoc(initiativeId, docId)
    // Auto-unlink everywhere.
    tasks
      .filter((t) => t.linkedDocId === docId)
      .forEach((t) => updateTask(t.id, { linkedDocId: '' }))
    if (selectedInitiative === initiativeId && initiativeSection === docId) {
      setInitiativeSection('dashboard')
    }
  }

  // Link a sidebar document dragged onto a task card. References resolve
  // within the task's own initiative — cross-initiative links are rejected.
  const handleLinkDoc = (taskId, docId) => {
    const task = tasks.find((t) => t.id === taskId)
    if (!task) return
    const doc = getPrdDocs(task.initiative).find((d) => d.id === docId)
    if (!doc) {
      window.alert('Documents can only be linked to tasks in the same initiative.')
      return
    }
    updateTask(taskId, { linkedDocId: docId })
  }

  // Create a document from the task panel (upload). It lands in the
  // initiative's Documents folder and the caller links it to the task.
  const handleCreateDoc = (initiativeId, title, patch) => {
    const id = addPrdDoc(initiativeId, title)
    if (id && patch) updatePrdDoc(initiativeId, id, patch)
    return id
  }

  // Jump from a task's linked-doc row to the document itself.
  const openDoc = (initiativeId, docId) => {
    selectSection(initiativeId, docId)
    setActiveTaskId(null)
    setIsNewDraft(false)
  }

  const currentSectionLabel =
    initiativeSection === 'dashboard' ? 'Dashboard'
      : currentPrd ? (currentPrd.title.trim() || 'PRD')
        : (projects.find((p) => p.id === initiativeSection)?.name ?? 'Dashboard')

  const handleDeleteKanban = (projectId) => {
    const boards = projectsFor(selectedInitiative)
    // Invariant: every initiative keeps at least one board.
    if (boards.length <= 1) {
      window.alert('This is the only board in the initiative, so it cannot be deleted. Create another board first.')
      return
    }
    if (!window.confirm('Delete this kanban? Its tasks move to the first remaining board. You can restore it from the Archive.')) return
    const project = boards.find((p) => p.id === projectId)
    const affected = tasks.filter((t) => t.initiative === selectedInitiative && resolveProjectId(t) === projectId)
    if (project) {
      addToTrash({
        type: 'kanban',
        label: project.name,
        context: nameOf(selectedInitiative),
        payload: {
          project: { id: project.id, initiative: project.initiative, name: project.name },
          taskIds: affected.map((t) => t.id)
        }
      })
    }
    const fallback = boards.find((p) => p.id !== projectId)?.id
    affected.forEach((t) => updateTask(t.id, { project: fallback }))
    removeProject(projectId)
    setInitiativeSection('dashboard')
  }

  const handleRestore = (entry) => {
    const p = entry.payload || {}
    switch (entry.type) {
      case 'initiative':
        restoreInitiative({ ...p.initiative, isBuiltIn: p.isBuiltIn, wasPriority: p.wasPriority })
        ;(p.projects || []).forEach((proj) => restoreProject(proj))
        ;(p.prds || []).forEach((doc) => restorePrdDoc(p.initiative.id, doc))
        ;(p.tasks || []).forEach((t) => upsertTask(t))
        break
      case 'prd':
        restorePrdDoc(p.initiativeId, p.doc)
        break
      case 'task':
        upsertTask(p.task)
        break
      case 'kanban':
        restoreProject(p.project)
        ;(p.taskIds || []).forEach((tid) => updateTask(tid, { project: p.project.id }))
        break
      default:
        break
    }
    removeFromTrash(entry.id)
  }

  const handlePurge = (entry) => {
    if (!window.confirm('Permanently delete this item? This cannot be undone.')) return
    removeFromTrash(entry.id)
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
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 md:px-8">
          <PrdView
            doc={currentPrd}
            onChange={(patch) => updatePrdDoc(selectedInitiative, currentPrd.id, patch)}
            onDelete={() => handleDeletePrd(selectedInitiative, currentPrd.id)}
          />
        </div>
      )
    }
    // A kanban section.
    return (
      <>
        {sectionProject && (
          <KanbanToolbar
            project={sectionProject}
            onRename={renameProject}
            onDelete={handleDeleteKanban}
            canDelete={projects.length > 1}
          />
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
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 md:px-8">
          <Board
            columns={columns}
            tasks={visibleTasks}
            onOpenTask={openTask}
            onChangeStatus={(id, status) => updateTask(id, { status })}
            onAddTask={newTask}
            onRenameColumn={renameColumn}
            onAddColumn={addColumn}
            onRemoveColumn={handleRemoveColumn}
            onLinkDoc={handleLinkDoc}
          />
        </div>
      </>
    )
  }

  return (
    <Shell isDark={isDark}>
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
        onDeleteDoc={handleDeletePrd}
        onOpenDashboard={openDashboard}
        onOpenSnapshot={openSnapshot}
        onAddInitiative={handleAddInitiative}
        onCloseMobileNav={() => setMobileNavOpen(false)}
        trashCount={trashItems.length}
        onOpenTrash={() => setTrashOpen(true)}
        isDark={isDark}
        onToggleDark={() => setIsDark((v) => !v)}
        userName={profile?.name}
        userEmail={profile?.email}
        onSignOut={signOut}
      />

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-[35] bg-black/45 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <main className="relative flex h-screen min-h-0 flex-col overflow-hidden md:pl-[280px]">
        <div className="flex shrink-0 items-center gap-3 border-b border-slate-200/80 bg-white/80 px-3.5 py-2.5 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-950/80">
          <button
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-slate-800"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <span className="text-sm font-semibold tracking-tight">
            bright.blue <span className="font-normal text-slate-400">Connect</span>
          </span>
        </div>

        {screen === 'snapshot' ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Snapshot
              onOpenTask={setSnapshotTaskId}
              onOpenDocument={setSnapshotDoc}
            />
          </div>
        ) : screen === 'dashboard' ? (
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
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 md:px-8">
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
                  onLinkDoc={handleLinkDoc}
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


      <SnapshotTaskDetail taskId={snapshotTaskId} onClose={() => setSnapshotTaskId(null)} />

      <DocumentViewer
        documentId={snapshotDoc?.id ?? null}
        onClose={() => setSnapshotDoc(null)}
      />

      {activeTask && (
        <TaskDetail
          task={activeTask}
          isNew={isNewDraft}
          initiatives={initiatives}
          columns={columns}
          allTags={allTags}
          projectsFor={projectsFor}
          docsFor={getPrdDocs}
          onOpenDoc={openDoc}
          onCreateDoc={handleCreateDoc}
          onChange={(patch) => updateTask(activeTask.id, patch)}
          onClose={closeDetail}
          onDelete={handleDelete}
        />
      )}

      {trashOpen && (
        <TrashPanel
          items={trashItems}
          onRestore={handleRestore}
          onPurge={handlePurge}
          onClose={() => setTrashOpen(false)}
        />
      )}
    </Shell>
  )
}

