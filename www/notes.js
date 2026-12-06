/* DayDash — notes: markdown, folders, tags, daily notes, journal, [[links]], backlinks, versions, search, export. */

const NOTE_DEFAULTS = { title: '', body: '', folder: '', tags: [], kind: 'note', date: null, pinned: false, fav: false, archived: false, versions: [] };

function noteById(id) { return db.notes.find(n => n.id === id) || null; }
function noteTitle(n) { return n.title || (n.body.trim().split('\n')[0] || '').replace(/^#+\s*/, '').slice(0, 60) || t('untitled'); }
function createNote(fields) {
  const f = Object.assign({}, NOTE_DEFAULTS, fields);
  f.versions = [];
  if (!cleanText(f.title, 200).trim() && !cleanText(f.body, 100000).trim()) return null;
  return addRecord('notes', f);
}
/** Saving a changed title/body first keeps the old text as a version (last 10). */
function editNote(id, patch) {
  const n = noteById(id); if (!n) return null;
  const p = Object.assign({}, patch);
  const newTitle = 'title' in p ? cleanText(p.title, 200).trim() : n.title, newBody = 'body' in p ? cleanText(p.body, 100000) : n.body;
  if (!newTitle && !newBody.trim()) return null;
  if (newTitle !== n.title || newBody !== n.body) {
    const last = n.versions[n.versions.length - 1];
    if (!last || last.title !== n.title || last.body !== n.body) p.versions = [...n.versions, { at: n.updated, title: n.title, body: n.body }].slice(-10);
  }
  return updateRecord('notes', id, p);
}
function restoreNoteVersion(id, index) {
  const n = noteById(id); if (!n || !n.versions[index]) return null;
  const v = n.versions[index];
  return editNote(id, { title: v.title, body: v.body });
}
function duplicateNote(id) { const n = noteById(id); return n ? createNote(Object.assign({}, n, { id: undefined, created: undefined, updated: undefined, versions: [], pinned: false, title: n.title ? n.title + ' (2)' : '' })) : null; }
function trashNote(id) { return trashRecord('notes', id); }

/** One daily note per date (created when first opened). */
function dailyNote(date) {
  date = date || todayIso();
  return db.notes.find(n => n.kind === 'daily' && n.date === date) || createNote({ kind: 'daily', date, title: fmtDate(date, true), folder: '' });
}
function newJournalEntry() { return createNote({ kind: 'journal', date: todayIso(), title: fmtDate(todayIso(), true), body: '' }) || addRecord('notes', Object.assign({}, NOTE_DEFAULTS, { kind: 'journal', date: todayIso(), title: fmtDate(todayIso(), true) })); }

/* ---------- links and backlinks ---------- */
function wikiTitles(body) { return [...new Set([...(body || '').matchAll(/\[\[([^\[\]\n]{1,100})\]\]/g)].map(m => m[1].trim()).filter(Boolean))]; }
function noteByTitle(title) { const k = title.trim().toLowerCase(); return db.notes.find(n => !n.archived && n.title.trim().toLowerCase() === k) || null; }
function backlinks(id) {
  const n = noteById(id); if (!n || !n.title.trim()) return [];
  const k = n.title.trim().toLowerCase();
  return db.notes.filter(o => o.id !== id && wikiTitles(o.body).some(x => x.toLowerCase() === k));
}
function linkedRecords(n) {
  return n.links.map(l => { const r = db[l.coll] && db[l.coll].find(x => x.id === l.id); return r ? { coll: l.coll, rec: r } : null; }).filter(Boolean);
}
function recordLabel(coll, r) { return coll === 'projects' || coll === 'habits' ? r.name : coll === 'notes' ? noteTitle(r) : r.title; }
/** all notes that point to a task / project / goal / habit / event through the note's links */
function notesLinkedTo(coll, id) { return db.notes.filter(n => !n.archived && n.links.some(l => l.coll === coll && l.id === id)); }

/* ---------- lists ---------- */
function allFolders() { return [...new Set(db.notes.filter(n => !n.archived).map(n => n.folder).filter(Boolean))].sort(); }
function allNoteTags() { return [...new Set(db.notes.filter(n => !n.archived).flatMap(n => n.tags))].sort(); }
/** opts: { view:'all'|'pinned'|'fav'|'daily'|'journal'|'archived', folder, tag, q } */
function filterNotes(opts = {}) {
  const view = opts.view || 'all', q = (opts.q || '').trim().toLowerCase();
  let l = db.notes.filter(n => view === 'archived' ? n.archived : !n.archived);
  if (view === 'pinned') l = l.filter(n => n.pinned);
  else if (view === 'fav') l = l.filter(n => n.fav);
  else if (view === 'daily' || view === 'journal') l = l.filter(n => n.kind === view);
  if (opts.folder) l = l.filter(n => n.folder === opts.folder);
  if (opts.tag) l = l.filter(n => n.tags.includes(opts.tag));
  if (q) l = l.filter(n => (n.title + '\n' + n.body + '\n' + n.tags.join(' ') + '\n' + n.folder).toLowerCase().includes(q));
  return l.sort((a, b) => (b.pinned - a.pinned) || (a.updated < b.updated ? 1 : -1));
}
function noteCounts() {
  const a = db.notes.filter(n => !n.archived);
  return { all: a.length, pinned: a.filter(n => n.pinned).length, fav: a.filter(n => n.fav).length, daily: a.filter(n => n.kind === 'daily').length, journal: a.filter(n => n.kind === 'journal').length, archived: db.notes.length - a.length };
}
function snippet(n, q) {
  const text = n.body.replace(/[#*_`>\[\]-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (q) { const i = text.toLowerCase().indexOf(q.trim().toLowerCase()); if (i > 30) return '…' + text.slice(i - 25, i + 70); }
  return text.slice(0, 90);
}

/* ---------- global search (everything on this phone) ---------- */
function globalSearch(q) {
  q = (q || '').trim().toLowerCase(); if (q.length < 1) return null;
  const has = (...xs) => xs.join('\n').toLowerCase().includes(q);
  return {
    tasks: db.tasks.filter(x => !x.archived && has(x.title, x.notes, x.tags.join(' '), x.category)).slice(0, 30),
    events: db.events.filter(e => has(e.title, e.notes, e.location)).slice(0, 30),
    notes: db.notes.filter(n => !n.archived && has(n.title, n.body, n.tags.join(' '), n.folder)).slice(0, 30),
    projects: db.projects.filter(p => !p.archived && has(p.name, p.notes, p.group)).slice(0, 30),
    goals: db.goals.filter(g => !g.archived && has(g.title, g.notes)).slice(0, 30),
    habits: db.habits.filter(h => !h.archived && has(h.name, h.notes, h.category)).slice(0, 30)
  };
}

/* ---------- markdown (safe: everything is escaped first) ---------- */
function mdInline(s) {
  s = esc(s);
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\[\[([^\[\]\n]{1,100})\]\]/g, (m, x) => `<a class="wiki ${noteByTitle(x.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')) ? '' : 'missing'}" href="#" data-action="openWiki" data-title="${x}">${x}</a>`);
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
  return s;
}
function renderMarkdown(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let list = null, code = false, para = [], codeLines = [];
  const flushPara = () => { if (para.length) { out.push('<p>' + para.map(mdInline).join('<br>') + '</p>'); para = []; } };
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const line of lines) {
    if (/^```/.test(line)) { flushPara(); closeList(); if (code) { out.push('<pre><code>' + codeLines.join('\n') + '</code></pre>'); codeLines = []; } code = !code; continue; }
    if (code) { codeLines.push(esc(line)); continue; }
    let m;
    if (!line.trim()) { flushPara(); closeList(); continue; }
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flushPara(); closeList(); out.push(`<h${m[1].length + 1}>${mdInline(m[2])}</h${m[1].length + 1}>`); continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); closeList(); out.push('<hr>'); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); closeList(); out.push(`<blockquote>${mdInline(m[1])}</blockquote>`); continue; }
    if ((m = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/))) { flushPara(); if (list !== 'ul') { closeList(); out.push('<ul class="tick">'); list = 'ul'; } out.push(`<li class="${m[1] === ' ' ? '' : 'on'}"><span class="box">${m[1] === ' ' ? '' : '✓'}</span>${mdInline(m[2])}</li>`); continue; }
    if ((m = line.match(/^\s*[-*]\s+(.*)$/))) { flushPara(); if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${mdInline(m[1])}</li>`); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${mdInline(m[1])}</li>`); continue; }
    closeList(); para.push(line);
  }
  flushPara(); closeList(); if (code) out.push('<pre><code>' + codeLines.join('\n') + '</code></pre>');
  return out.join('\n');
}

/* ---------- export ---------- */
function noteToMarkdown(n) {
  const head = ['# ' + noteTitle(n)];
  const meta = [n.folder && 'Folder: ' + n.folder, n.tags.length && 'Tags: ' + n.tags.map(x => '#' + x).join(' '), n.date && 'Date: ' + n.date].filter(Boolean);
  return head.concat(meta.length ? ['', meta.join(' · ')] : [], ['', n.body]).join('\n').trimEnd() + '\n';
}
function exportNotesMarkdown(list) { return (list || db.notes.filter(n => !n.archived)).map(noteToMarkdown).join('\n---\n\n'); }
function noteToHtml(n) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(noteTitle(n))}</title><style>body{font:16px/1.6 Georgia,serif;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#2a1e14}pre{background:#f3e4cf;padding:.6rem;overflow:auto}code{background:#f3e4cf;padding:0 .2em}blockquote{border-left:3px solid #9a5a2c;margin-left:0;padding-left:1rem;color:#6b5a4a}</style></head><body><h1>${esc(noteTitle(n))}</h1>${renderMarkdown(n.body)}</body></html>`;
}
