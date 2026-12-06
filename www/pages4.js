/* DayDash — Notes pages (list, view/edit, global search). */

const noteUi = { view: 'all', q: '', folder: '', tag: '', editing: null, preview: false, draft: null, gq: '' };
const NOTE_VIEWS = ['all', 'pinned', 'fav', 'daily', 'journal', 'archived'];

function noteRow(n, q) {
  const tags = n.tags.map(x => `<span class="chip">#${esc(x)}</span>`).join('');
  return `<a class="row note-row" href="#note/${esc(n.id)}"><span class="row-main"><b>${n.pinned ? ICON.pin + ' ' : ''}${esc(noteTitle(n))}</b>
    <small>${esc(snippet(n, q)) || '&nbsp;'}</small>
    <span class="meta-line">${n.folder ? `<span class="chip">${esc(n.folder)}</span>` : ''}${n.kind !== 'note' ? `<span class="chip">${esc(t('nt_v_' + n.kind))}</span>` : ''}${tags}<small class="muted">${esc(fmtDate(n.updated.slice(0, 10)))}</small></span></span></a>`;
}

function renderNotes() {
  const counts = noteCounts(), folders = allFolders(), tags = allNoteTags();
  if (noteUi.folder && !folders.includes(noteUi.folder)) noteUi.folder = '';
  if (noteUi.tag && !tags.includes(noteUi.tag)) noteUi.tag = '';
  const list = filterNotes({ view: noteUi.view, folder: noteUi.folder, tag: noteUi.tag, q: noteUi.q });
  const head = pageHead(t('notes'), '', '', `<button class="btn tiny primary" data-action="newNote">${ICON.plus}${esc(t('nt_new'))}</button>`);
  const quick = `<div class="chips"><button class="btn tiny ghost" data-action="todayNote">${esc(t('nt_today'))}</button><button class="btn tiny ghost" data-action="newJournal">${esc(t('nt_journal'))}</button><a class="btn tiny ghost" href="#search">${ICON.search}${esc(t('global_search'))}</a></div>`;
  if (!db.notes.length) return `${head}${emptyState(t('nt_empty_title'), t('nt_empty'))}${quick}`;
  return `${head}${quick}
  <div class="searchbar"><span>${ICON.search}</span><input id="noteSearch" type="search" value="${esc(noteUi.q)}" placeholder="${esc(t('nt_search'))}" aria-label="${esc(t('nt_search'))}"></div>
  <div class="view-tabs" role="tablist">${NOTE_VIEWS.map(v => `<button role="tab" aria-selected="${noteUi.view === v}" class="${noteUi.view === v ? 'on' : ''}" data-action="setNoteView" data-id="${v}">${esc(t('nt_v_' + v))}<small>${esc(num(counts[v], 0))}</small></button>`).join('')}</div>
  ${folders.length || tags.length ? `<div class="two filters">${folders.length ? `<select id="noteFolder" aria-label="${esc(t('nt_folder'))}"><option value="">${esc(t('nt_all_folders'))}</option>${folders.map(f => `<option ${f === noteUi.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>` : '<span></span>'}${tags.length ? `<select id="noteTag" aria-label="${esc(t('tags'))}"><option value="">${esc(t('nt_all_tags'))}</option>${tags.map(x => `<option value="${esc(x)}" ${x === noteUi.tag ? 'selected' : ''}>#${esc(x)}</option>`).join('')}</select>` : '<span></span>'}</div>` : ''}
  ${list.length ? `<div class="card list">${list.map(n => noteRow(n, noteUi.q)).join('')}</div>` : emptyState(t('no_match'), '')}
  <div class="form-actions"><button class="btn tiny ghost" data-action="exportAllNotes">${ICON.download}${esc(t('nt_export_all'))}</button></div>`;
}

/** read the editor fields (if the editor is on screen) into noteUi.draft */
function grabNoteDraft() {
  if (!$('#ntForm') || !noteUi.draft) return;
  const d = noteUi.draft;
  d.title = $('#ntTitle').value; d.body = $('#ntBody').value; d.folder = $('#ntFolder').value; d.tags = $('#ntTags').value;
}
function linkPickOptions(draft) {
  const has = (c, id) => draft.links.some(l => l.coll === c && l.id === id);
  const grp = (label, coll, arr, name) => { const o = arr.filter(r => !has(coll, r.id)).map(r => `<option value="${coll}:${esc(r.id)}">${esc(name(r))}</option>`).join(''); return o ? `<optgroup label="${esc(label)}">${o}</optgroup>` : ''; };
  return grp(t('gs_tasks'), 'tasks', db.tasks.filter(x => !x.parentId && !x.done && !x.archived).slice(0, 200), r => r.title)
    + grp(t('gs_projects'), 'projects', db.projects.filter(x => !x.archived), r => r.name)
    + grp(t('gs_goals'), 'goals', db.goals.filter(x => !x.archived), r => r.title)
    + grp(t('gs_habits'), 'habits', db.habits.filter(x => !x.archived), r => r.name);
}
function linkChip(coll, r, removable, idx) {
  const label = recordLabel(coll, r);
  const href = coll === 'projects' ? `href="#project/${esc(r.id)}"` : coll === 'habits' ? `href="#habit/${esc(r.id)}"` : coll === 'notes' ? `href="#note/${esc(r.id)}"` : `href="#" data-action="${coll === 'tasks' ? 'openTask' : coll === 'goals' ? 'openGoal' : 'openEvent'}" data-id="${esc(r.id)}"`;
  return `<span class="chip link-chip"><a ${href}>${esc(label)}</a>${removable ? `<button type="button" data-action="ntLinkRemove" data-id="${idx}" aria-label="${esc(t('delete'))}">×</button>` : ''}</span>`;
}

function renderNoteEditor(editing) {
  const d = noteUi.draft;
  const recs = d.links.map((l, i) => { const r = db[l.coll] && db[l.coll].find(x => x.id === l.id); return r ? linkChip(l.coll, r, true, i) : ''; }).join('');
  return `${pageHead(editing ? t('nt_edit') : t('nt_new'), '', editing ? 'note/' + editing.id : 'notes')}
  <form class="form" id="ntForm" autocomplete="off">
    <div class="field"><label for="ntTitle">${esc(t('nt_title'))}</label><input id="ntTitle" maxlength="200" value="${esc(d.title)}"></div>
    <div class="seg small"><button type="button" class="${noteUi.preview ? '' : 'on'}" data-action="notePreview" data-id="0">${esc(t('nt_write'))}</button><button type="button" class="${noteUi.preview ? 'on' : ''}" data-action="notePreview" data-id="1">${esc(t('nt_preview'))}</button></div>
    ${noteUi.preview ? `<div class="card md">${renderMarkdown(d.body) || `<p class="muted">${esc(t('nt_empty_note'))}</p>`}</div><textarea id="ntBody" hidden>${esc(d.body)}</textarea>`
      : `<div class="field"><textarea id="ntBody" rows="14" maxlength="100000" placeholder="${esc(t('nt_body'))}" aria-label="${esc(t('nt_body'))}">${esc(d.body)}</textarea><small class="hint">${esc(t('nt_md_help'))}</small></div>`}
    <div class="two"><div class="field"><label for="ntFolder">${esc(t('nt_folder'))}</label><input id="ntFolder" maxlength="40" list="ntFolders" value="${esc(d.folder)}"><datalist id="ntFolders">${allFolders().map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>
      <div class="field"><label for="ntTags">${esc(t('nt_tags'))}</label><input id="ntTags" maxlength="300" value="${esc(d.tags)}"></div></div>
    <div class="field"><label>${esc(t('nt_links'))}</label><div class="chips">${recs}</div>
      <div class="two"><select id="ntLinkPick"><option value="">${esc(t('nt_link_pick'))}</option>${linkPickOptions(d)}</select><button type="button" class="btn tiny ghost" data-action="ntLinkAdd">${esc(t('nt_link_add'))}</button></div></div>
    <div class="form-actions"><button class="btn primary" type="submit">${esc(t('save'))}</button><button class="btn ghost" type="button" data-action="cancelNote">${esc(t('cancel'))}</button></div>
  </form>`;
}

function renderNote(arg) {
  if (arg === 'new') {
    if (!noteUi.draft || noteUi.editing !== 'new') { noteUi.editing = 'new'; noteUi.preview = false; noteUi.draft = { title: '', body: '', folder: '', tags: '', links: [], kind: 'note', date: null }; }
    return renderNoteEditor(null);
  }
  const n = noteById(arg);
  if (!n) return `${pageHead(t('notes'), '', 'notes')}${emptyState(t('nt_not_found'), '')}`;
  if (noteUi.editing === n.id && noteUi.draft) return renderNoteEditor(n);
  const back = backlinks(n.id), linked = linkedRecords(n);
  const act = (a, label, extra) => `<button class="btn tiny ghost" data-action="${a}" data-id="${esc(n.id)}" ${extra || ''}>${label}</button>`;
  return `${pageHead(noteTitle(n), n.kind !== 'note' ? t('nt_v_' + n.kind) : '', 'notes', `<button class="btn tiny ghost" data-action="editNoteBtn" data-id="${esc(n.id)}">${esc(t('nt_edit'))}</button>`)}
  <div class="chips">${n.folder ? `<span class="chip">${esc(n.folder)}</span>` : ''}${n.tags.map(x => `<span class="chip">#${esc(x)}</span>`).join('')}<small class="muted">${esc(fmtDateTime(Date.parse(n.updated)))}</small></div>
  <div class="card md">${renderMarkdown(n.body) || `<p class="muted">${esc(t('nt_empty_note'))}</p>`}</div>
  ${linked.length ? `<div class="block-head"><h2>${esc(t('nt_linked'))}</h2></div><div class="chips">${linked.map(x => linkChip(x.coll, x.rec, false)).join('')}</div>` : ''}
  ${back.length ? `<div class="block-head"><h2>${esc(t('nt_backlinks'))}</h2></div><div class="card list">${back.map(o => noteRow(o)).join('')}</div>` : ''}
  <div class="form-actions wrap">${act('togglePin', esc(n.pinned ? t('nt_unpin') : t('nt_pin')))}${act('toggleFav', esc(n.fav ? t('nt_unfav') : t('nt_fav')))}${act('exportNoteMd', esc(t('nt_export_md')))}${act('exportNoteHtml', esc(t('nt_export_html')))}${act('dupNote', esc(t('duplicate')))}${act('archiveNote', esc(n.archived ? t('hb_unarchive') : t('archive')))}${act('deleteNote', ICON.trash + esc(t('delete')), 'class2')}</div>
  <div class="block-head"><h2>${esc(t('nt_versions'))}</h2></div>
  ${n.versions.length ? `<div class="card list">${n.versions.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => `<div class="row"><span class="row-main"><b>${esc(fmtDateTime(Date.parse(v.at)))}</b><small>${esc((v.title ? v.title + ' — ' : '') + v.body.replace(/\s+/g, ' ').slice(0, 70))}</small></span><button class="btn tiny ghost" data-action="restoreVersion" data-id="${esc(n.id)}" data-index="${i}">${esc(t('nt_restore'))}</button></div>`).join('')}</div>` : `<p class="hint">${esc(t('nt_no_versions'))}</p>`}`;
}

function renderSearch() {
  const q = noteUi.gq, res = globalSearch(q);
  const sec = (key, arr, row) => arr && arr.length ? `<div class="block-head"><h2>${esc(t('gs_' + key))}</h2><small class="muted">${num(arr.length, 0)}</small></div><div class="card list">${arr.map(row).join('')}</div>` : '';
  const plain = (href, title, sub, attrs) => `<a class="row" ${attrs || `href="${href}"`}><span class="row-main"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></a>`;
  const total = res ? Object.values(res).reduce((s, a) => s + a.length, 0) : 0;
  return `${pageHead(t('global_search'), '', 'notes')}
  <div class="searchbar"><span>${ICON.search}</span><input id="gsInput" type="search" value="${esc(q)}" placeholder="${esc(t('gs_hint'))}" aria-label="${esc(t('global_search'))}" autofocus></div>
  ${res ? (total ? sec('tasks', res.tasks, x => plain('#', x.title, x.due ? fmtDate(x.due) : '', `href="#" data-action="openTask" data-id="${esc(x.id)}"`))
    + sec('events', res.events, e => plain('#', e.title, fmtDate(e.date), `href="#" data-action="openEvent" data-id="${esc(e.id)}"`))
    + sec('notes', res.notes, n => plain('#note/' + n.id, noteTitle(n), snippet(n, q)))
    + sec('projects', res.projects, p => plain('#project/' + p.id, p.name, p.group))
    + sec('goals', res.goals, g => plain('#', g.title, g.target ? fmtDate(g.target) : '', `href="#" data-action="openGoal" data-id="${esc(g.id)}"`))
    + sec('habits', res.habits, h => plain('#habit/' + h.id, h.name, h.category)) : emptyState(t('gs_none'), '')) : `<p class="hint">${esc(t('gs_hint'))}</p>`}`;
}
