/* DayDash — data core.
 * One JSON object in localStorage (key daydash_v1). Every record has:
 *   id, created, updated (ISO), v (record schema), links[] (reserved: connect to other apps later, e.g. CashDash).
 * Load order: this file must define everything loadDb() needs BEFORE `let db = loadDb()` runs (see bottom).
 */

const STORAGE_KEY = 'daydash_v1';
const SCHEMA = 1;
const APP_NAME = 'DayDash';

/* Collections kept in the db. Each entry: name → id prefix. */
const COLLECTIONS = { tasks: 't', projects: 'p', events: 'e', calendars: 'k', habits: 'h', habitLogs: 'l', notes: 'n', goals: 'g', sessions: 's' };
const MAIN_CAL = 'k_main';          // the built-in calendar; its name is shown in the current language

const THEMES = {
  sepia:          { kind: 'light', bg: '#f3e4cf', ac: '#9a5a2c' },
  night:          { kind: 'dark',  bg: '#1e1610', ac: '#d99a5a' },
  black:          { kind: 'dark',  bg: '#000000', ac: '#b9c9a8' },
  'morrow-dark':  { kind: 'dark',  bg: '#161c18', ac: '#c3d6a8' },
  paper:          { kind: 'light', bg: '#f3efe6', ac: '#5d7a54' },
  mist:           { kind: 'light', bg: '#e9f0ef', ac: '#4f7f7c' },
  'morrow-light': { kind: 'light', bg: '#eef0e6', ac: '#56733f' }
};
const NAV_KEYS = ['today', 'tasks', 'calendar', 'more', 'projects', 'focus', 'notes', 'search', 'habits', 'goals', 'trash', 'settings'];
const NAV_DEFAULT = ['today', 'tasks', 'calendar', 'more'];
const THEME_OPPOSITE = { night: 'sepia', black: 'sepia', 'morrow-dark': 'morrow-light', sepia: 'night', paper: 'night', mist: 'night', 'morrow-light': 'morrow-dark' };

let saveFailed = false;      // true while the last write to storage failed
let loadProblem = null;      // set when stored data was damaged (we keep a copy, never overwrite it silently)

/* ---------- small helpers (used while loading, so they live here) ---------- */

function pad2(n) { return String(n).padStart(2, '0'); }
function isoDate(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }   // local date, never UTC
function todayIso() { return isoDate(new Date()); }
function nowIso() { return new Date().toISOString(); }
function validIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number), x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d;
}
function newId(prefix) {
  const r = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join('') : Math.random().toString(16).slice(2, 10);
  return prefix + Date.now().toString(36) + r;
}
const cleanText = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max) : '');

function makeRecordRaw(coll, fields) { const now = nowIso(); return Object.assign({ id: newId(COLLECTIONS[coll]), created: now, updated: now, v: SCHEMA, links: [] }, fields); }

function freshDb() {
  const d = { v: SCHEMA, created: nowIso(), settings: { lang: 'en', theme: 'sepia', nav: NAV_DEFAULT.slice(), motion: 'on', weekStart: 6, workStart: '09:00', workEnd: '17:00', showTasksInCalendar: true, focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4, dailyGoal: 120, weeklyGoal: 600, pin: null, lastBackup: null }, trash: [] };
  for (const c in COLLECTIONS) d[c] = [];
  d.calendars.push(Object.assign(makeRecordRaw('calendars', { name: '', color: PALETTE[0], hidden: false }), { id: MAIN_CAL }));
  return d;
}

/* ---------- loading & cleaning ---------- */

function normalizeSettings(s) {
  const def = freshDb().settings, o = (s && typeof s === 'object') ? s : {};
  const out = Object.assign({}, def);
  out.lang = o.lang === 'bn' ? 'bn' : 'en';
  out.theme = (THEMES[o.theme] || o.theme === 'system') ? o.theme : def.theme;
  out.nav = (Array.isArray(o.nav) && o.nav.length === 4 && o.nav.every(k => NAV_KEYS.includes(k)) && new Set(o.nav).size === 4 && (o.nav.includes('more') || o.nav.includes('settings'))) ? o.nav.slice() : NAV_DEFAULT.slice();
  out.motion = o.motion === 'off' ? 'off' : 'on';
  out.weekStart = [0, 1, 6].includes(o.weekStart) ? o.weekStart : def.weekStart;
  out.workStart = validHm(o.workStart) ? o.workStart : def.workStart;
  out.workEnd = validHm(o.workEnd) && o.workEnd > out.workStart ? o.workEnd : (out.workStart < def.workEnd ? def.workEnd : '23:59');
  out.showTasksInCalendar = o.showTasksInCalendar !== false;
  const num = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi) ? v : d;
  out.focusMin = num(o.focusMin, 1, 240, def.focusMin); out.breakMin = num(o.breakMin, 0, 60, def.breakMin); out.longBreakMin = num(o.longBreakMin, 0, 120, def.longBreakMin);
  out.longEvery = num(o.longEvery, 2, 12, def.longEvery); out.dailyGoal = num(o.dailyGoal, 0, 1440, def.dailyGoal); out.weeklyGoal = num(o.weeklyGoal, 0, 10080, def.weeklyGoal);
  out.pin = (typeof o.pin === 'string' && /^sha256:[0-9a-f]{64}$/.test(o.pin)) ? o.pin : null;
  out.lastBackup = Number.isFinite(o.lastBackup) ? o.lastBackup : null;
  return out;
}

/** Make any loaded object safe: arrays exist, records are objects with unique ids, text is clean. Never throws. */
function normalizeDb(data) {
  const d = freshDb();
  if (!data || typeof data !== 'object' || Array.isArray(data)) return d;
  d.created = typeof data.created === 'string' ? data.created : d.created;
  d.settings = normalizeSettings(data.settings);
  const seen = new Set();
  const fixRec = (r, prefix) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    const rec = Object.assign({}, r);
    if (typeof rec.id !== 'string' || !rec.id || seen.has(rec.id)) rec.id = newId(prefix);
    seen.add(rec.id);
    rec.created = typeof rec.created === 'string' ? rec.created : nowIso();
    rec.updated = typeof rec.updated === 'string' ? rec.updated : rec.created;
    rec.v = Number.isFinite(rec.v) ? rec.v : SCHEMA;
    rec.links = Array.isArray(rec.links) ? rec.links.filter(x => x && typeof x === 'object').slice(0, 50) : [];
    return rec;
  };
  for (const c in COLLECTIONS) {
    const arr = Array.isArray(data[c]) ? data[c] : [];
    d[c] = arr.map(r => fixRec(r, COLLECTIONS[c])).filter(Boolean);
    if (SANITIZERS[c]) { d[c].forEach(SANITIZERS[c]); if (KEEP[c]) d[c] = d[c].filter(KEEP[c]); }
  }
  if (!d.calendars.length || !d.calendars.some(c => c.id === MAIN_CAL)) d.calendars.unshift(Object.assign(makeRecordRaw('calendars', { name: '', color: PALETTE[0], hidden: false }), { id: MAIN_CAL }));
  const calIds = new Set(d.calendars.map(c => c.id)); d.events.forEach(e => { if (!calIds.has(e.calendarId)) e.calendarId = MAIN_CAL; });
  const hIds = new Set(d.habits.map(h => h.id)), logSeen = new Set();
  d.habitLogs = d.habitLogs.filter(l => { const k = l.habitId + '|' + l.date; if (!hIds.has(l.habitId) || logSeen.has(k)) return false; logSeen.add(k); return true; });   // no orphan or double logs
  const ids = new Set(d.tasks.map(x => x.id));
  d.tasks.forEach(x => { if (x.parentId && (!ids.has(x.parentId) || x.parentId === x.id)) x.parentId = null; });   // orphan / self-parent → top level
  d.trash = (Array.isArray(data.trash) ? data.trash : []).filter(x => x && COLLECTIONS[x.coll] && x.rec && typeof x.rec === 'object' && typeof x.rec.id === 'string')
    .map(x => { const o = { coll: x.coll, rec: x.rec, deleted: typeof x.deleted === 'string' ? x.deleted : nowIso() }; if (x.coll === 'habits' && Array.isArray(x.logs)) o.logs = x.logs.filter(l => l && typeof l === 'object' && validIsoDate(l.date)).slice(0, 5000); return o; }).slice(0, 2000);
  return d;
}

const validHm = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const validLocalDt = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(s) && validIsoDate(s.slice(0, 10));
const intOrNull = (v, max) => (Number.isFinite(v) && v >= 0 && v <= max) ? Math.round(v) : null;
const REPEAT_UNITS = ['day', 'week', 'month', 'year'];

function sanitizeRepeat(r) {
  if (!r || typeof r !== 'object' || !REPEAT_UNITS.includes(r.every)) return null;
  const out = { every: r.every, interval: Number.isInteger(r.interval) && r.interval >= 1 && r.interval <= 365 ? r.interval : 1 };
  if (r.every === 'week' && Array.isArray(r.days)) out.days = [...new Set(r.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return out;
}

function sanitizeTask(t) {
  t.title = cleanText(t.title, 300);
  t.notes = cleanText(t.notes, 5000);
  t.done = !!t.done;
  t.doing = t.done ? false : !!t.doing;
  t.doneAt = t.done ? (typeof t.doneAt === 'string' ? t.doneAt : t.updated) : null;
  t.due = validIsoDate(t.due) ? t.due : null;
  t.dueTime = t.due && validHm(t.dueTime) ? t.dueTime : null;
  t.start = validIsoDate(t.start) ? t.start : null;
  t.priority = [0, 1, 2, 3].includes(t.priority) ? t.priority : 0;
  t.archived = !!t.archived;
  t.category = cleanText(t.category, 40).trim();
  t.tags = [...new Set((Array.isArray(t.tags) ? t.tags : []).map(x => cleanText(x, 30).trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 20);
  t.projectId = typeof t.projectId === 'string' && t.projectId ? t.projectId : null;
  t.goalId = typeof t.goalId === 'string' && t.goalId ? t.goalId : null;
  t.parentId = typeof t.parentId === 'string' && t.parentId ? t.parentId : null;
  t.checklist = (Array.isArray(t.checklist) ? t.checklist : []).filter(c => c && typeof c === 'object').slice(0, 100)
    .map(c => ({ id: typeof c.id === 'string' && c.id ? c.id : newId('c'), text: cleanText(c.text, 200), done: !!c.done })).filter(c => c.text);
  t.repeat = sanitizeRepeat(t.repeat);
  t.estimate = intOrNull(t.estimate, 99999);
  t.actual = intOrNull(t.actual, 99999);
  t.postponed = intOrNull(t.postponed, 9999) || 0;
  t.remind = (Array.isArray(t.remind) ? t.remind : []).filter(r => r && validLocalDt(r.at)).slice(0, 10).map(r => ({ at: r.at, fired: !!r.fired }));
}

const PALETTE = ['#9a5a2c', '#c97a38', '#8a6a14', '#6b7f3a', '#3f7f7c', '#4f6fa0', '#7a5aa0', '#a04f6a', '#6b5a4a'];
const validColor = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const EVENT_REMINDS = [0, 10, 30, 60, 120, 1440, 2880];     // minutes before

function sanitizeEvent(e) {
  e.title = cleanText(e.title, 300).trim();
  e.notes = cleanText(e.notes, 5000);
  e.location = cleanText(e.location, 200);
  e.allDay = !!e.allDay;
  e.start = validHm(e.start) ? e.start : null;
  e.end = validHm(e.end) && e.start && e.end > e.start ? e.end : null;
  if (!e.start) e.allDay = true;
  if (e.allDay) { e.start = null; e.end = null; }
  e.endDate = validIsoDate(e.endDate) && e.endDate > e.date ? e.endDate : null;
  e.repeat = e.endDate ? null : sanitizeRepeat(e.repeat);
  e.until = e.repeat && validIsoDate(e.until) && e.until >= e.date ? e.until : null;
  e.exceptions = [...new Set((Array.isArray(e.exceptions) ? e.exceptions : []).filter(validIsoDate))].slice(0, 500);
  e.remind = [...new Set((Array.isArray(e.remind) ? e.remind : []).filter(m => EVENT_REMINDS.includes(m)))].sort((a, b) => a - b);
  e.fired = (Array.isArray(e.fired) ? e.fired : []).filter(x => typeof x === 'string' && x.length < 40).slice(-60);
  e.calendarId = typeof e.calendarId === 'string' && e.calendarId ? e.calendarId : MAIN_CAL;
}
function sanitizeCalendar(c) { c.name = cleanText(c.name, 40).trim(); c.color = validColor(c.color) ? c.color : PALETTE[0]; c.hidden = !!c.hidden; }
const PROJECT_STATUS = ['active', 'paused', 'done'];
function sanitizeProject(p) {
  p.name = cleanText(p.name, 100).trim(); p.notes = cleanText(p.notes, 5000); p.color = validColor(p.color) ? p.color : PALETTE[0];
  p.status = PROJECT_STATUS.includes(p.status) ? p.status : 'active'; p.group = cleanText(p.group, 40).trim();
  p.deadline = validIsoDate(p.deadline) ? p.deadline : null; p.archived = !!p.archived;
  p.milestones = (Array.isArray(p.milestones) ? p.milestones : []).filter(m => m && typeof m === 'object').slice(0, 50)
    .map(m => ({ id: typeof m.id === 'string' && m.id ? m.id : newId('m'), text: cleanText(m.text, 200).trim(), date: validIsoDate(m.date) ? m.date : null, done: !!m.done })).filter(m => m.text);
}
function sanitizeGoal(g) {
  g.title = cleanText(g.title, 200).trim(); g.notes = cleanText(g.notes, 5000);
  g.target = validIsoDate(g.target) ? g.target : null; g.status = PROJECT_STATUS.includes(g.status) ? g.status : 'active';
  g.manual = intOrNull(g.manual, 100); g.archived = !!g.archived;
}
const HABIT_TYPES = ['daily', 'days', 'weekly', 'monthly'];
const HABIT_ROUTINES = ['', 'morning', 'evening'];
function sanitizeHabit(h) {
  h.name = cleanText(h.name, 100).trim(); h.notes = cleanText(h.notes, 2000); h.category = cleanText(h.category, 40).trim();
  h.color = validColor(h.color) ? h.color : PALETTE[0];
  h.routine = HABIT_ROUTINES.includes(h.routine) ? h.routine : '';
  h.type = HABIT_TYPES.includes(h.type) ? h.type : 'daily';
  h.days = [...new Set((Array.isArray(h.days) ? h.days : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (h.type === 'days' && !h.days.length) h.type = 'daily';
  const maxCount = h.type === 'weekly' ? 7 : 31;
  h.count = Number.isInteger(h.count) && h.count >= 1 && h.count <= maxCount ? h.count : (h.type === 'monthly' ? 4 : 3);
  h.start = validIsoDate(h.start) ? h.start : isoDate(new Date());
  h.remind = validHm(h.remind) ? h.remind : null;
  h.lastReminded = validIsoDate(h.lastReminded) ? h.lastReminded : null;
  h.pausedFrom = validIsoDate(h.pausedFrom) ? h.pausedFrom : null;
  h.pausedUntil = validIsoDate(h.pausedUntil) && h.pausedFrom && h.pausedUntil >= h.pausedFrom ? h.pausedUntil : null;
  if (!h.pausedUntil) h.pausedFrom = null;
  h.goal = Number.isInteger(h.goal) && h.goal >= 1 && h.goal <= 3650 ? h.goal : null;
  h.archived = !!h.archived;
}
function sanitizeHabitLog(l) {
  l.habitId = typeof l.habitId === 'string' ? l.habitId : '';
  l.status = l.status === 'skip' ? 'skip' : 'done';
  l.note = cleanText(l.note, 300);
}
const NOTE_KINDS = ['note', 'daily', 'journal'];
const LINK_COLLS = ['tasks', 'projects', 'goals', 'habits', 'events', 'notes'];
function sanitizeNote(n) {
  n.title = cleanText(n.title, 200).trim(); n.body = cleanText(n.body, 100000);
  n.folder = cleanText(n.folder, 40).trim();
  n.tags = [...new Set((Array.isArray(n.tags) ? n.tags : []).map(x => cleanText(x, 30).trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 20);
  n.kind = NOTE_KINDS.includes(n.kind) ? n.kind : 'note';
  n.date = validIsoDate(n.date) ? n.date : null;
  n.pinned = !!n.pinned; n.fav = !!n.fav; n.archived = !!n.archived;
  n.versions = (Array.isArray(n.versions) ? n.versions : []).filter(v => v && typeof v === 'object' && typeof v.at === 'string')
    .map(v => ({ at: v.at.slice(0, 30), title: cleanText(v.title, 200), body: cleanText(v.body, 100000) })).slice(-10);
  n.links = (Array.isArray(n.links) ? n.links : []).filter(l => l && LINK_COLLS.includes(l.coll) && typeof l.id === 'string' && l.id).map(l => ({ coll: l.coll, id: l.id })).slice(0, 50);
}
const SESSION_MODES = ['pomodoro', 'custom', 'stopwatch', 'countdown', 'manual'];
function sanitizeSession(s) {
  const okStart = typeof s.start === 'string' && /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(s.start) && validIsoDate(s.start.slice(0, 10));
  s.start = okStart ? s.start : null;
  s.date = okStart ? s.start.slice(0, 10) : (validIsoDate(s.date) ? s.date : null);
  s.seconds = Number.isInteger(s.seconds) && s.seconds >= 1 ? Math.min(s.seconds, 86400) : 0;      // 0 → dropped on load
  s.planned = Number.isInteger(s.planned) && s.planned >= 0 ? Math.min(s.planned, 86400) : 0;
  s.mode = SESSION_MODES.includes(s.mode) ? s.mode : 'manual';
  s.completed = s.completed !== false;
  s.taskId = typeof s.taskId === 'string' && s.taskId ? s.taskId : null;
  s.note = cleanText(s.note, 500);
  s.tags = [...new Set((Array.isArray(s.tags) ? s.tags : []).map(x => cleanText(x, 30).trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 10);
}
const SANITIZERS = { sessions: sanitizeSession, notes: sanitizeNote, tasks: sanitizeTask, events: sanitizeEvent, calendars: sanitizeCalendar, projects: sanitizeProject, goals: sanitizeGoal, habits: sanitizeHabit, habitLogs: sanitizeHabitLog };
/** records that cannot be repaired are dropped on load */
const KEEP = { events: e => validIsoDate(e.date) && !!e.title, projects: p => !!p.name, goals: g => !!g.title, calendars: () => true, habits: h => !!h.name, notes: n => !!(n.title || n.body), sessions: s => !!s.date && s.seconds > 0, habitLogs: l => validIsoDate(l.date) && !!l.habitId };

function loadDb() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshDb();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    return normalizeDb(parsed);
  } catch (e) {
    if (raw) {                                   // damaged: keep an untouched copy, start empty, tell the user
      const key = STORAGE_KEY + '_corrupt_' + Date.now();
      try { localStorage.setItem(key, raw); } catch (e2) { /* storage full: still do not overwrite the original silently */ }
      loadProblem = { raw, key };   // the copy under `key` is never touched again
    }
    return freshDb();
  }
}

/* IMPORTANT: everything loadDb() needs is defined above. Do not move this line up. */
let db = loadDb();

/* ---------- saving ---------- */

function saveDb() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    saveFailed = false;
    if (typeof syncNativeReminders === 'function') syncNativeReminders();      // Android app only
    return true;
  } catch (e) {
    saveFailed = true;
    return false;
  }
}

/* ---------- records ---------- */

function makeRecord(coll, fields) {
  const now = nowIso();
  const clean = {}; for (const k in fields) if (fields[k] !== undefined && k !== 'id' && k !== 'created' && k !== 'updated') clean[k] = fields[k];   // new record: always a new id and fresh dates
  return Object.assign({ id: newId(COLLECTIONS[coll]), created: now, updated: now, v: SCHEMA, links: [] }, clean);
}
function getRecord(coll, id) { return db[coll].find(r => r.id === id) || null; }
function addRecord(coll, fields) {
  const rec = makeRecord(coll, fields);
  if (SANITIZERS[coll]) SANITIZERS[coll](rec);
  db[coll].push(rec);
  saveDb();
  return rec;
}
function updateRecord(coll, id, patch) {
  const rec = getRecord(coll, id);
  if (!rec) return null;
  Object.assign(rec, patch, { updated: nowIso() });
  if (SANITIZERS[coll]) SANITIZERS[coll](rec);
  saveDb();
  return rec;
}
/** Delete = move to trash (recoverable). */
function trashRecord(coll, id) {
  const i = db[coll].findIndex(r => r.id === id);
  if (i < 0) return false;
  const [rec] = db[coll].splice(i, 1);
  db.trash.push({ coll, rec, deleted: nowIso() });
  saveDb();
  return true;
}
function restoreFromTrash(id) {
  const i = db.trash.findIndex(x => x.rec.id === id);
  if (i < 0) return false;
  const [x] = db.trash.splice(i, 1);
  db[x.coll].push(x.rec);
  if (x.coll === 'habits' && Array.isArray(x.logs)) x.logs.forEach(l => { if (!db.habitLogs.some(o => o.habitId === l.habitId && o.date === l.date)) db.habitLogs.push(l); });
  saveDb();
  return true;
}
function emptyTrash() { db.trash = []; saveDb(); }

/* ---------- tasks ---------- */

const TASK_DEFAULTS = { title: '', notes: '', done: false, doing: false, doneAt: null, due: null, dueTime: null, start: null, priority: 0, archived: false, category: '', tags: [], projectId: null, goalId: null, parentId: null, checklist: [], repeat: null, estimate: null, actual: null, postponed: 0, remind: [] };

function addDays(iso, n) { const d = parseIsoDate(iso); d.setDate(d.getDate() + n); return isoDate(d); }
function parseIsoDate(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
function daysBetween(a, b) { return Math.round((parseIsoDate(b) - parseIsoDate(a)) / 86400000); }
/** Add months, clamping to the end of the month (31 Jan + 1 month = 28/29 Feb). */
function addMonths(iso, n) {
  const d = parseIsoDate(iso), day = d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last));
  return isoDate(t);
}
/** The date after `iso` for a repeat rule. */
function nextDue(iso, rep) {
  if (rep.every === 'day') return addDays(iso, rep.interval);
  if (rep.every === 'week') {
    if (rep.days && rep.days.length) { for (let i = 1; i <= 7; i++) { const c = addDays(iso, i); if (rep.days.includes(parseIsoDate(c).getDay())) return c; } }
    return addDays(iso, 7 * rep.interval);
  }
  if (rep.every === 'month') return addMonths(iso, rep.interval);
  return addMonths(iso, 12 * rep.interval);
}

function taskById(id) { return getRecord('tasks', id); }
function subtasksOf(id) { return db.tasks.filter(t => t.parentId === id); }
function isOverdue(t, today) { today = today || todayIso(); return !t.done && !!t.due && t.due < today; }
/** 0..100 from subtasks if any, else from checklist; null if neither. */
function taskProgress(t) {
  const subs = subtasksOf(t.id);
  if (subs.length) return Math.round(100 * subs.filter(s => s.done).length / subs.length);
  if (t.checklist.length) return Math.round(100 * t.checklist.filter(c => c.done).length / t.checklist.length);
  return null;
}

function createTask(fields) {
  const f = Object.assign({}, TASK_DEFAULTS, fields);
  if (!cleanText(f.title, 300).trim()) return null;
  f.title = f.title.trim();
  if (f.parentId) { const p = taskById(f.parentId); if (!p || p.parentId) f.parentId = null; }   // one level of subtasks only
  return addRecord('tasks', f);
}
function editTask(id, patch) {
  const t = taskById(id); if (!t) return null;
  if ('title' in patch && !cleanText(patch.title, 300).trim()) return null;
  if ('title' in patch) patch.title = patch.title.trim();
  if ('parentId' in patch) { const p = patch.parentId && taskById(patch.parentId); if (!p || p.parentId || patch.parentId === id || subtasksOf(id).length) patch.parentId = null; }
  return updateRecord('tasks', id, patch);
}

/** Tick / untick. Completing a repeating task creates the next one. Returns {task, next}. */
function completeTask(id, done) {
  const t = taskById(id); if (!t) return null;
  const was = t.done;
  updateRecord('tasks', id, { done: !!done, doneAt: done ? nowIso() : null, doing: false });
  let next = null;
  if (done && !was && t.repeat && !t.parentId) {
    const today = todayIso();
    let due = t.due || today;
    due = nextDue(due, t.repeat);
    for (let i = 0; i < 1000 && due < today; i++) due = nextDue(due, t.repeat);
    const shift = t.due ? daysBetween(t.due, due) : null;
    const f = Object.assign({}, t, { id: undefined, created: undefined, updated: undefined, done: false, doing: false, doneAt: null, due, start: t.start && shift !== null ? addDays(t.start, shift) : null, postponed: 0,
      checklist: t.checklist.map(c => ({ text: c.text, done: false })),
      remind: shift === null ? [] : t.remind.map(r => ({ at: addDays(r.at.slice(0, 10), shift) + r.at.slice(10), fired: false })) });
    delete f.id; delete f.created; delete f.updated;
    next = createTask(f);
    if (next) subtasksOf(id).forEach(s => createTask(Object.assign({}, s, { id: undefined, created: undefined, updated: undefined, parentId: next.id, done: false, doing: false, doneAt: null, due: null, remind: [] })));
  } else if (done && !t.parentId) {
    // finishing the parent finishes nothing else; subtasks stay as they are
  }
  return { task: taskById(id), next };
}
function setDoing(id, doing) { return editTask(id, { doing: !!doing, done: false, doneAt: null }); }
function duplicateTask(id) {
  const t = taskById(id); if (!t) return null;
  const copy = createTask(Object.assign({}, t, { id: undefined, created: undefined, updated: undefined, title: t.title, done: false, doing: false, doneAt: null, archived: false, postponed: 0, checklist: t.checklist.map(c => ({ text: c.text, done: false })), remind: t.remind.map(r => ({ at: r.at, fired: false })), parentId: t.parentId }));
  if (copy) subtasksOf(id).forEach(s => createTask(Object.assign({}, s, { id: undefined, created: undefined, updated: undefined, parentId: copy.id, done: false, doing: false, doneAt: null })));
  return copy;
}
/** Move the due date: 'tomorrow' | 'week' (+7 days) | an ISO date. Counts as a postponement. */
function postponeTask(id, to) {
  const t = taskById(id); if (!t) return null;
  const today = todayIso();
  const target = to === 'tomorrow' ? addDays(today, 1) : to === 'week' ? addDays(today, 7) : (validIsoDate(to) ? to : null);
  if (!target) return null;
  const shift = t.due ? daysBetween(t.due, target) : null;
  return editTask(id, { due: target, postponed: t.postponed + 1, remind: shift === null ? t.remind : t.remind.map(r => ({ at: addDays(r.at.slice(0, 10), shift) + r.at.slice(10), fired: false })) });
}
function archiveTask(id, on) { return editTask(id, { archived: on !== false }); }

/** Delete = trash. A parent takes its subtasks along; restoring the parent brings them back. */
function trashTask(id) {
  const kids = subtasksOf(id).map(k => k.id);
  kids.forEach(k => trashRecord('tasks', k));
  return trashRecord('tasks', id);
}
function restoreTask(id) {
  const ok = restoreFromTrash(id);
  if (ok) db.trash.filter(x => x.coll === 'tasks' && x.rec.parentId === id).map(x => x.rec.id).forEach(k => restoreFromTrash(k));
  return ok;
}

/* Views and filters */
function allTags() { return [...new Set(db.tasks.flatMap(t => t.tags))].sort(); }
function allCategories() { return [...new Set(db.tasks.map(t => t.category).filter(Boolean))].sort(); }
/**
 * opts: { view: 'inbox'|'today'|'upcoming'|'overdue'|'all'|'doing'|'done'|'archived', q, priority, tag, category }
 * Subtasks are shown inside their parent, so they are not listed on their own (except in search).
 */
function filterTasks(opts = {}) {
  const today = todayIso(), view = opts.view || 'all', q = (opts.q || '').trim().toLowerCase();
  let list = db.tasks.filter(t => q ? true : !t.parentId);
  list = list.filter(t => {
    if (view === 'archived') return t.archived;
    if (t.archived) return false;
    switch (view) {
      case 'inbox': return !t.done && !t.due && !t.category && !t.tags.length;
      case 'today': return !t.done && !!t.due && t.due <= today;
      case 'upcoming': return !t.done && !!t.due && t.due > today;
      case 'overdue': return isOverdue(t, today);
      case 'doing': return t.doing && !t.done;
      case 'done': return t.done;
      default: return true;
    }
  });
  if (opts.priority !== undefined && opts.priority !== '' && opts.priority !== null) list = list.filter(t => t.priority === Number(opts.priority));
  if (opts.tag) list = list.filter(t => t.tags.includes(opts.tag));
  if (opts.category) list = list.filter(t => t.category === opts.category);
  if (opts.project) list = list.filter(t => t.projectId === opts.project);
  if (q) list = list.filter(t => (t.title + ' ' + t.notes + ' ' + t.tags.join(' ') + ' ' + t.category + ' ' + t.checklist.map(c => c.text).join(' ')).toLowerCase().includes(q));
  const pri = t => 4 - t.priority;
  return list.sort((a, b) => (a.done - b.done) || ((a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0) || (pri(a) - pri(b)) || (a.created < b.created ? 1 : -1));
}
function inboxTasks() { return filterTasks({ view: 'inbox' }); }
/** Counts for the view tabs. */
function viewCounts() { const c = {}; for (const v of ['today', 'upcoming', 'overdue', 'all', 'doing', 'done', 'archived']) c[v] = filterTasks({ view: v }).length; return c; }

/* In-app reminders: returns reminders that are due now and not shown yet. */
function dueReminders(nowMs) {
  const now = new Date(nowMs || Date.now()), nowKey = `${isoDate(now)}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const out = [];
  for (const t of db.tasks) if (!t.done && !t.archived) t.remind.forEach((r, i) => { if (!r.fired && r.at <= nowKey) out.push({ id: t.id, index: i, at: r.at, title: t.title }); });
  return out;
}
function markReminderFired(id, index) { const t = taskById(id); if (!t || !t.remind[index]) return; const remind = t.remind.map((r, i) => i === index ? { at: r.at, fired: true } : r); updateRecord('tasks', id, { remind }); }

/* Bulk edit: patch many tasks at once. */
function bulkEdit(ids, patch) { let n = 0; for (const id of ids) if (editTask(id, Object.assign({}, patch))) n++; return n; }
function bulkTrash(ids) { let n = 0; for (const id of ids) if (trashTask(id)) n++; return n; }

/* CSV export / import */
const CSV_COLS = ['title', 'notes', 'done', 'due', 'priority', 'category', 'tags', 'estimate'];
const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };   // leading = + - @ made harmless for spreadsheets
function exportTasksCsv() {
  const rows = db.tasks.filter(t => !t.parentId).map(t => [t.title, t.notes, t.done ? 'yes' : 'no', t.due || '', t.priority, t.category, t.tags.join(' '), t.estimate ?? ''].map(csvCell).join(','));
  return '﻿' + [CSV_COLS.join(','), ...rows].join('\r\n');
}
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
/** Plan a CSV import (changes nothing). Needs a header row with at least `title`. */
function planTaskImport(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { ok: false, reason: 'empty' };
  const head = rows[0].map(h => h.trim().toLowerCase());
  const col = n => head.indexOf(n);
  if (col('title') < 0) return { ok: false, reason: 'no_title' };
  if (rows.length > 5001) return { ok: false, reason: 'too_big' };
  const items = [], skipped = [];
  rows.slice(1).forEach((r, i) => {
    const get = n => (col(n) >= 0 ? (r[col(n)] || '').trim() : '');
    const title = get('title').replace(/^'(?=[=+\-@])/, '');
    if (!title) { skipped.push(i + 2); return; }
    const due = get('due');
    const pr = Number(get('priority'));
    items.push({ title, notes: get('notes').replace(/^'(?=[=+\-@])/, ''), done: /^(yes|true|1|done)$/i.test(get('done')), due: validIsoDate(due) ? due : null, priority: [0, 1, 2, 3].includes(pr) ? pr : 0, category: get('category'), tags: get('tags').split(/[\s;]+/).filter(Boolean), estimate: get('estimate') === '' ? null : Number(get('estimate')) });
  });
  return { ok: true, items, skipped };
}
function applyTaskImport(items) { let n = 0; for (const it of items) if (createTask(Object.assign({}, it, { doneAt: it.done ? nowIso() : null }))) n++; return n; }

/* ---------- backup file ---------- */

function buildBackup() {
  const out = { app: APP_NAME, schema: SCHEMA, exportedAt: nowIso() };
  Object.assign(out, JSON.parse(JSON.stringify(db)));
  out.settings.pin = null;                 // the PIN never goes into a file
  return out;
}

/** Check a parsed backup. Returns {ok, db, counts} or {ok:false, reason}. Nothing is changed. */
function validateBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, reason: 'format' };
  if (data.app && data.app !== APP_NAME) return { ok: false, reason: 'other_app' };
  if (!data.app && !data.settings) return { ok: false, reason: 'format' };
  if (Number.isFinite(data.schema) && data.schema > SCHEMA) return { ok: false, reason: 'newer' };
  for (const c in COLLECTIONS) if (data[c] !== undefined && !Array.isArray(data[c])) return { ok: false, reason: 'invalid', field: c };
  for (const c in COLLECTIONS) for (const r of (data[c] || [])) if (!r || typeof r !== 'object' || Array.isArray(r)) return { ok: false, reason: 'invalid', field: c };
  const next = normalizeDb(data);
  const counts = {}; for (const c in COLLECTIONS) counts[c] = next[c].length;
  return { ok: true, db: next, counts };
}
