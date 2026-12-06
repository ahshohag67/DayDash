/* DayDash — Habits pages (list + detail) and the small "Habits today" block used on Today. */

const hbUi = { month: null, cat: '', showArchived: false };

function scheduleText(h) {
  if (h.type === 'weekly') return t('hb_sc_weekly_s', { n: num(h.count, 0) });
  if (h.type === 'monthly') return t('hb_sc_monthly_s', { n: num(h.count, 0) });
  if (h.type === 'days') return h.days.slice().sort((a, b) => ((a - db.settings.weekStart + 7) % 7) - ((b - db.settings.weekStart + 7) % 7)).map(dayName).join(' · ');
  return t('hb_sc_daily_s');
}
function streakUnit(h, n) { return isFlex(h) ? t(h.type === 'weekly' ? 'hb_periods_w' : 'hb_periods_m', { n: num(n, 0) }) : t('hb_days', { n: num(n, 0) }); }

function habitRow(x) {
  const h = x.h, st = habitStreaks(h), done = x.state === 'done', skipped = x.state === 'skip';
  const meta = [];
  if (x.progress) meta.push(t(h.type === 'weekly' ? 'hb_week_progress' : 'hb_month_progress', { n: num(x.progress.n, 0), g: num(x.progress.g, 0) }));
  if (st.current > 0) meta.push('🔥 ' + streakUnit(h, st.current));
  if (h.remind) meta.push(ICON.bell + ' ' + hmShow(h.remind));
  return `<div class="row habit-row ${done ? 'is-done' : ''}" style="--hc:${esc(h.color)}">
    <button class="check-btn" data-action="toggleHabit" data-id="${esc(h.id)}" aria-label="${esc(t('done'))}" aria-pressed="${done}">${done ? ICON.check : skipped ? '<span class="ring skip">–</span>' : '<span class="ring"></span>'}</button>
    <a class="row-main" href="#habit/${esc(h.id)}"><b class="${done ? 'struck' : ''}">${esc(h.name)}</b><small>${meta.length ? meta.join(' · ') : esc(scheduleText(h))}${skipped ? ' · ' + esc(t('hb_skipped')) : ''}</small></a>
    ${x.state === 'open' ? `<button class="btn tiny ghost" data-action="skipHabit" data-id="${esc(h.id)}">${esc(t('hb_skip'))}</button>` : ''}</div>`;
}
const ROUTINE_ORDER = ['morning', '', 'evening'];
function habitGroups(list) {
  const by = {}; list.forEach(x => { (by[x.h.routine] = by[x.h.routine] || []).push(x); });
  const showHeads = Object.keys(by).length > 1 || (by.morning || by.evening);
  return ROUTINE_ORDER.filter(r => by[r]).map(r => `${showHeads ? `<div class="block-head"><h2>${esc(t('rt_' + (r || 'none')))}</h2></div>` : ''}<div class="card list">${by[r].map(habitRow).join('')}</div>`).join('');
}
/** compact block for the Today page */
function habitsTodayBlock() {
  const s = habitsTodaySummary(); if (!s.list.length) return '';
  const pct = s.total ? Math.round(s.done / s.total * 100) : 0;
  return `<div class="block-head"><h2>${esc(t('habits'))}</h2><a class="muted" href="#habits">${esc(t('hb_see_all'))}</a></div>
  <div class="card habit-today"><small class="muted">${esc(t('hb_today_progress', { d: num(s.done, 0), n: num(s.total, 0) }))}</small>${progress(pct, 'var(--accent)')}</div>
  <div class="card list">${s.list.map(habitRow).join('')}</div>`;
}

function renderHabits() {
  const all = activeHabits(), cats = [...new Set(all.map(h => h.category).filter(Boolean))].sort();
  if (hbUi.cat && !cats.includes(hbUi.cat)) hbUi.cat = '';
  const today = habitsToday().filter(x => !hbUi.cat || x.h.category === hbUi.cat);
  const todayIds = new Set(today.map(x => x.h.id));
  const rest = all.filter(h => !todayIds.has(h.id) && (!hbUi.cat || h.category === hbUi.cat));
  const s = habitsTodaySummary();
  const archived = db.habits.filter(h => h.archived);
  const head = pageHead(t('habits'), '', '', `<button class="btn tiny primary" data-action="newHabit">${ICON.plus}${esc(t('new_habit'))}</button>`);
  if (!db.habits.length) return `${head}${emptyState(t('hb_empty_title'), t('hb_empty'))}
    <div class="block-head"><h2>${esc(t('hb_templates'))}</h2></div><div class="chips big"><button class="btn ghost" data-action="addTemplate" data-id="morning">${esc(t('tpl_morning_btn'))}</button><button class="btn ghost" data-action="addTemplate" data-id="evening">${esc(t('tpl_evening_btn'))}</button></div>`;
  const restRow = h => { const st = habitStreaks(h), paused = isPausedOn(h, todayIso()); return `<a class="row habit-row" href="#habit/${esc(h.id)}" style="--hc:${esc(h.color)}"><span class="hdot"></span><span class="row-main"><b>${esc(h.name)}</b><small>${esc(paused ? t('hb_paused_until', { d: fmtDate(h.pausedUntil) }) : scheduleText(h))}${st.current ? ' · 🔥 ' + esc(streakUnit(h, st.current)) : ''}</small></span></a>`; };
  return `${head}
  ${cats.length ? `<div class="view-tabs"><button class="${hbUi.cat === '' ? 'on' : ''}" data-action="habitCat" data-id="">${esc(t('v_all'))}</button>${cats.map(c => `<button class="${hbUi.cat === c ? 'on' : ''}" data-action="habitCat" data-id="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
  ${today.length ? `<div class="card habit-today"><small class="muted">${esc(t('hb_today_progress', { d: num(s.done, 0), n: num(s.total, 0) }))}</small>${progress(s.total ? Math.round(s.done / s.total * 100) : 0, 'var(--accent)')}</div>${habitGroups(today)}` : ''}
  ${rest.length ? `<div class="block-head"><h2>${esc(t('habits'))}</h2></div><div class="card list">${rest.map(restRow).join('')}</div>` : ''}
  ${archived.length ? `<div class="block-head"><h2>${esc(t('hb_archived_list'))}</h2><button class="btn tiny ghost" data-action="toggleHabitArchived">${esc(hbUi.showArchived ? '−' : num(archived.length, 0))}</button></div>${hbUi.showArchived ? `<div class="card list">${archived.map(h => `<div class="row"><span class="row-main"><b>${esc(h.name)}</b></span><button class="btn tiny ghost" data-action="unarchiveHabit" data-id="${esc(h.id)}">${esc(t('hb_unarchive'))}</button></div>`).join('')}</div>` : ''}` : ''}`;
}

function renderHabit(id) {
  const h = habitById(id);
  if (!h) return `${pageHead(t('habit'), '', 'habits')}${emptyState(t('no_match'), '')}`;
  const today = todayIso(), st = habitStreaks(h), stats = habitStats(h, 30), trend = habitTrend(h);
  if (!hbUi.month || hbUi.monthFor !== id) { hbUi.month = today.slice(0, 8) + '01'; hbUi.monthFor = id; }
  const m = hbUi.month, first = habitWeekStart(m), last = addDays(addMonths(m, 1), -1), end = addDays(habitWeekStart(last), 6);
  const heads = Array.from({ length: 7 }, (_, i) => dayName((db.settings.weekStart + i) % 7));
  let cells = '';
  for (let d = first; d <= end; d = addDays(d, 1)) {
    const s = habitDayStatus(h, d), inM = d.slice(0, 7) === m.slice(0, 7);
    cells += `<button class="cal-cell hcell s-${s} ${inM ? '' : 'dim'} ${d === today ? 'today' : ''}" ${d > today ? 'disabled' : ''} data-action="habitDay" data-id="${esc(h.id)}" data-date="${d}" aria-label="${esc(dayTitle(d) + (s === 'done' ? ' – ' + t('hb_marked_done') : s === 'skip' ? ' – ' + t('hb_marked_skip') : ''))}"><span>${num(parseIsoDate(d).getDate(), 0)}</span></button>`;
  }
  const goal = h.goal ? `<div class="card"><small class="muted">${esc(t('hb_goal_progress', { n: num(Math.min(st.current, h.goal), 0), g: num(h.goal, 0) }))}</small>${progress(Math.min(100, Math.round(st.current / h.goal * 100)), h.color)}</div>` : '';
  const hist = db.habitLogs.filter(l => l.habitId === h.id).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 15);
  const paused = h.pausedUntil && h.pausedUntil >= today;
  return `${pageHead(h.name, h.category, 'habits', `<button class="btn tiny ghost" data-action="editHabit" data-id="${esc(h.id)}">${esc(t('edit_habit'))}</button>`)}
  <p class="hint">${esc(scheduleText(h))}${h.routine ? ' · ' + esc(t('rt_' + h.routine)) : ''}${paused ? ' · ' + esc(t('hb_paused_until', { d: fmtDate(h.pausedUntil) })) : ''}</p>
  <div class="stat-grid">
    <div class="card stat"><b>${esc(streakUnit(h, st.current))}</b><small>${esc(t('hb_streak'))}</small></div>
    <div class="card stat"><b>${esc(streakUnit(h, st.best))}</b><small>${esc(t('hb_best'))}</small></div>
    <div class="card stat"><b>${stats.rate === null ? '–' : num(stats.rate, 0) + '%'}</b><small>${esc(stats.rate === null ? t('hb_no_rate') : t('hb_rate'))}</small></div>
    <div class="card stat"><b>${num(stats.total, 0)}</b><small>${esc(t('hb_total'))}${stats.missed ? ' · ' + esc(t('hb_missed')) + ' ' + num(stats.missed, 0) : ''}</small></div>
  </div>
  ${goal}
  <div class="block-head"><h2>${esc(t('hb_calendar'))}</h2></div>
  <div class="cal-nav"><button class="icon-btn" data-action="habitMonth" data-id="-1" aria-label="prev">${ICON.back}</button><b>${esc(monthTitle(m))}</b><button class="icon-btn" data-action="habitMonth" data-id="1" aria-label="next"><span class="flip">${ICON.back}</span></button></div>
  <div class="card cal-grid" style="--hc:${esc(h.color)}"><div class="cal-head">${heads.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="cal-cells">${cells}</div></div>
  <p class="hint">${esc(t('hb_tap_hint'))}</p>
  <div class="block-head"><h2>${esc(t(h.type === 'monthly' ? 'hb_trend_m' : 'hb_trend_w'))}</h2></div>
  <div class="card trend" style="--hc:${esc(h.color)}">${trend.map(b => `<div class="bar"><i style="height:${b.pct === null ? 3 : Math.max(3, b.pct)}%" class="${b.pct === null ? 'none' : ''}"></i><small>${b.pct === null ? '–' : num(b.pct, 0)}</small></div>`).join('')}</div>
  ${h.notes ? `<div class="block-head"><h2>${esc(t('notes'))}</h2></div><div class="card"><p class="note-text">${esc(h.notes)}</p></div>` : ''}
  <div class="block-head"><h2>${esc(t('hb_history'))}</h2></div>
  ${hist.length ? `<div class="card list">${hist.map(l => `<div class="row"><span class="row-main"><b>${esc(fmtDate(l.date, true))}</b></span><span class="chip ${l.status === 'done' ? '' : 'warn'}">${esc(l.status === 'done' ? t('hb_marked_done') : t('hb_marked_skip'))}</span></div>`).join('')}</div>` : `<p class="hint">${esc(t('hb_no_history'))}</p>`}`;
}
