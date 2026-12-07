// DayDash Step 2: tasks in a real browser (390x844). Needs server on 8765.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
  const U = 'http://localhost:8765/';
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true }); await ctx.addInitScript(() => { new MutationObserver(() => document.querySelectorAll('details.fold').forEach(d => { if (!d.dataset.t) { d.dataset.t = 1; d.open = true; } })).observe(document, { childList: true, subtree: true }); });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|403/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => d.accept());
  const W = ms => p.waitForTimeout(ms);
  await p.goto(U); await W(400);
  // quick capture with due chip
  await p.click('#fab'); await W(350); await p.fill('#capTitle', 'Pay rent'); await p.click('#capDue [data-value=tomorrow]'); await p.click('#capForm button[type=submit]'); await W(400);
  eq('capture with "Tomorrow" sets due', await p.evaluate(() => db.tasks[0].due === addDays(todayIso(), 1)), true);
  await p.click('#fab'); await W(350); await p.fill('#capTitle', 'Today thing'); await p.click('#capDue [data-value=today]'); await p.click('#capForm button[type=submit]'); await W(400);
  eq('capture with "Today" sets due', await p.evaluate(() => db.tasks[1].due === todayIso()), true);
  // capture → full form keeps typed text
  await p.click('#fab'); await W(350); await p.fill('#capTitle', 'Big project'); await p.click('#capMore'); await W(500);
  eq('"Task details" from capture keeps the title', await p.inputValue('#tfTitle'), 'Big project');
  // fill the full form
  await p.click('#tfPri [data-value="3"]');
  await p.fill('#tfDue', await p.evaluate(() => addDays(todayIso(), 3))); await p.fill('#tfTime', '10:30');
  await p.fill('#tfNotes', 'Some <b>notes</b>'); await p.fill('#tfCat', 'Work <i>x</i>'); await p.fill('#tfTags', '#Alpha beta, Gamma'); await p.fill('#tfEst', '120');
  await p.selectOption('#tfRep', 'week'); await p.click('#tfDays [data-value="1"]'); await p.click('#tfDays [data-value="3"]');
  await p.fill('#tfRemIn', await p.evaluate(() => addDays(todayIso(), 1) + 'T09:00')); await p.click('#tfRemAdd');
  await p.fill('#tfClIn', 'step one'); await p.keyboard.press('Enter'); await p.fill('#tfClIn', 'step two'); await p.click('#tfClAdd');
  await p.check('[data-cl="0"]');
  eq('new task: subtasks hint shown, not the add box', [await p.locator('#tfSubAdd').count(), (await p.textContent('.task-form')).includes('Save the task first')], [0, true]);
  await p.click('#taskForm button[type=submit]'); await W(500);
  const t = await p.evaluate(() => db.tasks.find(x => x.title === 'Big project'));
  eq('saved values', [t.priority, t.dueTime, t.notes, t.category, t.tags, t.estimate, t.repeat, t.checklist.map(c => c.done), t.remind.length], [3, '10:30', 'Some <b>notes</b>', 'Work <i>x</i>', ['alpha', 'beta', 'gamma'], 120, { every: 'week', interval: 1, days: [1, 3] }, [true, false], 1]);
  eq('HTML in notes/category is stored as text and does not run', await p.evaluate(() => ![...document.querySelectorAll('#main b, #main i, .sheet i')].some(e => ['notes', 'x'].includes(e.textContent))), true);
  // edit existing, add subtasks
  await p.goto(U + '#tasks'); await W(300); await p.click('[data-id=all]'); await W(300);
  await p.locator('[data-action=openTask]', { hasText: 'Big project' }).click(); await W(500);
  eq('edit form pre-filled', [await p.inputValue('#tfDue') !== '', await p.inputValue('#tfRep'), await p.locator('#tfDays .on').count(), await p.locator('#tfRem .mini-row').count(), await p.locator('#tfCl .mini-row').count()], [true, 'week', 2, 1, 2]);
  await p.fill('#tfSubIn', 'Sub A'); await p.keyboard.press('Enter'); await p.fill('#tfSubIn', 'Sub B'); await p.click('#tfSubAdd'); await W(300);
  eq('two subtasks added immediately', await p.evaluate(() => subtasksOf(db.tasks.find(x => x.title === 'Big project').id).length), 2);
  await p.check('[data-sub]:first-of-type >> nth=0'); await W(300);
  eq('subtask ticked → progress 1/2 chip on the list', (await p.textContent('.task-row:has-text("Big project") .chips')).includes('1/2'), true);
  await p.click('#taskForm button[type=submit]'); await W(400);
  eq('subtasks are not listed as separate rows', await p.locator('.task-row', { hasText: 'Sub A' }).count(), 0);
  // recurring complete
  await p.locator('.task-row:has-text("Big project") .check-btn').click(); await W(400);
  const nx = await p.evaluate(() => db.tasks.filter(x => x.title === 'Big project').map(x => [x.done, x.due]));
  eq('completing repeating task makes the next one + toast', [nx.length, nx.filter(x => x[0]).length, (await p.textContent('#toast')).length > 0], [2, 1, true]);
  // views & counts
  const counts = await p.evaluate(() => viewCounts());
  eq('view counts consistent with lists', await p.evaluate(c => Object.keys(c).every(v => filterTasks({ view: v }).length === c[v]), counts), true);
  await p.click('[data-id=done]'); await W(250);
  eq('Done tab shows the finished one', await p.locator('.task-row', { hasText: 'Big project' }).count(), 1);
  // search + filters
  await p.click('[data-id=all]'); await W(200);
  await p.fill('#taskSearch', 'rent'); await W(300);
  eq('search narrows the list and keeps typing focus', [await p.locator('.task-row').count(), await p.evaluate(() => document.activeElement.id)], [1, 'taskSearch']);
  await p.fill('#taskSearch', 'zzzz'); await W(300);
  eq('no match message', (await p.textContent('.empty')).includes('No match'), true);
  await p.fill('#taskSearch', ''); await W(300);
  await p.click('[data-action=toggleFilters]'); await W(200); await p.click('[data-filter=priority] [data-value="3"]'); await W(250);
  eq('priority filter', await p.evaluate(() => [...document.querySelectorAll('.task-row b')].map(x => x.textContent)), ['Big project', 'Big project']);
  await p.click('[data-action=clearFilters]'); await W(200);
  // bulk
  await p.click('[data-action=toggleSelect]'); await W(200);
  await p.locator('.sel-box input').nth(0).check(); await p.locator('.sel-box input').nth(1).check(); await W(200);
  eq('selected counter', (await p.textContent('.bulk b')).includes('2'), true);
  await p.selectOption('#bulkPri', '1'); await p.fill('#bulkTag', '#bulk'); await p.fill('#bulkCat', 'BulkCat'); await p.click('[data-action=bulkApply]'); await W(400);
  eq('bulk apply: priority, tag and category on exactly 2 tasks', await p.evaluate(() => [db.tasks.filter(x => x.tags.includes('bulk')).length, db.tasks.filter(x => x.category === 'BulkCat').length, db.tasks.filter(x => x.tags.includes('bulk')).every(x => x.priority === 1)]), [2, 2, true]);
  await p.click('[data-action=toggleSelect]'); await p.click('[data-action=toggleSelect]'); await W(200);
  await p.locator('.sel-box input').nth(0).check(); const before = await p.evaluate(() => db.tasks.length);
  await p.click('[data-action=bulkDelete]'); await W(300);
  eq('bulk delete → trash with undo', [await p.evaluate(() => db.tasks.length), await p.evaluate(() => db.trash.length) > 0, (await p.textContent('#toast')).includes('Undo')], [before - 1, true, true]);
  await p.click('#toast button'); await W(300); eq('bulk undo restores', await p.evaluate(() => db.tasks.length), before);
  await p.click('[data-action=toggleSelect]'); await W(200);
  // detail actions: duplicate, postpone, archive, delete+undo
  await p.locator('[data-action=openTask]', { hasText: 'Pay rent' }).click(); await W(500); const n0 = await p.evaluate(() => db.tasks.length);
  await p.click('#tfDup'); await W(400); eq('duplicate adds one', await p.evaluate(() => db.tasks.length), n0 + 1);
  await p.locator('[data-action=openTask]', { hasText: 'Pay rent' }).first().click(); await W(500); await p.click('#tfPostWk'); await W(400);
  eq('postpone +1 week, counter 1', await p.evaluate(() => { const x = db.tasks.find(y => y.title === 'Pay rent' && y.postponed); return [x.due === addDays(todayIso(), 7), x.postponed]; }), [true, 1]);
  await p.locator('[data-action=openTask]', { hasText: 'Pay rent' }).first().click(); await W(500); await p.click('#tfArch'); await W(400);
  eq('archive hides from All, shows in Archived', [await p.evaluate(() => filterTasks({ view: 'all' }).filter(x => x.archived).length), await p.evaluate(() => filterTasks({ view: 'archived' }).length)], [0, 1]);
  await p.click('[data-id=archived]'); await W(250); await p.locator('[data-action=openTask]').first().click(); await W(500); await p.click('#tfArch'); await W(300);
  eq('unarchive', await p.evaluate(() => filterTasks({ view: 'archived' }).length), 0);
  await p.click('[data-id=all]'); await W(250);
  await p.locator('[data-action=openTask]', { hasText: 'Today thing' }).click(); await W(500); await p.click('#tfDoing'); await W(300);
  eq('"Start doing" puts it in Doing', await p.evaluate(() => filterTasks({ view: 'doing' }).map(x => x.title)), ['Today thing']);
  await p.click('[data-id=all]'); await p.locator('[data-action=openTask]', { hasText: 'Today thing' }).click(); await W(500); await p.click('#tfDel'); await W(300);
  eq('delete from detail → trash, undo', [await p.evaluate(() => db.tasks.some(x => x.title === 'Today thing')), (await p.textContent('#toast')).includes('Undo')], [false, true]);
  await p.click('#toast button'); await W(300);
  // empty title refused in form
  await p.locator('[data-action=openTask]', { hasText: 'Today thing' }).click(); await W(500); await p.fill('#tfTitle', '   ');
  await p.evaluate(() => document.querySelector('#tfTitle').removeAttribute('required')); await p.click('#taskForm button[type=submit]'); await W(300);
  eq('blank title in edit form is refused (name unchanged)', await p.evaluate(() => db.tasks.some(x => x.title === 'Today thing')), true);
  await p.keyboard.press('Escape'); await W(400);
  // today page sections
  await p.goto(U + '#today'); await W(400);
  eq('Today page has Due today section; no errors', [(await p.textContent('#main')).includes('Due today'), errors], [true, []]);
  // reminders
  await p.evaluate(() => { const x = createTask({ title: 'Ping me' }); const d = new Date(Date.now() - 120000); editTask(x.id, { remind: [{ at: `${isoDate(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`, fired: false }] }); checkReminders(); });
  await W(400);
  eq('past reminder fires once with a toast; then marked fired', [(await p.textContent('#toast')).includes('Ping me'), await p.evaluate(() => [dueReminders().length, db.tasks.find(x => x.title === 'Ping me').remind[0].fired])], [true, [0, true]]);
  // CSV
  await p.goto(U + '#settings'); await W(300);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#doTaskCsv')]);
  await dl.saveAs('/tmp/dd-tasks.csv'); const csv = fs.readFileSync('/tmp/dd-tasks.csv', 'utf8');
  eq('CSV export file name and header', [/^daydash-tasks-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()), csv.split('\r\n')[0].replace('﻿', '')], [true, 'title,notes,done,due,priority,category,tags,estimate']);
  const n1 = await p.evaluate(() => db.tasks.length);
  fs.writeFileSync('/tmp/dd-in.csv', 'title,due,priority,tags\r\n"Imported one",2026-12-31,2,a b\r\n"=cmd|x",,,\r\n,2026-01-01,1,\r\n');
  await p.setInputFiles('#taskCsvFile', '/tmp/dd-in.csv'); await W(500);
  eq('CSV import: 2 added, blank-title row skipped, formula stored as plain text', await p.evaluate(n => [db.tasks.length - n, db.tasks.find(x => x.title === 'Imported one').tags, db.tasks.some(x => x.title === '=cmd|x')], n1), [2, ['a', 'b'], true]);
  fs.writeFileSync('/tmp/dd-bad.csv', 'name,when\r\nx,y\r\n'); await p.setInputFiles('#taskCsvFile', '/tmp/dd-bad.csv'); await W(400);
  eq('CSV without title column: problem sheet, nothing added', [await p.locator('.sheet').count(), await p.evaluate(() => db.tasks.length)], [1, n1 + 2]);
  await p.keyboard.press('Escape'); await W(300);
  // backup round trip keeps task details
  const bk = await p.evaluate(() => JSON.parse(JSON.stringify(buildBackup())));
  eq('backup contains subtasks, checklists, repeat', [bk.tasks.some(x => x.parentId), bk.tasks.some(x => x.checklist.length), bk.tasks.some(x => x.repeat)], [true, true, true]);
  // Bangla
  await p.click('[data-setting=lang] [data-value=bn]'); await W(300); await p.goto(U + '#tasks'); await W(300);
  eq('Bangla Tasks page: tab names translated', (await p.textContent('.view-tabs')).includes('আজ') && (await p.textContent('.view-tabs')).includes('আর্কাইভ'), true);
  await p.click('[data-action=openTask] >> nth=0').catch(() => {}); await W(400);
  eq('Bangla form: labels translated', (await p.textContent('.task-form')).includes('শেষ তারিখ'), true);
  await p.keyboard.press('Escape'); await W(600);
  await p.click('#themeBtn'); await W(300); await p.keyboard.press('Escape'); await W(400);
  // layout on every view, two widths
  for (const w of [390, 320]) { await p.setViewportSize({ width: w, height: 800 }); for (const v of ['today', 'upcoming', 'overdue', 'all', 'doing', 'done', 'archived']) { await p.goto(U + '#tasks'); await W(120); await p.click(`[data-id=${v}]`); await W(120); }
    eq(`no horizontal scroll on Tasks at ${w}px`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true); }
  eq('no page errors in the whole run', errors, []);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
