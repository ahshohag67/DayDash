/* DayDash — habits: schedules, streaks, statistics, reminders. Dates are local ISO dates. */

const HABIT_DEFAULTS = { name: '', notes: '', category: '', color: PALETTE[0], routine: '', type: 'daily', days: [], count: 3, remind: null, lastReminded: null, pausedFrom: null, pausedUntil: null, goal: null, archived: false };
const HABIT_TEMPLATES = { morning: ['tpl_water', 'tpl_stretch', 'tpl_plan'], evening: ['tpl_review', 'tpl_prepare', 'tpl_read'] };

function habitById(id) { return db.habits.find(h => h.id === id) || null; }
function createHabit(fields) {
  const f = Object.assign({}, HABIT_DEFAULTS, { start: todayIso() }, fields);
  f.name = cleanText(f.name, 100).trim();
  if (!f.name) return null;
  return addRecord('habits', f);
}
function editHabit(id, patch) {
  const h = habitById(id); if (!h) return null;
  if ('name' in patch && !cleanText(patch.name, 100).trim()) return null;
  return updateRecord('habits', id, patch);
}
function duplicateHabit(id) { const h = habitById(id); return h ? createHabit(Object.assign({}, h, { id: undefined, created: undefined, updated: undefined, lastReminded: null, name: h.name })) : null; }
/** Delete = trash the habit together with all its day marks; restoring brings both back. */
function trashHabit(id) {
  const i = db.habits.findIndex(h => h.id === id); if (i < 0) return false;
  const [rec] = db.habits.splice(i, 1);
  const logs = db.habitLogs.filter(l => l.habitId === id);
  db.habitLogs = db.habitLogs.filter(l => l.habitId !== id);
  db.trash.push({ coll: 'habits', rec, logs, deleted: nowIso() });
  saveDb(); return true;
}
function addHabitTemplate(kind) {
  const names = HABIT_TEMPLATES[kind]; if (!names) return 0;
  let n = 0;
  for (const key of names) {
    const name = t(key);
    if (db.habits.some(h => h.name === name && !h.archived)) continue;
    if (createHabit({ name, routine: kind, remind: null })) n++;
  }
  return n;
}

/* ---------- day marks ---------- */
function logOf(id, date) { return db.habitLogs.find(l => l.habitId === id && l.date === date) || null; }
/** status: 'done' | 'skip' | null (clear). Future dates are not allowed. */
function setHabitDay(id, date, status) {
  if (!habitById(id) || !validIsoDate(date) || date > todayIso()) return false;
  const cur = logOf(id, date);
  if (!status) { if (cur) { db.habitLogs = db.habitLogs.filter(l => l !== cur); saveDb(); } return true; }
  if (cur) updateRecord('habitLogs', cur.id, { status }); else addRecord('habitLogs', { habitId: id, date, status });
  return true;
}
function cycleHabitDay(id, date) { const c = logOf(id, date); return setHabitDay(id, date, !c ? 'done' : c.status === 'done' ? 'skip' : null); }
function toggleHabitDone(id, date) { const c = logOf(id, date || todayIso()); return setHabitDay(id, date || todayIso(), c && c.status === 'done' ? null : 'done'); }

/* ---------- schedule ---------- */
const isFlex = h => h.type === 'weekly' || h.type === 'monthly';
function habitWeekStart(iso) { const d = parseIsoDate(iso), diff = (d.getDay() - db.settings.weekStart + 7) % 7; return addDays(iso, -diff); }
function habitPeriod(h, date) {
  if (h.type === 'weekly') { const s = habitWeekStart(date); return [s, addDays(s, 6)]; }
  const s = date.slice(0, 8) + '01'; return [s, addDays(addMonths(s, 1), -1)];
}
function isPausedOn(h, date) { return !!(h.pausedFrom && h.pausedUntil && date >= h.pausedFrom && date <= h.pausedUntil); }
/** a fixed-day habit (daily / chosen weekdays) is due on this date */
function isDueDay(h, date) {
  if (isFlex(h) || date < h.start || isPausedOn(h, date)) return false;
  return h.type === 'daily' || h.days.includes(parseIsoDate(date).getDay());
}
function periodCount(h, date) {
  const [a, b] = habitPeriod(h, date);
  return db.habitLogs.filter(l => l.habitId === h.id && l.status === 'done' && l.date >= a && l.date <= b).length;
}
/** 'done' | 'skip' | 'paused' | 'today' (open, due now) | 'missed' | 'off' (not due) | 'future' | 'none' */
function habitDayStatus(h, date) {
  const l = logOf(h.id, date), today = todayIso();
  if (l) return l.status;
  if (date > today) return 'future';
  if (date < h.start) return 'none';
  if (isPausedOn(h, date)) return 'paused';
  if (isFlex(h)) return 'none';
  if (!isDueDay(h, date)) return 'off';
  return date === today ? 'today' : 'missed';
}

/* ---------- streaks ---------- */
/** Walks forward from the start. A missed due day ends the run; skips, rest days, paused days and today (still open) do not. */
function habitStreaks(h) {
  const today = todayIso();
  let from = h.start; const limit = addDays(today, -3650); if (from < limit) from = limit;
  let run = 0, best = 0;
  if (!isFlex(h)) {
    const logs = new Map(); db.habitLogs.forEach(l => { if (l.habitId === h.id) logs.set(l.date, l.status); });
    for (let d = from; d <= today; d = addDays(d, 1)) {
      const s = logs.get(d);
      if (s === 'done') { run++; if (run > best) best = run; }
      else if (s === 'skip') continue;
      else if (isDueDay(h, d) && d !== today) run = 0;
    }
  } else {
    let p = h.type === 'weekly' ? habitWeekStart(from) : from.slice(0, 8) + '01';
    while (p <= today) {
      const [a, b] = habitPeriod(h, p);
      const cnt = periodCount(h, p), ongoing = today <= b;
      if (cnt >= h.count) { run++; if (run > best) best = run; }
      else if (!ongoing && !(h.pausedFrom && h.pausedFrom <= a && h.pausedUntil >= b)) run = 0;
      p = h.type === 'weekly' ? addDays(p, 7) : addMonths(p, 1);
    }
  }
  return { current: run, best };
}

/* ---------- statistics ---------- */
/** Consistency over the last `days` days. rate = null when there is nothing to measure yet. */
function habitStats(h, days) {
  const today = todayIso(); days = days || 30;
  let from = addDays(today, -(days - 1)); if (from < h.start) from = h.start;
  const total = db.habitLogs.filter(l => l.habitId === h.id && l.status === 'done').length;
  let done = 0, due = 0, missed = 0;
  if (!isFlex(h)) {
    for (let d = from; d <= today; d = addDays(d, 1)) {
      const s = habitDayStatus(h, d);
      if (s === 'done') { done++; if (isDueDay(h, d)) due++; }
      else if (s === 'missed') { due++; missed++; }
    }
  } else if (from <= today) {
    let p = habitPeriod(h, from)[0];
    while (p <= today) {
      const [a, b] = habitPeriod(h, p), cnt = periodCount(h, p);
      if (b < today || cnt >= h.count) { due += h.count; done += Math.min(cnt, h.count); if (b < today) missed += Math.max(0, h.count - cnt); }
      p = addDays(b, 1);
    }
  }
  return { done, due, missed, total, rate: due ? Math.min(100, Math.round(done / due * 100)) : null };
}
/** weekly bars for the last 8 weeks (or 6 months for monthly habits): [{from, pct|null}] */
function habitTrend(h) {
  const today = todayIso(), out = [];
  const n = h.type === 'monthly' ? 6 : 8;
  let p = h.type === 'monthly' ? today.slice(0, 8) + '01' : habitWeekStart(today);
  for (let i = 0; i < n; i++) {
    const a = p, b = h.type === 'monthly' ? addDays(addMonths(a, 1), -1) : addDays(a, 6), end = b < today ? b : today;
    let pct = null;
    if (end >= h.start) {
      if (isFlex(h)) pct = Math.min(100, Math.round(periodCount(h, a) / h.count * 100));
      else {
        let done = 0, due = 0;
        for (let d = a < h.start ? h.start : a; d <= end; d = addDays(d, 1)) { const s = habitDayStatus(h, d); if (s === 'done') { done++; if (isDueDay(h, d)) due++; } else if (s === 'missed' || (s === 'today')) due++; }
        pct = due ? Math.min(100, Math.round(done / due * 100)) : null;
      }
    }
    out.unshift({ from: a, pct });
    p = h.type === 'monthly' ? addMonths(a, -1) : addDays(a, -7);
  }
  return out;
}

/* ---------- today ---------- */
function activeHabits() { return db.habits.filter(h => !h.archived); }
/** Habits to show today: [{h, state:'open'|'done'|'skip', progress:{n,g}|null}] — grouped morning, anytime, evening. */
function habitsToday() {
  const today = todayIso(), out = [];
  for (const h of activeHabits()) {
    if (today < h.start || isPausedOn(h, today)) continue;
    const l = logOf(h.id, today);
    if (isFlex(h)) {
      const n = periodCount(h, today);
      if (n >= h.count && !(l && l.status === 'done')) continue;      // goal for this week/month already reached on another day
      out.push({ h, state: l ? l.status : 'open', progress: { n, g: h.count } });
    } else if (isDueDay(h, today) || l) out.push({ h, state: l ? l.status : 'open', progress: null });
  }
  const order = { morning: 0, '': 1, evening: 2 };
  return out.sort((a, b) => order[a.h.routine] - order[b.h.routine]);
}
function habitsTodaySummary() { const l = habitsToday(), done = l.filter(x => x.state === 'done').length; return { done, total: l.filter(x => x.state !== 'skip').length + 0, list: l }; }

/* ---------- in-app reminders (only while the app is open) ---------- */
function dueHabitReminders(nowMs) {
  const now = new Date(nowMs || Date.now()), today = isoDate(now), out = [];
  for (const x of habitsToday()) {
    const h = x.h;
    if (!h.remind || x.state !== 'open' || h.lastReminded === today) continue;
    const at = parseIsoDate(today).getTime() + (Number(h.remind.slice(0, 2)) * 60 + Number(h.remind.slice(3))) * 60000;
    if (at <= now.getTime() && now.getTime() - at < 12 * 3600 * 1000) out.push({ id: h.id, title: h.name });
  }
  return out;
}
function markHabitReminderFired(id) { const h = habitById(id); if (h) updateRecord('habits', id, { lastReminded: todayIso() }); }

function allHabitCategories() { return [...new Set(db.habits.map(h => h.category).filter(Boolean))].sort(); }
