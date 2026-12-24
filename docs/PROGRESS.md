# Progress Report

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
