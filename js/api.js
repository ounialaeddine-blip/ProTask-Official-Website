/* =====================================================================
   ProTask API bridge
   =====================================================================
   The prototype was built for the browser only: it kept one task list
   in localStorage and every page read it. The database now holds the
   truth, so this file does two things:

     1. boot()      reads the whole workspace from the API and fills the
                    stores the pages already use, so the pages need no
                    change to start working;
     2. sync()      sends the changes back.

   Dates are converted here and nowhere else. The pages keep working in
   "days from today" because that is what they display; the server only
   ever receives real calendar dates (YYYY-MM-DD).

   If the API cannot be reached the bridge stays out of the way and the
   prototype keeps working from localStorage alone.
   ===================================================================== */
(function (global) {
  'use strict';

  var R = global.ProTaskRules;

  // The localStorage keys the pages use, and what they mean.
  var SYNCED = {
    'protask.tasks.v2': 'tasks',
    'protask.chat.v1': 'chat',
    'protask.planner.v1': 'planner',
    'protask.settings.v1': 'settings'
  };

  var state = {
    online: false,        // is the API reachable?
    booted: false,
    user: null,
    workspace: null,      // the last answer of /api/bootstrap
    error: null,
    // server uuid <-> the short ids the pages use
    toClient: {},         // project uuid -> p1, p2 ...
    toServer: {},         // p1 -> project uuid
    memberToClient: {},   // user uuid -> ala, walid ...
    memberToServer: {},   // ala -> user uuid
    channelToServer: {},  // general -> channel uuid
    taskToServer: {}      // local task id -> task uuid
  };

  // The only account that shows the prototype's sample content.
  var DEMO_EMAIL = 'ala.eddine@gmail.com';
  var K_OWNER = 'protask.owner';

  var lastPushed = {};   // key -> the value we last wrote, to spot changes
  var sent = {};         // local id -> server id, for things already sent
  var timer = null;
  var latest = {};       // key -> the last value THIS tab wrote
  var onServer = {};     // task id -> the task as the server has it
  var running = Promise.resolve();   // one sync at a time

  /* Which local messages the server already has (local id -> server id).
     It is saved, so a reload neither shows nor sends them again. */
  var K_DELIVERED = 'protask.chat.delivered.v1';

  /* ------------------------------------------------------------------
     Low level request
     ------------------------------------------------------------------ */
  function base() { return global.PROTASK_API_BASE || '/api'; }

  function request(method, path, body) {
    return fetch(base() + path, {
      method: method,
      credentials: 'same-origin',
      keepalive: method !== 'GET',   // lets a save finish if the page changes
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          var err = new Error(data.message || ('Request failed: ' + res.status));
          err.status = res.status;
          err.code = data.error;
          throw err;
        });
      }
      if (res.status === 204) return null;
      return res.json();
    }).then(function (data) {
      state.online = true;
      return data;
    }).catch(function (err) {
      // A network failure is not an application error: the app keeps
      // working from localStorage and syncs later.
      if (err.status === undefined) state.online = false;
      throw err;
    });
  }

  /* ------------------------------------------------------------------
     Conversion between the page model and the server model
     ------------------------------------------------------------------ */

  // A server task -> the shape the pages expect.
  function toClientTask(t) {
    return {
      id: t.id,
      p: state.toClient[t.project_id] || t.project_id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      label: t.label,
      who: state.memberToClient[t.assignee_id] || null,
      // The real date becomes an offset again, but only for display.
      due: t.due_date ? R.offsetOf(R.dateOnly(t.due_date)) : 0,
      upd: t.updated_at ? daysSince(t.updated_at) : 0,
      comments: Number(t.comments_count || 0),
      files: Number(t.files_count || 0)
    };
  }

  // A page task -> the fields the server expects.
  function toServerTask(t) {
    var payload = {
      title: t.title,
      status: t.status,
      priority: t.priority,
      label: t.label,
      due_date: typeof t.due === 'number' ? R.isoOf(t.due) : null   // 0 means today
    };
    if (t.who) payload.assignee_id = state.memberToServer[t.who];
    return payload;
  }

  function daysSince(ts) {
    return Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 86400000));
  }

  function minutesSince(ts) {
    return Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000));
  }

  /* ------------------------------------------------------------------
     Reading and writing the browser stores
     ------------------------------------------------------------------ */
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }

  function write(key, value) {
    var text = JSON.stringify(value);
    try { localStorage.setItem(key, text); } catch (e) {}
    // Remember it, so our own write is not mistaken for a change.
    lastPushed[key] = text;
    return value;
  }

  /* ------------------------------------------------------------------
     Boot: fill the stores from the API
     ------------------------------------------------------------------ */
  function boot(data) {
    var D = data || (typeof DATA !== 'undefined' ? DATA : null);

    return request('GET', '/bootstrap').then(function (w) {
      state.workspace = w;
      state.user = w.user;
      var demo = w.user.email === DEMO_EMAIL;
      forgetPreviousAccount(w.user.id, demo);

      // Short ids for the URLs, in the order the projects come back.
      w.projects.forEach(function (p, index) {
        var short = 'p' + (index + 1);
        state.toClient[p.id] = short;
        state.toServer[short] = p.id;
      });

      // Members are matched by name: the pages use short ids like
      // "ala" and "meriem", the database uses uuids.
      (w.members || []).forEach(function (m) {
        var short = null;
        if (demo && D && D.members) {
          var found = D.members.filter(function (x) { return x.name === m.name; })[0];
          if (found) short = found.id;
        }
        if (!short) short = freeId(slug(m.name));
        state.memberToClient[m.id] = short;
        state.memberToServer[short] = m.id;
      });

      // Tasks
      var tasks = (w.tasks || []).map(toClientTask);
      tasks.forEach(function (t) { state.taskToServer[t.id] = t.id; sent[t.id] = t.id; onServer[t.id] = copy(t); });
      write('protask.tasks.v2', tasks);

      // Projects
      var projects = (w.projects || []).map(function (p) {
        return {
          id: state.toClient[p.id],
          name: p.name,
          color: p.color,
          desc: p.description,
          members: projectMembers(w, p.id)
        };
      });
      write('protask.projects.v1', projects);

      // Notifications
      var notifications = (w.notifications || []).map(function (n) {
        return {
          id: n.id,
          type: n.type,
          text: n.text,
          note: n.text,
          when: R.ago(n.created_at),
          unread: !n.read_at
        };
      });
      write('protask.inbox.v1', notifications);

      // Planner: the server stores real dates, the pages show offsets.
      var planner = (w.planner_items || []).map(toClientPlanner);
      // These items are already on the server, so they are never sent
      // again as if they were new.
      planner.forEach(function (it) { sent[it.id] = it.id; });
      write('protask.planner.v1', {
        added: planner,
        done: {}, shared: {}, sched: {}, removed: [], sugg: {}, applied: [], moved: {}, out: []
      });

      // The pages read the datasets below, so they are filled here.
      if (D) {
        D.projects = projects;
        D.me = state.memberToClient[w.user.id] || D.me;
        D.inbox = notifications.map(function (n) {
          return { id: n.id, type: n.type, who: D.me, text: n.text, note: n.note, when: n.when, unread: n.unread };
        });
        // The static planner list is replaced by the server's items,
        // which the page reads from the planner store.
        D.planner = [];
        D.files = (w.files || []).map(toClientFile);
        if (!demo) emptyWorkspace(D, w);
      }

      // Chat
      hydrateChat(w, D);

      // The connected accounts and the settings of the account.
      loadSettings(D);

      state.booted = true;
      state.online = true;
      watchStorage();
      queue(function () { return syncChat(false); });   // messages written while the server was away
      return w;
    }).catch(function (err) {
      // No API: the prototype stays exactly as it was.
      state.online = false;
      state.error = err;
      if (state.onError) state.onError(err);
      return null;
    });
  }

  /* The browser stores are shared by every account that signs in on this
     computer. When the account changes they are cleared, so one person
     never sees what another left behind. The server keeps the real data. */
  function forgetPreviousAccount(userId, demo) {
    try {
      var owner = localStorage.getItem(K_OWNER);
      if (owner !== userId && (owner || !demo)) {
        Object.keys(localStorage).forEach(function (k) {
          if (k.indexOf('protask.') === 0) localStorage.removeItem(k);
        });
        sessionStorage.removeItem('protask.shell.v1');
        sessionStorage.removeItem('protask.name');
      }
      localStorage.setItem(K_OWNER, userId);
    } catch (e) {}
  }

  function projectMembers(w, projectId) {
    var p = (w.projects || []).filter(function (x) { return x.id === projectId; })[0];
    return ((p && p.member_ids) || []).map(function (id) { return state.memberToClient[id]; });
  }

  function freeId(id) {
    var out = id, n = 2;
    while (state.memberToServer[out]) out = id + '-' + n++;
    return out;
  }

  /* A real account starts empty: every sample list of app-data.js is
     replaced by what the server knows, or by nothing. */
  function emptyWorkspace(D, w) {
    var u = w.user;
    var people = w.members && w.members.length ? w.members : [u];
    if (!state.memberToClient[u.id]) {
      state.memberToClient[u.id] = slug(u.name);
      state.memberToServer[slug(u.name)] = u.id;
    }
    D.me = state.memberToClient[u.id];
    D.members = people.map(function (m) {
      return {
        id: state.memberToClient[m.id],
        name: m.name,
        role: m.role_title || 'Member',
        color: m.avatar_color || '#6647f0',
        status: m.id === u.id ? 'online' : (m.status || 'offline'),
        noPhoto: true
      };
    });

    var space = u.organization || (u.display_name || u.name).split(' ')[0] + "'s workspace";
    D.workspace = { name: space, initial: space.charAt(0).toUpperCase() };
    D.account = { email: u.email, verified: Boolean(u.verified) };

    D.tasks = [];
    D.real = true;
    var teams = {};
    (w.teams || []).forEach(function (t) {
      var one = teams[t.id] || (teams[t.id] = { id: t.id, name: t.name, members: [] });
      if (state.memberToClient[t.user_id]) one.members.push(state.memberToClient[t.user_id]);
    });
    D.teams = Object.keys(teams).map(function (k) { return teams[k]; });
    D.pendingInvites = w.pending_invites || 0;
    D.events = [];
    D.activity = [];
    D.dmUnread = {};
    D.chatActivity = [];
    D.threads = {};
    D.followups = [];
    D.chatNotifs = [];
    D.shared = [];
    D.actLog = [];
    D.milestones = [];
    D.sprintHist = {};
    D.sprintScope = {};
    D.fileFolders = [];
    D.storage = { usedGB: 0, totalGB: 5 };
    D.insights = { completed: [0, 0, 0, 0, 0, 0, 0], planned: [0, 0, 0, 0, 0, 0, 0], prev: 0 };
    var flat = { points: [0, 0], delta: '' };
    D.trends = { due: flat, progress: flat, completed: flat, delayed: flat };

    // The profile and the connected accounts must not start as the sample ones.
    var saved = read('protask.settings.v1') || {};
    saved.profile = {
      full: u.name,
      display: u.display_name || u.name.split(' ')[0],
      role: u.role_title || '',
      loc: u.location || '',
      bio: u.bio || '',
      photo: (saved.profile && saved.profile.photo) || ''
    };
    write('protask.settings.v1', saved);
    if (!read('protask.conn.v1')) {
      write('protask.conn.v1', {
        drive: { on: false, folders: [] }, dropbox: { on: false, folders: [] },
        tools: { excel: false, word: false, ppt: false, pdf: true }, sync: {}, cfg: {}
      });
    }
  }

  // Creating a project also creates the workspace on the first one.
  function createProject(fields) {
    return request('POST', '/projects', fields);
  }

  // A server planner item -> the shape the planner page expects.
  function toClientPlanner(i) {
    var owner = state.memberToClient[i.user_id];
    return {
      id: i.id,
      p: state.toClient[i.project_id] || 'p1',
      kind: i.kind,
      title: i.title,
      tid: i.task_id || null,
      // The owner matters: the workload is counted per person.
      who: owner ? [owner] : [],
      day: R.offsetOf(R.dateOnly(i.on_date)),
      start: (i.starts_at || '09:00').slice(0, 5),
      dur: Number(i.duration || 60),
      rep: i.repeat_rule || null
    };
  }

  // Channels and messages -> the chat page's stores.
  function hydrateChat(w, D) {
    var chat = read('protask.chat.v1') || {};
    if (!chat.added) chat.added = {};
    if (!chat.react) chat.react = {};
    if (!chat.taskOf) chat.taskOf = {};
    if (!chat.read) chat.read = {};
    if (!chat.threads) chat.threads = {};
    if (!chat.chans) chat.chans = [];
    if (!chat.fu) chat.fu = { st: {}, task: {}, extra: [] };
    if (!chat.nread) chat.nread = [];
    if (!chat.nout) chat.nout = [];

    var seed = {};
    var channels = (w.channels || []).map(function (c) {
      state.channelToServer[c.name] = c.id;
      var channel = {
        id: c.name,
        name: c.name,
        p: state.toClient[c.project_id] || 'p1',
        pinned: Boolean(c.pinned),
        unread: 0,
        desc: c.description || '',
        members: projectMembers(w, c.project_id)
      };
      return channel;
    });

    (w.messages || []).forEach(function (m) {
      var channel = (w.channels || []).filter(function (c) { return c.id === m.channel_id; })[0];
      if (!channel) return;
      var list = seed[channel.name] || (seed[channel.name] = []);
      var msg = {
        id: m.id,
        who: state.memberToClient[m.user_id] || 'ala',
        ago: minutesSince(m.created_at),
        text: m.body
      };
      sent[m.id] = m.id;
      if (m.task_id) msg.task = m.task_id;
      list.push(msg);
    });

    dropDelivered(chat, seed, w);

    // The messages the browser still has that the server does not know
    // about yet are kept, so nothing is lost when the network is down.
    if (D) {
      D.channels = channels;
      D.chatSeed = seed;
    }

    write('protask.chat.v1', chat);
  }

  /* Removes the browser copy of every message the server already has, and
     moves its reactions, replies and task link to the server id. */
  function dropDelivered(chat, seed, w) {
    var delivered = read(K_DELIVERED) || {};
    Object.keys(chat.added).forEach(function (cid) {
      var used = {};
      chat.added[cid] = (chat.added[cid] || []).filter(function (m) {
        var serverId = delivered[m.id];
        if (!serverId) {
          // Copies left by the old code: same author and text, same minutes.
          var twin = (seed[cid] || []).filter(function (s) {
            return !used[s.id] && s.who === m.who && s.text === String(m.text).trim() &&
              Math.abs(Date.now() - s.ago * 60000 - m.ts) < 120000;
          })[0];
          if (!twin) return true;   // not on the server yet: keep it
          serverId = delivered[m.id] = twin.id;
          used[twin.id] = true;
        }
        sent[m.id] = serverId;
        ['react', 'threads', 'taskOf'].forEach(function (k) {
          if (chat[k][m.id] !== undefined) { chat[k][serverId] = chat[k][m.id]; delete chat[k][m.id]; }
        });
        return false;
      });
    });
    // Keep the ids of already removed messages: an open tab may save them again.
    Object.keys(delivered).forEach(function (id) { sent[id] = delivered[id]; });
    write(K_DELIVERED, delivered);
  }

  // A server file -> the shape the Files page expects.
  function toClientFile(f) {
    return {
      id: f.id,
      name: f.name,
      kind: f.kind || 'docs',
      size: f.size_bytes ? Math.round(f.size_bytes / 1024) + ' KB' : '—',
      src: f.source === 'protask' ? 'ProTask' : f.source === 'drive' ? 'Google Drive' : 'Dropbox',
      source: f.source === 'drive' ? 'Google Drive' : f.source === 'dropbox' ? 'Dropbox' : 'ProTask',
      when: f.created_at ? R.ago(f.created_at) : '',
      p: state.toClient[f.project_id] || 'p1',
      ts: f.created_at ? new Date(f.created_at).getTime() : Date.now(),
      ago: 0,
      starred: Boolean(f.starred),
      trashed: Boolean(f.trashed_at),
      by: state.memberToClient[f.uploaded_by] || null
    };
  }

  // The settings and the connected accounts of the person.
  function loadSettings(D) {
    var saved = read('protask.settings.v1') || {};
    var preferences = saved.preferences || {};

    request('GET', '/settings').then(function (data) {
      preferences = data.preferences || preferences;

      // The profile of the person comes from the account: the server
      // is the truth, the browser copy is only a cache.
      if (state.user) {
        var profile = read('protask.settings.v1') || {};
        profile.profile = profile.profile || {};
        if (state.user.name) profile.profile.full = state.user.name;
        if (state.user.display_name) profile.profile.display = state.user.display_name;
        if (state.user.role_title) profile.profile.role = state.user.role_title;
        if (state.user.location) profile.profile.loc = state.user.location;
        if (state.user.bio) profile.profile.bio = state.user.bio;
        write('protask.settings.v1', profile);
      }

      // The connected accounts replace the demo ones of the prototype.
      var cn = read('protask.conn.v1');
      if (cn && data.connections) {
        var connected = {};
        data.connections.forEach(function (c) { connected[c.provider] = true; });
        if (cn.drive) cn.drive.on = Boolean(connected.drive);
        if (cn.dropbox) cn.dropbox.on = Boolean(connected.dropbox);
        write('protask.conn.v1', cn);
      }

      // The scheduled reports of the project.
      if (D && state.toServer.p1) {
        request('GET', '/projects/' + state.toServer.p1 + '/report-schedules').then(function (res) {
          if (!res || !res.schedules) return;
          var ex = read('protask.reports.v1') || {};
          ex.list = res.schedules.map(function (s) {
            return { rep: s.report, freq: s.frequency, rec: s.recipients || [], fmt: s.format, id: s.id };
          });
          write('protask.reports.v1', ex);
        }).catch(function () {});
      }
    }).catch(function () {});
  }

  function slug(name) {
    return String(name || 'user').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  /* ------------------------------------------------------------------
     Sync: send the changes back
     ------------------------------------------------------------------ */
  function scheduleSync() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { sync(true); }, 150);
  }

  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  /* What this tab wants to save. Another open tab may have written to
     localStorage since, and its list must not count as our deletions. */
  function mine(key, own) {
    if (!own) return read(key);        // sync() called directly
    if (latest[key] === undefined) return null;
    try { return JSON.parse(latest[key]); } catch (e) { return null; }
  }

  function skipped(err) { console.warn('ProTask: a change was not saved.', err.message); }

  // Compare the task list with what the server has and send the
  // difference: new tasks are created, changed fields are updated, and
  // missing ones are deleted. Each success is remembered on its own, so
  // one refused change does not block or repeat the others.
  function syncTasks(own) {
    var current = mine('protask.tasks.v2', own);
    if (!Array.isArray(current)) return Promise.resolve();

    var currentIds = {};
    var chain = Promise.resolve();
    function then(job) { chain = chain.then(job).catch(skipped); }

    current.forEach(function (t) {
      currentIds[t.id] = true;
      var old = onServer[t.id];
      if (!old) {
        then(function () {
          return request('POST', '/projects/' + state.toServer[t.p] + '/tasks', toServerTask(t))
            .then(function (res) {
              state.taskToServer[t.id] = res.task.id;
              sent[t.id] = res.task.id;
              onServer[t.id] = copy(t);
            });
        });
        return;
      }
      var before = toServerTask(old), after = toServerTask(t), changes = {};
      Object.keys(after).forEach(function (k) { if (after[k] !== before[k]) changes[k] = after[k]; });
      if (!Object.keys(changes).length) return;
      then(function () {
        return request('PATCH', '/tasks/' + (sent[t.id] || t.id), changes)
          .then(function () { onServer[t.id] = copy(t); });
      });
    });

    Object.keys(onServer).forEach(function (id) {
      if (currentIds[id]) return;
      then(function () {
        return request('DELETE', '/tasks/' + (sent[id] || id))
          .then(function () { delete onServer[id]; });
      });
    });

    return chain;
  }

  // New messages in the browser go to the server.
  function syncChat(own) {
    var chat = mine('protask.chat.v1', own);
    if (!chat || !chat.added) return Promise.resolve();

    var pending = [];
    Object.keys(chat.added).forEach(function (cid) {
      (chat.added[cid] || []).forEach(function (m) {
        if (sent[m.id]) return;
        pending.push({ cid: cid, msg: m });
      });
    });
    if (!pending.length) return Promise.resolve();

    var chain = Promise.resolve();
    pending.forEach(function (p) {
      chain = chain.then(function () {
        var serverId = state.channelToServer[p.cid];
        if (!serverId) return null;
        var payload = { body: p.msg.text };
        if (p.msg.parent) payload.parent_id = p.msg.parent;
        if (p.msg.task && sent[p.msg.task]) payload.task_id = sent[p.msg.task];
        return request('POST', '/channels/' + serverId + '/messages', payload).then(function (res) {
          sent[p.msg.id] = res.message.id;
          var delivered = read(K_DELIVERED) || {};
          delivered[p.msg.id] = res.message.id;
          write(K_DELIVERED, delivered);
        });
      }).catch(skipped);   // it stays in the browser for the next attempt
    });

    return chain;
  }

  // New items in the planner go to the server, with a real date.
  function syncPlanner() {
    var planner = read('protask.planner.v1');
    if (!planner || !planner.added) return Promise.resolve();

    var pending = planner.added.filter(function (it) { return !sent[it.id]; });
    if (!pending.length) return Promise.resolve();

    var chain = Promise.resolve();
    pending.forEach(function (it) {
      chain = chain.then(function () {
        var projectId = state.toServer[it.p] || state.toServer.p1;
        if (!projectId) return null;
        return request('POST', '/projects/' + projectId + '/planner-items', {
          kind: it.kind || 'event',
          title: it.title || 'Task',
          task_id: it.tid ? (sent[it.tid] || it.tid) : null,
          on_date: R.isoOf(it.day),
          starts_at: it.start || '09:00',
          duration: it.dur || 60,
          repeat_rule: it.rep || null
        }).then(function (res) {
          sent[it.id] = res.item.id;
        });
      });
    });

    return chain.catch(function () {});
  }

  // The profile and the preferences of the settings page.
  function syncSettings() {
    var saved = read('protask.settings.v1');
    if (!saved) return Promise.resolve();

    var chain = Promise.resolve();

    // The profile belongs to the account.
    if (saved.profile) {
      var profile = saved.profile;
      chain = chain.then(function () {
        return request('PATCH', '/auth/me', {
          name: profile.full || '',
          display_name: profile.display || '',
          role_title: profile.role || '',
          field: profile.role || '',
          location: profile.loc || '',
          bio: profile.bio || ''
        });
      }).catch(function () {});
    }

    // The preferences are their own row.
    if (saved.preferences) {
      chain = chain.then(function () {
        return request('PATCH', '/settings', saved.preferences);
      }).catch(function () {});
    }

    return chain;
  }

  // Runs jobs one after the other: two at once would create things twice.
  function queue(job) {
    running = running.then(function () {
      return state.booted && state.online ? job() : null;
    }).catch(skipped);
    return running;
  }

  function sync(own) {
    if (!state.booted || !state.online) return Promise.resolve();
    // Tasks first: a message or a planner item may point at a new task.
    var lists = queue(function () {
      return syncTasks(own).then(function () { return syncChat(own); }).then(syncPlanner);
    });
    return Promise.all([lists, syncSettings()]);
  }

  /* ------------------------------------------------------------------
     Watching localStorage
     ------------------------------------------------------------------
     The pages call save() after every change, and save() writes to
     localStorage. Rather than rewriting every page, the bridge listens
     to those writes and pushes them to the server.
     ------------------------------------------------------------------ */
  function watchStorage() {
    if (watchStorage.done) return;
    watchStorage.done = true;

    var original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      original.call(this, key, value);
      if (this !== global.localStorage || !SYNCED[key]) return;
      if (!state.booted || !state.online) return;
      if (lastPushed[key] === value) return;   // our own write
      lastPushed[key] = value;
      latest[key] = value;
      scheduleSync();
    };
  }

  /* ------------------------------------------------------------------
     Public API
     ------------------------------------------------------------------ */
  var api = {
    // state
    get online() { return state.online; },
    get booted() { return state.booted; },
    get user() { return state.user; },
    get error() { return state.error; },
    get errorStatus() { return state.error ? state.error.status : null; },
    get workspace() { return state.workspace; },
    get memberMap() { return state.memberToClient; },

    request: request,
    boot: boot,
    createProject: createProject,
    projectServerId: function (short) { return state.toServer[short]; },
    memberServerId: function (short) { return state.memberToServer[short]; },
    sync: function () { return sync(false); },

    // helpers
    projectServerId: function (clientId) { return state.toServer[clientId]; },
    projectClientId: function (serverId) { return state.toClient[serverId]; },
    memberServerId: function (clientId) { return state.memberToServer[clientId]; },
    toClientTask: toClientTask,
    toServerTask: toServerTask,

    // a small selection of endpoints, for the pages that want them
    tasks: {
      list: function (projectId) {
        return request('GET', '/projects/' + state.toServer[projectId] + '/tasks');
      },
      create: function (projectId, task) {
        return request('POST', '/projects/' + state.toServer[projectId] + '/tasks', toServerTask(task));
      },
      update: function (id, task) {
        return request('PATCH', '/tasks/' + id, toServerTask(task));
      },
      remove: function (id) {
        return request('DELETE', '/tasks/' + id);
      }
    },
    chat: {
      channels: function (projectId) {
        return request('GET', '/projects/' + state.toServer[projectId] + '/channels');
      },
      messages: function (channelName) {
        return request('GET', '/channels/' + state.channelToServer[channelName] + '/messages');
      },
      send: function (channelName, body) {
        return request('POST', '/channels/' + state.channelToServer[channelName] + '/messages', { body: body });
      }
    },
    planner: {
      list: function (projectId) {
        return request('GET', '/projects/' + state.toServer[projectId] + '/planner-items');
      },
      create: function (projectId, item) {
        return request('POST', '/projects/' + state.toServer[projectId] + '/planner-items', item);
      }
    },
    metrics: {
      project: function (projectId, days) {
        return request('GET', '/projects/' + state.toServer[projectId] + '/metrics?days=' + (days || 30));
      },
      member: function (projectId, userId, days) {
        return request('GET', '/projects/' + state.toServer[projectId] + '/members/' + userId + '/metrics?days=' + (days || 30));
      }
    },
    requests: {
      received: function () { return request('GET', '/requests?box=received'); },
      sent: function () { return request('GET', '/requests?box=sent'); },
      accept: function (id) { return request('POST', '/requests/' + id + '/accept'); },
      decline: function (id) { return request('POST', '/requests/' + id + '/decline'); }
    },
    notifications: {
      list: function () { return request('GET', '/notifications'); },
      read: function (id) { return request('PATCH', '/notifications/' + id + '/read'); },
      readAll: function () { return request('POST', '/notifications/read-all'); }
    }
  };

  global.ProTaskApi = api;
}(window));
