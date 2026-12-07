/* DayDash — forms (popups): quick capture and the full task form. */

const WEEKDAY_ORDER_BN = null;   // names come from t('days_short')

function openCapture() {
  const projects = db.projects.filter(p => !p.archived);
  const body = openSheet(t('capture'), `
    <form class="form" id="capForm" autocomplete="off">
      <div class="field"><label for="capTitle">${esc(t('capture_title'))}</label>
        <input id="capTitle" name="title" maxlength="300" placeholder="${esc(t('capture_ph'))}" autofocus required></div>
      <div class="field"><label>${esc(t('due'))}</label>
        <div class="chips-row" id="capDue"><button type="button" data-value="" class="on">${esc(t('no_date'))}</button><button type="button" data-value="today">${esc(t('today_word'))}</button><button type="button" data-value="tomorrow">${esc(t('tomorrow'))}</button><button type="button" data-value="week">${esc(t('next_week'))}</button></div></div>
      <div class="field"><label>${esc(t('pri'))}</label>
        <div class="chips-row" id="capPri">${[0, 1, 2, 3].map(p => `<button type="button" data-value="${p}" class="${p === 0 ? 'on' : ''}">${esc(t('pri_' + p))}</button>`).join('')}</div></div>
      ${projects.length ? `<div class="field"><label for="capProj">${esc(t('project'))}</label><select id="capProj" name="projectId"><option value="">—</option>${projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>` : ''}
      <div class="form-actions sticky"><button class="btn ghost" type="button" id="capMore">${esc(t('edit_task'))}</button><button class="btn primary" type="submit">${ICON.plus}${esc(t('add'))}</button></div>
    </form>`);
  let due = '', pri = 0;
  const pick = (id, set) => $(id, body).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.value); $$(id + ' button', body).forEach(x => x.classList.toggle('on', x === b)); });
  pick('#capDue', v => { due = v; }); pick('#capPri', v => { pri = Number(v); });
  const dueIso = () => due === 'today' ? todayIso() : due === 'tomorrow' ? addDays(todayIso(), 1) : due === 'week' ? addDays(todayIso(), 7) : null;
  const proj = () => { const el = $('#capProj', body); return el && el.value ? el.value : null; };
  $('#capForm', body).addEventListener('submit', e => {
    e.preventDefault();
    const title = e.target.title.value.trim();
    if (!title) { toast(t('task_empty')); return; }
    createTask({ title, due: dueIso(), priority: pri, projectId: proj() });
    closeSheet(); afterChange(t('task_added'));
  });
  $('#capMore', body).addEventListener('click', () => {
    const title = $('#capTitle', body).value.trim(), d = dueIso(), p = proj();
    closeSheet(true); openTaskForm(null, { title, due: d, priority: pri, projectId: p });
  });
}

/** Full task form. id = edit that task; null = new (with optional starting values). */
function openTaskForm(id, preset) {
  const editing = id ? taskById(id) : null;
  if (id && !editing) return;
  const x = editing ? JSON.parse(JSON.stringify(editing)) : Object.assign({}, TASK_DEFAULTS, preset || {});
  const rem = x.remind.map(r => ({ at: r.at, fired: r.fired }));
  let checklist = x.checklist.map(c => ({ id: c.id, text: c.text, done: c.done }));
  const days = dayName.bind(null);
  const body = openSheet(editing ? t('edit_task') : t('new_task'), `
    <form class="form task-form" id="taskForm" autocomplete="off">
      <div class="field"><label for="tfTitle">${esc(t('capture_title'))}</label><input id="tfTitle" name="title" maxlength="300" value="${esc(x.title)}" required ${editing ? '' : 'autofocus'}></div>
      <section class="grp"><h3>${esc(t('when'))}</h3>
        <div class="chips-row" id="tfQuick">${[['today', t('today_word')], ['tomorrow', t('tomorrow')], ['week', t('next_week')], ['none', t('no_date')]].map(([k, l]) => `<button type="button" data-q="${k}">${esc(l)}</button>`).join('')}</div>
        <div class="two"><div class="field"><label for="tfDue">${esc(t('due'))}</label><input id="tfDue" name="due" type="date" value="${esc(x.due || '')}"></div>
          <div class="field"><label for="tfTime">${esc(t('due_time'))}</label><input id="tfTime" name="dueTime" type="time" value="${esc(x.dueTime || '')}"></div></div></section>
      <div class="field"><label>${esc(t('pri'))}</label>
        <div class="chips-row" id="tfPri">${[0, 1, 2, 3].map(p => `<button type="button" data-value="${p}" class="${x.priority === p ? 'on' : ''}">${esc(t('pri_' + p))}</button>`).join('')}</div></div>

      <details class="fold" id="fdRepeat" ${x.repeat || x.remind.length ? 'open' : ''}><summary><span>${esc(t('sec_repeat'))}</span><small id="sumRepeat"></small></summary><div class="fold-body">
        <div class="field"><label for="tfRep">${esc(t('repeat'))}</label>
          <div class="two"><select id="tfRep" name="rep">${['', 'day', 'week', 'month', 'year'].map(u => `<option value="${u}" ${(x.repeat ? x.repeat.every : '') === u ? 'selected' : ''}>${esc(u ? t('rp_' + u) : t('rp_none'))}</option>`).join('')}</select>
          <input id="tfInt" name="interval" type="number" inputmode="numeric" min="1" max="365" value="${x.repeat ? x.repeat.interval : 1}" aria-label="${esc(t('rp_every'))}"></div>
          <div class="seg small wk" id="tfDays" ${x.repeat && x.repeat.every === 'week' ? '' : 'hidden'}>${[0, 1, 2, 3, 4, 5, 6].map(d => `<button type="button" data-value="${d}" class="${x.repeat && x.repeat.days && x.repeat.days.includes(d) ? 'on' : ''}">${esc(dayName(d))}</button>`).join('')}</div></div>
        <div class="field"><label>${esc(t('reminders'))}</label><div id="tfRem"></div>
          <div class="two"><input id="tfRemIn" type="datetime-local" aria-label="${esc(t('add_reminder'))}"><button type="button" class="btn tiny ghost" id="tfRemAdd">${ICON.plus}${esc(t('add_reminder'))}</button></div>
          <small class="hint">${esc(t('reminder_note'))}</small></div></div></details>

      <details class="fold" id="fdOrg" ${x.projectId || x.goalId || x.category || x.tags.length ? 'open' : ''}><summary><span>${esc(t('sec_organise'))}</span><small id="sumOrg"></small></summary><div class="fold-body">
        <div class="two"><div class="field"><label for="tfProj">${esc(t('project'))}</label><select id="tfProj" name="projectId"><option value="">—</option>${db.projects.filter(p => !p.archived || p.id === x.projectId).map(p => `<option value="${esc(p.id)}" ${p.id === x.projectId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
          <div class="field"><label for="tfGoal">${esc(t('goal'))}</label><select id="tfGoal" name="goalId"><option value="">—</option>${db.goals.filter(g => !g.archived || g.id === x.goalId).map(g => `<option value="${esc(g.id)}" ${g.id === x.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></div></div>
        <div class="two"><div class="field"><label for="tfCat">${esc(t('category'))}</label><input id="tfCat" name="category" maxlength="40" list="catList" value="${esc(x.category)}"><datalist id="catList">${allCategories().map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
          <div class="field"><label for="tfTags">${esc(t('tags'))}</label><input id="tfTags" name="tags" value="${esc(x.tags.join(' '))}" placeholder="${esc(t('tags_hint'))}"></div></div></div></details>

      <details class="fold" id="fdNotes" ${x.notes ? 'open' : ''}><summary><span>${esc(t('notes'))}</span><small id="sumNotes"></small></summary><div class="fold-body">
        <div class="field"><textarea id="tfNotes" name="notes" rows="3" maxlength="5000" aria-label="${esc(t('notes'))}">${esc(x.notes)}</textarea></div></div></details>

      <details class="fold" id="fdList" ${x.checklist.length || (editing && subtasksOf(editing.id).length) ? 'open' : ''}><summary><span>${esc(t('sec_checklist'))}</span><small id="sumList"></small></summary><div class="fold-body">
        <div class="field"><label>${esc(t('checklist'))}</label><div id="tfCl"></div>
          <div class="two"><input id="tfClIn" maxlength="200" aria-label="${esc(t('add_item'))}"><button type="button" class="btn tiny ghost" id="tfClAdd">${ICON.plus}${esc(t('add_item'))}</button></div></div>
        ${(!editing || !editing.parentId) ? `<div class="field"><label>${esc(t('subtasks'))}</label>${editing ? `<div id="tfSub"></div>
          <div class="two"><input id="tfSubIn" maxlength="300" aria-label="${esc(t('add_subtask'))}"><button type="button" class="btn tiny ghost" id="tfSubAdd">${ICON.plus}${esc(t('add_subtask'))}</button></div>` : `<small class="hint">${esc(t('subtask_after_save'))}</small>`}</div>` : ''}</div></details>

      <details class="fold" id="fdTime" ${x.start || x.estimate || x.actual ? 'open' : ''}><summary><span>${esc(t('sec_time'))}</span><small id="sumTime"></small></summary><div class="fold-body">
        <div class="field"><label for="tfStart">${esc(t('start_date'))}</label><input id="tfStart" name="start" type="date" value="${esc(x.start || '')}"></div>
        <div class="two"><div class="field"><label for="tfEst">${esc(t('estimate'))}</label><input id="tfEst" name="estimate" type="number" inputmode="numeric" min="0" max="99999" value="${x.estimate ?? ''}"></div>
          <div class="field"><label for="tfAct">${esc(t('actual'))}</label><input id="tfAct" name="actual" type="number" inputmode="numeric" min="0" max="99999" value="${x.actual ?? ''}"></div></div>
        ${editing && taskFocusSeconds(editing.id) ? `<small class="hint">${esc(t('fc_tracked', { m: durText(taskFocusSeconds(editing.id)) }))}</small>` : ''}</div></details>

      <div class="form-actions sticky"><button class="btn primary" type="submit">${esc(t('save'))}</button></div>
      ${editing ? `<details class="fold" id="fdMore"><summary><span>${esc(t('more_actions'))}</span></summary><div class="fold-body"><div class="form-actions wrap">
        <button type="button" class="btn tiny ghost" id="tfDoing">${esc(editing.doing ? t('stop_doing') : t('start_doing'))}</button>
        ${!editing.done ? `<button type="button" class="btn tiny ghost" data-action="focusTask" data-id="${esc(editing.id)}">${esc(t('fc_focus_task'))}</button>` : ''}
        <button type="button" class="btn tiny ghost" id="tfDup">${esc(t('duplicate'))}</button>
        <button type="button" class="btn tiny ghost" id="tfPostTom">${esc(t('postpone'))}: ${esc(t('tomorrow'))}</button>
        <button type="button" class="btn tiny ghost" id="tfPostWk">${esc(t('postpone'))}: ${esc(t('next_week'))}</button>
        <button type="button" class="btn tiny ghost" id="tfArch">${esc(editing.archived ? t('unarchive') : t('archive'))}</button>
        <button type="button" class="btn tiny ghost danger" id="tfDel">${ICON.trash}${esc(t('delete'))}</button></div>
        ${editing.postponed ? `<small class="hint">${esc(t('postponed_n', { n: num(editing.postponed, 0) }))}</small>` : ''}</div></details>` : ''}
    </form>`);
  const form = $('#taskForm', body);
  let priority = x.priority;
  $('#tfPri', body).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; priority = Number(b.dataset.value); $$('#tfPri button', body).forEach(y => y.classList.toggle('on', y === b)); });
  $('#tfDays', body).addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.classList.toggle('on'); });
  $('#tfRep', body).addEventListener('change', e => { $('#tfDays', body).hidden = e.target.value !== 'week'; });
  const drawRem = () => { $('#tfRem', body).innerHTML = rem.map((r, i) => `<div class="mini-row"><span>${esc(fmtDate(r.at.slice(0, 10), true))} ${esc(r.at.slice(11))}</span><button type="button" class="icon-btn" data-rem="${i}" aria-label="${esc(t('delete'))}">${ICON.x}</button></div>`).join(''); };
  const drawCl = () => { $('#tfCl', body).innerHTML = checklist.map((c, i) => `<div class="mini-row"><label class="chk"><input type="checkbox" data-cl="${i}" ${c.done ? 'checked' : ''}> <span class="${c.done ? 'struck' : ''}">${esc(c.text)}</span></label><button type="button" class="icon-btn" data-cldel="${i}" aria-label="${esc(t('delete'))}">${ICON.x}</button></div>`).join(''); };
  const drawSub = () => { const el = $('#tfSub', body); if (!el || !editing) return; el.innerHTML = subtasksOf(editing.id).map(s => `<div class="mini-row"><label class="chk"><input type="checkbox" data-sub="${esc(s.id)}" ${s.done ? 'checked' : ''}> <span class="${s.done ? 'struck' : ''}">${esc(s.title)}</span></label><button type="button" class="icon-btn" data-subdel="${esc(s.id)}" aria-label="${esc(t('delete'))}">${ICON.x}</button></div>`).join(''); };
  drawRem(); drawCl(); drawSub();
  /* quick dates + one-line summaries on each fold header */
  const dueEl = $('#tfDue', body);
  const quickIso = k => k === 'today' ? todayIso() : k === 'tomorrow' ? addDays(todayIso(), 1) : k === 'week' ? addDays(todayIso(), 7) : '';
  const syncQuick = () => $$('#tfQuick button', body).forEach(b => b.classList.toggle('on', quickIso(b.dataset.q) === dueEl.value && !(b.dataset.q === 'none' && dueEl.value)));
  $('#tfQuick', body).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; dueEl.value = quickIso(b.dataset.q); syncQuick(); });
  const sums = () => {
    const set = (id, txt) => { $(id, body).textContent = txt; };
    const rp = $('#tfRep', body).value;
    set('#sumRepeat', [rp ? t('rp_' + rp) : '', rem.length ? t('rm_count', { n: num(rem.length, 0) }) : ''].filter(Boolean).join(' · '));
    const pj = db.projects.find(p => p.id === $('#tfProj', body).value), gl = db.goals.find(g => g.id === $('#tfGoal', body).value);
    set('#sumOrg', [pj && pj.name, gl && gl.title, $('#tfCat', body).value.trim(), $('#tfTags', body).value.trim() && '#' + $('#tfTags', body).value.trim().split(/[\s,;]+/).filter(Boolean).join(' #')].filter(Boolean).join(' · '));
    set('#sumNotes', $('#tfNotes', body).value.trim().slice(0, 24));
    const subs = editing ? subtasksOf(editing.id) : [], tot = checklist.length + subs.length, dn = checklist.filter(c => c.done).length + subs.filter(s => s.done).length;
    set('#sumList', tot ? t('items_done', { d: num(dn, 0), n: num(tot, 0) }) : '');
    set('#sumTime', [$('#tfEst', body).value && t('estimate') + ' ' + num($('#tfEst', body).value, 0), $('#tfAct', body).value && t('actual') + ' ' + num($('#tfAct', body).value, 0)].filter(Boolean).join(' · '));
  };
  form.addEventListener('input', () => { syncQuick(); sums(); }); form.addEventListener('change', () => { syncQuick(); sums(); }); form.addEventListener('click', () => setTimeout(sums, 0));
  syncQuick(); sums();
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rem !== undefined) { rem.splice(Number(b.dataset.rem), 1); drawRem(); }
    else if (b.dataset.cldel !== undefined) { checklist.splice(Number(b.dataset.cldel), 1); drawCl(); }
    else if (b.dataset.subdel !== undefined) { trashTask(b.dataset.subdel); saveDb(); drawSub(); render(); }
  });
  body.addEventListener('change', e => {
    const c = e.target;
    if (c.dataset.cl !== undefined) { checklist[Number(c.dataset.cl)].done = c.checked; drawCl(); }
    else if (c.dataset.sub !== undefined) { completeTask(c.dataset.sub, c.checked); saveDb(); drawSub(); render(); }
  });
  $('#tfRemAdd', body).addEventListener('click', () => {
    const v = $('#tfRemIn', body).value;
    if (!validLocalDt(v)) return;
    if (!rem.some(r => r.at === v) && rem.length < 10) rem.push({ at: v, fired: false });
    $('#tfRemIn', body).value = ''; drawRem();
  });
  const addCl = () => { const inp = $('#tfClIn', body), v = inp.value.trim(); if (v && checklist.length < 100) { checklist.push({ id: newId('c'), text: v, done: false }); inp.value = ''; drawCl(); } inp.focus(); };
  $('#tfClAdd', body).addEventListener('click', addCl);
  $('#tfClIn', body).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCl(); } });
  if (editing && $('#tfSubAdd', body)) {
    const addSub = () => { const inp = $('#tfSubIn', body), v = inp.value.trim(); if (v) { createTask({ title: v, parentId: editing.id }); inp.value = ''; drawSub(); render(); } inp.focus(); };
    $('#tfSubAdd', body).addEventListener('click', addSub);
    $('#tfSubIn', body).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } });
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, title = f.title.value.trim();
    if (!title) { toast(t('task_empty')); return; }
    const every = f.rep.value;
    const patch = {
      title, notes: f.notes.value, priority, due: f.due.value || null, dueTime: f.dueTime.value || null, start: f.start.value || null,
      category: f.category.value, tags: f.tags.value.split(/[\s,;]+/).filter(Boolean),
      estimate: f.estimate.value === '' ? null : Number(f.estimate.value), actual: f.actual.value === '' ? null : Number(f.actual.value),
      projectId: f.projectId.value || null, goalId: f.goalId.value || null,
      checklist, remind: rem,
      repeat: every ? { every, interval: Math.max(1, Math.min(365, parseInt(f.interval.value, 10) || 1)), days: every === 'week' ? $$('#tfDays button.on', body).map(b => Number(b.dataset.value)) : undefined } : null
    };
    if (editing) editTask(editing.id, patch); else createTask(patch);
    closeSheet(); afterChange(t('task_saved'));
  });
  if (editing) {
    $('#tfDoing', body).onclick = () => { setDoing(editing.id, !editing.doing); closeSheet(); afterChange(t('saved')); };
    $('#tfDup', body).onclick = () => { duplicateTask(editing.id); closeSheet(); afterChange(t('task_duplicated')); };
    $('#tfPostTom', body).onclick = () => { postponeTask(editing.id, 'tomorrow'); closeSheet(); afterChange(t('task_postponed')); };
    $('#tfPostWk', body).onclick = () => { postponeTask(editing.id, 'week'); closeSheet(); afterChange(t('task_postponed')); };
    $('#tfArch', body).onclick = () => { archiveTask(editing.id, !editing.archived); closeSheet(); afterChange(t('task_archived')); };
    $('#tfDel', body).onclick = () => { const tid = editing.id; trashTask(tid); closeSheet(); afterChange(t('task_deleted'), { label: t('undo'), run: () => { restoreTask(tid); afterChange(); } }); };
  }
}
