# Bright.Blue Connect Tracker

A lightweight, Linear/Trello-style project management app for tracking build progress
of Bright.Blue Connect across its initiatives. React, plain CSS. Data is shared across
everyone via a Supabase database, with `localStorage` as an offline cache and fallback.

## Access

The app is protected by a shared access code: **`2345`**. Enter it once and the browser
is remembered, so refreshing does not prompt again. (This is a convenience gate, not
hardened security. To sign out, clear the site's storage in your browser.)

## Multi-user setup (Supabase)

Shared data needs a Supabase project. Without it the app still runs, but data stays in
one browser (the status pill in the corner will read "Local only").

### 1. Create the Supabase project

1. Go to <https://supabase.com>, sign in, and click **New project**.
2. Give it a name (e.g. `bb-connect-tracker`), set a database password (any value; you
   will not need it for this app), pick a region close to your team, and create it.
3. Wait ~1 minute for it to finish provisioning.

### 2. Create the table

1. In the project, open **SQL Editor** in the left sidebar.
2. Click **New query**, paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql),
   and click **Run**. You should see "Success".

### 3. Get your keys

1. Open **Project Settings** (gear icon) -> **API**.
2. Copy the **Project URL** and the **anon / public** API key.

### 4. Point the app at Supabase

- **Local dev:** copy `.env.example` to `.env` and fill in:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

  Then restart `npm run dev`. The corner pill should switch from "Local only" to "Synced".

- **Production (Vercel):** add the same two variables in the Vercel project settings
  (see below). Never commit the real `.env` file.

## Deploying to Vercel

1. Push this project to a Git repository (GitHub/GitLab/Bitbucket).
2. Go to <https://vercel.com>, **Add New -> Project**, and import the repo.
3. Vercel auto-detects Vite (Build command `npm run build`, Output directory `dist`).
4. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Click **Deploy**. Share the resulting URL with your team, along with the code `2345`.

Everyone who opens the URL, enters the code, and lands on the same Supabase project will
see and edit the same shared data live.

### A note on concurrent edits

Data is stored per collection (tasks, initiatives, PRDs, etc.) with last-write-wins and
live updates. For a small team this works well. If two people edit the *same* collection
at the exact same moment, the last save wins. This is intentional for simplicity; tell me
if you need per-record conflict handling later.

## Features

- **Dark sidebar** with a Dashboard link, an "All Initiatives" view, and one entry per
  initiative, each showing a live progress ring. Selecting one filters the workspace.
- **Board view (default):** a kanban board that starts with Backlog / In Progress / Done
  columns. Columns are fully editable: click a column title to rename it, use the "x" to
  delete it (its tasks move to the first column), and "Add column" to create new ones. Drag
  a card between columns to change its status. Each column has an "Add task" button, and the
  final (rightmost) column is treated as "done" for progress math.
- **List view:** a compact list grouped by stage for quick scanning.
- **Task cards** show a stage tag, priority dot, owner avatar, due date, and a mini
  progress bar when work has started.
- **Task detail slide-over:** click any card to open a right-hand panel with every field
  fully editable. A "+ New Task" button opens the same panel blank, defaulting to the
  currently selected initiative. Changes save immediately.
- **Assignees:** tasks are assigned to a defined set of people (see `PEOPLE` in
  `src/data/constants.js`) via a dropdown in the detail panel.
- **Dashboard:** overall completion, a status donut, per-initiative progress bars, a
  "Workload by person" tracker (each person's progress, open count, and an expandable list
  of the specific tasks they still need to do), and an overdue list.

## Getting started

```bash
npm install
npm run dev
```

Then open the URL Vite prints (defaults to http://localhost:5173).

To create a production build:

```bash
npm run build
npm run preview
```

## Data model

Each task has: `id`, `initiative`, `stage`, `view` (Admin/Internal, Customer-facing,
Both), `title`, `description`, `owner`, `team`, `status`, `priority`, `startDate`,
`dueDate`, `percentDone`, `dependencies`, `linkedPRD`.

The board starts empty (no seed data). Each collection (tasks, columns, initiative names,
projects, PRDs, saved filters) syncs through `src/data/remote.js`, which keeps an in-memory
cache, mirrors to `localStorage`, and (when Supabase is configured) reads/writes the
`workspace` table and listens for realtime changes from other users. Self-echoes and stale
broadcasts are ignored (via the row `updated_at`) so concurrent edits don't clobber data.

## Project structure

```
src/
  App.jsx                 App shell, screen/view state
  data/
    constants.js          Initiatives, stages, statuses, priorities, lookups
    seed.js               Sample tasks
    remote.js             Shared sync layer (Supabase + localStorage + realtime)
    columnsStore.js       Editable board columns (add/rename/delete)
    store.js              Task store + createBlankTask
  utils/format.js         Initials, avatar color, dates, progress helpers
  components/
    Gate.jsx              Access-code screen (remembers the browser)
    SyncStatus.jsx        Local/Synced/Offline status pill
    Sidebar.jsx           Dark nav with progress rings
    TopBar.jsx            Title, view switcher, New Task
    Board.jsx             Kanban columns with drag-and-drop
    TaskCard.jsx          Board card
    ListView.jsx          Stage-grouped list
    TaskDetail.jsx        Editable slide-over
    Dashboard.jsx         Overview screen
    ProgressRing.jsx      SVG ring
    Avatar.jsx            Owner initials avatar
  styles/index.css        All styling
```
