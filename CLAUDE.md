ProTask

Collaborative project-management web app for teams of 4 to 15 (ENISo, Projet 6). Domain: www.protask.space. The cahier des charges (CdC v2) in docs/ is the source of truth for scope.

The owner

Aladdin is a beginner and wants to learn while building.

Reply in the language he writes in (English or French). Be professional, direct and realistic.
Explain in simple words what you changed, why, and how to test it.
Give exact commands. Say what is simulated, unfinished or untested.
Current state
Front end: static HTML, CSS, vanilla JS. Data lives in localStorage.
js/app.js is the shell and core pages; pages reach it through window.PT.
Backend: built in server/ (Express + PostgreSQL, PGlite in development). It mounts 12 routers in server/src/index.js: auth, projects, tasks, inbox, notifications, metrics, chat, planner, bootstrap, files, settings, reports, invitations.
Never delete or unmount a router to make an error go away. Find the cause. Run `npm test` in server/ before and after every change (88 of 89 tests pass; the one known failure expects an offline dashboard).
Pages only work from the same origin as the API: http://localhost:3000, started with `npm start` in server/. Never open them with Live Server.
Never commit server/.pgdata, server/.pgdata.old or any database folder.
Stack (CdC sections 8 and 9)
Front end: HTML, CSS, vanilla JS. No framework or build step in version 1.
Server: Node.js + Express, REST/JSON, one service serving front end and API.
Database: PostgreSQL. Schema changes go through migration files.
Auth: server-side sessions in PostgreSQL, HttpOnly Secure SameSite cookie, bcrypt cost 12.
Email: Nodemailer. Notifications: polling every 30 s first, Socket.IO later.
Ask before adding any dependency or changing the stack.
Build order
Project setup, database schema, migrations, seed data
Accounts: register, email verification, login, logout, password reset
Projects, roles, invitations
Columns and tasks, moving the existing UI from localStorage to the API
Comments, activity log, notifications, search and filters
Dashboard indicators (CdC 7.1, plain rules, not AI), archive, profile
AI: notes to tasks (human review) and weekly summary, only these two
Tests, security check, deployment

Finish and test one step before starting the next.

Scope
Roles: admin and member only.
Not in the CdC: whiteboards, task maps, calls. Keep existing ones working; do not extend them unless asked.
Excluded: time tracking, billing, Gantt charts, automations, model training.
Design
Follow the existing CSS variables and components. Do not redesign unless asked.
Current look: navy #0B2545, purple #6647f0; Plus Jakarta Sans (titles), Inter (text).
Status: To do #9a9aa6, In progress #6647f0, Review #e0a000, Done #078d3b.
Layout: navy rail, white side panel, top bar, rounded page card.
Quality rules
Check permissions on the server for every request.
Parameterised SQL only. Validate input on the server. Escape displayed text. Protect against CSRF.
Secrets in .env, never in Git. Keep .env.example updated.
Interface in French (default) and English from translation files. Use logical CSS properties for later Arabic.
WCAG 2.1 AA: keyboard use, visible focus, labels, never colour alone, reduced motion.
Works from 360 px to 1920 px.
Way of working
For anything bigger than a small fix, show a short plan and wait for approval.
One feature per branch. Never commit, push, deploy or delete data unless asked.
Before saying "done": run the app and the tests, check the browser console and mobile width, and report what you could not check.
After each step, update docs/PROGRESS.md: done, next, open problems.
