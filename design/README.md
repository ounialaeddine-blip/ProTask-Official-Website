# ProTask — UI/UX concept library

High-fidelity visual concepts for ProTask, built in the brand identity of the existing
account pages (`login.png`, `register.png`, …): navy wordmark, Plus Jakarta Sans headings,
Inter body, white surfaces, charcoal text, restrained purple `#6647f0`, thin grey borders,
black rounded primary buttons, soft pastel gradient accents.

These are **concept images for review and Figma rebuild**, not implemented pages.
No backend is assumed; every state shown is reachable with plain HTML/CSS/JS.

## 1. Onboarding — `onboarding/`

Runs after login/registration, before the workspace. Builds the user profile, then
routes the user into a project.

| File | Screen |
|---|---|
| `onboarding-01-personal.png` | Step 1 of 3 — full name, display name, location |
| `onboarding-02-work.png` | Step 2 of 3 — what you do, area of work/study, organization |
| `onboarding-03-collaboration.png` | Step 3 of 3 — role in a project, main goal |
| `onboarding-profile-refined.png` | Single-screen condensed profile variant |
| `onboarding-profile.png` | Earlier card-based profile variant (reference only) |
| `onboarding-project-refined.png` | Create a project / join with an invitation code |
| `onboarding-project.png` | Earlier project-entry variant (reference only) |

Design principle kept throughout: the self-selected role personalizes the experience;
actual project permissions are granted by the project owner. Fields are skippable and
editable later.

## 2. Workspace — `workspace/`

The main application shell. All navigation stays in place — views open as tabs and
details open as panels, without leaving the workspace.

| File | Screen |
|---|---|
| `workspace-dashboard.png` | Project overview — stats, board preview, deadlines, activity log, AI card |
| `workspace-board.png` | Kanban board — customizable columns, task cards, filters, grouping, templates |

Project view tabs used across the app: **Overview · Board · List · Calendar · Chat · Files · Reports**

## 3. Chat — `chat/`

Real-time messaging (CdC: must-have), direct messages and notifications.

| File | Screen |
|---|---|
| `chat-01-channel.png` | Channel view with mentions, shared task, Message/Post composer |
| `chat-02-sidebar.png` | Chat space overview — pinned, activity timeline, team panel |
| `chat-03-dm.png` | Direct message with shared files and project context |
| `chat-04-thread.png` | Thread replies panel, reactions, task inside a thread |
| `chat-05-task-panel.png` | Task detail opened in place from a message |
| `chat-06-followups.png` | Follow-ups queue — convert assigned messages into tasks |
| `chat-07-new-channel.png` | Create a channel — visibility, people, advanced options |
| `chat-08-composer-picker.png` | Composer menu — task, file, image, Drive/Dropbox |
| `chat-09-search.png` | Search across messages, tasks, files and comments |
| `chat-10-notifications.png` | Notification inbox — mentions, assignments, join requests |
| `chat-11-empty-state.png` | First-run empty state |
| `chat-12-mobile.png` | Mobile layout |

## 4. Planner — `planner/`

Plan the work in one place, share tasks with others, and manage the calendar.

| File | Screen |
|---|---|
| `planner-01-week.png` | Weekly team schedule — unscheduled tray, drag, focus blocks |
| `planner-02-share-task.png` | Share a task — people, permissions, suggested date |
| `planner-03-requests.png` | Task requests — accept or decline, with conflict warning |
| `planner-04-insights.png` | Productivity and workload, what slipped, AI suggestions |
| `planner-05-new-event.png` | New event — task / event / focus time |
| `planner-06-agenda.png` | Personal agenda and focus view |

Sharing rule: a shared task is a **request**. The recipient accepts or declines it, and
may propose a different date — acceptance adds it to their plan, refusal leaves it with
the owner.

## 5. Files & Reports — `files-reports/`

The two sections that turn a project into an informed space. Files is where the sources
live; Reports is where the information about the project is read.

### Files — the project's single source of truth

| File | Screen |
|---|---|
| `files-01-hub.png` | Files hub — source rail, file cards, source badges, linked-task chips, AI over files |
| `files-02-preview.png` | File preview in place — metadata, versions, linked task, comments |
| `files-03-connections.png` | Connections — link Google Drive and Dropbox, choose folders, sync rules |
| `files-04-upload.png` | Upload — drop zone, progress, tags, linked task, visibility |

### Reports — gaining information about the dedicated project

| File | Screen |
|---|---|
| `reports-01-hub.png` | Reports hub — health score, KPIs, completion chart, workload, reports library, activity log, AI summary |
| `reports-02-member.png` | Member performance — contribution per person, workload, time split |
| `reports-03-sprint.png` | Sprint report — burndown, velocity, scope change, carried over |
| `reports-04-milestones.png` | Milestones — timeline of phases with progress and delays |
| `reports-05-activity.png` | Activity log — full audit trail, filterable and exportable |
| `reports-06-export.png` | Export & scheduled digest — PDF/XLSX/CSV, weekly email digest, share link |

Two ideas worth protecting in implementation: files **linked to tasks** (so a brief is
never orphaned) and reports with an **AI narrative** next to the charts.

## 6. Profile & Settings — `settings/`

Personal settings live under a stable left settings navigation, so the user never loses
their place while moving between Profile, Security, Notifications, Preferences and Privacy.

| File | Screen |
|---|---|
| `settings-01-profile.png` | Profile — photo or initials avatar, name, email with a verified badge and resend link |
| `settings-02-security.png` | Account & security — password with 12-character minimum, active sessions, sign out everywhere, delete account |
| `settings-03-notifications.png` | Notifications — assignment, due soon, comments, status changes, e-mail digest |
| `settings-04-preferences.png` | Preferences — language FR/EN, theme light/dark/system, week start, working hours, density |
| `settings-05-privacy.png` | Privacy & data — export my data, AI data notice, legal pages, anonymisation on deletion |
| `settings-06-project.png` | Project settings — members and roles, e-mail invite, revocable 7-day link, board columns, archive/delete |

Deletion is deliberately a two-step action everywhere: the account screen asks for the
password, and the project screen warns that archiving is reversible while deleting is not.

## 7. Whiteboard — `whiteboard/`

A free canvas inside a project, for the thinking that does not fit a task. The board
opens in the workspace shell, so the project navigation never disappears; the canvas
holds real objects — task cards, files, sticky notes — that link back to the database.

| File | Screen |
|---|---|
| `whiteboard-01-priority-mapping.png` | Priority Mapping — a 2×2 matrix (impact × effort) with a task card, a linked file, sticky notes and a floating tool palette |
| `whiteboard-02-sprint-retrospective.png` | Sprint retrospective — three framed columns (went well / to improve / action items) fed by an AI theme summary |
| `whiteboard-03-user-journey-map.png` | User journey map — five connected stage cards, friction notes and an activation metric |

Design principle kept throughout: the canvas is not a drawing toy. Every object is a
record — a task card is a task, a file card is a file, a sticky note is a comment on the
project — so the board and the database never drift apart.

## 8. Join Call — `call/`

The whole call lifecycle, from the invitation that lands in a channel to the summary
that lands back in the project. A call is not a separate app: it starts in
`#design-review`, it inherits the project, and it ends by producing ProTask tasks.

| File | Screen |
|---|---|
| `call-01-pre-call-setup.png` | Pre-call — camera preview, device pickers, background blur, participant list |
| `call-02-schedule-call.png` | Schedule a call — date, duration, invite list, waiting room, linked task |
| `call-03-incoming-invitation.png` | Incoming invitation — the ring, over a dimmed channel, with accept / decline / join in browser |
| `call-04-joining.png` | Joining — connecting ring with the camera, mic and network checks passing |
| `call-05-waiting-room.png` | Waiting room — who is in the call, who is queued, host notified |
| `call-06-join-failed.png` | Join failed — camera in use, call ended, network lost, with the fixes |
| `call-07-live-call.png` | Live call — gallery, active speaker, raised hand, mute, REC, control bar |
| `call-08-screen-share.png` | Screen sharing — presenting a ProTask file, reactions over the share |
| `call-09-participants-panel.png` | Participants — roles, mute states, invite by link, end for everyone |
| `call-10-call-chat.png` | Call chat — in-call messages, shared files, send to channel, AI summary promise |

Design principle kept throughout: every state names the next action. The ring says
what accepting does, the waiting room says who will let you in, the failure screen says
what to try, and the leave dialog separates leaving from ending the call for everyone.

## CdC coverage

| Requirement | Covered in |
|---|---|
| Customizable Kanban boards | `workspace/workspace-board.png` |
| Task assignment & tracking | board, `planner-03-requests.png`, `chat-05-task-panel.png` |
| Real-time project & direct messaging | `chat/chat-01-channel.png`, `chat/chat-03-dm.png` |
| Real-time notifications | `chat/chat-10-notifications.png` |
| Google Drive / Dropbox integration | `chat/chat-08-composer-picker.png`, `files/files-01-hub.png` |
| Activity log | `workspace/workspace-dashboard.png`, `reports/reports-01-hub.png` |
| Performance reports | `planner/planner-04-insights.png`, `reports/reports-01-hub.png` |
| Project health score | `reports/reports-01-hub.png` |
| AI assistant | dashboard, planner, files, reports |
| French / English | Every screen keeps the language switch in the account pages |
| Priority mapping / whiteboard | `whiteboard/whiteboard-01-priority-mapping.png` |
| Voice / video calls | `call/call-03-incoming-invitation.png` … `call/call-10-call-chat.png` |

## Rebuild notes for implementation

- Split layout of the account pages carries into onboarding: fixed left form column,
  full-height right gradient panel, same footer and language switch.
- Inside the app, the navy sidebar is constant; views swap as tabs; details open as
  in-place panels (never a new page).
- Every state in these concepts is a static prototype — the real product needs a
  backend for accounts, projects, tasks, messages and file integrations.
- The whiteboard keeps the workspace shell and adds one canvas view. Objects are
  positioned by the server, so the board looks the same for everyone in the project.
- The call takes over the screen once it starts, but it never leaves the project: the
  channel, the files and the participants all stay one click away, and the summary
  returns to the channel it came from.
