/* DayDash — Focus page, time-entry sheets, focus settings. */

const fcUi = { mode: 'pomodoro', minutes: 25, breakMinutes: 5, taskId: '' };

function durText(sec) { const m = Math.round(sec / 60), h = Math.floor(m / 60); return h ? num(h, 0) + t('unit_h') + ' ' + num(m % 60, 0) + t('unit_m') : num(m, 0) + t('unit_m'); }
function clockText(ms) { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; const p = v => String(v).padStart(2, '0'); return localDigits((h ? h + ':' : '') + p(m) + ':' + p(x)); }
function liveClockMs() { return timer.planned > 0 ? timerRemainingMs() : timerElapsedMs(); }
function phaseLabel() { return t(timer.phase === 'work' ? (timer.mode === 'stopwatch' ? 'fc_mode_stopwatch' : 'fc_phase_work') : timer.phase === 'long' ? 'fc_phase_long' : 'fc_phase_break'); }
function openTaskOptions(sel) { return `<option value="">${esc(t('fc_no_task'))}</option>` + db.tasks.filter(x => !x.parentId && !x.archived && (!x.done || x.id === sel)).slice(0, 300).map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.title)}</option>`).join(''); }
function bar(pct, label, sub) { return `<div class="hbar"><div class="hbar-top"><span>${esc(label)}</span><small>${esc(sub)}</small></div>${progress(Math.min(100, pct), 'var(--accent)')}</div>`; }

function timerCard() {
  if (timer) {
    const tk = timer.taskId && db.tasks.find(x => x.id === timer.taskId);
    return `<div class="card timer-card ${timer.phase !== 'work' ? 'is-break' : ''}">
      <small class="muted">${esc(phaseLabel())}${timer.pausedAt ? ' · ' + esc(t('fc_paused')) : ''}</small>
      <div class="clock" id="timerClock" role="timer" aria-live="off">${esc(clockText(liveClockMs()))}</div>
      ${tk ? `<span class="chip">${esc(tk.title)}</span>` : ''}
      <div class="form-actions wrap">
        ${timer.phase === 'work' ? (timer.pausedAt ? `<button class="btn primary" data-action="fcResume">${esc(t('fc_resume'))}</button>` : `<button class="btn ghost" data-action="fcPause">${esc(t('fc_pause'))}</button>`) + `<button class="btn ${timer.pausedAt ? 'ghost' : 'primary'}" data-action="fcStop">${esc(t('fc_stop'))}</button>` : `<button class="btn ghost" data-action="fcSkipBreak">${esc(t('fc_skip_break'))}</button>`}
      </div><small class="hint">${esc(t('fc_in_app_note'))}</small></div>`;
  }
  const m = fcUi.mode, S = db.settings;
  const modes = ['pomodoro', 'custom', 'stopwatch', 'countdown'];
  return `<div class="card timer-card">
    <div class="seg small wrapseg" data-fcmode>${modes.map(k => `<button type="button" class="${m === k ? 'on' : ''}" data-action="fcMode" data-id="${k}">${esc(t('fc_mode_' + k))}</button>`).join('')}</div>
    <div class="clock idle">${esc(m === 'pomodoro' ? clockText(S.focusMin * 60000) : m === 'stopwatch' ? clockText(0) : clockText(fcUi.minutes * 60000))}</div>
    ${m === 'custom' || m === 'countdown' ? `<div class="two"><div class="field"><label for="fcMin">${esc(t('fc_minutes'))}</label><input id="fcMin" type="number" inputmode="numeric" min="1" max="600" value="${fcUi.minutes}"></div>${m === 'custom' ? `<div class="field"><label for="fcBrk">${esc(t('fc_break_minutes'))}</label><input id="fcBrk" type="number" inputmode="numeric" min="0" max="120" value="${fcUi.breakMinutes}"></div>` : '<span></span>'}</div>` : ''}
    ${m === 'pomodoro' ? `<small class="hint">${esc(S.focusMin + ' / ' + S.breakMin + ' / ' + S.longBreakMin + ' ' + t('unit_m'))}</small>` : ''}
    <div class="field"><label for="fcTask">${esc(t('fc_task'))}</label><select id="fcTask">${openTaskOptions(fcUi.taskId)}</select></div>
    <div class="form-actions wrap"><button class="btn primary" data-action="fcStart">${esc(t('fc_start'))}</button><button class="btn ghost" data-action="fcDeep">${esc(t('fc_deep'))}</button></div></div>`;
}

function renderFocus() {
  const S = db.settings, today = focusToday(), week = focusThisWeek(), st = focusStreak(), sc = productivityScore();
  const days = focusLastDays(7), max = Math.max(60, ...days.map(d => d.seconds));
  const f0 = todayIso(), f6 = addDays(f0, -6);
  const byTask = focusByTask(f6, f0).slice(0, 6), byProj = focusByProject(f6, f0).slice(0, 6), ev = estimateVsActual().slice(0, 6);
  const hist = db.sessions.slice().sort((a, b) => ((a.start || a.date) < (b.start || b.date)) ? 1 : -1).slice(0, 25);
  const taskName = id => { const tk = id && db.tasks.find(x => x.id === id); return tk ? tk.title : t('fc_no_task_label'); };
  return `${pageHead(t('focus'), '', '', `<button class="btn tiny ghost" data-action="fcSettings">${esc(t('fc_settings'))}</button>`)}
  ${timerCard()}
  <div class="stat-grid">
    <div class="card stat"><b>${esc(durText(today))}</b><small>${esc(t('fc_today'))}</small>${S.dailyGoal ? progress(Math.round(today / 60 / S.dailyGoal * 100), 'var(--accent)') + `<small>${esc(t('fc_goal_today'))}: ${esc(num(S.dailyGoal, 0))}${esc(t('unit_m'))}</small>` : ''}</div>
    <div class="card stat"><b>${esc(durText(week))}</b><small>${esc(t('fc_week'))}</small>${S.weeklyGoal ? progress(Math.round(week / 60 / S.weeklyGoal * 100), 'var(--accent)') + `<small>${esc(t('fc_goal_week'))}: ${esc(num(S.weeklyGoal, 0))}${esc(t('unit_m'))}</small>` : ''}</div>
    <div class="card stat"><b>${esc(t('hb_days', { n: num(st.current, 0) }))}</b><small>${esc(t('fc_streak'))} · ${esc(t('hb_best'))} ${esc(num(st.best, 0))}</small></div>
    <div class="card stat"><b>${sc.score === null ? '–' : num(sc.score, 0) + '%'}</b><small>${esc(sc.score === null ? t('fc_score_none') : t('fc_score'))}</small>${sc.score === null ? '' : `<small>${Object.keys(sc.parts).map(k => esc(t('fc_score_' + k)) + ' ' + num(sc.parts[k], 0) + '%').join(' · ')}</small>`}</div>
  </div>
  <p class="hint">${esc(t('fc_score_note'))}</p>
  <div class="block-head"><h2>${esc(t('fc_last7'))}</h2></div>
  <div class="card trend" style="--hc:var(--accent)">${days.map(d => `<div class="bar"><i style="height:${d.seconds ? Math.max(3, Math.round(d.seconds / max * 100)) : 3}%" class="${d.seconds ? '' : 'none'}"></i><small>${d.seconds ? num(Math.round(d.seconds / 60), 0) : '–'}</small></div>`).join('')}</div>
  ${byTask.length ? `<div class="block-head"><h2>${esc(t('fc_by_task'))}</h2></div><div class="card">${byTask.map(x => bar(Math.round(x.seconds / byTask[0].seconds * 100), x.id ? x.label : t('fc_no_task_label'), durText(x.seconds))).join('')}</div>` : ''}
  ${byProj.some(x => x.id) ? `<div class="block-head"><h2>${esc(t('fc_by_project'))}</h2></div><div class="card">${byProj.map(x => bar(Math.round(x.seconds / byProj[0].seconds * 100), x.id ? x.label : t('fc_no_task_label'), durText(x.seconds))).join('')}</div>` : ''}
  ${ev.length ? `<div class="block-head"><h2>${esc(t('fc_est'))}</h2></div><div class="card">${ev.map(x => bar(Math.round(x.tracked / x.estimate * 100), x.title, t('fc_est_row', { a: num(x.tracked, 0) + t('unit_m'), e: num(x.estimate, 0) + t('unit_m') }))).join('')}</div>` : ''}
  <div class="block-head"><h2>${esc(t('fc_history'))}</h2><button class="btn tiny ghost" data-action="fcAddTime">${ICON.plus}${esc(t('fc_add_time'))}</button></div>
  ${hist.length ? `<div class="card list">${hist.map(s => `<button class="row note-row" data-action="fcEdit" data-id="${esc(s.id)}"><span class="row-main"><b>${esc(taskName(s.taskId))}</b><small>${esc(fmtDate(s.date))}${s.start ? ' · ' + esc(hmShow(s.start.slice(11))) : ''} · ${esc(t('fc_mode_' + s.mode))}${s.completed ? '' : ' · ' + esc(t('fc_incomplete'))}${s.note ? ' · ' + esc(s.note.slice(0, 40)) : ''}</small></span><span class="chip">${esc(durText(s.seconds))}</span></button>`).join('')}</div><div class="form-actions"><button class="btn tiny ghost" data-action="fcExport">${ICON.download}${esc(t('fc_export'))}</button></div>` : `<p class="hint">${esc(t('fc_no_history'))}</p>`}`;
}

function openSessionForm(id) {
  const editing = id ? sessionById(id) : null; if (id && !editing) return;
  const x = editing || { date: todayIso(), seconds: 25 * 60, taskId: fcUi.taskId || null, note: '', tags: [] };
  const body = openSheet(editing ? t('fc_edit_time') : t('fc_add_time'), `
    <form class="form" id="fcForm" autocomplete="off">
      <div class="two"><div class="field"><label for="fsMin">${esc(t('fc_minutes_f'))}</label><input id="fsMin" name="minutes" type="number" inputmode="numeric" min="1" max="1440" value="${Math.round(x.seconds / 60)}" required></div>
        <div class="field"><label for="fsDate">${esc(t('fc_date'))}</label><input id="fsDate" name="date" type="date" max="${todayIso()}" value="${esc(x.date)}" required></div></div>
      <div class="field"><label for="fsTask">${esc(t('fc_task'))}</label><select id="fsTask" name="taskId">${openTaskOptions(x.taskId)}</select></div>
      <div class="field"><label for="fsNote">${esc(t('fc_note'))}</label><input id="fsNote" name="note" maxlength="500" value="${esc(x.note)}"></div>
      <div class="field"><label for="fsTags">${esc(t('nt_tags'))}</label><input id="fsTags" name="tags" maxlength="200" value="${esc(x.tags.join(', '))}"></div>
      <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button></div>
      ${editing ? `<div class="form-actions wrap"><button type="button" class="btn tiny ghost danger" id="fsDel">${ICON.trash}${esc(t('delete'))}</button></div>` : ''}
    </form>`);
  $('#fcForm', body).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    const tags = f.tags.value.split(',').map(s => s.trim()).filter(Boolean);
    const saved = editing ? editSession(editing.id, { minutes: f.minutes.value, date: f.date.value, taskId: f.taskId.value, note: f.note.value, tags }) : addManualTime({ minutes: f.minutes.value, date: f.date.value, taskId: f.taskId.value, note: f.note.value, tags });
    if (!saved) { toast(t('fc_minutes_f')); return; }
    closeSheet(); afterChange(t('saved'));
  });
  if (editing) $('#fsDel', body).onclick = () => { const r = deleteSession(editing.id); closeSheet(); afterChange(t('fc_deleted'), { label: t('undo'), run: () => { undeleteSession(r); afterChange(); } }); };
}

function openFocusSettings() {
  const S = db.settings, fld = (k, label, lo, hi) => `<div class="field"><label for="fs_${k}">${esc(t(label))}</label><input id="fs_${k}" name="${k}" type="number" inputmode="numeric" min="${lo}" max="${hi}" value="${S[k]}"></div>`;
  const body = openSheet(t('fc_settings'), `<form class="form" id="fsForm">
    <div class="two">${fld('focusMin', 'fc_set_focus', 1, 240)}${fld('breakMin', 'fc_set_break', 0, 60)}</div>
    <div class="two">${fld('longBreakMin', 'fc_set_long', 0, 120)}${fld('longEvery', 'fc_set_every', 2, 12)}</div>
    <div class="two">${fld('dailyGoal', 'fc_set_daily', 0, 1440)}${fld('weeklyGoal', 'fc_set_weekly', 0, 10080)}</div>
    <small class="hint">0 = ${esc(t('fc_goal_off'))}</small>
    <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button></div></form>`);
  $('#fsForm', body).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target, next = Object.assign({}, S);
    ['focusMin', 'breakMin', 'longBreakMin', 'longEvery', 'dailyGoal', 'weeklyGoal'].forEach(k => { next[k] = parseInt(f[k].value, 10); });
    db.settings = normalizeSettings(Object.assign({}, S, next)); saveDb(); closeSheet(); afterChange(t('fc_saved_s'));
  });
}
