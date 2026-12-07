/* DayDash — app start, routing, and button handling */

const ROUTES = { today: renderToday, tasks: renderTasks, calendar: renderCalendar, more: renderMore, trash: renderTrash, settings: renderSettings, projects: renderProjects, project: arg => renderProject(arg), goals: renderGoals, focus: renderFocus, notes: renderNotes, note: arg => renderNote(arg), search: renderSearch, habits: renderHabits, habit: arg => renderHabit(arg) };
const NAV_PARENT = { project: 'projects', note: 'notes', habit: 'habits' };
const NAV_ICON = { today: 'sun', tasks: 'check', calendar: 'cal', more: 'grid', projects: 'tag', focus: 'target', notes: 'list', search: 'search', habits: 'repeat', goals: 'chart', trash: 'trash', settings: 'gear' };
const navLabel = k => ({ today: t('nav_today'), tasks: t('nav_tasks'), calendar: t('nav_calendar'), more: t('nav_more') })[k] || t(k);
let navSig = '';
/** the bottom bar: 2 buttons, the + button, 2 buttons — the 4 choices are saved in settings */
function renderNav() {
  const ks = db.settings.nav, sig = ks.join() + '|' + LANG;
  if (sig === navSig && $('#fab')) return;
  navSig = sig;
  const item = k => `<a href="#${k}" data-nav="${k}"><i>${ICON[NAV_ICON[k]]}</i><span>${esc(navLabel(k))}</span></a>`;
  $('.bottom-nav').innerHTML = item(ks[0]) + item(ks[1]) + `<button id="fab" class="fab" aria-label="${esc(t('capture'))}">${ICON.plus}</button>` + item(ks[2]) + item(ks[3]);
}

function currentRoute() {
  const name = (location.hash.slice(1) || 'today').split('/')[0];
  return ROUTES[name] ? name : 'today';
}

/* ---------- render ---------- */
let lastRoute = '';
function render() {
  const name = currentRoute();
  const main = $('#main');
  main.innerHTML = ROUTES[name]((location.hash.slice(1).split('/')[1] || ''));
  if (name !== lastRoute) { lastRoute = name; main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); }
  renderChrome();
  const page = NAV_PARENT[name] || name, ks = db.settings.nav;
  const nav = ks.includes(page) ? page : (ks.includes('more') ? 'more' : '');
  $$('.bottom-nav a').forEach(a => a.classList.toggle('on', a.dataset.nav === nav));
}
function renderChrome() {
  $('#tagline').textContent = t('tagline');
  $('#themeBtn').innerHTML = THEMES[effectiveTheme()].kind === 'dark' ? ICON.sun : ICON.moon;
  renderNav();
  renderBell();
}
function effectiveTheme() {
  const th = db.settings.theme;
  if (THEMES[th]) return th;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'sepia' : 'night';   // "system"
}
function applyTheme() {
  const id = effectiveTheme();
  document.documentElement.dataset.theme = id;
  document.documentElement.dataset.motion = db.settings.motion === 'off' ? 'off' : 'on';
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = THEMES[id].bg;
}
/** After any change: save, show a warning if saving failed, redraw. */
function afterChange(msg, action) {
  if (saveDb()) hideSaveError(); else showSaveError();
  render();
  if (msg) toast(msg, action);
}

/* ---------- one click handler for the whole app ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action], button, a, label');
  if (!el) return;
  if (el.tagName === 'A' && el.dataset.action) e.preventDefault();
  if (el.id === 'fab') { openCapture(); return; }
  if (el.id === 'themeBtn') { openThemeSheet(); return; }
  if (el.id === 'bellBtn') { openNotifSheet(); return; }
  if (el.id === 'pinBtn') { db.settings.pin ? openPinRemove() : openPinSetup(); return; }
  if (el.id === 'doBackup') { downloadBackup(); return; }
  if (el.id === 'doReset') { openResetFlow(); return; }
  if (el.id === 'installBtn' && window.deferredInstall) { window.deferredInstall.prompt(); window.deferredInstall = null; render(); return; }
  if (el.id === 'saveErrBackup') { downloadBackup(); return; }
  const filt = el.closest('[data-filter]');
  if (filt && el.dataset.value !== undefined) { taskUi[filt.dataset.filter] = el.dataset.value; render(); return; }
  if (el.id === 'doTaskCsv') { downloadFile(`daydash-tasks-${todayIso()}.csv`, exportTasksCsv(), 'text/csv;charset=utf-8'); return; }
  const seg = el.closest('[data-setting]');
  if (seg && el.dataset.value !== undefined) {
    const key = seg.dataset.setting;
    let v = el.dataset.value;
    if (key === 'weekStart') v = Number(v);
    if (key === 'showTasksInCalendar') v = v === 'true';
    db.settings[key] = v;
    if (key === 'lang') setLang(v);
    applyTheme(); afterChange(); return;
  }
  const cm = el.closest('[data-calmode]');
  if (cm && el.dataset.value !== undefined) { calUi.mode = el.dataset.value; render(); return; }
  const pt = el.closest('[data-pjtab]');
  if (pt && el.dataset.value !== undefined) { pjUi.tab = el.dataset.value; render(); return; }
  const act = el.dataset.action, id = el.dataset.id;
  if (!act) return;
  if (act === 'editNav') { openNavEditor(); return; }
  if (act === 'nativePerm' && NATIVE) { NATIVE.requestPermission(); setTimeout(render, 1500); return; }
  if (act === 'nativeTest' && NATIVE) { NATIVE.testNotification(t('ph_test_title'), t('ph_test_body')); return; }
  if (act === 'nativeBattery' && NATIVE) { NATIVE.openBatterySettings(); return; }
  if (act === 'calPrev' || act === 'calNext') {
    const dir = act === 'calNext' ? 1 : -1, s = el.dataset.step;
    calUi.date = s === 'month' ? addMonths(calUi.date.slice(0, 8) + '01', dir) : addDays(calUi.date, dir * (s === 'week' ? 7 : s === 'day' ? 1 : 30));
    render(); return;
  }
  if (act === 'calToday') { calUi.date = todayIso(); render(); return; }
  if (act === 'calPick') { calUi.date = el.dataset.date; render(); return; }
  if (act === 'newEvent') { openEventForm(null, { date: el.dataset.date || calUi.date }); return; }
  if (act === 'openEvent') { openEventForm(id, null, el.dataset.date); return; }
  if (act === 'openCalendars') { openCalendarsSheet(); return; }
  if (act === 'newProject') { openProjectForm(); return; }
  if (act === 'editProject') { openProjectForm(id); return; }
  if (act === 'moveTask') { moveTaskColumn(id, el.dataset.col); afterChange(); return; }
  if (act === 'toggleMilestone') { toggleMilestone(id, el.dataset.mid); afterChange(); return; }
  if (act === 'removeMilestone') { removeMilestone(id, el.dataset.mid); afterChange(); return; }
  if (act === 'addMilestone') { const tx = $('#msText'), dt = $('#msDate'); if (tx && tx.value.trim()) { addMilestone(id, tx.value, dt && dt.value || null); afterChange(); } return; }
  if (act === 'newHabit') { openHabitForm(); return; }
  if (act === 'editHabit') { openHabitForm(id); return; }
  if (act === 'toggleHabit') { const h = habitById(id); if (!h) return; const was = logOf(id, todayIso()); toggleHabitDone(id); const st = habitStreaks(h); afterChange(!was || was.status !== 'done' ? (st.current > 1 && !isFlex(h) ? t('hb_days', { n: num(st.current, 0) }) + ' 🔥' : null) : null); return; }
  if (act === 'skipHabit') { setHabitDay(id, todayIso(), 'skip'); afterChange(); return; }
  if (act === 'habitDay') { cycleHabitDay(id, el.dataset.date); afterChange(); return; }
  if (act === 'habitMonth') { hbUi.month = addMonths(hbUi.month, Number(id)); render(); return; }
  if (act === 'habitCat') { hbUi.cat = id || ''; render(); return; }
  if (act === 'toggleHabitArchived') { hbUi.showArchived = !hbUi.showArchived; render(); return; }
  if (act === 'unarchiveHabit') { updateRecord('habits', id, { archived: false }); afterChange(t('saved')); return; }
  if (act === 'addTemplate') { const n = addHabitTemplate(id); afterChange(n ? t('tpl_added', { n: num(n, 0) }) : t('tpl_none')); return; }
  if (act === 'newNote') { noteUi.editing = null; noteUi.draft = null; location.hash = '#note/new'; return; }
  if (act === 'setNoteView') { noteUi.view = id; render(); return; }
  if (act === 'todayNote') { const n = dailyNote(); if (n) { afterChange(); location.hash = '#note/' + n.id; } return; }
  if (act === 'newJournal') { const n = newJournalEntry(); if (n) { noteUi.editing = n.id; noteUi.preview = false; noteUi.draft = { title: n.title, body: '', folder: '', tags: '', links: [], kind: 'journal', date: n.date }; afterChange(); location.hash = '#note/' + n.id; } return; }
  if (act === 'editNoteBtn') { const n = noteById(id); if (n) { noteUi.editing = n.id; noteUi.preview = false; noteUi.draft = { title: n.title, body: n.body, folder: n.folder, tags: n.tags.join(', '), links: n.links.map(l => ({ coll: l.coll, id: l.id })) }; render(); } return; }
  if (act === 'cancelNote') { const cur = location.hash.split('/')[1]; noteUi.editing = null; noteUi.draft = null; if (cur === 'new') location.hash = '#notes'; else render(); return; }
  if (act === 'notePreview') { grabNoteDraft(); noteUi.preview = id === '1'; render(); return; }
  if (act === 'ntLinkAdd') { grabNoteDraft(); const v = $('#ntLinkPick').value; if (v) { const [coll, rid] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]; noteUi.draft.links.push({ coll, id: rid }); } render(); return; }
  if (act === 'ntLinkRemove') { grabNoteDraft(); noteUi.draft.links.splice(Number(id), 1); render(); return; }
  if (act === 'togglePin') { const n = noteById(id); if (n) { updateRecord('notes', id, { pinned: !n.pinned }); afterChange(); } return; }
  if (act === 'toggleFav') { const n = noteById(id); if (n) { updateRecord('notes', id, { fav: !n.fav }); afterChange(); } return; }
  if (act === 'dupNote') { const c = duplicateNote(id); if (c) { afterChange(t('nt_dup')); location.hash = '#note/' + c.id; } return; }
  if (act === 'archiveNote') { const n = noteById(id); if (n) { updateRecord('notes', id, { archived: !n.archived }); afterChange(n.archived ? t('nt_unarchived') : t('nt_archived')); } return; }
  if (act === 'deleteNote') { trashNote(id); location.hash = '#notes'; afterChange(t('nt_deleted'), { label: t('undo'), run: () => { restoreFromTrash(id); afterChange(); } }); return; }
  if (act === 'exportNoteMd') { const n = noteById(id); if (n) { downloadFile(safeFileName(noteTitle(n)) + '.md', noteToMarkdown(n), 'text/markdown'); toast(t('nt_exported')); } return; }
  if (act === 'exportNoteHtml') { const n = noteById(id); if (n) { downloadFile(safeFileName(noteTitle(n)) + '.html', noteToHtml(n), 'text/html'); toast(t('nt_exported')); } return; }
  if (act === 'exportAllNotes') { downloadFile('DayDash-notes-' + todayIso() + '.md', exportNotesMarkdown(), 'text/markdown'); toast(t('nt_exported')); return; }
  if (act === 'restoreVersion') { restoreNoteVersion(id, Number(el.dataset.index)); afterChange(t('nt_version_restored')); return; }
  if (act === 'openWiki') {
    const title = el.dataset.title; let n = noteByTitle(title);
    if (!n) { n = createNote({ title }); if (!n) return; noteUi.editing = n.id; noteUi.preview = false; noteUi.draft = { title: n.title, body: '', folder: '', tags: '', links: [] }; saveDb(); }
    location.hash = '#note/' + n.id; return;
  }
  if (act === 'fcMode') { fcUi.mode = id; render(); return; }
  if (act === 'fcStart' || act === 'fcDeep') {
    const mode = act === 'fcDeep' ? 'custom' : fcUi.mode, mi = $('#fcMin'), bi = $('#fcBrk'), tk = $('#fcTask');
    if (tk) fcUi.taskId = tk.value; if (mi) fcUi.minutes = Number(mi.value) || 25; if (bi) fcUi.breakMinutes = Number(bi.value) || 0;
    const ok = startFocus(act === 'fcDeep' ? { mode, minutes: 90, breakMinutes: 15, taskId: fcUi.taskId } : { mode, minutes: fcUi.minutes, breakMinutes: fcUi.breakMinutes, taskId: fcUi.taskId });
    if (!ok) toast(t('fc_minutes')); render(); return;
  }
  if (act === 'fcPause') { pauseTimer(); render(); return; }
  if (act === 'fcResume') { resumeTimer(); render(); return; }
  if (act === 'fcStop') { const r = stopTimer(); afterChange(r.logged ? t('fc_saved', { m: num(Math.round(r.seconds / 60), 0) }) : t('fc_too_short')); return; }
  if (act === 'fcSkipBreak') { skipBreak(); render(); return; }
  if (act === 'fcSettings') { openFocusSettings(); return; }
  if (act === 'fcAddTime') { openSessionForm(); return; }
  if (act === 'fcEdit') { openSessionForm(id); return; }
  if (act === 'fcExport') { downloadFile('DayDash-focus-' + todayIso() + '.csv', exportSessionsCsv(), 'text/csv'); toast(t('nt_exported')); return; }
  if (act === 'focusTask') { fcUi.taskId = id; fcUi.mode = 'pomodoro'; closeSheet(true); if (location.hash === '#focus') render(); else location.hash = '#focus'; return; }
  if (act === 'newGoal') { openGoalForm(); return; }
  if (act === 'openGoal') { openGoalForm(id); return; }
  if (act === 'toggleTask') {
    const tk = taskById(id); if (!tk) return;
    const r = completeTask(id, !tk.done);
    afterChange(r && r.next ? t('next_created', { d: fmtDate(r.next.due) }) : null); return;
  }
  if (act === 'openTask') { openTaskForm(id); return; }
  if (act === 'setView') { taskUi.view = id; render(); return; }
  if (act === 'toggleFilters') { taskUi.showFilters = !taskUi.showFilters; render(); return; }
  if (act === 'clearFilters') { taskUi.priority = ''; taskUi.tag = ''; taskUi.category = ''; render(); return; }
  if (act === 'toggleSelect') { taskUi.select = !taskUi.select; taskUi.selected.clear(); render(); return; }
  if (act === 'selectTask') { taskUi.selected.has(id) ? taskUi.selected.delete(id) : taskUi.selected.add(id); render(); return; }
  if (act === 'selectAll') { filterTasks({ view: taskUi.view, q: taskUi.q, priority: taskUi.priority, tag: taskUi.tag, category: taskUi.category }).forEach(x => taskUi.selected.add(x.id)); render(); return; }
  if (act === 'bulkApply') {
    const ids = [...taskUi.selected]; if (!ids.length) return;
    const patch = {}, pri = $('#bulkPri').value, due = $('#bulkDue').value, cat = $('#bulkCat').value.trim(), tag = $('#bulkTag').value.trim().toLowerCase().replace(/^#/, '');
    if (pri !== '') patch.priority = Number(pri); if (due) patch.due = due; if (cat) patch.category = cat;
    let n = 0;
    for (const tid of ids) { const tk = taskById(tid); if (!tk) continue; const p = Object.assign({}, patch); if (tag) p.tags = [...tk.tags, tag]; if (Object.keys(p).length && editTask(tid, p)) n++; }
    taskUi.selected.clear(); afterChange(t('bulk_done', { n: num(n, 0) })); return;
  }
  if (act === 'bulkArchive') { const n = bulkEdit([...taskUi.selected], { archived: true }); taskUi.selected.clear(); afterChange(t('bulk_done', { n: num(n, 0) })); return; }
  if (act === 'bulkDelete') {
    const ids = [...taskUi.selected]; if (!ids.length) return;
    const n = bulkTrash(ids); taskUi.selected.clear();
    afterChange(t('bulk_deleted', { n: num(n, 0) }), { label: t('undo'), run: () => { ids.forEach(restoreTask); afterChange(); } }); return;
  }
  if (act === 'deleteTask') {
    if (trashTask(id)) afterChange(t('task_deleted'), { label: t('undo'), run: () => { restoreTask(id); afterChange(); } });
    return;
  }
  if (act === 'restoreItem') { restoreTask(id); afterChange(t('saved')); return; }
  if (act === 'emptyTrash') { if (confirm(t('empty_trash_ask'))) { emptyTrash(); afterChange(t('deleted')); } return; }
});

function safeFileName(s) { return String(s || 'note').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'note'; }
document.addEventListener('change', e => {
  if (e.target.id === 'noteFolder') { noteUi.folder = e.target.value; render(); }
  if (e.target.id === 'noteTag') { noteUi.tag = e.target.value; render(); }
  if (e.target.id === 'restoreFile' && e.target.files[0]) restoreBackup(e.target.files[0]);
  if ((e.target.id === 'workStart' || e.target.id === 'workEnd') && validHm(e.target.value)) { db.settings[e.target.id] = e.target.value; saveDb(); }
  if (e.target.id === 'taskCsvFile' && e.target.files[0]) importTasksCsv(e.target.files[0]);
});
document.addEventListener('submit', e => {
  if (e.target.id === 'ntForm') {
    e.preventDefault(); grabNoteDraft();
    const d = noteUi.draft, cur = location.hash.split('/')[1];
    const patch = { title: d.title.trim(), body: d.body, folder: d.folder, tags: d.tags.split(/[,，\n]/).map(x => x.trim()).filter(Boolean), links: d.links };
    if (!patch.title && !patch.body.trim()) { toast(t('nt_empty_note')); return; }
    const saved = cur === 'new' ? createNote(Object.assign(patch, { kind: d.kind || 'note', date: d.date || null })) : editNote(cur, patch);
    if (!saved) return;
    noteUi.editing = null; noteUi.draft = null;
    afterChange(t('nt_saved')); if (cur === 'new') location.hash = '#note/' + saved.id;
    return;
  }
  if (e.target.id === 'pjQuick') {
    e.preventDefault();
    const title = e.target.title.value.trim(); if (!title) return;
    createTask({ title, projectId: e.target.dataset.id }); afterChange();
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'calSearch') {
    calUi.q = e.target.value; const pos = e.target.selectionStart; render();
    const inp = $('#calSearch'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } }
  }
  if (e.target.id === 'noteSearch' || e.target.id === 'gsInput') {
    const gs = e.target.id === 'gsInput', id = e.target.id; if (gs) noteUi.gq = e.target.value; else noteUi.q = e.target.value;
    const pos = e.target.selectionStart; render(); const inp = $('#' + id); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } }
  }
  if (e.target.id === 'taskSearch') {
    taskUi.q = e.target.value; const pos = e.target.selectionStart; render();
    const inp = $('#taskSearch'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } }
  }
});

/* ---------- task CSV import: preview first, nothing changes until the user agrees ---------- */
async function importTasksCsv(file) {
  const inp = $('#taskCsvFile');
  try {
    if (file.size > 10 * 1024 * 1024) { showRestoreProblem(t('csv_too_big')); return; }
    const plan = planTaskImport(await file.text());
    if (!plan.ok) { showRestoreProblem(t(plan.reason === 'no_title' ? 'csv_no_title' : plan.reason === 'too_big' ? 'csv_too_big' : 'csv_empty')); return; }
    if (!confirm(t('import_preview', { n: num(plan.items.length, 0), skip: plan.skipped.length ? t('import_skipped', { n: num(plan.skipped.length, 0) }) : '' }))) return;
    const n = applyTaskImport(plan.items);
    afterChange(t('imported', { n: num(n, 0) }));
  } catch (err) { showRestoreProblem(t('bad_file')); }
  finally { if (inp) inp.value = ''; }
}

/* ---------- theme picker: tap the theme button, choose any theme ---------- */
function openThemeSheet() {
  const themes = [['system', null]].concat(Object.keys(THEMES).map(k => [k, THEMES[k]]));
  const body = openSheet(t('theme'), `<div class="theme-grid">${themes.map(([k, th]) => `<button data-pick="${esc(k)}" class="${db.settings.theme === k ? 'on' : ''}"><i class="sw" style="background:${th ? th.bg : 'linear-gradient(135deg,#f3e4cf 50%,#1e1610 50%)'};--sw-ac:${th ? th.ac : '#9a5a2c'}"></i>${esc(t('th_' + k))}</button>`).join('')}</div>`);
  body.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => { db.settings.theme = b.dataset.pick; applyTheme(); closeSheet(); afterChange(); }; });
}

/* ---------- bottom menu editor (also opens on press-and-hold of the bar) ---------- */
function openNavEditor() {
  const body = openSheet(t('nav_edit'), '<div class="nav-ed" id="navEd"></div>');
  const draw = () => {
    const ks = db.settings.nav;
    $('#navEd', body).innerHTML = `<p class="hint">${esc(t('nav_edit_hint'))}</p>`
      + ks.map((k, i) => `<div class="set-row"><span>${esc(t('nav_slot', { n: num(i + 1, 0) }))}</span><select data-slot="${i}">${NAV_KEYS.map(o => `<option value="${o}"${o === k ? ' selected' : ''}>${esc(navLabel(o))}</option>`).join('')}</select></div>`).join('')
      + `<div class="form-actions"><button class="btn ghost" id="navReset">${esc(t('nav_reset'))}</button><button class="btn primary" data-close>${esc(t('done'))}</button></div>`;
    body.querySelectorAll('select[data-slot]').forEach(sel => {
      sel.onchange = () => {
        const i = Number(sel.dataset.slot), v = sel.value, ks2 = db.settings.nav.slice(), j = ks2.indexOf(v);
        if (j >= 0) ks2[j] = ks2[i];            // already used elsewhere: swap the two
        ks2[i] = v;
        if (!ks2.includes('more') && !ks2.includes('settings')) { toast(t('nav_need_more')); draw(); return; }
        db.settings.nav = ks2; afterChange(); draw();
      };
    });
    $('#navReset', body).onclick = () => { db.settings.nav = NAV_DEFAULT.slice(); afterChange(); draw(); };
  };
  draw();
}
let navPress = null, navHeld = false;
document.addEventListener('pointerdown', e => {
  const bar = e.target.closest && e.target.closest('.bottom-nav');
  if (!bar || e.target.closest('#fab')) return;
  clearTimeout(navPress);
  navPress = setTimeout(() => { navHeld = true; openNavEditor(); setTimeout(() => { navHeld = false; }, 700); }, 650);
});
['pointerup', 'pointercancel', 'scroll'].forEach(ev => document.addEventListener(ev, () => clearTimeout(navPress), true));
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.bottom-nav')) e.preventDefault(); });
document.addEventListener('click', e => { if (navHeld) { e.preventDefault(); e.stopImmediatePropagation(); navHeld = false; } }, true);

/* ---------- notifications: reminders are kept in a list behind the bell ---------- */
const NOTIF_KEY = 'daydash_notifs_v1';
function loadNotifs() {
  try { const a = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]'); return Array.isArray(a) ? a.filter(n => n && typeof n.text === 'string' && n.id) : []; } catch (e) { return []; }
}
function saveNotifs(a) { try { localStorage.setItem(NOTIF_KEY, JSON.stringify(a.slice(0, 50))); } catch (e) { /* storage full or blocked: skip */ } }
function addNotif(kind, text, target) {
  const a = loadNotifs();
  a.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), kind, text: String(text).slice(0, 200), target: target || {}, read: false });
  saveNotifs(a); renderBell();
}
function renderBell() {
  const b = $('#bellBtn'); if (!b) return;
  const n = loadNotifs().filter(x => !x.read).length;
  b.innerHTML = ICON.bell + (n ? `<span class="bell-badge">${esc(n > 9 ? num(9, 0) + '+' : num(n, 0))}</span>` : '');
  b.setAttribute('aria-label', t('notif_title') + (n ? ' (' + n + ')' : ''));
}
function openNotifTarget(n) {
  const tg = n.target || {};
  closeSheet(true);
  if (tg.event && db.events.some(e => e.id === tg.event)) { calUi.date = tg.date || calUi.date; location.hash = '#calendar'; openEventForm(tg.event); }
  else if (tg.task && taskById(tg.task)) { location.hash = '#today'; openTaskForm(tg.task); }
  else if (tg.route) location.hash = '#' + tg.route;
}
function openNotifSheet() {
  const list = loadNotifs();
  const rows = list.length
    ? `<div class="card list">${list.map(n => `<button class="row notif ${n.read ? '' : 'unread'}" data-nid="${esc(n.id)}"><span class="bubble">${n.kind === 'habit' ? ICON.repeat : n.kind === 'event' ? ICON.cal : ICON.bell}</span><span class="row-main"><b>${esc(n.text)}</b><small>${esc(fmtDateTime(n.at))}</small></span></button>`).join('')}</div>
       <div class="form-actions"><button class="btn tiny ghost" id="nfClear">${ICON.trash}${esc(t('notif_clear'))}</button></div>`
    : emptyState(t('notif_empty'), t('notif_empty_hint'));
  const body = openSheet(t('notif_title'), rows);
  body.querySelectorAll('[data-nid]').forEach(b => { b.onclick = () => { const n = list.find(x => x.id === b.dataset.nid); if (n) openNotifTarget(n); }; });
  const clr = $('#nfClear', body); if (clr) clr.onclick = () => { saveNotifs([]); renderBell(); closeSheet(); };
  if (list.some(n => !n.read)) { saveNotifs(list.map(n => Object.assign({}, n, { read: true }))); renderBell(); }   // opening the list = seen
}

/* ---------- in-app reminders (only while the app is open) ---------- */
function checkReminders() {
  if (document.querySelector('.lock')) return;
  const hbDue = dueHabitReminders();
  if (hbDue.length) {
    hbDue.forEach(r => { markHabitReminderFired(r.id); addNotif('habit', t('hb_reminder_toast', { t: r.title }), { route: 'habits' }); });
    toast(hbDue.length === 1 ? t('hb_reminder_toast', { t: hbDue[0].title }) : t('hb_reminder_many', { n: num(hbDue.length, 0) }), { label: t('open_it'), run: () => { location.hash = '#habits'; } });
    buzz(120);
    render();
  }
  const evDue = dueEventReminders();
  if (evDue.length) {
    evDue.forEach(r => { markEventReminderFired(r.id, r.key); addNotif('event', t('reminder_toast', { t: r.title }), { event: r.id, date: r.date }); });
    const f = evDue[0];
    toast(evDue.length === 1 ? t('reminder_toast', { t: f.title }) : t('reminder_many', { n: num(evDue.length, 0) }), { label: t('open_it'), run: () => { calUi.date = f.date; location.hash = '#calendar'; openEventForm(f.id); } });
    buzz(120);
    render();
  }
  const due = dueReminders();
  if (!due.length) return;
  due.forEach(r => { markReminderFired(r.id, r.index); addNotif('task', t('reminder_toast', { t: r.title }), { task: r.id }); });
  const first = due[0];
  toast(due.length === 1 ? t('reminder_toast', { t: first.title }) : t('reminder_many', { n: num(due.length, 0) }), { label: t('open_it'), run: () => { location.hash = '#today'; openTaskForm(first.id); } });
  buzz(120);
  render();
}
setInterval(checkReminders, 30000);
/* focus timer: once a second — update the clock text only; a full redraw happens only when something ends */
/** short vibration — only when the browser allows it (it refuses before the first tap) */
function buzz(p) { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) { /* ignore */ } }
function focusTick() {
  if (!timer) return;
  const ev = tickTimer();
  if (ev.length) {
    if (ev.includes('work_done')) toast(timer || ev.includes('break_done') ? t('fc_work_done') : t('fc_countdown_done'));
    else if (ev.includes('break_done')) toast(t('fc_break_done'));
    buzz([200, 100, 200]);
    render(); return;
  }
  const c = $('#timerClock'); if (c) c.textContent = clockText(liveClockMs());
}
setInterval(focusTick, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkReminders(); focusTick(); } });

/* ---------- files ---------- */
/* On the Android app (Capacitor) the file goes to the cache and the Share sheet opens; in a browser it is a normal download. */
const isNativeApp = () => !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
async function saveNative(name, content) {
  try {
    const { Filesystem, Share } = window.Capacitor.Plugins || {};
    if (!Filesystem || !Share) throw new Error('plugins missing');
    const r = await Filesystem.writeFile({ path: name, data: content, directory: 'CACHE', encoding: 'utf8' });
    await Share.share({ title: name, dialogTitle: name, url: r.uri });
    return true;
  } catch (e) { toast(t('save_file_failed')); return false; }
}
function downloadFile(name, content, type) {
  if (isNativeApp()) return saveNative(name, content);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}

function downloadBackup() {
  Promise.resolve(downloadFile(`daydash-backup-${todayIso()}.json`, JSON.stringify(buildBackup(), null, 2), 'application/json')).then(ok => {
    if (ok !== false && !saveFailed) { db.settings.lastBackup = Date.now(); saveDb(); }   // noted only after the file was really handed over
    render();
  });
}

/** Put an already-checked backup in place. Returns false (and changes nothing) if it could not be saved. */
function applyRestoredData(next) {
  const previous = db;
  next.settings.pin = previous.settings.pin;        // restoring never changes this phone's PIN
  db = next;
  if (!saveDb()) { db = previous; saveFailed = false; hideSaveError(); return false; }
  setLang(db.settings.lang); applyTheme();
  return true;
}
function showRestoreProblem(text) {
  openSheet(t('restore_problem_title'), `<p>${esc(text)}</p><p class="hint">${esc(t('restore_untouched'))}</p>`);
}
function restoreProblemText(v) {
  if (v.reason === 'newer') return t('restore_newer');
  if (v.reason === 'other_app') return t('restore_other_app');
  if (v.reason === 'invalid') return t('restore_invalid', { f: v.field });
  return t('bad_file');
}
async function restoreBackup(file) {
  try {
    if (file.size > 50 * 1024 * 1024) { showRestoreProblem(t('bad_file')); return; }
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { showRestoreProblem(t('bad_file')); return; }
    const v = validateBackup(data);
    if (!v.ok) { showRestoreProblem(restoreProblemText(v)); return; }
    if (!confirm(t('restore_preview', { tasks: num(v.counts.tasks, 0), notes: num(v.counts.notes, 0), habits: num(v.counts.habits, 0) }))) return;
    // safety copy of what is on the phone now, before anything is replaced
    const total = Object.keys(COLLECTIONS).reduce((n, c) => n + db[c].length, 0);
    if (total) downloadFile(`daydash-before-restore-${todayIso()}.json`, JSON.stringify(buildBackup(), null, 2), 'application/json');
    if (!applyRestoredData(v.db)) { toast(t('save_failed')); return; }
    render(); toast(t('restored'));
  } catch (err) {
    showRestoreProblem(t('bad_file'));
  } finally {
    const inp = $('#restoreFile'); if (inp) inp.value = '';
  }
}

/* ---------- reset (3 steps) ---------- */
function openResetFlow() {
  const body = openSheet(t('reset'), '');
  const step1 = () => {
    body.innerHTML = `<p><b>${esc(t('reset_1'))}</b></p>
      <div class="form-actions"><button class="btn ghost" id="rsBackup">${ICON.download}${esc(t('backup'))}</button><button class="btn primary" id="rsNext">${esc(t('continue'))}</button></div>`;
    $('#rsBackup', body).onclick = downloadBackup;
    $('#rsNext', body).onclick = step2;
  };
  const step2 = () => {
    body.innerHTML = `<p>${esc(t('reset_2'))}</p><div class="field"><input id="rsWord" autocomplete="off" autocapitalize="characters" placeholder="RESET" aria-label="RESET"></div>
      <div class="form-actions"><button class="btn ghost" id="rsBack">${esc(t('back'))}</button><button class="btn primary" id="rsNext2" disabled>${esc(t('continue'))}</button></div>`;
    const inp = $('#rsWord', body), nx = $('#rsNext2', body);
    inp.addEventListener('input', () => { nx.disabled = inp.value.trim() !== 'RESET'; });
    $('#rsBack', body).onclick = step1; nx.onclick = () => { if (inp.value.trim() === 'RESET') step3(); }; inp.focus();
  };
  const step3 = () => {
    body.innerHTML = `<p><b>${esc(t('reset_3'))}</b></p>
      <div class="form-actions"><button class="btn ghost" id="rsCancel">${esc(t('cancel'))}</button><button class="btn primary danger-fill" id="rsGo">${ICON.trash}${esc(t('confirm'))}</button></div>`;
    $('#rsCancel', body).onclick = closeSheet;
    $('#rsGo', body).onclick = () => {
      const keep = db.settings; db = freshDb();
      db.settings = Object.assign(db.settings, { lang: keep.lang, theme: keep.theme, nav: keep.nav, motion: keep.motion, pin: keep.pin });   // look and lock stay
      closeSheet(); afterChange(t('reset_done')); location.hash = '#today';
    };
  };
  step1();
}

/* ---------- PIN lock ---------- */
async function hashPin(pin) {
  const bytes = new TextEncoder().encode('daydash:' + pin);
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return 'sha256:' + Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}
function openPinSetup() {
  const body = openSheet(t('set_pin'), `
    <form class="form" id="pinForm"><div class="field"><label>${esc(t('new_pin'))}</label><input name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autofocus></div>
    <div class="form-actions"><button class="btn primary">${esc(t('set_pin'))}</button></div></form>`);
  $('#pinForm', body).addEventListener('submit', async e => {
    e.preventDefault();
    db.settings.pin = await hashPin(e.target.pin.value);
    closeSheet(); afterChange(t('pin_set'));
  });
}
/* Wrong-PIN limit: 5 wrong tries → wait 30 s, then longer. Saved on the phone so closing the app does not reset it. */
const PIN_FAIL_KEY = 'daydash_pinfail';
function pinState() { try { return JSON.parse(localStorage.getItem(PIN_FAIL_KEY)) || { fails: 0, until: 0 }; } catch (e) { return { fails: 0, until: 0 }; } }
function pinSave(st) { try { localStorage.setItem(PIN_FAIL_KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }
function pinWaitSeconds() { return Math.max(0, Math.ceil((pinState().until - Date.now()) / 1000)); }
function pinWrong() {
  const st = pinState(); st.fails++;
  if (st.fails >= 5) { st.until = Date.now() + Math.min(30 * Math.pow(2, Math.floor(st.fails / 5) - 1), 3600) * 1000; }
  pinSave(st);
}
function pinRight() { try { localStorage.removeItem(PIN_FAIL_KEY); } catch (e) { /* ignore */ } }
/** true = correct PIN. false = wrong (counted). null = still waiting. */
async function checkPin(value) {
  if (pinWaitSeconds() > 0) return null;
  if (await hashPin(value) === db.settings.pin) { pinRight(); return true; }
  pinWrong();
  return false;
}
function pinMessage(ok) { const w = pinWaitSeconds(); return w > 0 ? t('pin_wait', { s: num(w, 0) }) : (ok === false ? t('wrong_pin') : ''); }
function openPinRemove() {
  const body = openSheet(t('pin_remove_title'), `
    <form class="form" id="pinRmForm"><div class="field"><label>${esc(t('pin_remove_ask'))}</label><input name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autofocus><small class="lock-err"></small></div>
    <div class="form-actions"><button class="btn primary">${esc(t('remove_pin'))}</button></div></form>`);
  $('#pinRmForm', body).addEventListener('submit', async e => {
    e.preventDefault();
    const inp = e.target.pin, res = await checkPin(inp.value);
    if (res === true) { db.settings.pin = null; closeSheet(); afterChange(t('saved')); }
    else { $('.lock-err', body).textContent = pinMessage(res); inp.value = ''; }
  });
}
function showLock() {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'lock';
    el.innerHTML = `<div class="lock-box"><img src="brand-mark.png" alt="" width="56" height="56"><h1>DayDash</h1><p>${esc(t('enter_pin'))}</p>
      <input inputmode="numeric" maxlength="4" class="pin-input" autofocus aria-label="${esc(t('enter_pin'))}"><small class="lock-err"></small></div>`;
    document.body.appendChild(el);
    const inp = $('input', el), err = $('.lock-err', el);
    setTimeout(() => inp.focus(), 50);
    const tick = setInterval(() => { err.textContent = pinMessage(); }, 1000);
    err.textContent = pinMessage();
    inp.addEventListener('input', async () => {
      if (inp.value.length < 4) return;
      const res = await checkPin(inp.value);
      if (res === true) { clearInterval(tick); el.remove(); resolve(); }
      else { err.textContent = pinMessage(res); inp.value = ''; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 400); }
    });
  });
}

/** Shown when saved data could not be read: the damaged text was kept, and can be downloaded. */
function showCorruptNotice() {
  const body = openSheet(t('corrupt_title'), `<p>${esc(t('corrupt_body'))}</p>
    <div class="form-actions"><button class="btn primary" id="corruptDl">${esc(t('corrupt_download'))}</button><button class="btn ghost" data-close>${esc(t('corrupt_continue'))}</button></div>`);
  $('#corruptDl', body).onclick = () => downloadFile(`daydash-damaged-${todayIso()}.txt`, loadProblem.raw, 'text/plain');
}

/* ---------- start ---------- */
async function start() {
  setLang(db.settings.lang);
  applyTheme();
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { applyTheme(); renderChrome(); });
  if (db.settings.pin) await showLock();
  window.addEventListener('hashchange', () => { closeSheet(true); render(); window.scrollTo(0, 0); });
  render();
  if (loadProblem) showCorruptNotice();
  absorbNativeFired(); syncNativeReminders();
  checkReminders();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { absorbNativeFired(); syncNativeReminders(); checkReminders(); } });
}

/* Two tabs open at once: when the other one saves, take its newest data so this one never overwrites it with old data. */
window.addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY || !e.newValue) return;
  try {
    db = normalizeDb(JSON.parse(e.newValue));
    closeSheet(true); setLang(db.settings.lang); applyTheme(); render();
    toast(t('tab_synced'));
  } catch (err) { console.warn('Could not read the other tab\'s data', err); }
});

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.deferredInstall = e; });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) toast(t('app_updated'), { label: t('reload'), run: () => location.reload() }); });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

start();
// Ask the browser not to wipe our data when the phone is low on space (it may say no; nothing breaks).
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignore */ }
