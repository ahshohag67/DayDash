// DayDash Step 2: tasks logic (Node)
const { fresh } = require('./harness');
let pass = 0, fail = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
const B = () => { const b = fresh(); b.run('db = loadDb();'); return b; };
const TODAY = '2026-12-06';
// fix "today" for deterministic tests
const withToday = (b) => { b.run(`todayIso = () => '${TODAY}';`); return b; };

// dates
{ const b = B();
  eq('addMonths clamps 31 Jan → 28 Feb', b.run(`addMonths('2027-01-31', 1)`), '2027-02-28');
  eq('addMonths leap year 31 Jan 2028 → 29 Feb', b.run(`addMonths('2028-01-31', 1)`), '2028-02-29');
  eq('addMonths over year end', b.run(`addMonths('2026-12-15', 2)`), '2027-02-15');
  eq('addDays over month and year', b.run(`[addDays('2026-12-31', 1), addDays('2026-03-01', -1)]`), ['2027-01-01', '2026-02-28']);
  eq('nextDue day/week/month/year', b.run(`[nextDue('2026-12-06',{every:'day',interval:3}), nextDue('2026-12-06',{every:'week',interval:2}), nextDue('2026-12-06',{every:'month',interval:1}), nextDue('2028-02-29',{every:'year',interval:1})]`), ['2026-12-09', '2026-12-20', '2027-01-06', '2029-02-28']);
  eq('weekly on chosen days: Sun 6 Dec → next Mon/Wed', b.run(`[nextDue('2026-12-06',{every:'week',interval:1,days:[1,3]}), nextDue('2026-12-07',{every:'week',interval:1,days:[1,3]})]`), ['2026-12-07', '2026-12-09']); }

// create / validate
{ const b = withToday(B());
  eq('empty / spaces title refused', b.run(`[createTask({title:''}), createTask({title:'   '})]`), [null, null]);
  const t = b.run(`createTask({title:' Report ', due:'2026-12-08', dueTime:'09:30', priority:2, tags:['#Work','work',' Home '], category:' Office ', estimate:45})`);
  eq('title trimmed, tags lower-cased/unique/# removed, category trimmed', [t.title, t.tags, t.category], ['Report', ['work', 'home'], 'Office']);
  eq('bad due/time/priority/estimate are cleaned', b.run(`(()=>{const x=createTask({title:'x',due:'2026-02-30',dueTime:'25:61',priority:9,estimate:-5,actual:1e9}); return [x.due,x.dueTime,x.priority,x.estimate,x.actual]})()`), [null, null, 0, null, null]);
  eq('time without a due date is dropped', b.run(`createTask({title:'y',dueTime:'10:00'}).dueTime`), null);
  eq('repeat sanitised', b.run(`[createTask({title:'r',repeat:{every:'fortnight'}}).repeat, createTask({title:'r2',repeat:{every:'week',interval:0,days:[1,1,9,'a']}}).repeat]`), [null, { every: 'week', interval: 1, days: [1] }]);
  eq('checklist: empty items removed, ids made', b.run(`(()=>{const x=createTask({title:'c',checklist:[{text:'a'},{text:''},{text:'b',done:1},5]}); return [x.checklist.length, x.checklist.every(c=>!!c.id), x.checklist[1].done]})()`), [2, true, true]);
  eq('reminders: only valid, max 10', b.run(`createTask({title:'rm',remind:[{at:'2026-12-06T08:00'},{at:'bad'},{at:'2026-02-30T08:00'}]}).remind.length`), 1); }

// complete / recurring
{ const b = withToday(B());
  const t = b.run(`createTask({title:'Water plants', due:'2026-12-06', repeat:{every:'day',interval:1}, checklist:[{text:'a',done:true}], remind:[{at:'2026-12-06T08:00',fired:true}], tags:['home']})`);
  const r = b.run(`completeTask('${t.id}', true)`);
  eq('recurring: original done, next created for tomorrow, checklist reset, reminder shifted & re-armed', [r.task.done, r.next.due, r.next.done, r.next.checklist[0].done, r.next.remind, r.next.tags, r.next.repeat.every], [true, '2026-12-07', false, false, [{ at: '2026-12-07T08:00', fired: false }], ['home'], 'day']);
  eq('un-ticking does not create another', (b.run(`completeTask('${t.id}', false)`), b.run(`db.tasks.length`)), 2);
  b.run(`completeTask('${t.id}', true)`); eq('ticking it again creates a second copy (documented: re-completing repeats)', b.run('db.tasks.length'), 3); }
{ const b = withToday(B());
  const t = b.run(`createTask({title:'late', due:'2026-11-20', repeat:{every:'week',interval:1}})`);
  eq('very overdue repeating task: next due is not in the past', b.run(`completeTask('${t.id}', true).next.due >= '${TODAY}'`), true);
  const m = b.run(`createTask({title:'rent', due:'2026-12-31', repeat:{every:'month',interval:1}})`); eq('monthly from 31 Dec → 31 Jan', b.run(`completeTask('${m.id}', true).next.due`), '2027-01-31');
  const n = b.run(`createTask({title:'no due', repeat:{every:'day',interval:2}})`); eq('repeating without a due date: next due = today + interval', b.run(`completeTask('${n.id}', true).next.due`), '2026-12-08');
  const s = b.run(`createTask({title:'plain', due:'2026-12-06'})`); eq('non-repeating: no next', b.run(`completeTask('${s.id}', true).next`), null); }

// subtasks
{ const b = withToday(B());
  const p = b.run(`createTask({title:'Parent'})`);
  const c1 = b.run(`createTask({title:'c1', parentId:'${p.id}'})`), c2 = b.run(`createTask({title:'c2', parentId:'${p.id}'})`);
  eq('subtasks belong to parent; list view hides them', [b.run(`subtasksOf('${p.id}').length`), b.run(`filterTasks({view:'all'}).length`)], [2, 1]);
  eq('only one level: a grandchild becomes top-level', b.run(`createTask({title:'g', parentId:'${c1.id}'}).parentId`), null);
  eq('progress from subtasks 0 → 50', [b.run(`taskProgress(taskById('${p.id}'))`), (b.run(`completeTask('${c1.id}', true)`), b.run(`taskProgress(taskById('${p.id}'))`))], [0, 50]);
  eq('a parent cannot become a child (it has subtasks)', b.run(`(editTask('${p.id}', {parentId:'${c2.id}'}), taskById('${p.id}').parentId)`), null);
  b.run(`trashTask('${p.id}')`); eq('trashing parent trashes its subtasks', b.run('[db.tasks.length, db.trash.length]'), [1, 3]);
  b.run(`restoreTask('${p.id}')`); eq('restoring parent brings subtasks back', b.run('[db.tasks.length, db.trash.length]'), [4, 0]);
  const d = b.run(`duplicateTask('${p.id}')`); eq('duplicate copies subtasks (reset to open)', [b.run(`subtasksOf('${d.id}').length`), b.run(`subtasksOf('${d.id}').every(x=>!x.done)`)], [2, true]); }
{ const b = B(); b.store.daydash_v1 = JSON.stringify({ tasks: [{ id: 'a', title: 'orphan', parentId: 'zzz' }, { id: 'b', title: 'self', parentId: 'b' }] }); b.run('db = loadDb()');
  eq('orphan / self parent repaired on load', b.run('db.tasks.map(t=>t.parentId)'), [null, null]); }
{ const b = withToday(B()); const c = b.run(`createTask({title:'cl', checklist:[{text:'a'},{text:'b'},{text:'c'},{text:'d'}]})`);
  eq('progress from checklist', (b.run(`editTask('${c.id}', {checklist: taskById('${c.id}').checklist.map((x,i)=>({...x, done:i<3}))})`), b.run(`taskProgress(taskById('${c.id}'))`)), 75);
  eq('no subtasks and no checklist → null', b.run(`taskProgress(createTask({title:'n'}))`), null); }

// views
{ const b = withToday(B());
  b.run(`createTask({title:'inbox1'}); createTask({title:'od', due:'2026-12-01'}); createTask({title:'td', due:'2026-12-06', priority:3}); createTask({title:'up', due:'2026-12-20', tags:['x'], category:'Work'});
  const d = createTask({title:'dn', due:'2026-12-06'}); completeTask(d.id, true); const a = createTask({title:'arch'}); archiveTask(a.id); const g = createTask({title:'doing', category:'Home'}); setDoing(g.id, true);`);
  const names = o => b.run(`filterTasks(${JSON.stringify(o)}).map(t=>t.title)`);
  eq('inbox = no date, no category, no tags, open', names({ view: 'inbox' }), ['inbox1']);
  eq('today = due today or earlier, open (overdue included)', names({ view: 'today' }), ['od', 'td']);
  eq('overdue', names({ view: 'overdue' }), ['od']);
  eq('upcoming', names({ view: 'upcoming' }), ['up']);
  eq('done / archived / doing', [names({ view: 'done' }), names({ view: 'archived' }), names({ view: 'doing' })], [['dn'], ['arch'], ['doing']]);
  eq('all excludes archived', names({ view: 'all' }).includes('arch'), false);
  eq('filters: priority, tag, category', [names({ priority: 3 }), names({ tag: 'x' }), names({ category: 'Home' })], [['td'], ['up'], ['doing']]);
  eq('search matches title, tag, category, case-insensitive', [names({ q: 'INBOX' }), names({ q: 'x' }).includes('up'), names({ q: 'work' })], [['inbox1'], true, ['up']]);
  eq('sort: earliest due first, then priority; done last', names({ view: 'all' }).slice(0, 2), ['od', 'td']);
  eq('counts', b.run('viewCounts()'), { today: 2, upcoming: 1, overdue: 1, all: 6, doing: 1, done: 1, archived: 1 }); }

// postpone
{ const b = withToday(B()); const t = b.run(`createTask({title:'p', due:'2026-12-01', remind:[{at:'2026-12-01T09:00',fired:true}]})`);
  const r = b.run(`postponeTask('${t.id}','tomorrow')`);
  eq('postpone tomorrow: due moves, counter +1, reminder shifted & re-armed', [r.due, r.postponed, r.remind], ['2026-12-07', 1, [{ at: '2026-12-07T09:00', fired: false }]]);
  eq('postpone week / bad value', [b.run(`postponeTask('${t.id}','week').due`), b.run(`postponeTask('${t.id}','garbage')`)], ['2026-12-13', null]); }

// reminders
{ const b = withToday(B()); const t = b.run(`createTask({title:'r', remind:[{at:'2026-12-06T09:00'},{at:'2026-12-06T18:00'}]})`);
  const at = (h, m) => new Date(2026, 11, 6, h, m).getTime();
  eq('due reminders only those whose time has come', [b.run(`dueReminders(${at(8, 59)}).length`), b.run(`dueReminders(${at(9, 0)}).length`), b.run(`dueReminders(${at(19, 0)}).length`)], [0, 1, 2]);
  b.run(`markReminderFired('${t.id}', 0)`); eq('fired reminder does not repeat', b.run(`dueReminders(${at(10, 0)}).length`), 0);
  b.run(`completeTask('${t.id}', true)`); eq('done tasks do not remind', b.run(`dueReminders(${at(19, 0)}).length`), 0); }

// bulk
{ const b = withToday(B()); const ids = b.run(`[createTask({title:'a'}).id, createTask({title:'b'}).id, createTask({title:'c'}).id]`);
  eq('bulk edit sets priority on all', (b.run(`bulkEdit(${JSON.stringify(ids)}, {priority:2})`), b.run('db.tasks.map(t=>t.priority)')), [2, 2, 2]);
  eq('bulk trash', [b.run(`bulkTrash(${JSON.stringify(ids.slice(0, 2))})`), b.run('db.tasks.length')], [2, 1]);
  eq('bulk edit ignores unknown ids', b.run(`bulkEdit(['nope'], {priority:1})`), 0); }

// csv
{ const b = withToday(B());
  b.run(`createTask({title:'=HYPERLINK("x")', notes:'line1\\nline2, with "quotes"', due:'2026-12-10', priority:1, category:'A', tags:['t1','t2'], estimate:30}); createTask({title:'plain'})`);
  const csv = b.run('exportTasksCsv()');
  eq('export: BOM, header, formula-leading cell neutralised', [csv.startsWith('﻿'), csv.includes("'=HYPERLINK"), csv.split('\r\n')[0].includes('title')], [true, true, true]);
  const plan = b.run(`planTaskImport(exportTasksCsv())`);
  eq('export → import plan round trip (2 items, formula quote removed, notes with newline/quotes intact)', [plan.ok, plan.items.length, plan.items[0].title, plan.items[0].notes, plan.items[0].tags], [true, 2, '=HYPERLINK("x")', 'line1\nline2, with "quotes"', ['t1', 't2']]);
  eq('import applies', (b.run(`applyTaskImport(planTaskImport(exportTasksCsv()).items)`), b.run('db.tasks.length')), 4);
  eq('missing title column / empty / junk are rejected', [b.run(`planTaskImport('a,b\\n1,2').reason`), b.run(`planTaskImport('').reason`), b.run(`planTaskImport('title').reason`)], ['no_title', 'empty', 'empty']);
  eq('rows without title are skipped and listed; bad dates/priority cleaned', b.run(`(()=>{const p=planTaskImport('title,due,priority\\nok,2026-99-99,9\\n,2026-12-01,1'); return [p.items.length,p.items[0].due,p.items[0].priority,p.skipped]})()`), [1, null, 0, [3]]);
  eq('huge file refused', b.run(`planTaskImport('title\\n' + 'a\\n'.repeat(6000)).reason`), 'too_big'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
