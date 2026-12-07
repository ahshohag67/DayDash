/* DayDash — Android bridge. Only does anything inside the Android app (window.DayDashAndroid).
 * Sends the next 14 days of reminders to the phone, so notifications arrive even when the app is closed.
 * In a normal browser every function here does nothing. */
const NATIVE_DAYS = 14;
const NATIVE = (typeof window !== 'undefined' && window.DayDashAndroid && typeof window.DayDashAndroid.setReminders === 'function') ? window.DayDashAndroid : null;

/** Everything that should ring in the next NATIVE_DAYS days: [{k, at, title, body, route}] (at = ms). */
function nativeReminderList(nowMs) {
  const now = nowMs || Date.now(), today = isoDate(new Date(now)), to = addDays(today, NATIVE_DAYS), out = [];
  const add = (k, at, title, body, route) => { if (at > now && at < now + NATIVE_DAYS * 86400000) out.push({ k, at, title: String(title).slice(0, 120), body, route }); };
  for (const tk of db.tasks) {
    if (tk.done || tk.archived) continue;
    tk.remind.forEach((r, i) => { if (!r.fired) add('t|' + tk.id + '|' + i, new Date(r.at).getTime(), tk.title, t('ph_task'), 'today'); });
  }
  for (const e of db.events) {
    if (!e.remind.length) continue;
    for (const d of eventDays(e, today, to)) {
      const baseMin = e.allDay ? 9 * 60 : hmToMin(e.start);
      for (const m of e.remind) {
        const key = d + '|' + m;
        if (!e.fired.includes(key)) add('e|' + e.id + '|' + key, parseIsoDate(d).getTime() + (baseMin - m) * 60000, e.title, t('ph_event'), 'calendar');
      }
    }
  }
  for (const h of activeHabits()) {
    if (!h.remind || isFlex(h)) continue;
    for (let i = 0; i < NATIVE_DAYS; i++) {
      const d = addDays(today, i);
      if (d < h.start || isPausedOn(h, d) || !isDueDay(h, d)) continue;
      const l = logOf(h.id, d);
      if (l || (d === today && h.lastReminded === today)) continue;
      add('h|' + h.id + '|' + d, parseIsoDate(d).getTime() + (Number(h.remind.slice(0, 2)) * 60 + Number(h.remind.slice(3))) * 60000, h.name, t('ph_habit'), 'habits');
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 60);     // Android allows many alarms, but 60 is plenty
}

let nativeTimer = null;
function syncNativeReminders() {
  if (!NATIVE) return;
  clearTimeout(nativeTimer);
  nativeTimer = setTimeout(() => {
    try { NATIVE.setReminders(JSON.stringify({ lang: db.settings.lang, items: nativeReminderList() })); } catch (e) { /* bridge missing: ignore */ }
  }, 400);
}

/** Reminders the phone already showed while the app was closed: mark them fired so they are not shown twice. */
function absorbNativeFired() {
  if (!NATIVE || typeof NATIVE.takeFired !== 'function') return;
  let keys = [];
  try { keys = JSON.parse(NATIVE.takeFired() || '[]'); } catch (e) { keys = []; }
  keys.forEach(k => {
    const parts = String(k).split('|'), kind = parts[0], id = parts[1], sub = parts[2];
    if (kind === 't') { const tk = taskById(id); if (tk && tk.remind[Number(sub)] && !tk.remind[Number(sub)].fired) { markReminderFired(id, Number(sub)); addNotif('task', t('reminder_toast', { t: tk.title }), { task: id }); } }
    else if (kind === 'e') { const ev = getRecord('events', id), ek = sub + '|' + parts[3]; if (ev && !ev.fired.includes(ek)) { markEventReminderFired(id, ek); addNotif('event', t('reminder_toast', { t: ev.title }), { event: id, date: sub }); } }
    else if (kind === 'h') { const h = habitById(id); if (h) { if (sub === todayIso()) markHabitReminderFired(id); addNotif('habit', t('hb_reminder_toast', { t: h.name }), { route: 'habits' }); } }
  });
}

/** Ask Android for notification permission, send a test, open battery settings. Used by the Settings page. */
const nativeInfo = () => { if (!NATIVE || typeof NATIVE.status !== 'function') return null; try { return JSON.parse(NATIVE.status()); } catch (e) { return null; } };
