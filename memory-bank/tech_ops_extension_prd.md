# Technical Operations Extension PRD

**Status:** Parked — built on the branch, not merging for now  
**Branch:** `tech-ops-extension`  
**Last updated:** 2026-08-17

> **Why this is parked (2026-08-17).** After walking through who the company is
> and who actually uses this tracker, the operations lens is the wrong fit
> *right now*. The people in here are software and sales: software initiatives
> and automations flow across the company, and positions move between them.
> Hardware operations is hands-on, technical and manual — it does not flow that
> way, and an Operations section would sit quiet while the rest of the app
> moves. The build is complete on the branch (work areas, handoffs, the routing
> org chart, team update, campaign template, component-failure log, personal
> queue ordering) and the local seed demonstrates it end to end. When the
> hardware side of the business grows into needing it, come back here — the
> PRD below is the argument, and the branch is the implementation.

## 1. Product decision summary

## 1. Product decision summary

The extension adds **Operations** as a fourth work-area lens beside:

1. Backend Developers
2. Visionaries
3. Project Managers
4. Operations

Each task belongs to one work area. Each account also has one default work area
associated with the person's company role. A work-area lens brings together that
area's tasks, people, handoffs, procedures, documents, and—later—aggregate time.

Work areas live in the sidebar as an extension of the current navigation. The
account's default determines which area it enters first; the user may still open
the other shared areas.

The MVP is primarily for:

- reviewing priorities;
- updating work;
- handing work from one person, group, or region to another;
- documenting repeatable procedures;
- coordinating campaigns, planograms, and Design requests;
- onboarding people into those procedures; and
- making urgent physical hardware issues visible to everyone who may help.

It is **not** an incident-management or troubleshooting-history product. Machine
records remain minimal. Time and staffing analysis are future capabilities, not
the reason to delay the communication MVP.

## 2. Problem

Technical work crosses Backend Development, Visionaries, Project Management,
Operations, Design, Hardware specialists, and UK/US regions. Current information
can be split across conversations, spreadsheets, documents, and individual
memory.

This makes it difficult to know:

- what is most important now;
- which work area currently owns the next action;
- what must be handed from US to UK or UK to US;
- what context the receiving person needs;
- which procedure should be followed;
- whether a campaign, planogram, or Design request is progressing;
- when a physical machine problem should interrupt planned work; and
- which specialist or decision-maker should receive an unresolved issue.

The app should provide one current operational record instead of requiring
people to reconstruct status from multiple channels.

## 3. Goals

1. Add Operations as an integrated peer to the existing work areas.
2. Show each area's priorities, people, current work, blockers, and handoffs.
3. Make UK/US and cross-group communication explicit and easy to continue.
4. Coordinate campaign preparation, planogram creation, and Design requests.
5. Keep current procedures and onboarding material beside the work.
6. Raise urgent physical issues above normal Operations work.
7. Route unresolved physical issues to the appropriate specialist or business
   decision-maker.
8. Generate team-wide updates from current work instead of maintaining a second
   status spreadsheet.
9. Later, measure aggregate time by work area and activity to support staffing
   and process decisions.
10. Let Visionaries maintain the organizational routing structure: roles,
    primary owners, and backup owners.

## 4. Non-goals

- A full incident-management or repair-history system.
- Detailed machine telemetry, parts, inventory, or maintenance records.
- Employee productivity scoring, rankings, or disciplinary records.
- Individual time comparisons.
- Hosting, approving, or publishing campaign media.
- A formal planogram approval workflow.
- Replacing Design's creative tools.
- A full ERP, procurement, payroll, or accounting system.
- Custom status workflows for each work area.
- AI deciding fault, employee performance, or technical ownership.

## 5. Product principles

1. Start with communication and onboarding.
2. One update should replace several status messages.
3. Every item must show its owner, work area, next action, and due date.
4. Handoffs transfer context, not just ownership.
5. Urgency is based on operational impact, not seniority.
6. Procedures guide routine work before specialists are interrupted.
7. Machine information is recorded only when it helps coordinate work.
8. Time data supports staffing and planning, not surveillance.
9. Unknown information remains visibly unknown.

## 6. Fit with the current app

Keep the existing hierarchy:

- **Initiative:** campaign, rollout, or major program.
- **Task:** a deliverable owned by one person and one work area.
- **Subtask:** a specific action.
- **Document:** SOP, checklist, planogram brief, onboarding guide, venue guide,
  or technical reference.

Keep the existing task statuses:

- `todo`
- `doing`
- `blocked`
- `done`

Do not add statuses such as "waiting for UK," "with Design," or "testing."
Handoffs and work-area ownership provide that context.

### Required invariant revision before implementation

The current product deliberately does not store `team` on tasks because it was
assumed to be derivable from the owner. This extension creates a confirmed need
to show work by organizational area, independent of the current owner.

The proposed task field is `work_area`, not a free-form team label:

- one controlled value per task;
- initially limited to the four named areas;
- used for navigation, handoffs, and aggregate reporting;
- editable without changing the task's owner.

Profiles gain an admin-managed `default_work_area` account permission associated
with company role. It controls the initial lens, creation defaults, and which
area-specific controls the account primarily uses. It does not hide other areas:
the app's signed-in transparency remains intact.

Visionaries maintain the organization chart that maps company roles to work
areas, routing owners, and backup owners. The exact write permissions granted by
`default_work_area`, beyond defaults and area-specific actions, must be confirmed
before schema design.

This is a deliberate product change and requires updating the existing plan and
invariant when implementation begins.

## 7. Primary experience

### 7.1 Work-area navigation

The sidebar provides a flat **Work areas** section:

- Backend Developers
- Visionaries
- Project Managers
- Operations

Selecting a work area shows:

- top priorities;
- urgent items;
- tasks and subtasks;
- people currently owning work;
- blockers;
- incoming and outgoing handoffs;
- relevant procedures and documents; and
- a concise recent update.

This is a lens over shared work, not four isolated workspaces. Everyone signed
in still sees the same underlying data. Opening the app takes an account to its
default work area; selecting another sidebar area changes the lens without
changing account affiliation.

The latest initiative phase UI is the interaction precedent: the extension adds
a small controlled scope to the existing hierarchy rather than another nested
project system. Initiative phases continue to describe project sequence;
work-area lenses describe organizational responsibility and do not replace
phases.

### 7.2 Operations lens

Operations emphasizes:

1. urgent physical issues;
2. work blocked across groups;
3. UK/US handoffs requiring action;
4. campaign and venue work due soon;
5. planogram and Design coordination;
6. procedures and onboarding; and
7. normal Operations tasks.

An Operations user should most often:

1. review priorities;
2. open or update a task;
3. complete the routine procedure;
4. hand the next action to another person or work area;
5. add the context needed to continue; and
6. document a reusable improvement.

## 8. Core workflows

### 8.1 Assign work to an area

Every task has:

- one owner;
- one work area;
- one due date;
- one of the existing four statuses;
- a next action in its description or current note; and
- linked documents when needed.

Changing the work area does not automatically change the owner. Accepting a
handoff may update both when that is what the sender requested.

New tasks default to the creator's account work area unless created from a
different area lens or campaign template.

### 8.2 Group and UK/US handoff

A handoff records:

- sending person and work area;
- receiving person and work area;
- source and destination region;
- linked task;
- concise current state;
- requested next action;
- due time shown in both regions;
- required links, evidence, or procedure; and
- open questions.

Handoff states are:

- `sent`
- `accepted`
- `needs_clarification`
- `completed`

These are handoff states, not task statuses.

The receiving side accepts or requests clarification. Acceptance records the
transfer and applies the requested owner/work-area change.

The handoff view shows:

- waiting for UK;
- waiting for US;
- waiting for another work area;
- needs clarification; and
- due before the next working period.

Overnight time-zone gaps must not be reported as individual delay.

### 8.3 Urgent physical issue

A physical issue is an ordinary Operations task with an **Urgent** flag.

Required information:

- short problem statement;
- location;
- machine or unit ID, when relevant;
- operational impact;
- current owner;
- next action;
- linked routine checklist; and
- affected campaign or venue, when relevant.

Urgent items:

- appear at the top of the Operations lens;
- are visible to everyone working in the area;
- show age, owner, location, and next action;
- may interrupt normal priorities; and
- require a reason when the flag is set.

The Urgent flag is removed once the situation is stable, even if follow-up work
continues. This avoids creating a separate incident lifecycle.

### 8.4 Routine reference and organizational routing

The initial phase does not build a checklist engine. An urgent task records the
name of the routine to follow and links to the existing procedure document.

If the routine does not resolve the issue, the app proposes a handoff from the
organization chart:

- hardware troubleshooting role → primary owner **Cam**;
- PCB, power, electrical, or embedded role → primary owner **Serg**;
- commercial, venue, schedule, cost, or business decision role → **COO**;
- no matching route → **Technical Operations Lead**.

Each route contains a primary and backup owner. Visionaries can update roles,
owners, backups, and the categories that trigger them without changing product
code. A handoff shows why the route was selected and lets the sender correct it
before sending.

This is organizational routing, not AI diagnosis. The MVP uses the routine name,
the user's selected issue category, and the org chart; it does not infer a fault
from step-by-step checklist answers.

### 8.5 Campaign, planogram, and Design coordination

A campaign uses the existing Initiative → Task → Subtask structure.

A small template creates work for:

1. campaign, venue, date, lead, and machine/unit need;
2. planogram brief;
3. Design asset request and questions;
4. machine allocation or preparation;
5. technical checks;
6. venue and logistics readiness;
7. installation; and
8. handover.

The planogram brief answers:

- Which campaign, venue, and unit is this for?
- What physical dimensions and placement constraints matter?
- Which assets, formats, and sizes are needed?
- Who owns Design and technical questions?
- When is it needed?
- What is blocked or undecided?
- Where is the current Design document?
- What does the installation team need to know?

Creative review and approval remain in Design's current tools. The tracker owns
the request, handoff, due date, blockers, and links—not the creative file.

### 8.6 Procedures and onboarding

Each work area has a simple procedure library.

A procedure initially contains:

- name and purpose;
- owning work area;
- current owner;
- link to the existing procedure document;
- version or last-reviewed date when already known; and
- related task template, if any.

The Operations library initially includes:

- routine physical issue check;
- UK/US handoff;
- campaign setup;
- planogram brief;
- Design handoff;
- machine/unit preparation;
- venue readiness;
- installation; and
- project handover.

Onboarding in the MVP means seeing the routine name and opening the current
procedure from the relevant task. It does not require a checklist engine,
learning-management system, or employee onboarding dashboard.

A user can suggest a procedure improvement through ordinary work and notes.
Formal procedure version management is deferred.

### 8.7 Team-wide update

Generate an editable update from current records:

- priorities by work area;
- completed recently;
- currently in progress;
- urgent items;
- blocked work;
- next actions by group;
- UK/US handoffs;
- upcoming dates; and
- decisions needed.

The update is a view of source records, not a second database.

## 9. Minimal machine information

The MVP does not create a full machine registry.

Where a task concerns a physical unit, record:

- unit or machine ID;
- location;
- optional model/type; and
- related campaign or venue.

Use numeric identifiers where the business already uses them. Do not add
component history, telemetry, parts inventory, repair history, or maintenance
schedules in the MVP.

## 10. Deferred time and staffing capability

Time logging is valuable but comes after the communication workflow is proven.

The expected later design is:

- quick entry when completing work;
- weekly correction view;
- contributor sees their own entries;
- authorized leads can inspect raw data;
- everyone else sees work-area totals; and
- no employee ranking or utilization leaderboard.

Possible future categories include:

- planned project work;
- UK/US or cross-group communication;
- issue resolution;
- rework;
- waiting; and
- procedure/onboarding improvement.

These categories are not confirmed. They require a separate discovery pass
before implementation.

Future reporting should help answer:

- Which work area consistently needs more capacity?
- How much time is spent communicating across regions?
- How much planned work is displaced by urgent issues?
- Would hiring, training, automation, or a process change help?

It must not answer "which employee is least productive?"

## 11. MVP scope

Build only:

1. Controlled `work_area` on tasks.
2. Admin-managed default work area on each account.
3. Sidebar work-area navigation with Operations as the fourth lens.
4. Operations priority view.
5. Urgent flag on physical issue tasks.
6. Routine name and link to an existing procedure.
7. Visionary-managed org chart with routing roles, primary owners, and backups.
8. Proposed handoff routing to Cam, Serg, COO, or Technical Operations Lead.
9. UK/US and cross-group handoffs.
10. Campaign template with planogram and Design coordination.
11. Procedure directory linked from tasks.
12. Team-wide update generated from current records.
13. Optional machine/unit ID and location on relevant Operations work.

### Not in the MVP

- Time logging or staffing reports.
- Checklist execution or checklist history.
- Formal procedure version management.
- Incident records or repair histories.
- Full machine registry.
- Media hosting, approval, or publishing.
- Formal planogram approval.
- Inventory or component tracking.
- Payroll, accounting, or purchasing.
- AI diagnosis or automatic decisions.
- External customer or venue accounts.

## 12. MVP acceptance criteria

The MVP is successful when:

1. Operations appears as a peer work-area lens.
2. An account opens in the work area associated with its company role.
3. A user can switch areas from the sidebar without losing access to shared work.
4. A user can see the area's priorities, owners, blockers, handoffs, and
   procedures in one place.
5. A task can move between work areas through an accepted handoff without losing
   context.
6. UK and US users see due times and responsibilities clearly.
7. An urgent physical issue rises above normal work without creating a separate
   incident system.
8. The named routine opens the existing procedure.
9. The selected issue category proposes the org chart's current primary or
   backup owner and explains the route.
10. A user can correct that route before sending it.
11. Campaign, planogram, and Design work is visible within the existing
    initiative phases and task hierarchy.
12. A new Operations user can find the current procedure from the task they are
   completing.
13. A team update can be produced without maintaining a parallel spreadsheet.
14. Ordinary non-Operations tasks remain simple.

## 13. Success measures

Baseline during a pilot, then measure:

- handoffs accepted without clarification;
- time spent reconstructing or writing status updates;
- urgent tasks with a visible owner and next action;
- unresolved routine work routed to the correct org-chart destination;
- campaign work with complete planogram/Design briefs;
- procedure usage and accepted improvements; and
- reduction in routine CTO/COO coordination.

Do not use logged activity volume as a proxy for success.

## 14. Rollout

### Phase 1: Work areas and handoffs

- Controlled task work area.
- Account default work area.
- Four sidebar work-area lenses.
- Operations priority view.
- UK/US and cross-group handoffs.
- Team-wide update.

### Phase 2: Urgent work and procedures

- Urgent physical issue task.
- Routine name and procedure link.
- Visionary-managed org chart with primary and backup owners.
- Rule-based handoff proposal.
- Procedure directory and onboarding links.

### Phase 3: Campaign coordination

- Campaign template.
- Planogram brief.
- Design handoff.
- Venue and project handover procedures.

### Later discovery

- Time entry.
- Communication and issue-resolution categories.
- Work-area capacity and staffing signals.
- Time and cost estimation.

Do not start a new phase until the prior phase replaces a real manual step
without creating equivalent data-entry work elsewhere.

## 15. Open decisions

Before implementation:

1. Confirm the exact names of all four work areas.
2. Define the precise actions granted by the account's default-work-area
   permission.
3. Define who can change a task's work area.
4. Confirm the existing routine names and document links.
5. Add org-chart backup owners for Cam, Serg, the COO, and Technical Operations.
6. Define which issue categories and decisions route to each role.
7. Choose one real UK/US handoff from **Show Connect Marketplace 2026** for the
   pilot walkthrough.

Time categories, raw-data access, rates, and staffing reports remain deliberately
deferred.

## 16. Confirmed decision log

| Decision | Status |
|---|---|
| Operations is a fourth peer work-area lens | Confirmed |
| Each task has one work area | Confirmed |
| Each account has a default work area tied to company role | Confirmed |
| Default work area is an admin-managed account permission | Confirmed |
| Work-area lenses live in the sidebar | Confirmed |
| Main workflow is priorities, updates, handoffs, and procedures | Confirmed |
| Machine data is limited to ID/location and optional context | Confirmed |
| Physical issues are urgent shared work, not incident records | Confirmed |
| MVP stores the routine name and links to the existing procedure | Confirmed |
| Routing owners and backups are maintained in the org chart | Confirmed |
| Visionaries manage org-chart routing | Confirmed |
| Unresolved work uses org-chart-based handoff proposals | Confirmed |
| Onboarding initially means finding and opening procedures | Confirmed |
| Show Connect Marketplace 2026 is the pilot | Confirmed |
| Latest initiative phase UI is the integration precedent | Confirmed |
| Time entry is quick-at-completion plus weekly correction | Direction confirmed, deferred |
| Raw time is limited; broad reporting uses group totals | Direction confirmed, deferred |
| Detailed time categories and staffing reports | Open for later discovery |
