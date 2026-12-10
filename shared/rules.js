/* =====================================================================
   ProTask business rules — one source of truth
   =====================================================================
   Used by the browser (js/app.js and the pages) and by the API server
   (server/src/metrics.js). Both sides import this same file, so the
   dashboard, the planner and the reports can never disagree.

   Everything here is pure: no DOM, no storage, no network.

   The prototype used "days from today" offsets stored in the browser,
   which made saved schedules drift every day. These helpers work with
   real calendar dates (YYYY-MM-DD). The client converts at the API
   boundary; the database only ever stores real dates.
   ===================================================================== */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;   // Node
  else root.ProTaskRules = api;                                           // browser
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------
     Dates
     ------------------------------------------------------------------ */

  // Local calendar date as YYYY-MM-DD. Never use toISOString() here:
  // it converts to UTC and can shift the day.
  function todayISO(now) {
    var d = now ? new Date(now) : new Date();
    return pad(d.getFullYear()) + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function parseISO(iso) {
    if (!iso) return null;
    var p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }

  function toISO(d) {
    return pad(d.getFullYear()) + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // Whole days from a to b. Both are YYYY-MM-DD.
  function diffDays(a, b) {
    var da = parseISO(a), db = parseISO(b);
    if (!da || !db) return 0;
    return Math.round((db - da) / 86400000);
  }

  function addDays(iso, n) {
    var d = parseISO(iso);
    if (!d) return iso;
    d.setDate(d.getDate() + n);
    return toISO(d);
  }

  // The offset the prototype used to store: 0 = today, 1 = tomorrow.
  function offsetOf(iso, today) {
    return diffDays(today || todayISO(), iso);
  }

  // And back again.
  function isoOf(offset, today) {
    return addDays(today || todayISO(), offset || 0);
  }

  // 0 = Sunday ... 6 = Saturday
  function weekday(iso) {
    var d = parseISO(iso);
    return d ? d.getDay() : 0;
  }

  /* ------------------------------------------------------------------
     The weekend rule — one definition, used everywhere
     ------------------------------------------------------------------
     Saturday and Sunday are not working days. A task that is due on a
     weekend is still due that day, but it does not generate work on
     Saturday or Sunday, and the days around it shift to the nearest
     working day. This is the rule the audit asked for: previously a
     task due on a weekend was active on no day at all, so its hours
     silently disappeared.
     ------------------------------------------------------------------ */

  function isWeekend(iso) {
    var w = weekday(iso);
    return w === 0 || w === 6;
  }

  function isWorkingDay(iso) {
    return !isWeekend(iso);
  }

  // The nearest working day on or before the given date.
  function previousWorkingDay(iso) {
    var d = iso;
    while (isWeekend(d)) d = addDays(d, -1);
    return d;
  }

  // The nearest working day on or after the given date.
  function nextWorkingDay(iso) {
    var d = iso;
    while (isWeekend(d)) d = addDays(d, 1);
    return d;
  }

  // The working days of the week that starts on the given date.
  function workingDaysBetween(from, to) {
    var out = [], d = from, guard = 0;
    while (diffDays(d, to) >= 0 && guard++ < 400) {
      if (isWorkingDay(d)) out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }

  /* ------------------------------------------------------------------
     Workload — one rule, used by the planner and by the reports
     ------------------------------------------------------------------
     The prototype had two different formulas: the planner counted 3h,
     2h or 1h per working day for a High, Medium or Low task, while the
     reports counted a whole task as 20h, 12h or 6h. They disagreed.

     The rule kept here is the planner's one, because it is the one the
     team already sees on screen: a task costs a fixed number of hours
     on each working day of its active window. Weekly workload is then
     the sum of those hours across the week.
     ------------------------------------------------------------------ */

  var HOURS_PER_DAY = { High: 3, Medium: 2, Low: 1 };

  // How many working days before the due date a task starts costing time.
  var LEAD_DAYS = { High: 4, Medium: 3, Low: 2 };

  function hoursPerDay(task) {
    return HOURS_PER_DAY[task && task.priority] || HOURS_PER_DAY.Medium;
  }

  function leadDays(task) {
    return LEAD_DAYS[task && task.priority] || LEAD_DAYS.Medium;
  }

  // The working days on which a task costs time.
  // An overdue task only costs time today. A task due in the future
  // costs time on the working days between (due - lead) and due.
  function activeDays(task, today) {
    var t = today || todayISO();
    if (!task || !task.due_date) return [];
    if (task.status === 'done' || task.archived_at) return [];

    var due = task.due_date;
    if (diffDays(t, due) < 0) {
      // overdue: today only, and only if today is a working day
      return isWorkingDay(t) ? [t] : [];
    }
    if (diffDays(t, due) === 0) return isWorkingDay(due) ? [due] : [previousWorkingDay(due)];

    // The window is clipped at today, so a task never costs hours for
    // days that have already passed before it started.
    var from = addDays(due, -leadDays(task));
    if (diffDays(from, t) < 0) from = t;
    var days = workingDaysBetween(from, due);
    if (!days.length) days = [previousWorkingDay(due)];
    return days;
  }

  // Is a task costing hours on one particular day?
  // This is the day-level version of activeDays, and it is the one the
  // weekly workload uses.
  function isActiveOn(task, iso, today) {
    var t = today || todayISO();
    if (!task || !task.due_date) return false;
    if (task.status === 'done' || task.archived_at) return false;
    if (!isWorkingDay(iso)) return false;

    var due = task.due_date;
    if (diffDays(iso, due) > 0) {
      // iso is before the due date: inside the lead window, and not in
      // the past
      return diffDays(iso, due) <= leadDays(task) && diffDays(t, iso) >= 0;
    }
    if (diffDays(iso, due) === 0) return true;
    // iso is after the due date: an overdue task only costs hours today,
    // so it never accumulates for ever
    return iso === t;
  }

  // Total hours a task costs over its whole active window.
  function effortHours(task, today) {
    return hoursPerDay(task) * activeDays(task, today).length;
  }

  // The hours a single member costs on a single day.
  function hoursOn(tasks, userId, iso, today) {
    var t = today || todayISO();
    var total = 0;
    (tasks || []).forEach(function (task) {
      if (task.assignee_id !== userId) return;
      if (!isActiveOn(task, iso, t)) return;
      total += hoursPerDay(task);
    });
    return total;
  }

  // Weekly workload for one member. The reports and the planner now call
  // this same function, so the "32h / 40h" figure is the sum of the days
  // shown in the week grid.
  function weekWorkload(tasks, userId, weekStartISO, workDays, today) {
    var days = workDays || [1, 2, 3, 4, 5];
    var t = today || todayISO();
    var total = 0;
    days.forEach(function (dow) {
      var offset = (dow - 1 + 7) % 7;
      var iso = addDays(weekStartISO, offset);
      total += hoursOn(tasks, userId, iso, t);
    });
    return total;
  }

  // A date column comes back from the driver as a Date object. The API
  // always answers with a plain YYYY-MM-DD string.
  function dateOnly(value) {
    if (!value) return null;
    if (typeof value === 'string') return value.slice(0, 10);
    if (value instanceof Date) return toISO(value);
    return null;
  }

  /* ------------------------------------------------------------------
     Health score
     ------------------------------------------------------------------
     100 minus 12 per overdue task minus 6 per task at risk.
     80 or more is On track, 60 or more At risk, below 60 Off track.
     ------------------------------------------------------------------ */

  function isOverdue(task, today) {
    if (!task || task.status === 'done') return false;
    if (!task.due_date) return false;
    return diffDays(today || todayISO(), task.due_date) < 0;
  }

  // At risk: due within two days and untouched for three days.
  function isAtRisk(task, today) {
    var t = today || todayISO();
    if (!task || task.status === 'done' || !task.due_date) return false;
    var untilDue = diffDays(t, task.due_date);
    if (untilDue < 0 || untilDue > 2) return false;
    var updated = task.updated_at || task.created_at;
    if (!updated) return false;
    return (Date.now() - new Date(updated).getTime()) >= 3 * 86400000;
  }

  function healthScore(tasks, today) {
    var t = today || todayISO();
    var open = (tasks || []).filter(function (x) { return x.status !== 'done'; });
    var late = open.filter(function (x) { return isOverdue(x, t); });
    var risk = open.filter(function (x) { return isAtRisk(x, t); });
    var score = 100 - 12 * late.length - 6 * risk.length;
    if (score < 0) score = 0;
    return {
      score: score,
      state: score >= 80 ? 'on-track' : score >= 60 ? 'at-risk' : 'off-track',
      overdue: late.length,
      atRisk: risk.length,
      open: open.length,
      atRiskTasks: risk,
      overdueTasks: late
    };
  }

  /* ------------------------------------------------------------------
     Milestones
     ------------------------------------------------------------------
     Progress is the share of linked tasks that are done. A milestone is
     Done at 100 percent, "N days late" once its due date has passed,
     and At risk when it is more than 20 points behind the elapsed time.
     ------------------------------------------------------------------ */

  function milestoneProgress(tasks, milestone, today) {
    var t = today || todayISO();
    var linked = (tasks || []).filter(function (x) {
      return x.milestone_id && x.milestone_id === milestone.id;
    });
    var done = linked.filter(function (x) { return x.status === 'done'; }).length;
    var pct = linked.length ? Math.round((done / linked.length) * 100) : 0;

    var state = 'planned';
    if (pct >= 100) state = 'done';
    else if (milestone.due_on && diffDays(t, milestone.due_on) < 0) state = 'late';
    else if (milestone.starts_on && milestone.due_on) {
      var total = diffDays(milestone.starts_on, milestone.due_on);
      var elapsed = diffDays(milestone.starts_on, t);
      var expected = total > 0 ? Math.round((elapsed / total) * 100) : 0;
      if (expected - pct > 20) state = 'at-risk';
      else state = 'in-progress';
    } else state = 'in-progress';

    return {
      pct: pct,
      done: done,
      total: linked.length,
      state: state,
      daysLate: milestone.due_on && diffDays(t, milestone.due_on) < 0
        ? Math.abs(diffDays(t, milestone.due_on)) : 0
    };
  }

  /* ------------------------------------------------------------------
     Identifiers
     ------------------------------------------------------------------
     The prototype used Date.now(), so two actions in the same
     millisecond could produce the same id. These are unique per call.
     ------------------------------------------------------------------ */

  var counter = 0;
  function uid(prefix) {
    counter += 1;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' +
      counter.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* ------------------------------------------------------------------
     Display helpers
     ------------------------------------------------------------------ */

  function dueLabel(task, today) {
    if (!task) return '';
    if (task.status === 'done') return 'Done';
    if (!task.due_date) return '';
    var n = diffDays(today || todayISO(), task.due_date);
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n > 1) return 'In ' + n + ' days';
    return Math.abs(n) + (n === -1 ? ' day late' : ' days late');
  }

  // Relative time from a timestamp, used by the activity log and the inbox.
  function ago(ts, now) {
    if (!ts) return '';
    var m = Math.max(0, Math.round(((now || Date.now()) - new Date(ts).getTime()) / 60000));
    if (m < 1) return 'just now';
    if (m < 60) return m + 'm ago';
    if (m < 1440) return Math.round(m / 60) + 'h ago';
    return Math.round(m / 1440) + 'd ago';
  }

  return {
    // dates
    todayISO: todayISO, parseISO: parseISO, toISO: toISO,
    diffDays: diffDays, addDays: addDays, offsetOf: offsetOf, isoOf: isoOf,
    weekday: weekday,
    // weekend and working days
    isWeekend: isWeekend, isWorkingDay: isWorkingDay,
    previousWorkingDay: previousWorkingDay, nextWorkingDay: nextWorkingDay,
    workingDaysBetween: workingDaysBetween,
    // workload
    HOURS_PER_DAY: HOURS_PER_DAY, LEAD_DAYS: LEAD_DAYS,
    hoursPerDay: hoursPerDay, leadDays: leadDays,
    activeDays: activeDays, isActiveOn: isActiveOn, effortHours: effortHours,
    hoursOn: hoursOn, weekWorkload: weekWorkload, dateOnly: dateOnly,
    // metrics
    isOverdue: isOverdue, isAtRisk: isAtRisk, healthScore: healthScore,
    milestoneProgress: milestoneProgress,
    // misc
    uid: uid, dueLabel: dueLabel, ago: ago
  };
}));
