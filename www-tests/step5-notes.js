// DayDash Step 5a: notes logic (Node). "Today" fixed to 2026-12-06.
const { fresh } = require('./harness');
let pass = 0, fail = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
const B = () => { const b = fresh(); b.run(`db = loadDb(); todayIso = () => '2026-12-06';`); return b; };

{ const b = B();
  eq('empty note refused', b.run(`createNote({title:'  ', body:' \\n '})`), null);
  const n = b.run(`createNote({title:'Ideas', body:'hello', tags:['#Work',' work ','Home'], folder:'Life'})`);
  eq('id prefix n; tags cleaned, lowercased, unique', [n.id[0], n.tags], ['n', ['work', 'home']]);
  eq('body-only note gets a title from its first line', b.run(`noteTitle(createNote({body:'# My plan\\nmore'}))`), 'My plan');
  eq('bad kind/date/versions repaired', b.run(`(() => { const x = createNote({title:'X', kind:'zz', date:'nope', versions:'no'}); return [x.kind, x.date, x.versions]; })()`), ['note', null, []]);
  eq('edit keeps old text as a version', b.run(`(() => { editNote('${n.id}', {body:'second'}); const x = noteById('${n.id}'); return [x.body, x.versions.length, x.versions[0].body]; })()`), ['second', 1, 'hello']);
  eq('same text again adds no new version', b.run(`(() => { editNote('${n.id}', {body:'second', tags:['a']}); return noteById('${n.id}').versions.length; })()`), 1);
  b.run(`for (let i = 0; i < 15; i++) editNote('${n.id}', {body:'v' + i})`);
  eq('only last 10 versions kept', b.run(`noteById('${n.id}').versions.length`), 10);
  eq('restore a version', b.run(`(() => { const old = noteById('${n.id}').versions[0].body; restoreNoteVersion('${n.id}', 0); return noteById('${n.id}').body === old; })()`), true);
  eq('cannot empty a note by editing', b.run(`editNote('${n.id}', {title:'', body:''})`), null);
  eq('trash and restore', b.run(`[trashNote('${n.id}'), db.notes.some(x => x.id === '${n.id}'), restoreFromTrash('${n.id}'), db.notes.some(x => x.id === '${n.id}')]`), [true, false, true, true]);
  eq('duplicate: new id, no versions, not pinned', b.run(`(() => { const d = duplicateNote('${n.id}'); return [d.id !== '${n.id}', d.versions.length, d.pinned, d.title]; })()`), [true, 0, false, 'Ideas (2)']);
}
{ const b = B();
  const d1 = b.run(`dailyNote()`), d2 = b.run(`dailyNote()`);
  eq('one daily note per date', [d1.id === d2.id, d1.kind, d1.date, b.run(`db.notes.length`)], [true, 'daily', '2026-12-06', 1]);
  eq('other date gives a second note', b.run(`dailyNote('2026-12-05').date`), '2026-12-05');
  eq('journal entry', b.run(`(() => { const j = newJournalEntry(); return [j.kind, j.date, j.body]; })()`), ['journal', '2026-12-06', '']);
}
// links
{ const b = B();
  const a = b.run(`createNote({title:'Alpha', body:'see [[Beta]] and [[beta]] and [[Nope]]'})`), be = b.run(`createNote({title:'Beta', body:'x'})`);
  eq('wiki titles found (unique per text)', b.run(`wikiTitles(noteById('${a.id}').body)`), ['Beta', 'beta', 'Nope']);
  eq('noteByTitle case-insensitive; missing → null', b.run(`[noteByTitle('BETA').id === '${be.id}', noteByTitle('Nope')]`), [true, null]);
  eq('backlinks: Beta is linked from Alpha, Alpha from none', b.run(`[backlinks('${be.id}').map(x => x.title), backlinks('${a.id}').length]`), [['Alpha'], 0]);
  const t = b.run(`createTask({title:'Task A'})`), p = b.run(`createProject({name:'Proj'})`);
  b.run(`editNote('${a.id}', {links:[{coll:'tasks', id:'${t.id}'},{coll:'projects', id:'${p.id}'},{coll:'bad', id:'x'},{coll:'tasks'}]})`);
  eq('links keep only valid collections', b.run(`noteById('${a.id}').links.map(l => l.coll)`), ['tasks', 'projects']);
  eq('linkedRecords + notesLinkedTo', b.run(`[linkedRecords(noteById('${a.id}')).map(x => recordLabel(x.coll, x.rec)), notesLinkedTo('tasks','${t.id}').length, notesLinkedTo('tasks','nope').length]`), [['Task A', 'Proj'], 1, 0]);
  eq('deleted task: link dropped from the view, note untouched', b.run(`(() => { trashTask('${t.id}'); return [linkedRecords(noteById('${a.id}')).length, noteById('${a.id}').links.length]; })()`), [1, 2]);
}
// filter / search
{ const b = B();
  const mk = (x) => b.run(`createNote(${JSON.stringify(x)})`);
  const n1 = mk({ title: 'Recipe', body: 'Rice and dal', tags: ['food'], folder: 'Home' }), n2 = mk({ title: 'Work plan', body: 'budget', tags: ['work'], folder: 'Office', pinned: true }), n3 = mk({ title: 'Old', body: 'z', archived: true }), n4 = mk({ title: 'Fav', body: 'q', fav: true });
  eq('all excludes archived; pinned first', b.run(`filterNotes({}).map(n => n.title)`)[0], 'Work plan');
  eq('views', b.run(`[filterNotes({view:'pinned'}).length, filterNotes({view:'fav'}).length, filterNotes({view:'archived'}).length, noteCounts().all]`), [1, 1, 1, 3]);
  eq('folder + tag + text search', b.run(`[filterNotes({folder:'Home'}).length, filterNotes({tag:'work'}).length, filterNotes({q:'DAL'}).length, filterNotes({q:'office'}).length, filterNotes({q:'nothing'}).length]`), [1, 1, 1, 1, 0]);
  eq('folders and tags lists', b.run(`[allFolders(), allNoteTags()]`), [['Home', 'Office'], ['food', 'work']]);
  b.run(`createTask({title:'Buy rice'}); createEvent({title:'Rice festival', date:'2026-12-08'}); createProject({name:'Rice farm'})`);
  eq('global search spans tasks, events, notes, projects', b.run(`(() => { const g = globalSearch('rice'); return [g.tasks.length, g.events.length, g.notes.length, g.projects.length, g.goals.length, g.habits.length]; })()`), [1, 1, 1, 1, 0, 0]);
  eq('empty query → null', b.run(`globalSearch('  ')`), null);
}
// markdown safety + features
{ const b = B(); const md = s => b.run(`renderMarkdown(${JSON.stringify(s)})`);
  eq('script tags are escaped', md('<script>alert(1)</script>').includes('<script'), false);
  eq('img onerror is escaped', md('<img src=x onerror=alert(1)>').includes('<img'), false);
  eq('javascript: links not made into links', md('[x](javascript:alert(1))').includes('href'), false);
  eq('https link ok, with rel', md('[site](https://example.com/a?b=1&c=2)').includes('href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer"'), true);
  eq('quotes cannot break out of attributes', md('[x](https://a.com/"onmouseover="alert(1))').includes('onmouseover="'), false);
  eq('heading, bold, italic, strike, code', md('# T\n**b** *i* ~~s~~ `c`'), '<h2>T</h2>\n<p><b>b</b> <i>i</i> <s>s</s> <code>c</code></p>');
  eq('lists and checkboxes', md('- a\n- b\n\n1. x\n\n- [x] done\n- [ ] open'), '<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n<ol>\n<li>x</li>\n</ol>\n<ul class="tick">\n<li class="on"><span class="box">✓</span>done</li>\n<li class=""><span class="box"></span>open</li>\n</ul>');
  eq('code block keeps markup as text', md('```\n<b>x</b> **y**\n```'), '<pre><code>&lt;b&gt;x&lt;/b&gt; **y**</code></pre>');
  eq('unclosed code block is closed', md('```\nx').endsWith('</code></pre>'), true);
  eq('wiki link in text, marked missing when no such note', md('[[Ghost]]').includes('class="wiki missing"'), true);
  eq('wiki link with quote in title is escaped', md('[[a"b]]').includes('data-title="a&quot;b"'), true);
  eq('blockquote + hr', md('> q\n---'), '<blockquote>q</blockquote>\n<hr>');
  eq('huge text does not hang', (() => { const t0 = Date.now(); md('word '.repeat(20000)); return Date.now() - t0 < 1500; })(), true);
}
// export
{ const b = B(); const n = b.run(`createNote({title:'Plan', body:'Line **one**', tags:['a','b'], folder:'F'})`);
  eq('markdown export', b.run(`noteToMarkdown(noteById('${n.id}'))`), '# Plan\n\nFolder: F · Tags: #a #b\n\nLine **one**\n');
  eq('html export is a full page, title escaped', b.run(`(() => { const h = noteToHtml(createNote({title:'<b>x</b>', body:'y'})); return [h.startsWith('<!doctype html>'), h.includes('<title>&lt;b&gt;x&lt;/b&gt;</title>')]; })()`), [true, true]);
  eq('export all joins notes', b.run(`(createNote({title:'Two'}), exportNotesMarkdown().split('\\n---\\n').length)`), 3);
}
// persistence + safety
{ const b = B(); const n = b.run(`createNote({title:'Keep', body:'b', links:[{coll:'tasks', id:'t1'}]})`); b.run(`editNote('${n.id}', {body:'c'})`);
  eq('survives reload with versions and links', b.run(`(() => { db = loadDb(); const x = db.notes[0]; return [x.body, x.versions.length, x.links.length]; })()`), ['c', 1, 1]);
  eq('backup counts notes', b.run(`validateBackup(JSON.parse(JSON.stringify(buildBackup()))).counts.notes`), 1);
  eq('damaged notes repaired / dropped on load', b.run(`(() => { const d = normalizeDb({notes:[{title:'', body:''},{title:'ok', body:5, tags:'x', versions:[1,{at:'a',body:'b'}], links:'no'}]}); return [d.notes.length, d.notes[0].body, d.notes[0].tags, d.notes[0].versions.length, d.notes[0].links]; })()`), [1, '', [], 1, []]);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
