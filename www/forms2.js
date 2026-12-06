/* DayDash — forms for events, calendars, projects and goals. */

function calOptions(selected) { return db.calendars.map(c => `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc(calendarName(c))}</option>`).join(''); }
function colorPicker(name, current) { return `<div class="colors" data-colors="${esc(name)}">${PALETTE.map(c => `<button type="button" class="swatch ${c === current ? 'on' : ''}" style="background:${c}" data-value="${c}" aria-label="${esc(c)}"></button>`).join('')}</div>`; }
function bindColors(root, name) { const box = $(`[data-colors="${name}"]`, root); box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('button', box).forEach(x => x.classList.toggle('on', x === b)); }); return () => { const on = $('button.on', box); return on ? on.dataset.value : PALETTE[0]; }; }

function openEventForm(id, preset, occDate) {
  const editing = id ? getRecord('events', id) : null;
  if (id && !editing) return;
  const x = editing ? JSON.parse(JSON.stringify(editing)) : Object.assign({ title: '', notes: '', location: '', date: calUi.date, endDate: null, allDay: true, start: null, end: null, calendarId: MAIN_CAL, repeat: null, until: null, remind: [] }, preset || {});
  const body = openSheet(editing ? t('edit_event') : t('new_event'), `
    <form class="form task-form" id="evForm" autocomplete="off">
      <div class="field"><label for="evTitle">${esc(t('ev_title'))}</label><input id="evTitle" name="title" maxlength="300" value="${esc(x.title)}" required ${editing ? '' : 'autofocus'}></div>
      <div class="field"><label for="evCal">${esc(t('calendars'))}</label><select id="evCal" name="calendarId">${calOptions(x.calendarId)}</select></div>
      <label class="chk switch-line"><input type="checkbox" id="evAll" ${x.allDay ? 'checked' : ''}> <span>${esc(t('ev_all_day'))}</span></label>
      <div class="two"><div class="field"><label for="evDate">${esc(t('ev_date'))}</label><input id="evDate" name="date" type="date" value="${esc(x.date)}" required></div>
        <div class="field" id="evEndDateBox"><label for="evEndDate">${esc(t('ev_end_date'))}</label><input id="evEndDate" name="endDate" type="date" value="${esc(x.endDate || '')}"></div></div>
      <div class="two" id="evTimes"><div class="field"><label for="evStart">${esc(t('ev_start'))}</label><input id="evStart" name="start" type="time" value="${esc(x.start || '')}"></div>
        <div class="field"><label for="evEnd">${esc(t('ev_end'))}</label><input id="evEnd" name="end" type="time" value="${esc(x.end || '')}"></div></div>
      <small class="hint" id="evWarn"></small>
      <div class="field"><label for="evLoc">${esc(t('ev_location'))}</label><input id="evLoc" name="location" maxlength="200" value="${esc(x.location || '')}"></div>
      <div class="field"><label for="evRep">${esc(t('repeat'))}</label>
        <div class="two"><select id="evRep" name="rep">${['', 'day', 'week', 'month', 'year'].map(u => `<option value="${u}" ${(x.repeat ? x.repeat.every : '') === u ? 'selected' : ''}>${esc(u ? t('rp_' + u) : t('rp_none'))}</option>`).join('')}</select>
        <input id="evInt" name="interval" type="number" inputmode="numeric" min="1" max="365" value="${x.repeat ? x.repeat.interval : 1}" aria-label="${esc(t('rp_every'))}"></div>
        <div class="seg small wk" id="evDays" ${x.repeat && x.repeat.every === 'week' ? '' : 'hidden'}>${[0, 1, 2, 3, 4, 5, 6].map(d => `<button type="button" data-value="${d}" class="${x.repeat && x.repeat.days && x.repeat.days.includes(d) ? 'on' : ''}">${esc(dayName(d))}</button>`).join('')}</div>
        <div class="field" id="evUntilBox"><label for="evUntil">${esc(t('ev_until'))}</label><input id="evUntil" name="until" type="date" value="${esc(x.until || '')}"></div></div>
      <div class="field"><label>${esc(t('ev_remind'))}</label><div class="seg small wrapseg" id="evRem">${EVENT_REMINDS.map(m => `<button type="button" data-value="${m}" class="${x.remind.includes(m) ? 'on' : ''}">${esc(t('rm_' + m))}</button>`).join('')}</div><small class="hint">${esc(t('reminder_note'))}</small></div>
      <div class="field"><label for="evNotes">${esc(t('notes'))}</label><textarea id="evNotes" name="notes" rows="3" maxlength="5000">${esc(x.notes)}</textarea></div>
      <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button></div>
      ${editing ? `<div class="form-actions wrap">
        <button type="button" class="btn tiny ghost" id="evDup">${esc(t('duplicate'))}</button>
        ${editing.repeat && occDate ? `<button type="button" class="btn tiny ghost" id="evSkip">${esc(t('ev_skip'))}</button>` : ''}
        <button type="button" class="btn tiny ghost danger" id="evDel">${ICON.trash}${esc(t('delete'))}</button></div>` : ''}
    </form>`);
  const f = $('#evForm', body);
  const sync = () => {
    const all = $('#evAll', body).checked;
    $('#evTimes', body).hidden = all; $('#evEndDateBox', body).hidden = !all || !!$('#evRep', body).value;
    $('#evUntilBox', body).hidden = !$('#evRep', body).value;
    $('#evDays', body).hidden = $('#evRep', body).value !== 'week';
    const date = $('#evDate', body).value, st = $('#evStart', body).value, en = $('#evEnd', body).value;
    const warn = [];
    if (!all && st && validIsoDate(date)) {
      const c = conflictsFor(date, st, en || null, editing ? editing.id : undefined);
      if (c.length) warn.push(t('ev_conflict', { n: c.map(e => e.title).join(', ') }));
      if (outsideWorkingHours(st, en || null)) warn.push(t('ev_outside'));
    }
    $('#evWarn', body).textContent = warn.join(' · ');
  };
  ['#evAll', '#evRep', '#evDate', '#evStart', '#evEnd'].forEach(s => $(s, body).addEventListener('input', sync)); sync();
  $('#evDays', body).addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.classList.toggle('on'); });
  $('#evRem', body).addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.classList.toggle('on'); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const all = $('#evAll', body).checked, every = f.rep.value;
    const patch = {
      title: f.title.value.trim(), calendarId: f.calendarId.value, allDay: all, date: f.date.value, endDate: all && !every ? (f.endDate.value || null) : null,
      start: all ? null : (f.start.value || null), end: all ? null : (f.end.value || null), location: f.location.value, notes: f.notes.value,
      repeat: every ? { every, interval: Math.max(1, Math.min(365, parseInt(f.interval.value, 10) || 1)), days: every === 'week' ? $$('#evDays button.on', body).map(b => Number(b.dataset.value)) : undefined } : null,
      until: every ? (f.until.value || null) : null,
      remind: $$('#evRem button.on', body).map(b => Number(b.dataset.value))
    };
    if (!patch.title) { toast(t('task_empty')); return; }
    if (!validIsoDate(patch.date)) return;
    const saved = editing ? editEvent(editing.id, patch) : createEvent(patch);
    if (!saved) return;
    const clash = saved.start ? conflictsFor(saved.date, saved.start, saved.end, saved.id) : [];
    calUi.date = saved.date;
    closeSheet(); afterChange(clash.length ? t('ev_conflict', { n: clash.map(c => c.title).join(', ') }) : t('ev_saved'));
  });
  if (editing) {
    $('#evDup', body).onclick = () => { duplicateEvent(editing.id); closeSheet(); afterChange(t('task_duplicated')); };
    const sk = $('#evSkip', body); if (sk) sk.onclick = () => { skipOccurrence(editing.id, occDate); closeSheet(); afterChange(t('ev_skipped')); };
    $('#evDel', body).onclick = () => { const eid = editing.id; trashRecord('events', eid); closeSheet(); afterChange(t('ev_deleted'), { label: t('undo'), run: () => { restoreFromTrash(eid); afterChange(); } }); };
  }
}

function openCalendarsSheet() {
  const body = openSheet(t('calendars_manage'), '');
  const draw = () => {
    body.innerHTML = `<div class="stack">${db.calendars.map(c => `<div class="card cal-edit" data-cal="${esc(c.id)}">
        <div class="two"><input class="cal-name" maxlength="40" value="${esc(calendarName(c))}" aria-label="${esc(t('cal_name'))}">
        <span class="head-actions"><button class="btn tiny ghost" data-act="toggle">${esc(c.hidden ? t('cal_show') : t('cal_hide'))}</button>${c.id !== MAIN_CAL ? `<button class="btn tiny ghost danger" data-act="del">${ICON.trash}</button>` : ''}</span></div>
        ${colorPicker('c' + c.id, c.color)}</div>`).join('')}</div>
      <small class="hint">${esc(t('cal_delete_note'))}</small>
      <form class="form" id="calNew"><div class="field"><label>${esc(t('cal_add'))}</label><input name="name" maxlength="40" placeholder="${esc(t('cal_name'))}"></div>${colorPicker('new', PALETTE[db.calendars.length % PALETTE.length])}
      <div class="form-actions"><button class="btn primary">${ICON.plus}${esc(t('cal_add'))}</button></div></form>`;
    $$('.cal-edit', body).forEach(box => {
      const id = box.dataset.cal;
      $('.cal-name', box).addEventListener('change', e => { const v = e.target.value.trim(); if (v) { updateRecord('calendars', id, { name: v }); render(); } else draw(); });
      $('[data-colors]', box).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; updateRecord('calendars', id, { color: b.dataset.value }); $$('button', e.currentTarget).forEach(x => x.classList.toggle('on', x === b)); render(); });
      $('[data-act=toggle]', box).onclick = () => { const c = getRecord('calendars', id); updateRecord('calendars', id, { hidden: !c.hidden }); draw(); render(); };
      const del = $('[data-act=del]', box); if (del) del.onclick = () => { if (confirm(t('cal_delete_note'))) { deleteCalendar(id); draw(); render(); } };
    });
    const pick = bindColors(body, 'new');
    $('#calNew', body).addEventListener('submit', e => { e.preventDefault(); const c = createCalendar(e.target.name.value, pick()); if (c) { draw(); render(); } });
  };
  draw();
}

function openProjectForm(id) {
  const editing = id ? projectById(id) : null; if (id && !editing) return;
  const x = editing || { name: '', notes: '', color: PALETTE[db.projects.length % PALETTE.length], status: 'active', group: '', deadline: null };
  const body = openSheet(editing ? t('edit_project') : t('new_project'), `
    <form class="form task-form" id="pjForm" autocomplete="off">
      <div class="field"><label for="pjName">${esc(t('pj_name'))}</label><input id="pjName" name="name" maxlength="100" value="${esc(x.name)}" required ${editing ? '' : 'autofocus'}></div>
      <div class="two"><div class="field"><label for="pjGroup">${esc(t('pj_group'))}</label><input id="pjGroup" name="group" maxlength="40" list="pjGroups" value="${esc(x.group)}"><datalist id="pjGroups">${[...new Set(db.projects.map(p => p.group).filter(Boolean))].map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
        <div class="field"><label for="pjDead">${esc(t('pj_deadline'))}</label><input id="pjDead" name="deadline" type="date" value="${esc(x.deadline || '')}"></div></div>
      <div class="field"><label>${esc(t('pj_status'))}</label><div class="seg small" id="pjSt">${PROJECT_STATUS.map(s => `<button type="button" data-value="${s}" class="${x.status === s ? 'on' : ''}">${esc(t('st_' + s))}</button>`).join('')}</div></div>
      <div class="field"><label>${esc(t('pj_color'))}</label>${colorPicker('pj', x.color)}</div>
      <div class="field"><label for="pjNotes">${esc(t('notes'))}</label><textarea id="pjNotes" name="notes" rows="3" maxlength="5000">${esc(x.notes)}</textarea></div>
      <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button></div>
      ${editing ? `<div class="form-actions wrap"><button type="button" class="btn tiny ghost" id="pjDup">${esc(t('duplicate'))}</button><button type="button" class="btn tiny ghost" id="pjArch">${esc(t('archive'))}</button><button type="button" class="btn tiny ghost danger" id="pjDel">${ICON.trash}${esc(t('delete'))}</button></div>` : ''}
    </form>`);
  let status = x.status; const pick = bindColors(body, 'pj');
  $('#pjSt', body).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; status = b.dataset.value; $$('#pjSt button', body).forEach(y => y.classList.toggle('on', y === b)); });
  $('#pjForm', body).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    const patch = { name: f.name.value.trim(), group: f.group.value, deadline: f.deadline.value || null, notes: f.notes.value, status, color: pick() };
    if (!patch.name) { toast(t('task_empty')); return; }
    const saved = editing ? updateRecord('projects', editing.id, patch) : createProject(patch);
    closeSheet(); afterChange(t('pj_saved'));
    if (saved && !editing) location.hash = '#project/' + saved.id;
  });
  if (editing) {
    $('#pjDup', body).onclick = () => { const c = duplicateProject(editing.id); closeSheet(); afterChange(t('pj_dup')); if (c) location.hash = '#project/' + c.id; };
    $('#pjArch', body).onclick = () => { updateRecord('projects', editing.id, { archived: true }); closeSheet(); afterChange(t('task_archived')); location.hash = '#projects'; };
    $('#pjDel', body).onclick = () => { const pid = editing.id; trashProject(pid); closeSheet(); location.hash = '#projects'; afterChange(t('pj_deleted'), { label: t('undo'), run: () => { restoreFromTrash(pid); afterChange(); } }); };
  }
}

function openGoalForm(id) {
  const editing = id ? goalById(id) : null; if (id && !editing) return;
  const x = editing || { title: '', notes: '', target: null, status: 'active', manual: null };
  const linked = editing ? goalTasks(editing.id) : [];
  const pickable = db.tasks.filter(tk => !tk.parentId && !tk.done && !tk.archived && tk.goalId !== (editing && editing.id));
  const body = openSheet(editing ? t('edit_goal') : t('new_goal'), `
    <form class="form task-form" id="glForm" autocomplete="off">
      <div class="field"><label for="glTitle">${esc(t('goal_title'))}</label><input id="glTitle" name="title" maxlength="200" value="${esc(x.title)}" required ${editing ? '' : 'autofocus'}></div>
      <div class="two"><div class="field"><label for="glTarget">${esc(t('goal_target'))}</label><input id="glTarget" name="target" type="date" value="${esc(x.target || '')}"></div>
        <div class="field"><label for="glManual">${esc(t('goal_manual'))}</label><input id="glManual" name="manual" type="number" inputmode="numeric" min="0" max="100" value="${x.manual ?? ''}"></div></div>
      <div class="field"><label>${esc(t('pj_status'))}</label><div class="seg small" id="glSt">${PROJECT_STATUS.map(s => `<button type="button" data-value="${s}" class="${x.status === s ? 'on' : ''}">${esc(t('st_' + s))}</button>`).join('')}</div></div>
      <div class="field"><label for="glNotes">${esc(t('notes'))}</label><textarea id="glNotes" name="notes" rows="3" maxlength="5000">${esc(x.notes)}</textarea></div>
      ${editing ? `<div class="field"><label>${esc(t('goal_tasks'))} · ${num(goalProgress(editing.id), 0)}%</label><div id="glTasks">${linked.length ? linked.map(tk => `<div class="mini-row"><span class="${tk.done ? 'struck' : ''}">${esc(tk.title)}</span><button type="button" class="btn tiny ghost" data-unlink="${esc(tk.id)}">${esc(t('goal_unlink'))}</button></div>`).join('') : `<small class="hint">${esc(t('goal_no_tasks'))}</small>`}</div>
        <div class="two"><select id="glPick"><option value="">${esc(t('goal_link_pick'))}</option>${pickable.map(tk => `<option value="${esc(tk.id)}">${esc(tk.title)}</option>`).join('')}</select><button type="button" class="btn tiny ghost" id="glLink">${esc(t('goal_link'))}</button></div></div>` : ''}
      <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button></div>
      ${editing ? `<div class="form-actions wrap"><button type="button" class="btn tiny ghost danger" id="glDel">${ICON.trash}${esc(t('delete'))}</button></div>` : ''}
    </form>`);
  let status = x.status;
  $('#glSt', body).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; status = b.dataset.value; $$('#glSt button', body).forEach(y => y.classList.toggle('on', y === b)); });
  $('#glForm', body).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    const patch = { title: f.title.value.trim(), target: f.target.value || null, manual: f.manual.value === '' ? null : Number(f.manual.value), status, notes: f.notes.value };
    if (!patch.title) { toast(t('task_empty')); return; }
    if (editing) updateRecord('goals', editing.id, patch); else createGoal(patch);
    closeSheet(); afterChange(t('goal_saved'));
  });
  if (editing) {
    body.addEventListener('click', e => { const b = e.target.closest('[data-unlink]'); if (b) { linkTaskToGoal(b.dataset.unlink, null); closeSheet(true); afterChange(); openGoalForm(editing.id); } });
    $('#glLink', body).onclick = () => { const v = $('#glPick', body).value; if (v) { linkTaskToGoal(v, editing.id); closeSheet(true); afterChange(); openGoalForm(editing.id); } };
    $('#glDel', body).onclick = () => { const gid = editing.id; trashRecord('goals', gid); closeSheet(); afterChange(t('goal_deleted'), { label: t('undo'), run: () => { restoreFromTrash(gid); afterChange(); } }); };
  }
}
