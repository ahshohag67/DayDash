/* DayDash — focus timer, sessions (time entries) and focus statistics.
   The running timer lives in its own small storage key and is based on timestamps, so it keeps counting while the app is closed. */

const TIMER_KEY = 'daydash_timer_v1';
const FOCUS_MODES = ['pomodoro', 'custom', 'stopwatch', 'countdown'];
let timer = loadTimer();

function loadTimer() {
  try {
    const o = JSON.parse(localStorage.getItem(TIMER_KEY));
    if (!o || typeof o !== 'object' || !FOCUS_MODES.includes(o.mode) || !['work', 'break', 'long'].includes(o.phase)) return null;
    const n = v => Number.isFinite(v) ? v : null;
    if (n(o.phaseStart) === null || n(o.planned) === null || o.planned < 0) return null;
    return { mode: o.mode, phase: o.phase, planned: Math.min(o.planned, 86400), phaseStart: o.phaseStart, pausedAt: n(o.pausedAt), pausedMs: n(o.pausedMs) || 0, cycle: Math.max(0, o.cycle | 0),
      work: n(o.work) || 0, brk: n(o.brk) || 0, longBrk: n(o.longBrk) || 0, longEvery: n(o.longEvery) || 4, taskId: typeof o.taskId === 'string' ? o.taskId : null };
  } catch (e) { return null; }
}
function saveTimer() { try { if (timer) localStorage.setItem(TIMER_KEY, JSON.stringify(timer)); else localStorage.removeItem(TIMER_KEY); } catch (e) { /* storage blocked: timer then only lives while the app is open */ } }
function stamp(ms) { const d = new Date(ms); return isoDate(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

function timerElapsedMs(now) { now = now || Date.now(); return timer ? Math.max(0, (timer.pausedAt || now) - timer.phaseStart - timer.pausedMs) : 0; }
/** ms left in a counting-down phase; null for the stopwatch */
function timerRemainingMs(now) { return timer && timer.planned > 0 ? Math.max(0, timer.planned * 1000 - timerElapsedMs(now)) : null; }

function startFocus(opts, now) {
  if (timer) return false;
  now = now || Date.now(); opts = opts || {};
  const S = db.settings, mode = FOCUS_MODES.includes(opts.mode) ? opts.mode : 'pomodoro';
  const mins = (v, lo, hi, d) => Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Math.round(Number(v)) : d;
  let work = 0, brk = 0, longBrk = 0;
  if (mode === 'pomodoro') { work = S.focusMin; brk = S.breakMin; longBrk = S.longBreakMin; }
  else if (mode === 'custom') { work = mins(opts.minutes, 1, 600, 0); brk = mins(opts.breakMinutes, 0, 120, 0); longBrk = brk; }
  else if (mode === 'countdown') work = mins(opts.minutes, 1, 600, 0);
  if (mode !== 'stopwatch' && !work) return false;
  const taskId = opts.taskId && db.tasks.some(t => t.id === opts.taskId) ? opts.taskId : null;
  timer = { mode, phase: 'work', planned: work * 60, phaseStart: now, pausedAt: null, pausedMs: 0, cycle: 0, work, brk, longBrk, longEvery: S.longEvery, taskId };
  saveTimer(); return true;
}
function pauseTimer(now) { if (timer && !timer.pausedAt) { timer.pausedAt = now || Date.now(); saveTimer(); } }
function resumeTimer(now) { if (timer && timer.pausedAt) { timer.pausedMs += (now || Date.now()) - timer.pausedAt; timer.pausedAt = null; saveTimer(); } }

function logSession(f) { return addRecord('sessions', Object.assign({ tags: [], note: '', taskId: null, completed: true }, f)); }

/** Advances the timer to `now`. Returns events: 'work_done', 'break_done'. Catches up if the app was closed. */
function tickTimer(now) {
  now = now || Date.now(); const events = [];
  while (timer && !timer.pausedAt && timer.planned > 0 && timerElapsedMs(now) >= timer.planned * 1000) {
    const endMs = timer.phaseStart + timer.pausedMs + timer.planned * 1000;
    if (timer.phase === 'work') {
      logSession({ start: stamp(timer.phaseStart), seconds: timer.planned, planned: timer.planned, mode: timer.mode, completed: true, taskId: timer.taskId });
      events.push('work_done');
      const hasBreak = (timer.mode === 'pomodoro' || timer.mode === 'custom') && timer.brk > 0;
      if (!hasBreak) { timer = null; break; }
      timer.cycle++;
      // long break after every Nth finished pomodoro of that day (counted from the saved sessions, so it works across separate starts)
      const day = stamp(timer.phaseStart).slice(0, 10);
      const doneToday = db.sessions.filter(x => x.date === day && x.mode === 'pomodoro' && x.completed).length;
      const long = timer.mode === 'pomodoro' && timer.longBrk > 0 && doneToday > 0 && doneToday % timer.longEvery === 0;
      timer.phase = long ? 'long' : 'break'; timer.planned = (long ? timer.longBrk : timer.brk) * 60; timer.phaseStart = endMs; timer.pausedMs = 0;
    } else { events.push('break_done'); timer = null; }
  }
  saveTimer(); return events;
}
/** Stop = keep what was done. Less than a minute is not saved (no junk entries). */
function stopTimer(now) {
  if (!timer) return { logged: false };
  now = now || Date.now(); const t = timer; const secs = Math.min(86400, Math.floor(timerElapsedMs(now) / 1000));
  timer = null; saveTimer();
  if (t.phase !== 'work' || secs < 60) return { logged: false };
  logSession({ start: stamp(t.phaseStart), seconds: secs, planned: t.planned, mode: t.mode, completed: t.planned === 0 || secs >= t.planned, taskId: t.taskId });
  return { logged: true, seconds: secs };
}
function skipBreak() { if (timer && timer.phase !== 'work') { timer = null; saveTimer(); return true; } return false; }

/* ---------- time entries (sessions) ---------- */
function sessionById(id) { return db.sessions.find(s => s.id === id) || null; }
function addManualTime(o) {
  const minutes = Math.round(Number(o.minutes)); if (!(minutes >= 1 && minutes <= 1440) || !validIsoDate(o.date) || o.date > todayIso()) return null;
  const hm = validHm(o.time) ? o.time : '09:00';
  return logSession({ start: o.date + 'T' + hm, seconds: minutes * 60, planned: 0, mode: 'manual', completed: true, taskId: o.taskId || null, note: o.note || '', tags: o.tags || [] });
}
function editSession(id, patch) {
  const s = sessionById(id); if (!s) return null;
  const p = {};
  if ('minutes' in patch) { const m = Math.round(Number(patch.minutes)); if (!(m >= 1 && m <= 1440)) return null; p.seconds = m * 60; }
  if ('date' in patch) { if (!validIsoDate(patch.date) || patch.date > todayIso()) return null; p.start = patch.date + 'T' + (s.start ? s.start.slice(11) : '09:00'); }
  ['note', 'tags', 'taskId'].forEach(k => { if (k in patch) p[k] = patch[k] || (k === 'tags' ? [] : k === 'taskId' ? null : ''); });
  return updateRecord('sessions', id, p);
}
/** returns the removed record so the caller can offer "undo" */
function deleteSession(id) { const i = db.sessions.findIndex(s => s.id === id); if (i < 0) return null; const [r] = db.sessions.splice(i, 1); saveDb(); return r; }
function undeleteSession(rec) { if (rec && !db.sessions.some(s => s.id === rec.id)) { db.sessions.push(rec); saveDb(); } }

/* ---------- statistics ---------- */
function focusSecondsBetween(from, to) { return db.sessions.reduce((n, s) => n + (s.date >= from && s.date <= to ? s.seconds : 0), 0); }
function focusToday() { return focusSecondsBetween(todayIso(), todayIso()); }
function focusThisWeek() { const s = habitWeekStart(todayIso()); return focusSecondsBetween(s, addDays(s, 6)); }
function focusLastDays(n) { const today = todayIso(), out = []; for (let i = n - 1; i >= 0; i--) { const d = addDays(today, -i); out.push({ date: d, seconds: focusSecondsBetween(d, d) }); } return out; }
/** days in a row with at least one session; a day without one yet today does not break it */
function focusStreak() {
  const days = new Set(db.sessions.map(s => s.date)), today = todayIso();
  let d = days.has(today) ? today : addDays(today, -1), cur = 0;
  while (days.has(d)) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0; const sorted = [...days].sort();
  for (let i = 0; i < sorted.length; i++) { run = i && sorted[i] === addDays(sorted[i - 1], 1) ? run + 1 : 1; if (run > best) best = run; }
  return { current: cur, best };
}
function taskFocusSeconds(taskId) { return db.sessions.reduce((n, s) => n + (s.taskId === taskId ? s.seconds : 0), 0); }
/** [{id|null, label, seconds}] biggest first, for sessions between two dates */
function focusByTask(from, to) {
  const m = new Map();
  db.sessions.forEach(s => { if (s.date >= from && s.date <= to) m.set(s.taskId, (m.get(s.taskId) || 0) + s.seconds); });
  return [...m].map(([id, seconds]) => { const tk = id && db.tasks.find(x => x.id === id); return { id, label: tk ? tk.title : '', seconds }; }).sort((a, b) => b.seconds - a.seconds);
}
function focusByProject(from, to) {
  const m = new Map();
  db.sessions.forEach(s => { if (s.date >= from && s.date <= to) { const tk = s.taskId && db.tasks.find(x => x.id === s.taskId); const pid = tk && tk.projectId || null; m.set(pid, (m.get(pid) || 0) + s.seconds); } });
  return [...m].map(([id, seconds]) => { const p = id && db.projects.find(x => x.id === id); return { id, label: p ? p.name : '', seconds }; }).sort((a, b) => b.seconds - a.seconds);
}
/** planned vs tracked, for tasks that have an estimate and some tracked time */
function estimateVsActual() {
  return db.tasks.filter(t => t.estimate && taskFocusSeconds(t.id) > 0).map(t => ({ id: t.id, title: t.title, estimate: t.estimate, tracked: Math.round(taskFocusSeconds(t.id) / 60) })).sort((a, b) => b.tracked - a.tracked);
}
/** Last 7 days, average of the parts we can really measure: focus goal, tasks that were due, habit consistency. No parts → null. */
function productivityScore() {
  const today = todayIso(), from = addDays(today, -6), parts = {};
  const S = db.settings;
  if (S.weeklyGoal > 0) parts.focus = Math.min(100, Math.round(focusSecondsBetween(from, today) / 60 / S.weeklyGoal * 100));
  const due = db.tasks.filter(t => !t.archived && !t.parentId && t.due && t.due >= from && t.due <= today);
  if (due.length) parts.tasks = Math.round(due.filter(t => t.done).length / due.length * 100);
  const rates = activeHabits().map(h => habitStats(h, 7).rate).filter(r => r !== null);
  if (rates.length) parts.habits = Math.round(rates.reduce((a, b) => a + b, 0) / rates.length);
  const v = Object.values(parts);
  return { score: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null, parts };
}
function exportSessionsCsv() {
  const q = s => '"' + String(s).replace(/"/g, '""') + '"', rows = [['date', 'start', 'minutes', 'mode', 'completed', 'task', 'project', 'note', 'tags'].join(',')];
  db.sessions.slice().sort((a, b) => (a.start || a.date) < (b.start || b.date) ? -1 : 1).forEach(s => {
    const tk = s.taskId && db.tasks.find(x => x.id === s.taskId), pj = tk && tk.projectId && db.projects.find(x => x.id === tk.projectId);
    rows.push([s.date, s.start ? s.start.slice(11) : '', Math.round(s.seconds / 60 * 10) / 10, s.mode, s.completed ? 'yes' : 'no', q(tk ? tk.title : ''), q(pj ? pj.name : ''), q(s.note), q(s.tags.join(' '))].join(','));
  });
  return rows.join('\n') + '\n';
}
function fmtDuration(sec) { const m = Math.round(sec / 60), h = Math.floor(m / 60); return h ? `${h}h ${m % 60}m` : `${m}m`; }
