// DayDash Step 4: habits in a real browser (390x844). Needs server on 8765.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(() => { new MutationObserver(() => document.querySelectorAll('details.fold').forEach(d => { if (!d.dataset.t) { d.dataset.t = 1; d.open = true; } })).observe(document, { childList: true, subtree: true }); });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|403/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => d.accept());
  const W = ms => p.waitForTimeout(ms), U = 'http://localhost:8765/';
  await p.goto(U + '#habits'); await W(500);
  eq('empty state with routine templates', [await p.locator('[data-action=addTemplate]').count(), (await p.textContent('#main')).includes('No habits yet')], [2, true]);
  await p.click('[data-action=addTemplate][data-id=morning]'); await W(400);
  eq('morning routine adds 3 habits', await p.evaluate(() => db.habits.length), 3);
  await p.click('[data-action=addTemplate][data-id=morning]').catch(() => {}); await W(200);
  // new habit with form
  await p.click('[data-action=newHabit]'); await W(350);
  await p.fill('#hbName', 'Read <i>book</i>'); await p.fill('#hbCat', 'Mind'); await p.selectOption('#hbRoutine', 'evening');
  await p.selectOption('#hbType', 'days'); await p.click('#hbDays [data-value="1"]'); await p.click('#hbDays [data-value="3"]');
  await p.fill('#hbRemind', '21:00'); await p.fill('#hbGoal', '10'); await p.fill('#hbNotes', 'note <b>x</b>');
  await p.click('#hbForm button[type=submit]'); await W(450);
  let h = await p.evaluate(() => db.habits.find(x => x.category === 'Mind'));
  eq('habit saved', [h.name, h.type, h.days, h.remind, h.goal, h.routine, h.notes], ['Read <i>book</i>', 'days', [1, 3], '21:00', 10, 'evening', 'note <b>x</b>']);
  eq('name escaped in page', await p.locator('#main i').count(), 0);
  // weekly habit needs count
  await p.click('[data-action=newHabit]'); await W(350); await p.fill('#hbName', 'Run'); await p.selectOption('#hbType', 'weekly'); await p.fill('#hbCount', '2');
  await p.click('#hbForm button[type=submit]'); await W(450);
  eq('weekly habit saved with count', await p.evaluate(() => { const x = db.habits.find(y => y.name === 'Run'); return [x.type, x.count]; }), ['weekly', 2]);
  // "days" with no weekday chosen → refused
  await p.click('[data-action=newHabit]'); await W(350); await p.fill('#hbName', 'NoDays'); await p.selectOption('#hbType', 'days'); await p.click('#hbForm button[type=submit]'); await W(300);
  eq('no weekday chosen: not saved, form stays', [await p.evaluate(() => db.habits.some(x => x.name === 'NoDays')), await p.locator('#hbForm').count()], [false, 1]);
  await p.evaluate(() => closeSheet(true)); await W(300);
  // tick on Today page
  await p.goto(U + '#today'); await W(400);
  eq('Today shows habits block', await p.locator('.habit-today').count(), 1);
  await p.click('.habit-row [data-action=toggleHabit] >> nth=0'); await W(300);
  eq('tick marks today done', await p.evaluate(() => db.habitLogs.filter(l => l.date === todayIso() && l.status === 'done').length), 1);
  await p.click('.habit-row [data-action=toggleHabit] >> nth=0'); await W(300);
  eq('tick again unmarks', await p.evaluate(() => db.habitLogs.length), 0);
  await p.click('.habit-row [data-action=skipHabit] >> nth=0'); await W(300);
  eq('skip marks skip', await p.evaluate(() => db.habitLogs.map(l => l.status)), ['skip']);
  // detail page + calendar cycle
  const hid = await p.evaluate(() => db.habits[0].id);
  await p.goto(U + '#habit/' + hid); await W(450);
  eq('detail page: 4 stat cards, calendar cells', [await p.locator('.stat-grid .stat').count(), await p.locator('.hcell').count() >= 28], [4, true]);
  const yest = await p.evaluate(() => addDays(todayIso(), -1));
  const cell = `.hcell[data-date="${yest}"]`;
  if (await p.locator(cell).count()) {
    await p.click(cell); await W(250);
    eq('calendar tap → done', await p.evaluate(d => logOf(db.habits[0].id, d).status, yest), 'done');
    await p.click(cell); await W(250); await p.click(cell); await W(250);
    eq('tap ×3 → back to empty', await p.evaluate(d => logOf(db.habits[0].id, d), yest), null);
  }
  eq('future days disabled', await p.evaluate(() => { const c = [...document.querySelectorAll('.hcell')].filter(x => x.dataset.date > todayIso()); return c.every(x => x.disabled); }), true);
  await p.click('[data-action=habitMonth][data-id="-1"]'); await W(250);
  eq('previous month works', await p.evaluate(() => hbUi.month < todayIso().slice(0, 8) + '01'), true);
  // edit: pause
  await p.click('[data-action=editHabit]'); await W(350);
  await p.fill('#hbPause', await p.evaluate(() => addDays(todayIso(), 3))); await p.click('#hbForm button[type=submit]'); await W(450);
  eq('pause saved with from = today', await p.evaluate(() => [db.habits[0].pausedFrom === todayIso(), db.habits[0].pausedUntil === addDays(todayIso(), 3)]), [true, true]);
  eq('paused habit not listed on Today', await p.evaluate(() => habitsToday().every(x => x.h.id !== db.habits[0].id)), true);
  // archive, restore, delete + undo
  await p.click('[data-action=editHabit]'); await W(350); await p.click('#hbArch'); await W(400);
  eq('archived', await p.evaluate(() => db.habits[0].archived), true);
  await p.click('[data-action=toggleHabitArchived]'); await W(200); await p.click('[data-action=unarchiveHabit]'); await W(300);
  eq('un-archived', await p.evaluate(() => db.habits[0].archived), false);
  const before = await p.evaluate(() => db.habits.length);
  await p.goto(U + '#habit/' + hid); await W(400); await p.click('[data-action=editHabit]'); await W(350); await p.click('#hbDel'); await W(400);
  eq('deleted → trash', await p.evaluate(() => [db.habits.length, db.trash.length]), [before - 1, 1]);
  await p.click('#toast button'); await W(300);
  eq('undo brings it back', await p.evaluate(() => db.habits.length), before);
  // More tile, Bangla, reminder
  await p.goto(U + '#more'); await W(300);
  eq('More has habits tile', await p.locator('a.tile[href="#habits"]').count(), 1);
  await p.evaluate(() => { const x = db.habits.find(y => y.name === 'Run'); const n = new Date(Date.now() - 600000); editHabit(x.id, { remind: String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'), lastReminded: null }); });
  await p.evaluate(() => checkReminders()); await W(300);
  const tt = await p.textContent('#toast'); console.log('toast:', tt); eq('habit reminder toast shown once', [(await p.textContent('#toast')).includes('Habit time') || (await p.textContent('#toast')).includes('habits are due'), await p.evaluate(() => dueHabitReminders().length)], [true, 0]);
  await p.evaluate(() => { db.settings.lang = 'bn'; setLang('bn'); }); await p.goto(U + '#habits'); await W(400);
  eq('Bangla habits page', (await p.textContent('#main')).includes('অভ্যাস'), true);
  await p.goto(U + '#habit/' + hid); await W(400);
  eq('Bangla detail renders', await p.locator('.hcell').count() >= 28, true);
  eq('no JS errors', errors, []);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
