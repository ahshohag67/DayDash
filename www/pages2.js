/* DayDash — Calendar, Projects and Goals pages. */

const calUi = { mode: 'month', date: todayIso(), q: '' };
const pjUi = { tab: 'list' };

function weekStartOf(iso) { const d = parseIsoDate(iso), diff = (d.getDay() - db.settings.weekStart + 7) % 7; return addDays(iso, -diff); }
function monthTitle(iso) { const d = parseIsoDate(iso); return monthName(d.getMonth()) + ' ' + new Intl.NumberFormat(LANG === 'bn' ? 'bn-BD' : 'en-IN', { useGrouping: false }).format(d.getFullYear()); }
function dayTitle(iso, short) { const d = parseIsoDate(iso); return dayName(d.getDay()) + ', ' + num(d.getDate(), 0) + ' ' + monthName(d.getMonth()) + (short ? '' : ' ' + new Intl.NumberFormat(LANG === 'bn' ? 'bn-BD' : 'en-IN', { useGrouping: false }).format(d.getFullYear())); }
const hmShow = s => s ? (LANG === 'bn' ? num(Number(s.slice(0, 2)), 0).padStart(1, '০') + ':' + s.slice(3) : s) : '';

function eventRow(item) {
  const e = item.ev, cal = calendarById(e.calendarId);
  const time = e.allDay ? t('ev_all_day') : hmShow(e.start) + (e.end ? '–' + hmShow(e.end) : '');
  const conflicts = e.start ? conflictsFor(item.date, e.start, e.end, e.id) : [];
  const chips = [];
  if (conflicts.length) chips.push(`<span class="chip bad">${esc(t('ev_conflict_chip'))}</span>`);
  if (e.start && outsideWorkingHours(e.start, e.end)) chips.push(`<span class="chip">${esc(t('ev_outside'))}</span>`);
  if (e.repeat) chips.push(`<span class="chip">${ICON.repeat}</span>`);
  if (e.remind.length) chips.push(`<span class="chip">${ICON.bell}</span>`);
  if (item.multi) chips.push(`<span class="chip">${esc(fmtDate(e.date))} → ${esc(fmtDate(e.endDate))}</span>`);
  return `<div class="row ev-row"><span class="ev-bar" style="background:${esc(cal.color)}"></span>
    <button class="row-main row-btn-text" data-action="openEvent" data-id="${esc(e.id)}" data-date="${esc(item.date)}"><b>${esc(e.title)}</b><small>${esc(time)}${e.location ? ' · ' + esc(e.location) : ''}</small>${chips.length ? `<span class="chips">${chips.join('')}</span>` : ''}</button></div>`;
}
function dayItems(date, withTasks) {
  const ev = eventsOn(date), tk = withTasks && db.settings.showTasksInCalendar ? tasksOn(date) : [];
  return { ev, tk, empty: !ev.length && !tk.length };
}
function dayBlock(date, opts = {}) {
  const { ev, tk, empty } = dayItems(date, true);
  const head = opts.head ? `<div class="block-head"><h2>${esc(dayTitle(date, true))}</h2><small class="muted">${date === todayIso() ? esc(t('cal_today')) : ''}</small></div>` : '';
  if (empty) return head + (opts.showEmpty ? `<p class="hint">${esc(t('no_events'))}</p>` : '');
  return head + `<div class="card list">${ev.map(eventRow).join('')}${tk.map(taskRow).join('')}</div>`;
}

function renderCalendar() {
  const d = calUi.date, today = todayIso(), m = calUi.mode;
  const step = m === 'month' ? 'month' : m === 'week' ? 'week' : m === 'day' ? 'day' : 'week';
  let title = m === 'month' ? monthTitle(d) : m === 'week' ? fmtDate(weekStartOf(d)) + ' – ' + fmtDate(addDays(weekStartOf(d), 6)) : m === 'day' ? dayTitle(d) : fmtDate(d) + ' →';
  const head = pageHead(t('nav_calendar'), '', '', `<span class="head-actions"><button class="icon-btn" data-action="openCalendars" aria-label="${esc(t('calendars_manage'))}">${ICON.tag}</button><button class="btn tiny primary" data-action="newEvent" data-date="${esc(d)}">${ICON.plus}${esc(t('new_event'))}</button></span>`);
  const tabs = `<div class="seg small cal-modes" data-calmode>${['month', 'week', 'day', 'agenda'].map(x => `<button data-value="${x}" class="${m === x ? 'on' : ''}">${esc(t('cal_' + x))}</button>`).join('')}</div>`;
  const nav = `<div class="cal-nav"><button class="icon-btn" data-action="calPrev" data-step="${step}" aria-label="prev">${ICON.back}</button><b>${esc(title)}</b><button class="icon-btn" data-action="calNext" data-step="${step}" aria-label="next"><span class="flip">${ICON.back}</span></button><button class="btn tiny ghost" data-action="calToday">${esc(t('cal_today'))}</button></div>`;
  const search = `<div class="searchbar"><span>${ICON.search}</span><input id="calSearch" type="search" value="${esc(calUi.q)}" placeholder="${esc(t('search_events'))}" aria-label="${esc(t('search_events'))}"></div>`;
  let body = '';
  if (calUi.q.trim()) {
    const found = searchEvents(calUi.q);
    body = found.length ? `<div class="card list">${found.slice(0, 100).map(e => eventRow({ ev: e, date: e.date, multi: !!e.endDate })).join('')}</div>` : emptyState(t('no_match'), '');
  } else if (m === 'month') {
    const first = d.slice(0, 8) + '01', start = weekStartOf(first), last = addDays(addMonths(first, 1), -1), end = addDays(weekStartOf(last), 6);
    const marks = dayMarks(start, end);
    const heads = Array.from({ length: 7 }, (_, i) => dayName((db.settings.weekStart + i) % 7));
    let cells = '';
    for (let c = start; c <= end; c = addDays(c, 1)) {
      const mk = marks[c], inMonth = c.slice(0, 7) === d.slice(0, 7);
      cells += `<button class="cal-cell ${inMonth ? '' : 'dim'} ${c === today ? 'today' : ''} ${c === d ? 'sel' : ''}" data-action="calPick" data-date="${c}" aria-label="${esc(dayTitle(c))}"><span>${num(parseIsoDate(c).getDate(), 0)}</span><i class="dots">${mk ? mk.colors.slice(0, 3).map(col => `<em style="background:${esc(col)}"></em>`).join('') + (mk.tasks ? '<em class="task"></em>' : '') : ''}</i></button>`;
    }
    body = `<div class="card cal-grid"><div class="cal-head">${heads.map(h => `<span>${esc(h)}</span>`).join('')}</div><div class="cal-cells">${cells}</div></div>` + dayBlock(d, { head: true, showEmpty: true });
  } else if (m === 'week') {
    const ws = weekStartOf(d);
    body = Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map(x => `<div class="${x === today ? 'is-today-block' : ''}">${dayBlock(x, { head: true, showEmpty: true })}</div>`).join('');
  } else if (m === 'day') {
    const slots = freeSlots(d, 60);
    body = dayBlock(d, { showEmpty: true }) + (slots.length ? `<div class="block-head"><h2>${esc(t('free_slots'))}</h2><small class="muted">${esc(hmShow(db.settings.workStart))}–${esc(hmShow(db.settings.workEnd))}</small></div><div class="chips big">${slots.map(([a, z]) => `<span class="chip">${esc(hmShow(minToHm(a)) + '–' + hmShow(minToHm(z)))}</span>`).join('')}</div>` : '');
  } else {
    const items = agenda(d, 30), tasksByDay = {};
    if (db.settings.showTasksInCalendar) for (let i = 0; i < 30; i++) { const x = addDays(d, i), tk = tasksOn(x); if (tk.length) tasksByDay[x] = tk; }
    const days = [...new Set([...items.map(i => i.date), ...Object.keys(tasksByDay)])].sort();
    body = days.length ? days.map(x => `<div class="block-head"><h2>${esc(dayTitle(x, true))}</h2><small class="muted">${x === today ? esc(t('cal_today')) : ''}</small></div><div class="card list">${items.filter(i => i.date === x).map(i => eventRow({ ev: i.ev, date: x, multi: !!i.ev.endDate })).join('')}${(tasksByDay[x] || []).map(taskRow).join('')}</div>`).join('') : emptyState(t('no_events'), '');
  }
  return `${head}${search}${tabs}${calUi.q.trim() ? '' : nav}${body}`;
}

/* ---------- Projects ---------- */
function statusChip(s) { return `<span class="chip ${s === 'done' ? '' : s === 'paused' ? 'warn' : 'tag'}">${esc(t('st_' + s))}</span>`; }
function renderProjects() {
  const list = db.projects.filter(p => !p.archived);
  const groups = [...new Set(list.map(p => p.group))].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
  const card = p => { const st = projectStats(p.id); return `<a class="card project-card" href="#project/${esc(p.id)}" style="--pc:${esc(p.color)}"><div class="row-between"><b>${esc(p.name)}</b>${statusChip(p.status)}</div>${progress(st.pct, p.color)}<small class="muted">${esc(t('pj_tasks_done', { d: num(st.done, 0), n: num(st.total, 0) }))}${p.deadline ? ' · ' + esc(fmtDate(p.deadline)) : ''}${st.overdue ? ' · ' + esc(t('overdue_n', { n: num(st.overdue, 0) })) : ''}</small></a>`; };
  return `${pageHead(t('projects'), '', 'more', `<button class="btn tiny primary" data-action="newProject">${ICON.plus}${esc(t('new_project'))}</button>`)}
  ${list.length ? groups.map(g => `${g ? `<div class="block-head"><h2>${esc(g)}</h2></div>` : ''}<div class="stack">${list.filter(p => p.group === g).map(card).join('')}</div>`).join('') : emptyState(t('projects'), t('pj_empty'))}`;
}
function taskCard(tk, col) {
  return `<div class="card kan-card"><button class="row-btn-text" data-action="openTask" data-id="${esc(tk.id)}"><b>${esc(tk.title)}</b>${taskMeta(tk)}</button>
    <div class="kan-move">${col !== 'todo' ? `<button class="btn tiny ghost" data-action="moveTask" data-id="${esc(tk.id)}" data-col="${col === 'done' ? 'doing' : 'todo'}">← ${esc(t('move_left'))}</button>` : '<span></span>'}${col !== 'done' ? `<button class="btn tiny ghost" data-action="moveTask" data-id="${esc(tk.id)}" data-col="${col === 'todo' ? 'doing' : 'done'}">${esc(t('move_right'))} →</button>` : ''}</div></div>`;
}
function renderProject(id) {
  const p = projectById(id);
  if (!p) return `${pageHead(t('project'), '', 'projects')}${emptyState(t('no_match'), '')}`;
  const st = projectStats(id), tab = pjUi.tab;
  const left = st.daysLeft === null ? '' : st.daysLeft >= 0 ? t('pj_days_left', { n: num(st.daysLeft, 0) }) : t('pj_overdue_days', { n: num(-st.daysLeft, 0) });
  const ms = p.milestones.map(m => `<div class="mini-row"><label class="chk"><input type="checkbox" data-action="toggleMilestone" data-id="${esc(p.id)}" data-mid="${esc(m.id)}" ${m.done ? 'checked' : ''}> <span class="${m.done ? 'struck' : ''}">${esc(m.text)}${m.date ? ' · ' + esc(fmtDate(m.date)) : ''}</span></label><button class="icon-btn" data-action="removeMilestone" data-id="${esc(p.id)}" data-mid="${esc(m.id)}" aria-label="${esc(t('delete'))}">${ICON.x}</button></div>`).join('');
  const overview = `<div class="card pj-overview" style="--pc:${esc(p.color)}">
    <div class="row-between"><b>${esc(t('pj_tasks_done', { d: num(st.done, 0), n: num(st.total, 0) }))}</b>${statusChip(p.status)}</div>${progress(st.pct, p.color)}
    <div class="stat-row"><span>${esc(t('v_doing'))}: ${num(st.doing, 0)}</span><span>${esc(t('overdue_n', { n: num(st.overdue, 0) }))}</span>${left ? `<span>${esc(left)}</span>` : ''}</div>
    ${st.estimate || st.actual ? `<div class="stat-row"><span>${esc(t('est_vs_actual'))}: ${num(st.estimate, 0)} / ${num(st.actual, 0)} ${esc(t('est_short', { n: '' }).trim())}</span></div>` : ''}
    <div class="stat-row small">${esc(t('open_by_pri'))}: ${st.byPriority.map(b => `${esc(t('pri_' + b.priority))} ${num(b.open, 0)}`).join(' · ')}</div>
    ${p.notes ? `<p class="hint">${esc(p.notes)}</p>` : ''}
    <div class="block-head"><h2>${esc(t('milestones'))}</h2><small class="muted">${num(st.milestonesDone, 0)}/${num(st.milestones, 0)}</small></div>${ms}
    <div class="two"><input id="msText" maxlength="200" placeholder="${esc(t('add_milestone'))}" aria-label="${esc(t('add_milestone'))}"><button class="btn tiny ghost" data-action="addMilestone" data-id="${esc(p.id)}">${ICON.plus}${esc(t('add'))}</button></div>
    <div class="two"><input id="msDate" type="date" aria-label="${esc(t('due'))}"><span></span></div>
  </div>`;
  const tabs = `<div class="seg small" data-pjtab>${['list', 'board', 'activity'].map(x => `<button data-value="${x}" class="${tab === x ? 'on' : ''}">${esc(t('pj_' + x))}</button>`).join('')}</div>`;
  let body;
  if (tab === 'board') {
    const k = kanbanColumns(id);
    body = ['todo', 'doing', 'done'].map(c => `<div class="block-head"><h2>${esc(t('col_' + c))}</h2><small class="muted">${num(k[c].length, 0)}</small></div><div class="stack">${k[c].map(x => taskCard(x, c)).join('') || '<p class="hint">—</p>'}</div>`).join('');
  } else if (tab === 'activity') {
    const act = projectActivity(id, 25);
    body = act.length ? `<div class="card list">${act.map(a => `<div class="row"><span class="row-main"><b>${esc(a.text)}</b><small>${esc(t('activity_' + a.kind))} · ${esc(fmtDateTime(Date.parse(a.at)))}</small></span></div>`).join('')}</div>` : emptyState(t('pj_activity'), t('pj_no_tasks'));
  } else {
    const ts = filterTasks({ view: 'all', project: id });
    body = `<form class="two quick-add" id="pjQuick" data-id="${esc(p.id)}"><input name="title" maxlength="300" placeholder="${esc(t('pj_add_task'))}" aria-label="${esc(t('pj_add_task'))}"><button class="btn tiny primary" type="submit">${ICON.plus}${esc(t('add'))}</button></form>` + (ts.length ? `<div class="card list">${ts.map(taskRow).join('')}</div>` : emptyState(t('pj_list'), t('pj_no_tasks')));
  }
  return `${pageHead(p.name, p.group, 'projects', `<button class="btn tiny ghost" data-action="editProject" data-id="${esc(p.id)}">${esc(t('edit_project'))}</button>`)}${overview}${tabs}${body}`;
}

/* ---------- Goals ---------- */
function renderGoals() {
  const list = db.goals.filter(g => !g.archived);
  const card = g => { const pct = goalProgress(g.id); return `<button class="card goal-card" data-action="openGoal" data-id="${esc(g.id)}"><div class="row-between"><b>${esc(g.title)}</b>${statusChip(g.status)}</div>${progress(pct, 'var(--accent)')}<small class="muted">${num(pct, 0)}%${g.target ? ' · ' + esc(fmtDate(g.target, true)) : ''}</small></button>`; };
  return `${pageHead(t('goals'), '', 'more', `<button class="btn tiny primary" data-action="newGoal">${ICON.plus}${esc(t('new_goal'))}</button>`)}
  ${list.length ? `<div class="stack">${list.map(card).join('')}</div>` : emptyState(t('goals'), t('goal_empty'))}`;
}
