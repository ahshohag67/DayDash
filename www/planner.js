/* DayDash — planner logic: calendars, events (with repeats), projects, goals. No screen code here. */

/* ---------- calendars ---------- */
function calendarById(id) { return getRecord('calendars', id) || getRecord('calendars', MAIN_CAL); }
function calendarName(c) { return c.name || (c.id === MAIN_CAL ? t('cal_personal') : '?'); }
function createCalendar(name, color) {
  name = cleanText(name, 40).trim(); if (!name) return null;
  return addRecord('calendars', { name, color: validColor(color) ? color : PALETTE[db.calendars.length % PALETTE.length], hidden: false });
}
/** Delete a calendar: its events move to the main calendar. The main calendar cannot be deleted. */
function deleteCalendar(id) {
  if (id === MAIN_CAL) return false;
  const i = db.calendars.findIndex(c => c.id === id); if (i < 0) return false;
  db.events.forEach(e => { if (e.calendarId === id) { e.calendarId = MAIN_CAL; e.updated = nowIso(); } });
  db.calendars.splice(i, 1); saveDb(); return true;
}
function visibleCalendarIds() { return new Set(db.calendars.filter(c => !c.hidden).map(c => c.id)); }

/* ---------- events ---------- */
function createEvent(fields) {
  const f = Object.assign({ title: '', notes: '', location: '', date: todayIso(), endDate: null, allDay: true, start: null, end: null, calendarId: MAIN_CAL, repeat: null, until: null, exceptions: [], remind: [], fired: [] }, fields);
  f.title = cleanText(f.title, 300).trim();
  if (!f.title || !validIsoDate(f.date)) return null;
  return addRecord('events', f);
}
function editEvent(id, patch) {
  const e = getRecord('events', id); if (!e) return null;
  if ('title' in patch && !cleanText(patch.title, 300).trim()) return null;
  if ('date' in patch && !validIsoDate(patch.date)) return null;
  // moving or re-timing an event makes its old reminders new again
  if (['date', 'start', 'remind'].some(k => k in patch)) patch.fired = [];
  return updateRecord('events', id, patch);
}
function duplicateEvent(id) { const e = getRecord('events', id); return e ? createEvent(Object.assign({}, e, { id: undefined, created: undefined, updated: undefined, fired: [] })) : null; }

/** Month/year steps are counted from the first date, so 31 Jan repeats as 31 Jan, 28 Feb, 31 Mar (no drift). */
function repeatDates(first, rep, until, from, to) {
  const out = []; const stop = until && until < to ? until : to;
  if (rep.every === 'month' || rep.every === 'year') {
    const step = rep.every === 'year' ? 12 * rep.interval : rep.interval;
    for (let k = 0; k < 5000; k++) { const d = addMonths(first, k * step); if (d > stop) break; if (d >= from) out.push(d); }
  } else {
    let d = first;
    for (let k = 0; k < 5000 && d <= stop; k++) { if (d >= from) out.push(d); d = nextDue(d, rep); }
  }
  return out;
}
/** Days (YYYY-MM-DD) on which event `e` shows up between from and to (inclusive). */
function eventDays(e, from, to) {
  if (e.repeat) return repeatDates(e.date, e.repeat, e.until, from, to).filter(d => !e.exceptions.includes(d));
  const last = e.endDate || e.date, out = [];
  let d = e.date < from ? from : e.date;
  for (let k = 0; k < 800 && d <= last && d <= to; k++) { out.push(d); d = addDays(d, 1); }
  return out;
}
/** Everything on one day: events (all-day first, then by time). Respects hidden calendars unless all=true. */
function eventsOn(date, all) {
  const vis = visibleCalendarIds(), out = [];
  for (const e of db.events) {
    if (!all && !vis.has(e.calendarId)) continue;
    if (eventDays(e, date, date).length) out.push({ ev: e, date, multi: !!e.endDate, first: e.date === date, last: (e.endDate || e.date) === date });
  }
  return out.sort((a, b) => (b.ev.allDay - a.ev.allDay) || ((a.ev.start || '') < (b.ev.start || '') ? -1 : (a.ev.start || '') > (b.ev.start || '') ? 1 : 0) || (a.ev.title < b.ev.title ? -1 : 1));
}
/** Tasks due on a date (shown in the calendar when the setting is on). */
function tasksOn(date) { return db.tasks.filter(x => !x.parentId && !x.archived && x.due === date).sort((a, b) => (a.done - b.done) || ((a.dueTime || '99') < (b.dueTime || '99') ? -1 : 1)); }
/** Map date → {events: n, colors: [..], tasks: n} for a range (month grid dots). */
function dayMarks(from, to) {
  const marks = {}, vis = visibleCalendarIds();
  const mk = d => marks[d] || (marks[d] = { colors: [], events: 0, tasks: 0 });
  for (const e of db.events) {
    if (!vis.has(e.calendarId)) continue;
    const color = calendarById(e.calendarId).color;
    for (const d of eventDays(e, from, to)) { const m = mk(d); m.events++; if (!m.colors.includes(color)) m.colors.push(color); }
  }
  if (db.settings.showTasksInCalendar) for (const x of db.tasks) if (!x.parentId && !x.archived && !x.done && x.due && x.due >= from && x.due <= to) mk(x.due).tasks++;
  return marks;
}
const hmToMin = s => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
/** Timed events that overlap [start, end) on `date`. end defaults to start + 60 min. */
function conflictsFor(date, start, end, excludeId) {
  if (!start) return [];
  const s = hmToMin(start), e = end ? hmToMin(end) : s + 60;
  return eventsOn(date, true).filter(x => x.ev.id !== excludeId && x.ev.start).filter(x => {
    const s2 = hmToMin(x.ev.start), e2 = x.ev.end ? hmToMin(x.ev.end) : s2 + 60;
    return s < e2 && s2 < e;
  }).map(x => x.ev);
}
function outsideWorkingHours(start, end) {
  if (!start) return false;
  const ws = hmToMin(db.settings.workStart), we = hmToMin(db.settings.workEnd), s = hmToMin(start), e = end ? hmToMin(end) : s;
  return s < ws || e > we;
}
/** Free working-hours gaps (minutes ≥ min) on a date, from timed events. Used in the Day view. */
function freeSlots(date, min) {
  const ws = hmToMin(db.settings.workStart), we = hmToMin(db.settings.workEnd);
  const busy = eventsOn(date).filter(x => x.ev.start).map(x => [hmToMin(x.ev.start), x.ev.end ? hmToMin(x.ev.end) : hmToMin(x.ev.start) + 60]).sort((a, b) => a[0] - b[0]);
  const out = []; let cur = ws;
  for (const [s, e] of busy) { if (s - cur >= (min || 30)) out.push([cur, Math.min(s, we)]); cur = Math.max(cur, e); }
  if (we - cur >= (min || 30)) out.push([cur, we]);
  return out.filter(([a, b]) => b > a);
}
const minToHm = m => pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
/** Events matching text, newest first (calendar search). */
function searchEvents(q) {
  q = (q || '').trim().toLowerCase(); if (!q) return [];
  return db.events.filter(e => (e.title + ' ' + e.notes + ' ' + e.location).toLowerCase().includes(q)).sort((a, b) => a.date < b.date ? 1 : -1);
}
/** Upcoming occurrences from `from`, for `days` days: [{date, ev}] in order. */
function agenda(from, days) {
  const to = addDays(from, days - 1), vis = visibleCalendarIds(), out = [];
  for (const e of db.events) if (vis.has(e.calendarId)) for (const d of eventDays(e, from, to)) out.push({ date: d, ev: e });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (b.ev.allDay - a.ev.allDay) || ((a.ev.start || '') < (b.ev.start || '') ? -1 : 1));
}
/** Delete one occurrence of a repeating event, or the whole event. */
function skipOccurrence(id, date) { const e = getRecord('events', id); if (!e || !e.repeat) return false; return !!updateRecord('events', id, { exceptions: [...e.exceptions, date] }); }

/* Event reminders (in-app). Returns [{id, key, title, date, start}] that are due and not shown yet. */
function dueEventReminders(nowMs) {
  const now = new Date(nowMs || Date.now()), today = isoDate(now), from = addDays(today, -1), to = addDays(today, 3), out = [];
  for (const e of db.events) {
    if (!e.remind.length) continue;
    for (const d of eventDays(e, from, to)) {
      const baseMin = e.allDay ? 9 * 60 : hmToMin(e.start);
      for (const m of e.remind) {
        const at = parseIsoDate(d).getTime() + (baseMin - m) * 60000;
        const key = d + '|' + m;
        if (at <= now.getTime() && now.getTime() - at < 36 * 3600 * 1000 && !e.fired.includes(key)) out.push({ id: e.id, key, title: e.title, date: d, start: e.start });
      }
    }
  }
  return out;
}
function markEventReminderFired(id, key) { const e = getRecord('events', id); if (e && !e.fired.includes(key)) updateRecord('events', id, { fired: [...e.fired, key] }); }

/* ---------- projects ---------- */
function projectById(id) { return db.projects.find(p => p.id === id) || null; }
function createProject(fields) {
  const f = Object.assign({ name: '', notes: '', color: PALETTE[db.projects.length % PALETTE.length], status: 'active', group: '', deadline: null, milestones: [], archived: false }, fields);
  if (!cleanText(f.name, 100).trim()) return null;
  return addRecord('projects', f);
}
function projectTasks(id) { return db.tasks.filter(x => x.projectId === id && !x.parentId); }
function projectStats(id) {
  const ts = projectTasks(id).filter(x => !x.archived), today = todayIso();
  const done = ts.filter(x => x.done).length, p = projectById(id), ms = p ? p.milestones : [];
  return {
    total: ts.length, done, open: ts.length - done, doing: ts.filter(x => x.doing && !x.done).length,
    overdue: ts.filter(x => isOverdue(x, today)).length, pct: ts.length ? Math.round(100 * done / ts.length) : 0,
    estimate: ts.reduce((n, x) => n + (x.estimate || 0), 0), actual: ts.reduce((n, x) => n + (x.actual || 0), 0),
    byPriority: [3, 2, 1, 0].map(pr => ({ priority: pr, open: ts.filter(x => !x.done && x.priority === pr).length })),
    milestonesDone: ms.filter(m => m.done).length, milestones: ms.length,
    daysLeft: p && p.deadline ? daysBetween(today, p.deadline) : null
  };
}
/** Kanban columns from the task's own state: todo → doing → done. */
function kanbanColumns(id) {
  const ts = projectTasks(id).filter(x => !x.archived);
  return { todo: ts.filter(x => !x.done && !x.doing), doing: ts.filter(x => !x.done && x.doing), done: ts.filter(x => x.done) };
}
function moveTaskColumn(taskId, col) {
  if (col === 'todo') return completeTask(taskId, false) && setDoing(taskId, false);
  if (col === 'doing') { const tk = taskById(taskId); if (tk && tk.done) completeTask(taskId, false); return setDoing(taskId, true); }
  if (col === 'done') return completeTask(taskId, true);
  return null;
}
function addMilestone(pid, text, date) {
  const p = projectById(pid); text = cleanText(text, 200).trim(); if (!p || !text) return null;
  return editRecordGeneric('projects', pid, { milestones: [...p.milestones, { id: newId('m'), text, date: validIsoDate(date) ? date : null, done: false }] });
}
function toggleMilestone(pid, mid) { const p = projectById(pid); if (!p) return null; return editRecordGeneric('projects', pid, { milestones: p.milestones.map(m => m.id === mid ? Object.assign({}, m, { done: !m.done }) : m) }); }
function removeMilestone(pid, mid) { const p = projectById(pid); if (!p) return null; return editRecordGeneric('projects', pid, { milestones: p.milestones.filter(m => m.id !== mid) }); }
function editRecordGeneric(coll, id, patch) { return updateRecord(coll, id, patch); }
function duplicateProject(id) {
  const p = projectById(id); if (!p) return null;
  const c = createProject(Object.assign({}, p, { id: undefined, created: undefined, updated: undefined, name: p.name, status: 'active', milestones: p.milestones.map(m => ({ text: m.text, date: m.date, done: false })) }));
  if (c) projectTasks(id).forEach(x => { const n = createTask(Object.assign({}, x, { id: undefined, created: undefined, updated: undefined, projectId: c.id, done: false, doing: false, doneAt: null, archived: false, checklist: x.checklist.map(k => ({ text: k.text, done: false })), remind: [], postponed: 0 })); });
  return c;
}
/** Deleting a project: the project goes to trash; its tasks stay (keep their link, so Restore reconnects them). */
function trashProject(id) { return trashRecord('projects', id); }
/** Recent changes in a project (tasks + milestones), newest first. Derived from update times; not a separate log. */
function projectActivity(id, limit) {
  const p = projectById(id); if (!p) return [];
  const items = projectTasks(id).map(x => ({ at: x.updated, text: x.title, kind: x.done ? 'done' : x.doing ? 'doing' : 'task', id: x.id }));
  p.milestones.forEach(m => items.push({ at: p.updated, text: m.text, kind: m.done ? 'milestone_done' : 'milestone', id: m.id }));
  return items.sort((a, b) => a.at < b.at ? 1 : -1).slice(0, limit || 20);
}

/* ---------- goals ---------- */
function goalById(id) { return db.goals.find(g => g.id === id) || null; }
function createGoal(fields) {
  const f = Object.assign({ title: '', notes: '', target: null, status: 'active', manual: null, archived: false }, fields);
  if (!cleanText(f.title, 200).trim()) return null;
  return addRecord('goals', f);
}
function goalTasks(id) { return db.tasks.filter(x => x.goalId === id && !x.parentId); }
/** Progress 0..100: from linked tasks when there are any, otherwise the manual percentage (or 0). */
function goalProgress(id) {
  const g = goalById(id); if (!g) return 0;
  if (g.status === 'done') return 100;
  const ts = goalTasks(id).filter(x => !x.archived);
  if (ts.length) return Math.round(100 * ts.filter(x => x.done).length / ts.length);
  return g.manual === null ? 0 : g.manual;
}
function linkTaskToGoal(taskId, goalId) { return editTask(taskId, { goalId: goalId && goalById(goalId) ? goalId : null }); }
function linkTaskToProject(taskId, projectId) { return editTask(taskId, { projectId: projectId && projectById(projectId) ? projectId : null }); }
