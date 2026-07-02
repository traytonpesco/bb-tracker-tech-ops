# Product Context

## Why it exists
The team needs a shared, always-current picture of how Bright.Blue Connect is
being built. Spreadsheets and scattered docs don't show progress at a glance or
keep everyone in sync. This app is the single source of truth for initiatives,
their PRDs, and the tasks required to ship them.

## Problems it solves
- **Visibility:** live progress rings per initiative and an overall dashboard.
- **Organization:** initiatives contain multiple kanban boards and multiple PRDs,
  so planning docs live next to the work they describe.
- **Collaboration:** everyone on the shared Supabase project sees and edits the
  same data live.
- **Safety:** deleting things is guarded and reversible via an Archive.

## How it should work (UX)
- **Sidebar (dark):** Dashboard link, "All Initiatives", and one expandable entry
  per initiative (Obsidian-style tree) revealing its Dashboard, PRDs, and kanbans.
  A pinned "Top priority" initiative sits at the top with a green highlight.
  Footer has an **Archive** button (recently deleted items) with a count badge.
- **Views:** Board (kanban, default), List (grouped by stage), Calendar (tasks by
  start/due date). Switchable from the top bar.
- **Task detail:** right-hand slide-over with every field editable, including
  Markdown notes. Dropdowns (Assignee/View/Stage/Team) support adding new options
  inline via a "+".
- **Editing:** columns, kanbans, PRDs, initiatives, and options are all
  user-editable. Changes save immediately and sync.
- **Mobile:** sidebar becomes an off-canvas drawer. Selecting an initiative keeps
  the drawer open so the user can drill into a sub-section; picking a sub-section
  (or "All Initiatives") closes it.

## Key UX guarantees
- Destructive actions confirm first; deleting a whole initiative requires typing
  its exact name.
- Deleted initiatives (with their tasks/PRDs/kanbans), PRDs, kanbans, and tasks
  go to the Archive and can be restored or purged.
