# Project Brief — Bright.Blue Connect Tracker

## What this is
A lightweight, Linear/Trello-style project management app for tracking build
progress of **Bright.Blue Connect** across its initiatives. Built with React +
plain CSS (Vite). Data is shared across the whole team via a Supabase database,
with `localStorage` as an offline cache and fallback.

## Core goals
- Give the team a single, live, shared view of every initiative and its tasks.
- Stay simple and fast: no heavy framework, no backend server to run — just a
  static SPA talking to Supabase.
- Be forgiving: nothing important should be lost by accident (Archive/recovery),
  and edits should sync reliably across devices.

## Scope
- Initiatives → each with a Dashboard, multiple PRDs, and multiple kanban boards.
- Tasks with rich fields (stage, view, owner, team, status, priority, dates,
  dependencies, linked PRD, tags, Markdown notes).
- Board (kanban, drag & drop), List, and Calendar views.
- Cross-team shared state with last-write-wins semantics.

## Access & hosting
- Convenience access gate with a shared code (`2345`), remembered per browser.
- Deployed as a static Vite build (Vercel-friendly). Supabase URL + anon key are
  provided via `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` env vars.

## Non-goals (for now)
- Per-record conflict resolution (last-write-wins is intentional).
- Hardened auth / user accounts (the access code is a soft gate).
