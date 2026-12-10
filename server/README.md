# ProTask API

The backend of ProTask. It holds everything that is shared between people: the
accounts, the projects, the tasks, the chat, the plans, the files and the
numbers of the reports.

The 27 pages of the prototype keep their HTML, their CSS and their JavaScript.
They read from this API instead of from the browser, so a change made on one
computer is seen by everybody.

---

## Running it

```bash
cd server
npm install
npm run migrate     # creates the tables
npm run seed        # fills the database with the demo workspace
npm start           # serves the API and the pages on http://localhost:3000
```

Open <http://localhost:3000> and sign in:

| E-mail | Password |
| --- | --- |
| `ala.eddine@gmail.com` | `protask-demo-2026` |

`npm run reset` drops everything and starts again from the seed.

### Tests

```bash
npm test
```

The suite covers the rules, the API, the browser bridge and the pages:

| File | What it checks |
| --- | --- |
| `test/rules.test.js` | The business rules: dates, weekends, workload, health, milestones, identifiers |
| `test/api.test.js` | Authentication, permissions, the task life cycle, sharing, metrics, chat, invitations |
| `test/production.test.js` | Files, settings, connections, sessions, pagination, idempotency, structured logs |
| `test/bridge.test.js` | The bridge between the pages and the API, in a small fake browser |
| `test/pages.test.js` | The 27 pages, opened in a headless DOM with the API running |
| `test/onboarding.test.js` | The way a new account starts: registration, profile, invitations |
| `test/journey.test.js` | The whole way a person takes, in a fake browser: register, set up, join |

Every test gets its own database in a temporary folder, so the tests never touch
the development data.

---

## The database

`db/schema.sql` holds the whole model: workspaces, teams, projects, members,
sprints, milestones, tasks, comments, collaborators, board columns, channels,
messages, reactions, follow-ups, planner items, requests, folders, files, file
versions, shares, connections, notifications, activity events, invitations,
sprint scope changes, report schedules, report links and user preferences.

Two ways to run it, one SQL:

* **PGlite** (the default) — PostgreSQL compiled to WebAssembly, running inside
  Node. No installation, no service, no password. The data lives in
  `server/.pgdata`, which is kept out of git.
* **A real PostgreSQL server** — set `DATABASE_URL` and the same code talks to
  it. The SQL does not change.

### Dates are real dates

The prototype stored "days from today", so a saved plan moved every day. Every
date column is now a real `date` or `timestamp`, and the API always answers
with `YYYY-MM-DD` for a date and an ISO string for a time. The conversion
between the two happens in exactly one place: `js/api.js`, at the boundary.

---

## The rules live in one file

`shared/rules.js` is used by the browser **and** by the server. The weekend
rule, the workload, the health score and the milestone progress are therefore
the same on the dashboard, in the planner and in the reports.

The rules the audit asked for:

* a task due on a Saturday is still due that day, but it does not generate work
  on the weekend, and the days around it move to the nearest working day;
* the health score is 100 minus 12 for each overdue task and minus 6 for each
  task at risk; 80 or more is *On track*, 60 or more *At risk*, below *Off
  track*;
* the workload counts the working days only, and the days a task is worked on
  follow from its due date, its priority and the lead time;
* an identifier never repeats, even inside the same millisecond.

---

## The API

Every answer has the same shape. An error is always:

```json
{ "error": "not_found", "message": "This file does not exist.", "requestId": "…" }
```

### Accounts

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Creates an account, signs it in and sends the verification |
| `POST` | `/api/auth/login` | Signs in, sets the session cookie |
| `POST` | `/api/auth/logout` | Ends the session |
| `GET` | `/api/auth/me` | The signed-in person |
| `PATCH` | `/api/auth/me` | Changes the profile |
| `POST` | `/api/auth/forgot` | Sends the reset link, always the same answer |
| `POST` | `/api/auth/reset` | Sets the new password |
| `POST` | `/api/auth/verify` | Confirms the e-mail address |
| `POST` | `/api/auth/change-password` | Changes the password |
| `POST` | `/api/auth/logout-all` | Closes every other session |
| `GET` | `/api/sessions` | The sessions of the account |
| `DELETE` | `/api/sessions/:id` | Closes one session |

### Invitations

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/invitations/preview?token=…` | Shows the project and the role, without joining |
| `POST` | `/api/invitations/accept` | Joins the project with the code of the invitation |
| `GET` | `/api/invitations/pending` | The invitations that are waiting for the person |

### The workspace

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/bootstrap` | Everything the pages need, in one call |
| `GET` | `/api/projects` | The projects of the person |
| `POST` | `/api/projects` | Creates a project |
| `GET` | `/api/projects/:id` | One project |
| `PATCH` | `/api/projects/:id` | Renames it, changes the colour |
| `DELETE` | `/api/projects/:id` | Closes it |
| `GET` | `/api/projects/:id/members` | The people of the project |
| `POST` | `/api/projects/:id/members` | Adds a person, with a role |
| `PATCH` | `/api/projects/:id/members/:userId` | Changes the role |
| `DELETE` | `/api/projects/:id/members/:userId` | Removes the person |

### Tasks

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/projects/:id/tasks` | The tasks, in pages (`limit`, `offset`) |
| `POST` | `/api/projects/:id/tasks` | Creates a task |
| `GET` | `/api/tasks/:id` | One task, with its comments and its people |
| `PATCH` | `/api/tasks/:id` | Changes it |
| `DELETE` | `/api/tasks/:id` | Removes it |
| `POST` | `/api/tasks/:id/comments` | Adds a comment |
| `POST` | `/api/tasks/:id/share` | Shares it with somebody |
| `GET` | `/api/tasks/:id/activity` | What happened to it |

### Chat and plans

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/projects/:id/channels` | The channels |
| `POST` | `/api/projects/:id/channels` | Creates a channel |
| `GET` | `/api/channels/:id/messages` | The messages |
| `POST` | `/api/channels/:id/messages` | Sends a message |
| `POST` | `/api/messages/:id/reactions` | Reacts |
| `POST` | `/api/messages/:id/make-task` | Turns a message into a task |
| `GET` | `/api/projects/:id/planner-items` | The plan |
| `POST` | `/api/projects/:id/planner-items` | Adds an event, a task or a focus block |
| `PATCH` | `/api/planner-items/:id` | Moves it |
| `DELETE` | `/api/planner-items/:id` | Removes it |
| `POST` | `/api/projects/:id/requests` | Shares a task with somebody |
| `GET` | `/api/requests?box=received` | The requests that wait for an answer |
| `POST` | `/api/requests/:id/accept` | Accepts one |
| `POST` | `/api/requests/:id/decline` | Declines one |

### Files, reports and settings

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/projects/:id/files` | The files, in pages |
| `POST` | `/api/projects/:id/files` | Adds a file |
| `PATCH` | `/api/files/:id` | Renames it, stars it, moves it |
| `DELETE` | `/api/files/:id` | Moves it to the trash (`?purge=1` removes it) |
| `GET` | `/api/projects/:id/folders` | The folders |
| `GET` | `/api/projects/:id/report-schedules` | The scheduled reports |
| `POST` | `/api/projects/:id/report-schedules` | Schedules a report |
| `GET` | `/api/settings` | The preferences and the connected accounts |
| `PATCH` | `/api/settings` | Changes them |
| `GET` | `/api/connections` | Google Drive and Dropbox |
| `POST` | `/api/connections` | Connects one |
| `DELETE` | `/api/connections/:provider` | Removes one |

### Numbers

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/projects/:id/metrics` | The numbers of a project |
| `GET` | `/api/projects/:id/members/:userId/metrics` | The numbers of one person |
| `GET` | `/api/projects/:id/sprint-report` | The numbers of a sprint |
| `GET` | `/api/projects/:id/milestones` | The milestones and their progress |

---

## Who may do what

| Role | Reads | Writes | Shares | Removes the project |
| --- | --- | --- | --- | --- |
| `owner` | yes | yes | yes | yes |
| `admin` | yes | yes | yes | no |
| `member` | yes | yes | yes | no |
| `viewer` | yes | no | no | no |

The check happens on the server for every request. A person who is not a member
of a project gets `403`, and never sees its tasks, its files or its chat.

---

## The bridge: how the pages talk to the API

`js/api.js` is the only new file the pages needed. It does three things.

1. **It fills the stores.** `boot()` asks `/api/bootstrap` for the whole
   workspace and writes it into the keys the pages already read
   (`protask.tasks.v2`, `protask.chat.v1`, `protask.planner.v1`, …). The pages
   are then read again and drawn, so the first picture is the database.

2. **It turns the dates.** The pages show "Today" and "In 4 days"; the server
   stores `2026-12-14`. The conversion is here and nowhere else.

3. **It sends the changes back.** The pages call `save()` after every change.
   The bridge watches `localStorage`, works out what changed and sends it.

If the API cannot be reached, the bridge stays out of the way and the
prototype keeps working from the browser. There is a test for that.

---

## Production

* **Structured logs.** Every line is one JSON object with the time, the level,
  the event, the request number, the method, the path, the status and how long
  it took. `LOG_LEVEL` chooses the level (`debug`, `info`, `warn`, `error`).
* **One request number.** Every answer carries `X-Request-Id`, and the number
  is in every log line of that request.
* **Idempotency.** A `POST` that carries an `Idempotency-Key` header is done
  once. Sending it again returns the first answer, so a double click never
  creates the same task twice.
* **Pagination.** The lists answer with `page: { limit, offset, total, hasMore }`.
* **The passwords.** They are hashed with scrypt and a salt per account. The
  hash never leaves the server — not even in `/api/bootstrap`.
* **The tokens.** The verification, reset and invitation tokens are stored
  hashed. The tokens of Drive and Dropbox stay on the server.

### The environment

| Variable | Default | What it is |
| --- | --- | --- |
| `PORT` | `3000` | The port |
| `HOST` | `0.0.0.0` | The address |
| `DATABASE_URL` | — | A real PostgreSQL server; without it PGlite is used |
| `PGLITE_PATH` | `server/.pgdata` | Where PGlite keeps the data |
| `SESSION_COOKIE` | `protask_session` | The name of the cookie |
| `SESSION_DAYS` | `30` | How long a session lasts |
| `SECURE_COOKIES` | `false` | Set to `true` behind HTTPS |
| `MAIL_TRANSPORT` | `console` | `console` or `smtp` |
| `MAIL_FROM` | `hello@protask.space` | The address the e-mails come from |
| `LOG_LEVEL` | `info` | The level of the logs |
| `SLOW_REQUEST_MS` | `1500` | When a request is written as slow |
| `NODE_ENV` | — | `production` hides the stack traces |

---

## The way a new account starts

The order is the same everywhere, in the pages and in the API:

```
register.html ──▶ onboarding.html ──▶ dashboard.html
                       │
                       ├─ 1. who you are      (the account)
                       ├─ 2. what you do      (the account)
                       ├─ 3. how you work     (the account)
                       └─ 4. your project     (the workspace)
```

* **The registration signs the person in.** `POST /api/auth/register` creates
  the account, creates the session, sets the cookie and returns the token, so
  the onboarding starts right away.
* **The onboarding saves as it goes.** Every step writes to `PATCH
  /api/auth/me`, and the last step creates the project with `POST
  /api/projects` — or joins one with `POST /api/invitations/accept`.
* **The account is marked as ready.** The last step sets
  `onboarding_done`, and from then on the pages open the dashboard.
* **The login reads that state.** `POST /api/auth/login` answers with the
  person, and the page sends them to the dashboard when `onboarding_done` is
  true, and to the onboarding when it is not.
* **The e-mail is confirmed later.** The address can be confirmed at any
  time; it does not stop the onboarding.

A person who is not signed in and opens a workspace page is sent to the login
page. A person whose profile is not finished is sent to the onboarding.

## The shape of the code

```
server/
  db/
    schema.sql        the whole model
    migrations/       the changes made after the first version
    seed.js           the demo workspace, with real dates
  src/
    index.js          the server: the API and the pages
    config.js         everything read from the environment
    db.js             query(), one(), many(), tx() — the same for both drivers
    migrate.js        applies the migrations once, and remembers them
    auth.js           the passwords, the sessions, the tokens
    permissions.js    the roles
    metrics.js        the numbers, using the shared rules
    realtime.js       the live updates, over Socket.IO
    log.js            the structured logs
    middleware.js     the request log and the idempotency
    routes/           one file per area
  test/               the tests
shared/
  rules.js            the business rules, used by the browser and the server
```
