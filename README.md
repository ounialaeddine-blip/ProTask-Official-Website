# ProTask

The workspace of the team: the pages of the prototype, the library of concepts,
and the API that holds the truth.

```
index.html, login.html, register.html, forgot-password.html, onboarding.html
invite.html
    the account screens
dashboard.html, board.html, project.html, chat.html, channel.html, planner.html
files.html, upload.html, connections.html, reports*.html, settings.html
    the 27 pages of the application
design/
    43 selected concepts, for the Figma rebuild
server/
    the API: accounts, projects, tasks, chat, plans, files, reports
shared/rules.js
    the business rules, used by the browser and by the server
js/app.js, js/app-data.js, js/app-icons.js
    the prototype: plain HTML, CSS and JavaScript, no build step
js/api.js
    the bridge between the pages and the API
```

## Running it

```bash
cd server
npm install
npm run migrate
npm run seed
npm start
```

Then open <http://localhost:3000> and sign in with
`ala.eddine@gmail.com` / `protask-demo-2026`.

The full guide is in [`server/README.md`](server/README.md).

## What changed when the backend arrived

The pages were not rewritten. They keep their HTML, their CSS and their
JavaScript, and they keep the visual identity of the designs in `design/`.

What moved to the server:

* **The dates.** The prototype stored "days from today", so every saved plan
  moved the next day. The database holds real calendar dates, and the pages
  turn them back into "Today" and "In 4 days" at the last moment.
* **The shared state.** The task list, the chat, the plans, the files and the
  preferences are on the server, so two people see the same thing.
* **The numbers.** The health score, the workload, the sprint, the milestones
  and the reports are computed by the server, with the same rules file the
  browser uses.
* **The permissions.** Owner, admin, member and viewer are checked on the
  server for every request. A person outside a project never sees it.
* **The accounts.** Real registration, real sessions, password reset, session
  revocation, and one error shape for the whole API.

## How a new account starts

```
register.html ──▶ onboarding.html ──▶ dashboard.html
```

* The registration creates the account **and the session**, so the person is
  signed in straight away and the onboarding starts without a second login.
* The onboarding has four steps: who you are, what you do, how you work with
  your team, and your first project — created, or joined with an invitation
  code. Each step is saved as it is filled in.
* The last step marks the account as ready, and the dashboard opens.
* The login reads that state: a ready account goes to the dashboard, an
  account that is not finished goes back to the onboarding.
* The e-mail address can be confirmed later; it never blocks the setup.

An invitation sent by a project owner arrives as a link to `invite.html`,
where the person sees the project and their role before joining it.

What stayed in the browser: the layout, the colours, the drawings, the way the
pages feel, and the demo data that lets the prototype run with no server at
all.

## The rules of the house

* Plain HTML, CSS and JavaScript. No React, no build step: the team opens the
  files in VS Code and changes them.
* The business rules live in `shared/rules.js` and nowhere else.
* A date that is stored is a real date. An offset is only ever a thing the
  screen shows.
* A new endpoint needs a test, and the answer needs the same shape as every
  other answer.
