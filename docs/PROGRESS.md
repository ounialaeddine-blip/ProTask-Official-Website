# Progress Report

## Landing page: tidy-up (2027-01-02)
Done: one title style with the colour wave (css/landing-titles.css); AI section and its links removed (copy in design/ai-section.html); testimonials merged into one section before pricing (3-column wall removed, still in Git history).
Open: placeholder quotes, numbers and "Trusted by 50+" need real data or removal; FAQ says file links work today but pricing says "Soon".

## Done
- Backend: 12 routers mounted again (auth, projects, tasks, inbox, notifications, metrics, chat, planner, bootstrap, files, settings, reports, invitations). They had been unmounted by mistake.
- Dashboard crash fixed. Causes: a syntax error in `js/api.js`, a call to `reloadStores()` that does not exist, and a `start()` in `js/app.js` that no longer drew the page.
- The app now loads the workspace from the API before it draws. 401 goes to the sign-in page; a missing server shows a message that says so; a crash shows the real error.
- `whiteboard.html` and `taskmap.html` now load `shared/rules.js` and `js/api.js`.
- Login sends an account that has not finished onboarding to `onboarding.html`.
- Removed the committed database copy `server/.pgdata.old` and two stray files; they are now ignored by Git.

## How to run
1. `cd server`, then `npm install`, `npm run migrate`, `npm run seed`, `npm start`
2. Open http://localhost:3000/login.html (never Live Server)
3. Sign in with ala.eddine@gmail.com / protask-demo-2026

## Next
- Decide the offline behaviour (test 56 expects the dashboard to work without a server).
- Check mobile width (360 px) and WCAG.

## Open problems
- `npm test`: 88 pass, 1 fails (offline dashboard, see above).

## Calls: Schedule a call page (outside CdC v2, added at Aladdin's request)
Done: schedule-call.html, css/calls.css, js/calls.js, hooks in js/app.js, "Schedule call" button on channel pages.
Simulated: calls are saved in the browser only; no video, invitations or e-mail; the link opens nothing.
Pre-call page (join-call.html, js/precall.js, css/precall.css): real camera/mic preview, local only; joining is not built.
Joining screen (js/joining.js, css/joining.css): real device and server checks; no call yet.
Next: incoming call (proposed), waiting room, join failed, live call, leave, summary.
Fixed (2026-12-25, js/api.js): tasks made in the UI now reach the server; chat messages are no longer shown or sent twice. Tests added in server/test/bridge.test.js (90 of 91 pass).
Still open:
- A change made less than a second before closing the page can be lost; offline task changes are not queued across reloads.
- Two tabs open on a task map can create the same new task twice.

## Calls: connecting the flow, step 1 of 4 (2026-12-26)
Done: js/call-flow.js holds the current call (ID, channel, title, mic, camera, waiting room). Pre-call saves it, the other screens read it. Mic/camera choices reach the live call.
Next: 2) waiting room dead ends and one failure screen; 3) one entry path (incoming); 4) real summary and notes per call.
Open problems: you still cannot get out of the waiting room; summary date/duration and notes are still demo; repo CLAUDE.md still says calls are outside the CdC.

## Calls: connecting the flow, step 2 of 4 (2026-12-26)
Done: the demo host admits you after 6 s; Leave in the waiting room returns to the channel; a connection failure during Joining shows the failure screen in place.
Next: 3) one entry path (incoming call goes through Joining, host skips the waiting room); 4) real summary and notes per call.
Open problems: the admit is simulated (no server signalling); summary date/duration and notes are still demo.

## Calls: connecting the flow, step 3 of 4 (2026-12-26)
Done: accepting an incoming call (and retrying a failed one) goes through Joining; the host of a scheduled call skips the waiting room. No server change.
Next: 4) real summary (date, duration), notes per call, tasks in the channel's project.
Open problems: the incoming call is a sample and rings only on incoming-call.html; no invitees yet, so the waiting room is only reachable by its address.

## Calls: connecting the flow, step 4 of 4 (2026-12-26)
Done: summary shows the real date, times and duration; notes are separated per call; action items create a task in the channel's project.
Still simulated: participants, call chat, incoming call, host admit, audio and video between people. Calls, notes and schedules live in the browser only.
Next: server routes and a migration for calls; then notifications; then a video service. Update CLAUDE.md and docs/ with the new CdC (calls are still listed as out of scope there).

## Calls: chat call card (2026-12-28, simulated)
Done: one card per call in the channel (scheduled, live, ended) with spot booking and an activity list. js/call-activity.js, css/call-activity.css.
Simulated: browser only; colleagues joining and their replies are samples; updates reach other tabs of the same browser only. In the demo, your leaving ends the call.
Next: database migration and API for calls, then polling for live updates.
Open problems: bridge tests 26 and 27 (due dates) fail around midnight, also without this change.

## Calls and navigation fixes (2026-12-28)
Done: leaving a live call or the waiting room for another page asks first; the menu stays on screen while pages load (js/smooth.js).
Next: split large files (js/app.js, css/app.css) into smaller ones, reuse components, keep data handling in js/api.js.
Open problems: the call still ends when you leave its page; keeping it running needs one-page navigation or a separate call window.

## Empty workspace, step 1 (2026-12-28)
Done: only the demo account (ala.eddine@gmail.com) shows sample content. Other accounts show their own name and members and start empty. "New project" works and the first project gets a #general channel. Browser stores are cleared when another account signs in. Pages that need a project show "Start with a project".
Next: step 2 empty-state blocks with illustrations; step 3 "Get started" checklist; step 4 real teams.
Open problems: teams and invitations are not connected to the server yet; call pages are still simulated; "Add channel" saves in the browser only; a second project has no channel of its own; recent files on Home show "undefined" for source and date (seen on the demo account).
Tests: 90 of 91 pass (known offline test fails).

## Empty workspace, step 2 (2026-12-28)
Done: shared empty state (js/empty-state.js, css/empty-state.css) on Home, boards/My tasks, chat, files, reports and pages with no project. Pictures are read from images/empty/ (ignored by Git, test use only). Fixed "undefined" on Recent files and "null" under a project without description.
Next: step 3 "Get started" checklist; step 4 real teams, invitations and channels.
Open: design our own illustrations; planner keeps its timeline view for empty accounts.

## Empty workspace, steps 3 and 4 (2026-12-31)
Done: "Get started" checklist on Home; teams (new server/src/routes/teams.js); invitations send a real single-use link; "Add channel" saves on the server. No database migration was needed. The first project no longer creates an empty "Founders" team.
Tested: two accounts (create project, task, invite, accept, message, channel, team) at 1400 px and 360 px.
Open: teams cannot be edited or deleted from the screen; direct messages are saved in the browser only; every member list shows all workspace people, not only the project's; channel names are checked for duplicates in the form only; invitation by an account that is not yet registered is untested; email is printed in the server terminal; calls are simulated.
Tests: 90 of 91 pass (known offline test fails).

## Invitation then registration (2026-12-31)
Done: the link is kept through registration (the code is filled in on the last onboarding step) and through login. Tested for a new and an existing account, 1400 px and 360 px.
Open: it is kept per browser tab only.

## Project member lists (2027-01-01)
Done: project member lists, channel members, assignee lists (New task, board filter, share a task) show only that project's members. The server refuses (400) to assign a task to a non-member. Fixed a board crash on a task with no assignee.
Tested: 91 of 92 pass with TZ=UTC (known offline test fails); two projects in Chromium at 1400 px and 360 px.
Open: private channels are visible to every member of the project; DMs, Planner and Reports-wide lists still cover everyone you share a project with; old assignments to non-members are left as they are; two due-date tests can fail just after local midnight.
Next: deploy (hosted PostgreSQL), Google login, domain and email.

## App Center, step 1 (2027-01-01)
Done: "Apps" entry in the left bar (and in the side menu on phones) opens an App Center window with categories and app cards. Add / Manage open the existing connection steps. New files: js/app-center.js, css/app-center.css.
Next: step 2 search and All / Connected / Not connected tabs; step 3 ProTask apps section and polish.
Open: Google Calendar, Slack, Teams, GitHub and Figma are "Coming soon"; connections are saved in the browser only; Google Drive shows as added on brand-new accounts (old default in js/app.js); text is English only.


## Settings: Preferences and Privacy & data (2027-01-02)
Done: both pages are styled like the other Settings screens (their pr- and pv- classes had no CSS). Light / Dark / Auto previews; Dark and Auto show "Coming soon". Checked at 1440 px and 360 px.
Open: dark mode; Project settings and Members also use pr- classes and still need a design check.

## Sidebar refresh (2027-01-01)
Done: shorter left bar in flat navy; "More" opens App Center, Teams, Boards and Reports.
Tested: Chromium at 900 and 680 px height, and 360 px wide.
Open: not checked in Firefox or Safari.


## Landing page: footer globe (2027-01-02)
Done: slow rotating globe as a faint background of the footer, full width (js/globe.js, cobe 2.2.1 copied into js/vendor/, MIT). Pauses off screen, stays still with reduced motion.
Open: not tested on a real phone.
