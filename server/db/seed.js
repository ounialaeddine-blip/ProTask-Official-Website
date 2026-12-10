// Seed the database from the prototype's demo data.
//
// The browser seed (js/app-data.js) stores dates as "days from today".
// Here every one of them becomes a real calendar date, which is the
// whole point of moving to the database.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { initDb, query, one, many, closeDb } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { hashPassword } from '../src/auth.js';
import rules from '../../shared/rules.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP_DATA = path.resolve(here, '..', '..', 'js', 'app-data.js');

export const DEMO_PASSWORD = 'protask-demo-2026';

function loadAppData() {
  const source = fs.readFileSync(APP_DATA, 'utf8');
  const context = vm.createContext({ console });
  vm.runInContext(source + '\n;globalThis.__DATA = DATA;', context, { filename: 'app-data.js' });
  return context.__DATA;
}

const EMAILS = {
  ala: 'ala.eddine@gmail.com',
  walid: 'walid@protask.space',
  sarah: 'sarah@protask.space',
  omar: 'omar@protask.space',
  lina: 'lina@protask.space',
  yassine: 'yassine@protask.space',
  meriem: 'meriem@protask.space',
  nour: 'nour@protask.space'
};

async function run(options = {}) {
  // The tests keep the connection open so they can query the database
  // they just seeded.
  const keepOpen = options.close === false;
  await initDb();
  await migrate();

  const existing = await one('SELECT count(*)::int AS n FROM users');
  if (existing.n > 0) {
    console.log(`The database already holds ${existing.n} user(s). Use "npm run reset" to start again.`);
    if (!keepOpen) await closeDb();
    return;
  }

  const DATA = loadAppData();
  const today = rules.todayISO();
  const hash = await hashPassword(DEMO_PASSWORD);
  const now = Date.now();

  /* ---------------- workspace ---------------- */
  const workspace = await one('INSERT INTO workspaces (name) VALUES ($1) RETURNING *', [DATA.workspace.name]);

  /* ---------------- users ---------------- */
  const userId = {};
  for (const m of DATA.members) {
    const row = await one(
      `INSERT INTO users (email, password_hash, name, display_name, role_title, field,
                          avatar_color, status, verified_at, onboarding_done)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now(), true) RETURNING *`,
      [
        EMAILS[m.id] || `${m.id}@protask.space`,
        hash,
        m.name,
        m.name.split(' ')[0],
        m.role,
        m.role,
        m.color,
        m.status
      ]
    );
    userId[m.id] = row.id;
    await query(
      'INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, $3)',
      [workspace.id, row.id, m.id === 'ala' ? 'owner' : 'member']
    );
  }

  /* ---------------- teams ---------------- */
  const teamId = {};
  for (const t of DATA.teams) {
    const row = await one('INSERT INTO teams (workspace_id, name) VALUES ($1, $2) RETURNING *', [workspace.id, t.name]);
    teamId[t.name] = row.id;
    for (const member of t.members) {
      await query('INSERT INTO team_members (team_id, user_id) VALUES ($1, $2)', [row.id, userId[member]]);
    }
  }

  /* ---------------- projects ---------------- */
  const projectId = {};
  const columnSets = {
    p1: [['todo', 'To do', '#8a8f9c', 0], ['progress', 'In progress', '#6647f0', 1], ['review', 'Review', '#a8650a', 2], ['done', 'Done', '#078d3b', 3]],
    p2: [['todo', 'To do', '#8a8f9c', 0], ['progress', 'In progress', '#6647f0', 1], ['review', 'Review', '#a8650a', 2], ['done', 'Done', '#078d3b', 3]],
    p3: [['todo', 'To do', '#8a8f9c', 0], ['progress', 'In progress', '#6647f0', 1], ['review', 'Review', '#a8650a', 2], ['done', 'Done', '#078d3b', 3]],
    p4: [['todo', 'To do', '#8a8f9c', 0], ['progress', 'In progress', '#6647f0', 1], ['review', 'Review', '#a8650a', 2], ['done', 'Done', '#078d3b', 3]]
  };

  for (const p of DATA.projects) {
    const row = await one(
      `INSERT INTO projects (workspace_id, name, description, color, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [workspace.id, p.name, p.desc, p.color, userId.ala]
    );
    projectId[p.id] = row.id;
    await query('INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)', [row.id, userId.ala, 'owner']);
    for (const member of p.members) {
      if (member === 'ala') continue;
      await query(
        'INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [row.id, userId[member], 'member']
      );
    }
    for (const [key, name, colour, position] of (columnSets[p.id] || columnSets.p1)) {
      await query(
        'INSERT INTO board_columns (project_id, key, name, colour, position) VALUES ($1,$2,$3,$4,$5)',
        [row.id, key, name, colour, position]
      );
    }
  }

  /* ---------------- sprints and milestones ---------------- */
  const sprintRow = await one(
    `INSERT INTO sprints (project_id, number, name, starts_on, ends_on, committed)
     VALUES ($1, 3, 'Sprint 3', $2, $3, 24) RETURNING *`,
    [projectId.p1, rules.addDays(today, -10), rules.addDays(today, 3)]
  );

  const milestoneId = {};
  if (DATA.milestones) {
    for (const m of DATA.milestones) {
      const row = await one(
        `INSERT INTO milestones (project_id, name, owner_id, starts_on, due_on) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [projectId[m.p] || projectId.p1, m.name, userId[m.who] || userId.ala,
         m.start !== undefined ? rules.addDays(today, m.start) : null,
         m.due !== undefined ? rules.addDays(today, m.due) : null]
      );
      milestoneId[m.id] = row.id;
    }
  }

  /* ---------------- tasks ---------------- */
  const taskId = {};
  for (const t of DATA.tasks) {
    const dueDate = t.due === undefined ? null : rules.addDays(today, t.due);
    const updatedAt = t.upd ? new Date(now - t.upd * 86400000).toISOString() : new Date(now).toISOString();
    const createdAt = new Date(now - (t.upd || 0) * 86400000 - 5 * 86400000).toISOString();
    const done = t.status === 'done';
    const row = await one(
      `INSERT INTO tasks (project_id, title, status, priority, label, assignee_id, due_date,
                          created_at, updated_at, completed_at, sprint_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [
        projectId[t.p] || projectId.p1, t.title, t.status, t.priority, t.label,
        userId[t.who] || null, dueDate, createdAt, updatedAt,
        done ? updatedAt : null, sprintRow.id, userId.ala
      ]
    );
    taskId[t.id] = row.id;
  }

  // Link the tasks that belong to a milestone.
  if (DATA.milestones) {
    for (const m of DATA.milestones) {
      for (const tid of (m.tasks || [])) {
        if (taskId[tid]) {
          await query('UPDATE tasks SET milestone_id = $1 WHERE id = $2', [milestoneId[m.id], taskId[tid]]);
        }
      }
    }
  }

  /* ---------------- files ---------------- */
  const fileId = {};
  for (const f of DATA.files) {
    const created = new Date(now - (f.ago || 0) * 86400000).toISOString();
    const row = await one(
      `INSERT INTO files (project_id, name, kind, size_bytes, source, uploaded_by, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$7) RETURNING *`,
      [projectId[f.p] || projectId.p1, f.name, f.kind, Math.round(f.bytes || 0),
       f.src === 'drive' ? 'drive' : f.src === 'dropbox' ? 'dropbox' : 'protask',
       userId[f.by] || null, created]
    );
    fileId[f.id] = row.id;
    if (f.tid && taskId[f.tid]) {
      await query('UPDATE files SET task_id = $1 WHERE id = $2', [taskId[f.tid], row.id]);
    }
  }

  /* ---------------- channels and messages ---------------- */
  const channelId = {};
  for (const c of DATA.channels) {
    const row = await one(
      `INSERT INTO channels (project_id, name, description, is_private, pinned, created_by)
       VALUES ($1,$2,$3,true,$4,$5) RETURNING *`,
      [projectId[c.p] || projectId.p1, c.name, c.desc, c.pinned, userId.ala]
    );
    channelId[c.id] = row.id;
    for (const member of c.members) {
      await query('INSERT INTO channel_members (channel_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [row.id, userId[member]]);
    }
  }

  const messageId = {};
  if (DATA.chatSeed) {
    for (const [channelKey, messages] of Object.entries(DATA.chatSeed)) {
      const cid = channelId[channelKey];
      if (!cid) continue;
      for (const m of messages) {
        const created = new Date(now - (m.ago || 0) * 60000).toISOString();
        const row = await one(
          `INSERT INTO messages (channel_id, user_id, body, created_at, task_id)
           VALUES ($1,$2,$3,$4,$5) RETURNING *`,
          [cid, userId[m.who] || userId.ala, m.text, created, m.task ? taskId[m.task] : null]
        );
        messageId[m.id] = row.id;
        if (m.react) {
          for (const r of m.react) {
            await query(
              'INSERT INTO reactions (message_id, user_id, emoji) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
              [row.id, userId.ala, r.e]
            );
          }
        }
      }
    }
  }

  /* ---------------- follow-ups ---------------- */
  if (DATA.followups) {
    for (const f of DATA.followups) {
      const mid = messageId[f.mid];
      if (!mid) continue;
      await query(
        `INSERT INTO followups (message_id, user_id, state, created_at) VALUES ($1,$2,$3,$4)`,
        [mid, userId.ala, f.state || 'open', new Date(now - (f.ago || 60) * 60000).toISOString()]
      );
    }
  }

  /* ---------------- inbox and activity ---------------- */
  for (const i of DATA.inbox) {
    await query(
      `INSERT INTO notifications (user_id, type, text, created_at, read_at)
       VALUES ($1,$2,$3,$4,$5)`,
      [userId.ala, i.type, i.note || i.text, new Date(now - 60 * 60000).toISOString(),
       i.unread ? null : new Date(now).toISOString()]
    );
  }

  for (const a of DATA.activity) {
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object, created_at)
       VALUES ($1,$2,'task',$3,$4,$5)`,
      [projectId[a.p] || projectId.p1, userId[a.who] || userId.ala, a.verb, a.obj || a.object || '',
       new Date(now - 4 * 3600000).toISOString()]
    );
  }

  /* ---------------- planner items ---------------- */
  for (const e of DATA.events || []) {
    const [hour, minute] = String(e.time || '09:00').split(':');
    await query(
      `INSERT INTO planner_items (project_id, user_id, kind, title, on_date, starts_at, duration)
       VALUES ($1,$2,'event',$3,$4,$5,$6)`,
      [projectId.p1, userId.ala, e.title, today,
       `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`,
       String(e.meta || '').includes('15 min') ? 15 : 45]
    );
  }

  /* ---------------- summary ---------------- */
  const counts = {
    users: (await one('SELECT count(*)::int AS n FROM users')).n,
    projects: (await one('SELECT count(*)::int AS n FROM projects')).n,
    tasks: (await one('SELECT count(*)::int AS n FROM tasks')).n,
    files: (await one('SELECT count(*)::int AS n FROM files')).n,
    channels: (await one('SELECT count(*)::int AS n FROM channels')).n,
    messages: (await one('SELECT count(*)::int AS n FROM messages')).n,
    milestones: (await one('SELECT count(*)::int AS n FROM milestones')).n
  };

  console.log('\nSeeded:');
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(12)} ${v}`);
  console.log(`\nSign in with ${EMAILS.ala} and the password "${DEMO_PASSWORD}".\n`);
  if (!keepOpen) await closeDb();
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { run as seed, loadAppData };
