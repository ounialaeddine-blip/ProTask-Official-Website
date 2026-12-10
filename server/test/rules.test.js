// Tests for the shared business rules.
// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import rules from '../../shared/rules.js';

test('dates: todayISO and addDays use the local calendar day', () => {
  assert.equal(rules.addDays('2026-11-27', 3), '2026-11-30');
  assert.equal(rules.addDays('2026-11-27', -27), '2026-10-31');
  assert.equal(rules.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(rules.diffDays('2026-11-27', '2026-11-30'), 3);
  assert.equal(rules.diffDays('2026-11-30', '2026-11-27'), -3);
});

test('dates: an offset converts to a real date and back', () => {
  assert.equal(rules.isoOf(0, '2026-11-27'), '2026-11-27');
  assert.equal(rules.isoOf(3, '2026-11-27'), '2026-11-30');
  assert.equal(rules.offsetOf('2026-11-30', '2026-11-27'), 3);
  assert.equal(rules.offsetOf('2026-11-27', '2026-11-27'), 0);
});

test('weekend rule: Saturday and Sunday are not working days', () => {
  // 2026-11-27 is a Friday, 28 a Saturday, 29 a Sunday, 30 a Monday.
  assert.equal(rules.isWeekend('2026-11-28'), true);
  assert.equal(rules.isWeekend('2026-11-29'), true);
  assert.equal(rules.isWeekend('2026-11-27'), false);
  assert.equal(rules.previousWorkingDay('2026-11-28'), '2026-11-27');
  assert.equal(rules.nextWorkingDay('2026-11-29'), '2026-11-30');
});

test('weekend rule: a task due on a weekend still costs time', () => {
  // This is the bug the audit found: the hours used to vanish.
  const task = { status: 'todo', priority: 'Medium', due_date: '2026-11-29' }; // a Sunday
  const days = rules.activeDays(task, '2026-11-25');
  assert.ok(days.length > 0, 'a task due on a weekend must be active on working days');
  assert.ok(days.every((d) => rules.isWorkingDay(d)), 'no activity on the weekend itself');
  assert.ok(rules.effortHours(task, '2026-11-25') > 0);
});

test('workload: one rule, used by the planner and the reports', () => {
  const tasks = [
    { status: 'todo', priority: 'High', assignee_id: 'u1', due_date: '2026-11-30' },
    { status: 'todo', priority: 'Low', assignee_id: 'u1', due_date: '2026-11-30' },
    { status: 'todo', priority: 'High', assignee_id: 'u2', due_date: '2026-11-30' }
  ];
  // Monday 30 November 2026, seen from Friday 27 November.
  const monday = '2026-11-30';
  const today = '2026-11-27';
  assert.equal(rules.hoursOn(tasks, 'u1', monday, today), 4);   // 3h High + 1h Low
  assert.equal(rules.hoursOn(tasks, 'u2', monday, today), 3);
  assert.equal(rules.hoursOn(tasks, 'u1', '2026-12-01', today), 0);  // after the due date
});

test('workload: a task costs hours over its lead window', () => {
  const tasks = [{ status: 'todo', priority: 'High', assignee_id: 'u1', due_date: '2026-12-02' }];
  const today = '2026-11-27';
  // High leads by four working days, so from 28 November onwards.
  assert.equal(rules.hoursOn(tasks, 'u1', '2026-11-27', today), 0);
  assert.equal(rules.hoursOn(tasks, 'u1', '2026-11-30', today), 3);
  assert.equal(rules.hoursOn(tasks, 'u1', '2026-12-01', today), 3);
  assert.equal(rules.hoursOn(tasks, 'u1', '2026-12-02', today), 3);
  // Saturday and Sunday never count.
  assert.equal(rules.hoursOn(tasks, 'u1', '2026-11-28', today), 0);
});

test('workload: the weekly total is the sum of the days shown in the grid', () => {
  const tasks = [{ status: 'todo', priority: 'High', assignee_id: 'u1', due_date: '2026-11-30' }];
  // High costs 3h a day. This one is due on the Monday, so it costs
  // three hours that day.
  assert.equal(rules.weekWorkload(tasks, 'u1', '2026-11-30', undefined, '2026-11-27'), 3);

  // A task due at the end of the week costs hours on several days.
  const later = [{ status: 'todo', priority: 'High', assignee_id: 'u1', due_date: '2026-12-04' }];
  assert.equal(rules.weekWorkload(later, 'u1', '2026-11-30', undefined, '2026-11-27'), 15);
});

test('workload: an overdue task only costs time today', () => {
  const task = { status: 'todo', priority: 'High', due_date: '2026-11-20' };
  assert.deepEqual(rules.activeDays(task, '2026-11-27'), ['2026-11-27']);
});

test('health score: 100 minus 12 per overdue and 6 per at risk', () => {
  const tasks = [
    { status: 'todo', priority: 'Medium', due_date: '2026-11-20' },   // overdue
    { status: 'todo', priority: 'Medium', due_date: '2026-11-28', updated_at: '2026-11-01T00:00:00Z' } // at risk
  ];
  const health = rules.healthScore(tasks, '2026-11-27');
  assert.equal(health.overdue, 1);
  assert.equal(health.atRisk, 1);
  assert.equal(health.score, 100 - 12 - 6);
  assert.equal(health.score, 82);
  assert.equal(health.state, 'on-track', '82 is still on track');

  // Two overdue tasks take it below 80.
  const worse = rules.healthScore([
    ...tasks,
    { status: 'todo', priority: 'Medium', due_date: '2026-11-21' }
  ], '2026-11-27');
  assert.equal(worse.score, 70);
  assert.equal(worse.state, 'at-risk');
});

test('health score: an empty project is healthy', () => {
  const health = rules.healthScore([], '2026-11-27');
  assert.equal(health.score, 100);
  assert.equal(health.state, 'on-track');
});

test('milestone: progress follows the linked tasks', () => {
  const tasks = [
    { milestone_id: 'm1', status: 'done' },
    { milestone_id: 'm1', status: 'done' },
    { milestone_id: 'm1', status: 'todo' }
  ];
  const progress = rules.milestoneProgress(tasks, { id: 'm1', starts_on: '2026-11-01', due_on: '2026-12-01' }, '2026-11-27');
  assert.equal(progress.pct, 67);
  assert.equal(progress.done, 2);
  assert.equal(progress.total, 3);
});

test('identifiers are unique even inside the same millisecond', () => {
  const ids = new Set();
  for (let i = 0; i < 500; i += 1) ids.add(rules.uid('n'));
  assert.equal(ids.size, 500);
});

test('due label reads the real date, not a frozen offset', () => {
  const task = { status: 'todo', due_date: '2026-11-30' };
  assert.equal(rules.dueLabel(task, '2026-11-27'), 'In 3 days');
  assert.equal(rules.dueLabel(task, '2026-11-30'), 'Today');
  assert.equal(rules.dueLabel(task, '2026-12-02'), '2 days late');
});
