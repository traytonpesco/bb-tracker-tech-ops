# Technical Operations — session notes and parked ideas

_2026-08-17. The companion to `tech_ops_extension_prd.md` (the spec) — this is
the thinking, in the words of the session, so a future return gets the *why*
and not just the *what`. Everything below is built on the `tech-ops-extension`
branch and demonstrated against the local seed._

## The decision

**Parked, deliberately.** After explaining who the company is and who actually
uses this tracker: the people in here are **software and sales**. Software
initiatives and automations flow across the company, and positions move between
them. Hardware operations is hands-on, technical and manual — it does not flow
that way, and an Operations section would sit quiet while the rest of the app
moves. Not advantageous right now; **eventually something like this can help**
when the hardware side of the business grows into it.

Nothing was merged to main. The branch is the resume point.

## The ideas worth keeping

### 1. Flow, not "blocked"

Status reads as **colour on a green-to-red scale**, not a word. Green means
things are flowing in and out. Red means work is not moving — e.g. several
people in one area are on holiday at once. The same scale doubles as a
**capacity signal**: who is overworking, and where project leads may need to
help with other things.

### 2. What "frozen" means

Blocked (shown as **frozen**) means exactly one thing: *the owner cannot do any
more until someone else acts.* The defining example — the Trainers app: Mike,
the project lead, did most of the frontend and then waited on Pradeep, and
**has been** waiting. Pradeep is the CTO and head of implementation for it, but
he has been on other initiatives (bright.express). So Mike pivoted to the
Connect project and helped elsewhere; now Mike and Will are meeting the backend
developers to push implementation along from that angle. A frozen task can mean
the whole initiative is frozen — it is a bigger signal than a late date.

### 3. Two lanes, same people

Machine work splits into two initiatives that matter equally and are done by
the same type of people:

- **Scaling & Machine Builds** — how many machines, order quantities, venue
  capacity, bench-testing incoming units.
- **Machine Improvement & R&D** — fix the SmartMaster board, fix the seal on
  the door. Systematic improvement, not throughput.

Trayton is the exception who does both today, and wants to move toward
improvement and systematic applications over time.

### 4. Campaigns are different

A campaign starts when a salesperson sells machines into a venue, event or
location — it is an **order with hard deadlines** (demos, launches). If issues
come up it is all-hands-on-deck: assembly (a sub-operations group) problems can
pull in a large part of the technical team. Campaigns do not flow like software
initiatives and the tracker should treat them as their own shape.

### 5. The component-failure log

When hardware fails, record **which component failed** — SmartMaster board,
HDMI board, power supply, cable, display, seal — against the task, with the
unit and venue. The point is the pattern: a countable tally of failures is the
evidence that goes to the factory in China ("you are giving us bad boards"),
not a paragraph of prose. Both the SmartMaster and HDMI board failures have
happened in the field.

### 6. Roles, clarified

- **Backend developers** are for when a project lead has *finished* building an
  app or initiative and is ready to test: they wire it into the bb cloud and
  ecosystem so sales can sell it.
- **Charles** is sales and innovation.
- No "Technical Operations Lead" in the routing chart's issue routes.

### 7. Personal queues

Everyone's open work is a **drag-ordered queue** on `/who/:personId`. #1 is the
thing they should be doing first; the numbers are dynamic and recompute as work
moves. A queue nobody has dragged falls back to urgent-first, then due date.
Reassigning a task clears its position — it arrives unordered in the new
owner's queue.

### 8. Procedures are a library, not an engine

Each work area has named procedures — a name, a one-line purpose, an owner, and
a link to the document that already exists ("Routine physical issue check" is
the power-and-connections first pass before a specialist is interrupted).
Step-by-step checklist execution is a later phase, deliberately.

## What exists on the branch

| Piece | Where |
|---|---|
| Work-area lenses (`/areas/:workArea`) | `src/routes/Area.tsx`, sidebar `WORK AREAS` |
| Routing org chart + flow signals | `src/routes/Routing.tsx` |
| Team update | `src/routes/Update.tsx` |
| Handoffs between people/regions | `src/components/task/TaskHandoffs.tsx` |
| Operations fields on tasks (urgent, unit, routine, component failure) | `src/components/task/TaskOperations.tsx` |
| Campaign template | `src/components/initiative/CampaignTemplateDialog.tsx` |
| Personal queue ordering | `src/routes/Who.tsx`, `byQueue` in `src/data/derive.ts` |
| Vocabulary (areas, flow scale, failure components) | `src/data/workAreas.ts` |
| Migrations | `20260817120000_work_areas_handoffs_procedures`, `20260817180000_org_role_descriptions`, `20260817190000_component_failure_log`, `20260817200000_task_queue_position` |
| Demo data (Scaling + R&D initiatives) | `supabase/seed.sql` |

## Resume guide

```bash
git checkout tech-ops-extension
supabase start && supabase db reset   # schema + seed with both initiatives
npm run dev                           # http://localhost:5173
```

Sign in with `trayton@bright.blue` / `localdev` (local only; production is
Google-only). The pilot walkthrough to pick up with: **Show Connect Marketplace
2026** as the example campaign.
