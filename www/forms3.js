/* DayDash — habit form. */
function openHabitForm(id) {
  const editing = id ? habitById(id) : null; if (id && !editing) return;
  const x = editing || Object.assign({}, HABIT_DEFAULTS, { start: todayIso(), color: PALETTE[db.habits.length % PALETTE.length] });
  const body = openSheet(editing ? t('edit_habit') : t('new_habit'), `
    <form class="form task-form" id="hbForm" autocomplete="off">
      <div class="field"><label for="hbName">${esc(t('hb_name'))}</label><input id="hbName" name="name" maxlength="100" value="${esc(x.name)}" required ${editing ? '' : 'autofocus'}></div>
      <div class="two"><div class="field"><label for="hbCat">${esc(t('hb_category'))}</label><input id="hbCat" name="category" maxlength="40" list="hbCats" value="${esc(x.category)}"><datalist id="hbCats">${allHabitCategories().map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div class="field"><label for="hbRoutine">${esc(t('hb_routine'))}</label><select id="hbRoutine" name="routine">${HABIT_ROUTINES.map(r => `<option value="${r}" ${x.routine === r ? 'selected' : ''}>${esc(t('rt_' + (r || 'none')))}</option>`).join('')}</select></div></div>
      <div class="field"><label for="hbType">${esc(t('hb_schedule'))}</label>
        <select id="hbType" name="type">${HABIT_TYPES.map(k => `<option value="${k}" ${x.type === k ? 'selected' : ''}>${esc(t('sc_' + k))}</option>`).join('')}</select>
        <div class="seg small wk" id="hbDays" ${x.type === 'days' ? '' : 'hidden'}>${[0, 1, 2, 3, 4, 5, 6].map(d => `<button type="button" data-value="${d}" class="${x.days.includes(d) ? 'on' : ''}">${esc(dayName(d))}</button>`).join('')}</div>
        <div class="two" id="hbCountBox" ${isFlex(x) ? '' : 'hidden'}><input id="hbCount" name="count" type="number" inputmode="numeric" min="1" max="31" value="${x.count}" aria-label="${esc(t('hb_times'))}"><span class="muted">${esc(t('hb_times'))}</span></div></div>
      <div class="two"><div class="field"><label for="hbStart">${esc(t('hb_start'))}</label><input id="hbStart" name="start" type="date" value="${esc(x.start)}" required></div>
        <div class="field"><label for="hbRemind">${esc(t('hb_remind'))}</label><input id="hbRemind" name="remind" type="time" value="${esc(x.remind || '')}"></div></div>
      <small class="hint">${esc(t('reminder_note'))}</small>
      <div class="two"><div class="field"><label for="hbGoal">${esc(t('hb_goal'))}</label><input id="hbGoal" name="goal" type="number" inputmode="numeric" min="1" max="3650" value="${x.goal ?? ''}"></div>
        <div class="field"><label for="hbPause">${esc(t('hb_pause'))}</label><input id="hbPause" name="pause" type="date" value="${esc(x.pausedUntil || '')}"></div></div>
      <small class="hint">${esc(t('hb_pause_note'))}</small>
      <div class="field"><label>${esc(t('pj_color'))}</label>${colorPicker('hb', x.color)}</div>
      <div class="field"><label for="hbNotes">${esc(t('notes'))}</label><textarea id="hbNotes" name="notes" rows="3" maxlength="2000">${esc(x.notes)}</textarea></div>
      <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button></div>
      ${editing ? `<div class="form-actions wrap"><button type="button" class="btn tiny ghost" id="hbDup">${esc(t('duplicate'))}</button><button type="button" class="btn tiny ghost" id="hbArch">${esc(t('archive'))}</button><button type="button" class="btn tiny ghost danger" id="hbDel">${ICON.trash}${esc(t('delete'))}</button></div>` : ''}
    </form>`);
  const f = $('#hbForm', body), pick = bindColors(body, 'hb');
  const sync = () => { const k = f.type.value; $('#hbDays', body).hidden = k !== 'days'; $('#hbCountBox', body).hidden = !(k === 'weekly' || k === 'monthly'); f.count.max = k === 'weekly' ? 7 : 31; };
  f.type.addEventListener('input', sync); sync();
  $('#hbDays', body).addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.classList.toggle('on'); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const type = f.type.value, days = $$('#hbDays button.on', body).map(b => Number(b.dataset.value));
    if (!f.name.value.trim()) { toast(t('task_empty')); return; }
    if (type === 'days' && !days.length) { toast(t('hb_schedule')); return; }
    const pause = f.pause.value, today = todayIso();
    const patch = {
      name: f.name.value.trim(), category: f.category.value, routine: f.routine.value, type, days, count: Math.max(1, parseInt(f.count.value, 10) || 1),
      start: f.start.value, remind: f.remind.value || null, goal: f.goal.value === '' ? null : Number(f.goal.value), color: pick(), notes: f.notes.value,
      pausedFrom: pause && pause >= today ? (x.pausedFrom && x.pausedUntil && x.pausedFrom <= today ? x.pausedFrom : today) : null, pausedUntil: pause && pause >= today ? pause : null,
      lastReminded: null
    };
    const saved = editing ? editHabit(editing.id, patch) : createHabit(patch);
    if (!saved) return;
    closeSheet(); afterChange(t('hb_saved'));
  });
  if (editing) {
    $('#hbDup', body).onclick = () => { duplicateHabit(editing.id); closeSheet(); afterChange(t('hb_dup')); };
    $('#hbArch', body).onclick = () => { updateRecord('habits', editing.id, { archived: true }); closeSheet(); afterChange(t('task_archived')); location.hash = '#habits'; };
    $('#hbDel', body).onclick = () => { const hid = editing.id; trashHabit(hid); closeSheet(); location.hash = '#habits'; afterChange(t('hb_deleted'), { label: t('undo'), run: () => { restoreFromTrash(hid); afterChange(); } }); };
  }
}
