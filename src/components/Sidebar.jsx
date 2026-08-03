import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ChevronRight,
  FileText,
  FolderOpen,
  Folder,
  LayoutDashboard,
  Layers,
  ListOrdered,
  LogOut,
  Moon,
  Plus,
  SquareKanban,
  Star,
  Sun,
  Trash2,
  X
} from 'lucide-react'
import { cn } from '@/lib/utils'
import Avatar from './Avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'

const SECTION_ICONS = {
  dashboard: <LayoutDashboard className="h-3.5 w-3.5" />,
  prd: <FileText className="h-3.5 w-3.5" />,
  kanban: <SquareKanban className="h-3.5 w-3.5" />
}

const navItemClass = (active) =>
  cn(
    'flex h-9 w-full items-center gap-2.5 rounded-full px-3 text-[13px] text-left transition-colors',
    active
      ? 'bg-primary/10 font-medium text-primary dark:bg-primary/20'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
  )

const addInputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500'

// Floating rounded navigation rail (cloud SideNav pattern). Dashboard, the
// initiative tree (dashboard / PRDs / kanbans per initiative), Archive, and
// the light/dark toggle. Slides in as a drawer on mobile.
export default function Sidebar({
  tasks, initiatives, selectedInitiative, activeScreen, initiativeSection, mobileOpen, priorityId,
  projectsFor, prdsFor, onSelectInitiative, onSelectSection, onAddKanban, onAddPrd, onDeleteDoc, onOpenDashboard, onOpenSnapshot, onAddInitiative, onCloseMobileNav,
  trashCount = 0, onOpenTrash, isDark = false, onToggleDark, userName, userEmail, onSignOut
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const addInputRef = useRef(null)
  const skipBlur = useRef(false)

  // Accordion: only one initiative is expanded at a time.
  const [expandedId, setExpandedId] = useState(selectedInitiative !== 'all' ? selectedInitiative : null)
  const [addingKanbanFor, setAddingKanbanFor] = useState(null)
  const [kanbanDraft, setKanbanDraft] = useState('')
  const kanbanInputRef = useRef(null)
  const skipKanbanBlur = useRef(false)

  const [addingPrdFor, setAddingPrdFor] = useState(null)
  const [prdDraft, setPrdDraft] = useState('')
  const prdInputRef = useRef(null)
  const skipPrdBlur = useRef(false)

  useEffect(() => {
    if (adding && addInputRef.current) addInputRef.current.focus()
  }, [adding])

  useEffect(() => {
    if (addingKanbanFor && kanbanInputRef.current) kanbanInputRef.current.focus()
  }, [addingKanbanFor])

  useEffect(() => {
    if (addingPrdFor && prdInputRef.current) prdInputRef.current.focus()
  }, [addingPrdFor])

  // Selecting a different initiative expands it and collapses the previous one.
  useEffect(() => {
    if (selectedInitiative === 'all') return
    setExpandedId(selectedInitiative)
  }, [selectedInitiative])

  const toggleExpand = (id) => setExpandedId((prev) => (prev === id ? null : id))

  const submitAdd = () => {
    if (skipBlur.current) {
      skipBlur.current = false
      return
    }
    if (draft.trim()) onAddInitiative(draft.trim())
    setDraft('')
    setAdding(false)
  }
  const cancelAdd = () => {
    skipBlur.current = true
    setDraft('')
    setAdding(false)
  }

  const submitKanban = (initiativeId) => {
    if (skipKanbanBlur.current) {
      skipKanbanBlur.current = false
      return
    }
    if (kanbanDraft.trim()) onAddKanban(initiativeId, kanbanDraft.trim())
    setKanbanDraft('')
    setAddingKanbanFor(null)
  }
  const cancelKanban = () => {
    skipKanbanBlur.current = true
    setKanbanDraft('')
    setAddingKanbanFor(null)
  }

  const submitPrd = (initiativeId) => {
    if (skipPrdBlur.current) {
      skipPrdBlur.current = false
      return
    }
    // Title is optional, so an empty draft still creates a PRD.
    onAddPrd(initiativeId, prdDraft.trim())
    setPrdDraft('')
    setAddingPrdFor(null)
  }
  const cancelPrd = () => {
    skipPrdBlur.current = true
    setPrdDraft('')
    setAddingPrdFor(null)
  }

  const priorityInitiative = initiatives.find((i) => i.id === priorityId) || null
  const restInitiatives = initiatives.filter((i) => i.id !== priorityId)

  // Documents folders default open for the selected initiative.
  const [docsOpen, setDocsOpen] = useState({})
  const isDocsOpen = (id) => docsOpen[id] ?? true
  const toggleDocs = (id) => setDocsOpen((prev) => ({ ...prev, [id]: !isDocsOpen(id) }))

  const renderSections = (initiative) => {
    const isSel = activeScreen === 'workspace' && selectedInitiative === initiative.id
    const prdDocs = prdsFor(initiative.id)
    const docsExpanded = isDocsOpen(initiative.id)
    const sectionBtnClass = (active) =>
      cn(
        'flex h-8 w-full items-center gap-2 rounded-full px-2.5 text-xs text-left transition-colors',
        active
          ? 'bg-primary/10 font-medium text-primary dark:bg-primary/20'
          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
      )
    const addBtnClass =
      'flex h-8 w-full items-center gap-2 rounded-full px-2.5 text-xs text-left text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-100'
    return (
      <div className="ml-[22px] flex flex-col gap-px border-l border-slate-200 py-1 pl-2 dark:border-slate-800">
        <button
          className={sectionBtnClass(isSel && initiativeSection === 'dashboard')}
          onClick={() => onSelectSection(initiative.id, 'dashboard')}
        >
          <span className="shrink-0 opacity-80" aria-hidden>{SECTION_ICONS.dashboard}</span>
          <span className="min-w-0 flex-1 truncate">Dashboard</span>
        </button>

        {/* Documents folder: every doc (markdown or HTML) for this initiative.
            Items drag onto task cards to link; delete lives only here. */}
        <button
          className={cn(sectionBtnClass(false), 'text-slate-400 dark:text-slate-500')}
          onClick={() => toggleDocs(initiative.id)}
          aria-expanded={docsExpanded}
        >
          {docsExpanded
            ? <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
            : <Folder className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />}
          <span className="min-w-0 flex-1 truncate font-medium">Documents</span>
          <span className="text-[10.5px] tabular-nums">{prdDocs.length}</span>
          <ChevronRight
            className={cn('h-3 w-3 shrink-0 transition-transform', docsExpanded && 'rotate-90')}
            aria-hidden
          />
        </button>
        {docsExpanded && (
          <div className="ml-3 flex flex-col gap-px border-l border-slate-200 pl-1.5 dark:border-slate-800">
            {prdDocs.map((d) => (
              <div key={d.id} className="group/doc relative flex items-center">
                <button
                  className={cn(sectionBtnClass(isSel && initiativeSection === d.id), 'pr-7')}
                  onClick={() => onSelectSection(initiative.id, d.id)}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'link'
                    e.dataTransfer.setData('application/x-bbct-doc', d.id)
                  }}
                  title="Drag onto a task card to link"
                >
                  <span className="shrink-0 opacity-80" aria-hidden>{SECTION_ICONS.prd}</span>
                  <span className="min-w-0 flex-1 truncate">{d.title.trim() || 'Untitled document'}</span>
                </button>
                <button
                  className="absolute right-1.5 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 opacity-0 transition-opacity hover:bg-red-600/10 hover:text-red-600 group-hover/doc:opacity-100 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                  onClick={() => onDeleteDoc(initiative.id, d.id)}
                  aria-label={`Delete ${d.title.trim() || 'Untitled document'}`}
                  title="Delete document"
                >
                  <Trash2 className="h-3 w-3" aria-hidden />
                </button>
              </div>
            ))}
            {addingPrdFor === initiative.id ? (
              <input
                ref={prdInputRef}
                className={cn(addInputClass, 'my-0.5 text-xs')}
                value={prdDraft}
                placeholder="Document title (optional)"
                onChange={(e) => setPrdDraft(e.target.value)}
                onBlur={() => submitPrd(initiative.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitPrd(initiative.id)
                  if (e.key === 'Escape') cancelPrd()
                }}
              />
            ) : (
              <button
                className={addBtnClass}
                onClick={() => { setPrdDraft(''); setAddingPrdFor(initiative.id) }}
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">New document</span>
              </button>
            )}
          </div>
        )}

        {projectsFor(initiative.id).map((p) => (
          <button
            key={p.id}
            className={sectionBtnClass(isSel && initiativeSection === p.id)}
            onClick={() => onSelectSection(initiative.id, p.id)}
          >
            <span className="shrink-0 opacity-80" aria-hidden>{SECTION_ICONS.kanban}</span>
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
          </button>
        ))}
        {addingKanbanFor === initiative.id ? (
          <input
            ref={kanbanInputRef}
            className={cn(addInputClass, 'my-0.5 text-xs')}
            value={kanbanDraft}
            placeholder="Kanban name"
            onChange={(e) => setKanbanDraft(e.target.value)}
            onBlur={() => submitKanban(initiative.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitKanban(initiative.id)
              if (e.key === 'Escape') cancelKanban()
            }}
          />
        ) : (
          <button
            className="flex h-8 w-full items-center gap-2 rounded-full px-2.5 text-xs text-left text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            onClick={() => { setKanbanDraft(''); setAddingKanbanFor(initiative.id) }}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">New kanban</span>
          </button>
        )}
      </div>
    )
  }

  const renderInitiative = (initiative, pinned = false) => {
    const isSel = activeScreen === 'workspace' && selectedInitiative === initiative.id
    const isOpen = expandedId === initiative.id
    return (
      <div key={initiative.id} className="flex flex-col">
        <div
          className={cn(
            'flex items-center rounded-full transition-colors',
            isSel
              ? 'bg-primary/10 dark:bg-primary/20'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800',
            pinned && 'mb-1 bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/25'
          )}
        >
          <button
            className={cn(
              'flex h-9 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
              pinned && 'text-emerald-600 dark:text-emerald-400'
            )}
            onClick={() => toggleExpand(initiative.id)}
            aria-label={isOpen ? 'Collapse' : 'Expand'}
          >
            <ChevronRight
              className={cn('h-3.5 w-3.5 transition-transform', isOpen && 'rotate-90')}
              aria-hidden
            />
          </button>
          <button
            className={cn(
              'flex h-9 min-w-0 flex-1 items-center gap-2 pr-2.5 text-[13px] text-left',
              isSel
                ? 'font-medium text-primary'
                : 'text-slate-600 dark:text-slate-400',
              pinned && 'font-medium text-emerald-700 dark:text-emerald-300'
            )}
            onClick={() => {
              if (expandedId === initiative.id) {
                setExpandedId(null)
              } else {
                setExpandedId(initiative.id)
                onSelectInitiative(initiative.id)
              }
            }}
          >
            {pinned ? (
              <Star className="h-3.5 w-3.5 shrink-0 fill-current text-emerald-500" aria-hidden />
            ) : (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-600" />
            )}
            <span className="min-w-0 flex-1 truncate">{initiative.name}</span>
          </button>
        </div>
        {isOpen && renderSections(initiative)}
      </div>
    )
  }

  return (
    <aside
      className={cn(
        'fixed z-40 flex flex-col border shadow-lg backdrop-blur-xl',
        'border-slate-200/80 bg-white/95 shadow-slate-200/40 dark:border-slate-800/80 dark:bg-slate-950/85 dark:shadow-black/30',
        'inset-y-0 left-0 w-[280px] max-w-[84vw] transition-transform duration-300 ease-out',
        'md:inset-y-4 md:left-4 md:w-[248px] md:max-w-none md:translate-x-0 md:rounded-[28px]',
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      )}
      aria-label="Main navigation"
    >
      <div className="shrink-0 px-4 pb-3 pt-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            bright.blue <span className="font-normal text-slate-400">Connect</span>
          </span>
          <button
            className="ml-auto flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-900 md:hidden dark:hover:bg-slate-800 dark:hover:text-slate-100"
            onClick={onCloseMobileNav}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <nav className="hide-scrollbar flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-2">
        <button className={navItemClass(activeScreen === 'snapshot')} onClick={onOpenSnapshot}>
          <ListOrdered className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">Snapshot</span>
        </button>

        <button className={navItemClass(activeScreen === 'dashboard')} onClick={onOpenDashboard}>
          <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">Dashboard</span>
        </button>

        <div className="px-3 pb-1.5 pt-4 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Initiatives
        </div>

        {priorityInitiative && renderInitiative(priorityInitiative, true)}

        <button
          className={navItemClass(activeScreen === 'workspace' && selectedInitiative === 'all')}
          onClick={() => onSelectInitiative('all')}
        >
          <Layers className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">All Initiatives</span>
        </button>

        {restInitiatives.map((initiative) => renderInitiative(initiative))}

        {adding ? (
          <div className="px-1.5 py-1">
            <input
              ref={addInputRef}
              className={addInputClass}
              value={draft}
              placeholder="Initiative name"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={submitAdd}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitAdd()
                if (e.key === 'Escape') cancelAdd()
              }}
            />
          </div>
        ) : (
          <button
            className="flex h-9 w-full items-center gap-2.5 rounded-full px-3 text-[13px] text-left text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            onClick={() => setAdding(true)}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">Add initiative</span>
          </button>
        )}
      </nav>

      <div className="shrink-0 border-t border-slate-200/80 px-2 pb-3 pt-2 dark:border-slate-800/60">
        {(userName || userEmail) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={cn(navItemClass(false), 'mb-0.5')}>
                <Avatar name={userName || userEmail} size={22} title={userEmail} />
                <span className="min-w-0 flex-1 truncate text-left">{userName || userEmail}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-48">
              <DropdownMenuItem onSelect={onSignOut} className="gap-2 text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400">
                <LogOut className="h-3.5 w-3.5" aria-hidden />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <button className={navItemClass(false)} onClick={onOpenTrash}>
          <Archive className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">Archive</span>
          {trashCount > 0 && (
            <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-slate-200 px-1.5 text-[11px] font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {trashCount}
            </span>
          )}
        </button>
        <button
          className={navItemClass(false)}
          onClick={onToggleDark}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun className="h-4 w-4 shrink-0" aria-hidden /> : <Moon className="h-4 w-4 shrink-0" aria-hidden />}
          <span className="min-w-0 flex-1 truncate">{isDark ? 'Light mode' : 'Dark mode'}</span>
        </button>
      </div>
    </aside>
  )
}
