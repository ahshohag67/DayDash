// DayDash Step 1: data core (Node, no browser)
const { fresh } = require('./harness');
let pass = 0, fail = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };

{ const b = fresh(); b.run('db = loadDb();');
  eq('fresh db: empty collections, English, sepia, no pin', b.run('[db.tasks.length, db.settings.lang, db.settings.theme, db.settings.pin, db.v]'), [0, 'en', 'sepia', null, 1]);
  const r = b.run(`addRecord('tasks', {title:'  Buy milk  '.trim(), done:false})`);
  eq('record has id, created, updated, v, links', [typeof r.id, !!r.created, !!r.updated, r.v, r.links], ['string', true, true, 1, []]);
  eq('task id starts with t and is saved to storage', [r.id[0], JSON.parse(b.store.daydash_v1).tasks.length], ['t', 1]);
  b.run(`completeTask('${r.id}', true)`);
  eq('done sets doneAt; undone clears it', [b.run(`!!getRecord('tasks','${r.id}').doneAt`), (b.run(`completeTask('${r.id}', false)`), b.run(`getRecord('tasks','${r.id}').doneAt`))], [true, null]);
  eq('inbox lists only open, non-archived tasks', (b.run(`addRecord('tasks',{title:'x',done:true})`), b.run('inboxTasks().length')), 1);
  b.run(`trashRecord('tasks','${r.id}')`);
  eq('trash moves record out of tasks and into trash', b.run('[db.tasks.length, db.trash.length, db.trash[0].coll]'), [1, 1, 'tasks']);
  b.run(`restoreFromTrash('${r.id}')`);
  eq('restore brings it back', b.run('[db.tasks.length, db.trash.length]'), [2, 0]);
  eq('trashing an unknown id is a safe no-op', b.run(`trashRecord('tasks','nope')`), false);
  b.run(`trashRecord('tasks','${r.id}'); emptyTrash();`); eq('empty trash', b.run('db.trash.length'), 0); }

{ const b = fresh(); b.run(`db = loadDb(); addRecord('tasks',{title:'a'}); addRecord('tasks',{title:'b'});`);
  eq('ids are unique', b.run('new Set(db.tasks.map(t=>t.id)).size'), 2); }

// normalisation / hostile data
{ const b = fresh(); b.store.daydash_v1 = JSON.stringify({ tasks: [{ id: 'x', title: 'ok', due: '2026-13-45', priority: 99, done: 'yes' }, null, 5, 'str', { id: 'x', title: 'dup id' }, { title: 'no id \u0001ctrl' }], settings: { lang: 'fr', theme: 'neon', weekStart: 9, pin: 'abc', lastBackup: 'x' }, trash: [{ coll: 'nope', rec: {} }, { coll: 'tasks', rec: { id: 'q', title: 't' } }], projects: 'bad' });
  b.run('db = loadDb();');
  eq('non-objects dropped, duplicate ids fixed, missing id created', b.run('[db.tasks.length, new Set(db.tasks.map(t=>t.id)).size, db.tasks.every(t=>!!t.id)]'), [3, 3, true]);
  eq('bad due/priority/done sanitised', b.run('[db.tasks[0].due, db.tasks[0].priority, db.tasks[0].done]'), [null, 0, true]);
  eq('control characters stripped', b.run('db.tasks[2].title'), 'no id ctrl');
  eq('bad settings fall back', b.run('[db.settings.lang, db.settings.theme, db.settings.weekStart, db.settings.pin, db.settings.lastBackup]'), ['en', 'sepia', 6, null, null]);
  eq('only valid trash entries kept; bad collection becomes []', b.run('[db.trash.length, db.projects.length]'), [1, 0]); }
{ const b = fresh(); b.store.daydash_v1 = JSON.stringify({ tasks: [{ id: 'a', title: 'x'.repeat(5000) }], settings: { pin: 'sha256:' + 'a'.repeat(64) } });
  b.run('db = loadDb();'); eq('long title cut to 300; valid pin hash kept', b.run('[db.tasks[0].title.length, db.settings.pin.length]'), [300, 71]); }

// damaged storage
{ const b = fresh(); b.store.daydash_v1 = '{bad json'; b.run('db = loadDb();');
  const k = Object.keys(b.store).find(x => x.includes('_corrupt_'));
  eq('damaged data: recovery copy has the exact text', b.store[k], '{bad json');
  eq('loadProblem set, app starts empty', b.run('[!!loadProblem, db.tasks.length]'), [true, 0]);
  b.run(`addRecord('tasks',{title:'new'})`);
  eq('later saves do not touch the recovery copy and do save', [b.store[k], JSON.parse(b.store.daydash_v1).tasks.length], ['{bad json', 1]); }
{ const b = fresh(); b.store.daydash_v1 = '[1,2]'; b.run('db = loadDb();'); eq('array / null content treated as damaged', b.run('!!loadProblem'), true); }
{ const b = fresh(); b.store.daydash_v1 = 'null'; b.run('db = loadDb();'); eq('"null" treated as damaged', b.run('!!loadProblem'), true); }

// save failure
{ const b = fresh(); b.run('db = loadDb();'); b.failSave(true);
  eq('storage full: saveDb returns false and flag set', b.run('[saveDb(), saveFailed]'), [false, true]);
  b.failSave(false); eq('recovers on next save', b.run('[saveDb(), saveFailed]'), [true, false]); }

// backup
{ const b = fresh(); b.run(`db = loadDb(); addRecord('tasks',{title:'one'}); db.settings.pin='sha256:${'b'.repeat(64)}'; db.settings.theme='mist';`);
  const bk = JSON.parse(JSON.stringify(b.run('buildBackup()')));
  eq('backup has app name, schema, tasks; PIN never in the file', [bk.app, bk.schema, bk.tasks.length, bk.settings.pin], ['DayDash', 1, 1, null]);
  eq('building a backup does not remove the PIN from the live data', b.run('db.settings.pin !== null'), true);
  const v = b.run(`validateBackup(${JSON.stringify(bk)})`);
  eq('own backup validates; counts right', [v.ok, v.counts.tasks, v.db.settings.theme], [true, 1, 'mist']);
  eq('round trip keeps task title', v.db.tasks[0].title, 'one'); }
{ const b = fresh(); b.run('db = loadDb();');
  const bad = (x) => b.run(`validateBackup(${JSON.stringify(x)}).ok`);
  eq('rejects array / null / string / number', [bad([]), bad(null), bad('x'), bad(5)], [false, false, false, false]);
  eq('rejects other app', b.run(`validateBackup({app:'CashDash',settings:{}}).reason`), 'other_app');
  eq('rejects newer schema', b.run(`validateBackup({app:'DayDash',schema:99,settings:{}}).reason`), 'newer');
  eq('rejects collection that is not a list', b.run(`validateBackup({app:'DayDash',tasks:{}}).reason`), 'invalid');
  eq('rejects record that is not an object', b.run(`validateBackup({app:'DayDash',tasks:[1]}).reason`), 'invalid');
  eq('empty {} rejected (not a backup)', bad({}), false);
  eq('prototype pollution attempt does not pollute', (b.run(`validateBackup(JSON.parse('{"app":"DayDash","settings":{},"__proto__":{"x":1},"tasks":[{"id":"a","__proto__":{"y":2}}]}'))`), b.run(`({}).x === undefined && ({}).y === undefined`)), true); }

// dates
{ const b = fresh();
  eq('validIsoDate', b.run(`[validIsoDate('2026-02-28'), validIsoDate('2026-02-30'), validIsoDate('2026-2-3'), validIsoDate(null)]`), [true, false, false, false]);
  eq('isoDate uses local date', b.run(`isoDate(new Date(2026, 11, 6, 23, 59))`), '2026-12-06'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
