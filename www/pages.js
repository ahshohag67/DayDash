/* DayDash — pages. Each renderXxx() returns HTML for #main. Step 1: Today (inbox), More, Settings, Trash. */

function pageHead(title, eyebrow, backTo, action) {
  return `<div class="page-head">
    ${backTo ? `<a class="icon-btn back" href="#${esc(backTo)}" aria-label="${esc(t('back'))}">${ICON.back}</a>` : ''}
    <h1>${esc(title)}</h1>
    ${action || (eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : '')}
  </div>`;
}
function emptyState(title, text) { return `<div class="card empty"><b>${esc(title)}</b><p>${esc(text)}</p></div>`; }

function greeting() {
  const h = new Date().getHours();
  return t(h < 5 ? 'good_night' : h < 12 ? 'good_morning' : h < 18 ? 'good_afternoon' : h < 22 ? 'good_evening' : 'good_night');
}

/* UI state for the Tasks page (kept in memory only) */
const taskUi = { view: 'today', q: '', priority: '', tag: '', category: '', select: false, selected: new Set(), showFilters: false };

function dueChip(tk) {
  if (!tk.due) return '';
  const today = todayIso();
  const label = tk.due === today ? t('today_word') : tk.due === addDays(today, 1) ? t('tomorrow') : fmtDate(tk.due);
  const cls = isOverdue(tk, today) ? 'chip bad' : tk.due === today ? 'chip warn' : 'chip';
  return `<span class="${cls}">${ICON.cal}${esc(label)}${tk.dueTime ? ' ' + esc(tk.dueTime) : ''}</span>`;
}
function taskMeta(tk) {
  const bits = [];
  if (tk.priority) bits.push(`<span class="chip pri-${tk.priority}">${esc(t('pri_' + tk.priority))}</span>`);
  const d = dueChip(tk); if (d) bits.push(d);
  if (taskProgress(tk) !== null) {
    const subs = subtasksOf(tk.id), done = subs.length ? subs.filter(x => x.done).length : tk.checklist.filter(c => c.done).length, total = subs.length || tk.checklist.length;
    bits.push(`<span class="chip">${ICON.check}${esc(num(done, 0) + '/' + num(total, 0))}</span>`);
  }
  if (tk.repeat) bits.push(`<span class="chip">${ICON.repeat}</span>`);
  if (tk.remind.some(r => !r.fired)) bits.push(`<span class="chip">${ICON.bell}</span>`);
  if (tk.category) bits.push(`<span class="chip">${esc(tk.category)}</span>`);
  tk.tags.slice(0, 3).forEach(g => bits.push(`<span class="chip tag">#${esc(g)}</span>`));
  if (tk.estimate) bits.push(`<span class="chip">${esc(t('est_short', { n: num(tk.estimate, 0) }))}</span>`);
  return bits.length ? `<span class="chips">${bits.join('')}</span>` : '';
}
function taskRow(tk) {
  const sel = taskUi.select;
  return `<div class="row task-row ${tk.done ? 'is-done' : ''} ${tk.doing ? 'is-doing' : ''}">
    ${sel ? `<label class="sel-box"><input type="checkbox" data-action="selectTask" data-id="${esc(tk.id)}" ${taskUi.selected.has(tk.id) ? 'checked' : ''} aria-label="${esc(t('select'))}"></label>`
          : `<button class="check-btn" data-action="toggleTask" data-id="${esc(tk.id)}" aria-label="${esc(t('done'))}" aria-pressed="${tk.done}">${tk.done ? ICON.check : '<span class="ring"></span>'}</button>`}
    <button class="row-main row-btn-text" data-action="${sel ? 'selectTask' : 'openTask'}" data-id="${esc(tk.id)}"><b>${esc(tk.title)}</b>${taskMeta(tk)}</button>
  </div>`;
}
function taskSection(title, list) {
  return list.length ? `<div class="block-head"><h2>${esc(title)}</h2><small class="muted">${esc(num(list.length, 0))}</small></div><div class="card list">${list.map(taskRow).join('')}</div>` : '';
}

/* ---------- Today ---------- */
function renderToday() {
  const d = new Date(), today = todayIso();
  const overdue = filterTasks({ view: 'overdue' });
  const dueToday = filterTasks({ view: 'today' }).filter(x => x.due === today);
  const inbox = inboxTasks();
  const doneToday = db.tasks.filter(x => x.done && !x.parentId && x.doneAt && isoDate(new Date(x.doneAt)) === today && !x.archived);
  const any = overdue.length + dueToday.length + inbox.length + doneToday.length + habitsToday().length;
  return `
  <div class="page-head"><h1>${esc(greeting())}</h1><span class="eyebrow">${esc(dayName(d.getDay()) + ', ' + num(d.getDate(), 0) + ' ' + monthName(d.getMonth()))}</span></div>
  ${any ? '' : `<p class="hint center">${esc(t('today_empty'))}</p>`}
  ${habitsTodayBlock()}
  ${taskSection(t('overdue_label'), overdue)}
  ${taskSection(t('due_today_label'), dueToday)}
  ${taskSection(t('inbox'), inbox)}
  ${taskSection(t('done_label'), doneToday)}
  ${inbox.length ? `<p class="hint center">${esc(t('inbox_hint'))}</p>` : ''}`;
}

/* ---------- Tasks ---------- */
const TASK_VIEWS = ['today', 'upcoming', 'overdue', 'all', 'doing', 'done', 'archived'];
function renderTasks() {
  const counts = viewCounts();
  const opts = { view: taskUi.view, q: taskUi.q, priority: taskUi.priority, tag: taskUi.tag, category: taskUi.category };
  const list = filterTasks(opts);
  const filtered = taskUi.priority !== '' || taskUi.tag || taskUi.category;
  const tags = allTags(), cats = allCategories();
  const sel = taskUi.select;
  const bulk = sel ? `<div class="card bulk">
      <b>${esc(t('selected', { n: num(taskUi.selected.size, 0) }))}</b>
      <div class="bulk-row">
        <select id="bulkPri" aria-label="${esc(t('set_priority'))}"><option value="">${esc(t('set_priority'))}</option>${[0, 1, 2, 3].map(p => `<option value="${p}">${esc(t('pri_' + p))}</option>`).join('')}</select>
        <input id="bulkDue" type="date" aria-label="${esc(t('set_due'))}">
        <input id="bulkCat" maxlength="40" placeholder="${esc(t('set_category'))}" list="bulkCatList"><datalist id="bulkCatList">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
        <input id="bulkTag" maxlength="30" placeholder="${esc(t('add_tag'))}">
      </div>
      <div class="bulk-row"><button class="btn tiny primary" data-action="bulkApply">${esc(t('apply'))}</button><button class="btn tiny ghost" data-action="bulkArchive">${esc(t('archive'))}</button><button class="btn tiny ghost danger" data-action="bulkDelete">${ICON.trash}${esc(t('delete'))}</button><button class="btn tiny ghost" data-action="selectAll">${esc(t('select_all'))}</button></div>
    </div>` : '';
  return `
  ${pageHead(t('nav_tasks'), '', '', `<span class="head-actions"><button class="icon-btn ${filtered || taskUi.showFilters ? 'on' : ''}" data-action="toggleFilters" aria-label="${esc(t('filters'))}">${ICON.tag}</button><button class="btn tiny ${sel ? 'primary' : 'ghost'}" data-action="toggleSelect">${esc(t('select'))}</button></span>`)}
  <div class="searchbar"><span>${ICON.search}</span><input id="taskSearch" type="search" value="${esc(taskUi.q)}" placeholder="${esc(t('search_tasks'))}" aria-label="${esc(t('search_tasks'))}"></div>
  <div class="view-tabs" role="tablist">${TASK_VIEWS.map(v => `<button role="tab" aria-selected="${taskUi.view === v}" class="${taskUi.view === v ? 'on' : ''}" data-action="setView" data-id="${v}">${esc(t('v_' + v))}<small>${esc(num(counts[v], 0))}</small></button>`).join('')}</div>
  ${taskUi.showFilters || filtered ? `<div class="card filters">
      <div class="field"><label>${esc(t('pri'))}</label><div class="seg small" data-filter="priority"><button data-value="" class="${taskUi.priority === '' ? 'on' : ''}">${esc(t('any'))}</button>${[3, 2, 1].map(p => `<button data-value="${p}" class="${String(taskUi.priority) === String(p) ? 'on' : ''}">${esc(t('pri_' + p))}</button>`).join('')}</div></div>
      ${cats.length ? `<div class="field"><label>${esc(t('category'))}</label><div class="seg small wrapseg" data-filter="category"><button data-value="" class="${!taskUi.category ? 'on' : ''}">${esc(t('any'))}</button>${cats.map(c => `<button data-value="${esc(c)}" class="${taskUi.category === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div></div>` : ''}
      ${tags.length ? `<div class="field"><label>${esc(t('tags'))}</label><div class="seg small wrapseg" data-filter="tag"><button data-value="" class="${!taskUi.tag ? 'on' : ''}">${esc(t('any'))}</button>${tags.map(g => `<button data-value="${esc(g)}" class="${taskUi.tag === g ? 'on' : ''}">#${esc(g)}</button>`).join('')}</div></div>` : ''}
      ${filtered ? `<button class="btn tiny ghost" data-action="clearFilters">${esc(t('clear'))}</button>` : ''}
    </div>` : ''}
  ${bulk}
  ${list.length ? `<div class="card list">${list.map(taskRow).join('')}</div>` : emptyState(taskUi.q || filtered ? t('no_match') : t('nothing_here'), taskUi.q || filtered ? '' : t('empty_' + taskUi.view))}`;
}

/* ---------- placeholders for later steps ---------- */
function renderSoon(titleKey) { return `${pageHead(t(titleKey))}${emptyState(t('soon_title'), t('soon_body'))}`; }

/* ---------- More ---------- */
function renderMore() {
  const tiles = [['projects', ICON.tag, num(db.projects.filter(p => !p.archived).length, 0)], ['focus', ICON.target, (timer ? '●' : ''), ], ['notes', ICON.list, num(db.notes.filter(n => !n.archived).length, 0)], ['search', ICON.search, ''], ['habits', ICON.repeat, num(activeHabits().length, 0)], ['goals', ICON.check, num(db.goals.filter(g => !g.archived).length, 0)], ['trash', ICON.trash, num(db.trash.length, 0)], ['settings', ICON.gear, LANG === 'bn' ? 'বাংলা' : 'English']];
  return `${pageHead(t('nav_more'), t('tagline'))}
  <div class="tiles">${tiles.map(([k, icon, sub]) => `<a class="card tile" href="#${esc(k)}"><span class="tile-icon">${icon}</span><b>${esc(t(k))}</b><small>${esc(sub)}</small></a>`).join('')}</div>
  <p class="hint center">${esc(t('about'))}</p>`;
}

/* ---------- Trash ---------- */
function trashTitle(x) { return x.rec.title || x.rec.name || x.rec.text || x.rec.id; }
function renderTrash() {
  const items = db.trash.slice().sort((a, b) => a.deleted < b.deleted ? 1 : -1);
  return `${pageHead(t('trash'), '', 'more')}
  ${items.length ? `<div class="card list">${items.map(x => `<div class="row"><span class="row-main"><b>${esc(trashTitle(x))}</b><small>${esc(fmtDate(x.deleted.slice(0, 10), true))}</small></span><button class="btn tiny ghost" data-action="restoreItem" data-id="${esc(x.rec.id)}">${esc(t('restore_item'))}</button></div>`).join('')}</div>
  <div class="center"><button class="btn ghost danger" data-action="emptyTrash">${ICON.trash}${esc(t('empty_trash'))}</button></div>` : emptyState(t('trash_empty'), t('trash_hint'))}`;
}

/* ---------- Settings ---------- */
function renderSettings() {
  const s = db.settings;
  const seg = (name, opts) => `<div class="seg small" data-setting="${esc(name)}">${opts.map(([v, l]) => `<button data-value="${esc(v)}" class="${String(s[name]) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  const themes = [['system', null]].concat(Object.keys(THEMES).map(k => [k, THEMES[k]]));
  return `
  ${pageHead(t('settings'), '', 'more')}
  <div class="card settings">
    <div class="set-row"><span>${ICON.globe}${esc(t('language'))}</span>${seg('lang', [['bn', 'বাংলা'], ['en', 'English']])}</div>
    <div class="set-row col"><span>${ICON.sun}${esc(t('theme'))}</span><div class="theme-grid" data-setting="theme">${themes.map(([k, th]) => `<button data-value="${esc(k)}" class="${s.theme === k ? 'on' : ''}"><i class="sw" style="background:${th ? th.bg : 'linear-gradient(135deg,#f3e4cf 50%,#1e1610 50%)'};--sw-ac:${th ? th.ac : '#9a5a2c'}"></i>${esc(t('th_' + k))}</button>`).join('')}</div></div>
    <div class="set-row"><span>${ICON.grid}${esc(t('nav_edit'))}</span><button class="btn tiny ghost" data-action="editNav">${esc(t('nav_edit_btn'))}</button></div>
    ${nativeSettingsHtml()}
    <div class="set-row"><span>${esc(t('motion'))}</span>${seg('motion', [['on', t('motion_on')], ['off', t('motion_off')]])}</div>
    <div class="set-row"><span>${esc(t('work_hours'))}</span><span class="two"><input type="time" id="workStart" value="${esc(s.workStart)}" aria-label="${esc(t('work_from'))}"><input type="time" id="workEnd" value="${esc(s.workEnd)}" aria-label="${esc(t('work_to'))}"></span></div>
    <div class="set-row"><span>${esc(t('show_tasks_cal'))}</span>${seg('showTasksInCalendar', [['true', t('motion_on')], ['false', t('motion_off')]])}</div>
    <div class="set-row"><span>${ICON.lock}${esc(t('pin_lock'))}</span><button class="btn tiny ghost" id="pinBtn">${esc(s.pin ? t('remove_pin') : t('set_pin'))}</button></div>
  </div>
  <div class="block-head"><h2>${esc(t('data'))}</h2><small class="muted">${esc(s.lastBackup ? t('last_backup', { d: fmtDateTime(s.lastBackup) }) : t('no_backup'))}</small></div>
  <div class="card list">
    <button class="row" id="doBackup"><span class="bubble">${ICON.download}</span><span class="row-main"><b>${esc(t('backup'))}</b><small>${esc(t('backup_hint'))}</small></span></button>
    <button class="row" id="doTaskCsv"><span class="bubble">${ICON.download}</span><span class="row-main"><b>${esc(t('export_tasks'))}</b></span></button>
    <label class="row" for="taskCsvFile"><span class="bubble">${ICON.upload}</span><span class="row-main"><b>${esc(t('import_tasks'))}</b><small>${esc(t('import_tasks_hint'))}</small></span></label>
    <label class="row" for="restoreFile"><span class="bubble">${ICON.upload}</span><span class="row-main"><b>${esc(t('restore'))}</b><small>${esc(t('restore_hint'))}</small></span></label>
    <button class="row danger" id="doReset"><span class="bubble">${ICON.trash}</span><span class="row-main"><b>${esc(t('reset'))}</b><small>${esc(t('reset_hint'))}</small></span></button>
  </div>
  <input type="file" id="restoreFile" accept=".json,application/json" hidden>
  <input type="file" id="taskCsvFile" accept=".csv,text/csv,text/plain" hidden>
  <p class="hint center">${esc(t('about'))}</p>
  ${window.deferredInstall ? `<div class="center"><button class="btn primary" id="installBtn">${esc(t('install'))}</button></div>` : ''}`;
}

/** "Phone notifications" block in Settings — only inside the Android app. */
function nativeSettingsHtml() {
  const n = nativeInfo(); if (!n) return '';
  const ok = n.notif, line = ok ? t('ph_on') : t('ph_off');
  return `<div class="set-row col"><span>${ICON.bell}${esc(t('ph_title'))}</span><small class="hint">${esc(line)}${ok && n.exact === false ? ' · ' + esc(t('ph_inexact')) : ''}</small>
    <div class="form-actions wrap">${ok ? '' : `<button class="btn tiny primary" data-action="nativePerm">${esc(t('ph_allow'))}</button>`}<button class="btn tiny ghost" data-action="nativeTest">${esc(t('ph_test'))}</button><button class="btn tiny ghost" data-action="nativeBattery">${esc(t('ph_battery'))}</button></div>
    <small class="hint">${esc(t('ph_note'))}</small></div>`;
}
