// DayDash Step 3: calendar, projects, goals in a real browser (390x844). Needs server on 8765.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(() => { new MutationObserver(() => document.querySelectorAll('details.fold').forEach(d => { if (!d.dataset.t) { d.dataset.t = 1; d.open = true; } })).observe(document, { childList: true, subtree: true }); });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|403/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => d.accept());
  const W = ms => p.waitForTimeout(ms);
  await p.goto('http://localhost:8765/#calendar'); await W(500);
  eq('calendar page renders month grid', await p.locator('.cal-cell').count() >= 28, true);
  // new event
  await p.click('[data-action=newEvent]'); await W(350);
  await p.fill('#evTitle', 'Team <b>call</b>'); await p.uncheck('#evAll'); await p.fill('#evStart', '10:00'); await p.fill('#evEnd', '11:00');
  await p.click('#evRem [data-value="30"]'); await p.fill('#evLoc', 'Office');
  await p.click('#evForm button[type=submit]'); await W(450);
  let ev = await p.evaluate(() => db.events[0]);
  eq('event saved', [ev.title, ev.allDay, ev.start, ev.end, ev.remind, ev.location], ['Team <b>call</b>', false, '10:00', '11:00', [30], 'Office']);
  eq('event shown, title escaped', [await p.locator('.ev-row').count(), await p.locator('.ev-row b b').count()], [1, 0]);
  // overlapping event → conflict warning
  await p.click('[data-action=newEvent]'); await W(350);
  await p.fill('#evTitle', 'Overlap'); await p.uncheck('#evAll'); await p.fill('#evStart', '10:30'); await p.fill('#evEnd', '11:30'); await W(100);
  eq('conflict warning in form', (await p.textContent('#evWarn')).includes('Team'), true);
  await p.click('#evForm button[type=submit]'); await W(450);
  eq('second event saved', await p.evaluate(() => db.events.length), 2);
  eq('conflict chip shown', await p.locator('.chip.bad').count() >= 1, true);
  // repeat + skip this day
  await p.click('[data-action=newEvent]'); await W(350);
  await p.fill('#evTitle', 'Daily'); await p.selectOption('#evRep', 'day'); await p.click('#evForm button[type=submit]'); await W(450);
  await p.click('.ev-row:has-text("Daily") [data-action=openEvent]'); await W(350);
  await p.click('#evSkip'); await W(450);
  eq('skip this day adds exception', await p.evaluate(() => db.events.find(e => e.title === 'Daily').exceptions.length), 1);
  // modes + nav
  for (const m of ['week', 'day', 'agenda', 'month']) { await p.click(`[data-calmode] [data-value=${m}]`); await W(150); }
  const m0 = await p.evaluate(() => calUi.date);
  await p.click('[data-action=calNext]'); await W(150);
  eq('next month moves date', await p.evaluate(d => calUi.date !== d, m0), true);
  await p.click('[data-action=calToday]'); await W(150);
  eq('today button resets', await p.evaluate(() => calUi.date === todayIso()), true);
  // search
  await p.fill('#calSearch', 'overlap'); await W(200);
  eq('search finds event and keeps focus', [await p.locator('.ev-row').count(), await p.evaluate(() => document.activeElement.id)], [1, 'calSearch']);
  await p.fill('#calSearch', ''); await W(150);
  // calendars manager
  await p.click('[data-action=openCalendars]'); await W(350);
  await p.fill('#calNew input[name=name]', 'Work'); await p.click('#calNew button.primary'); await W(300);
  eq('calendar added', await p.evaluate(() => db.calendars.length), 2);
  await p.click('.cal-edit:nth-of-type(2) [data-act=toggle]').catch(() => {}); await W(200);
  await p.keyboard.press('Escape'); await p.evaluate(() => closeSheet(true)); await W(300);
  // delete event + undo
  await p.click('.ev-row:has(b:text-is("Overlap")) [data-action=openEvent]'); await W(350); await p.click('#evDel'); await W(400);
  eq('event deleted', await p.evaluate(() => db.events.some(e => e.title === 'Overlap')), false);
  await p.click('#toast button').catch(() => {}); await W(300);
  eq('undo restores event', await p.evaluate(() => db.events.some(e => e.title === 'Overlap')), true);
  // projects
  await p.goto('http://localhost:8765/#projects'); await W(400);
  await p.click('[data-action=newProject]'); await W(350); await p.fill('#pjName', 'Website'); await p.fill('#pjGroup', 'Work');
  await p.click('#pjForm button[type=submit]'); await W(500);
  eq('project created and opened', [await p.evaluate(() => db.projects.length), await p.evaluate(() => location.hash.startsWith('#project/'))], [1, true]);
  await p.fill('#pjQuick input[name=title]', 'Design logo'); await p.press('#pjQuick input[name=title]', 'Enter'); await W(350);
  await p.fill('#pjQuick input[name=title]', 'Write copy'); await p.click('#pjQuick button'); await W(350);
  eq('quick-add tasks join project', await p.evaluate(() => db.tasks.filter(x => x.projectId === db.projects[0].id).length), 2);
  await p.fill('#msText', 'Launch'); await p.click('[data-action=addMilestone]'); await W(300);
  eq('milestone added', await p.evaluate(() => db.projects[0].milestones.length), 1);
  await p.check('[data-action=toggleMilestone]'); await W(300);
  eq('milestone ticked', await p.evaluate(() => db.projects[0].milestones[0].done), true);
  await p.click('[data-pjtab] [data-value=board]'); await W(250);
  await p.click('.kan-card:has-text("Design logo") [data-action=moveTask]'); await W(300);
  eq('kanban move → doing', await p.evaluate(() => db.tasks.find(x => x.title === 'Design logo').doing), true);
  await p.click('[data-pjtab] [data-value=activity]'); await W(250);
  eq('activity tab renders', await p.locator('.card.list .row').count() >= 1, true);
  // goals
  await p.goto('http://localhost:8765/#goals'); await W(400);
  await p.click('[data-action=newGoal]'); await W(350); await p.fill('#glTitle', 'Launch business'); await p.click('#glForm button[type=submit]'); await W(450);
  await p.click('[data-action=openGoal]'); await W(350);
  await p.selectOption('#glPick', { index: 1 }); await p.click('#glLink'); await W(600);
  eq('task linked to goal', await p.evaluate(() => db.tasks.filter(x => x.goalId).length), 1);
  await p.evaluate(() => closeSheet(true)); await W(300);
  // task form project/goal selects
  await p.goto('http://localhost:8765/#today'); await W(300);
  await p.evaluate(() => openTaskForm(db.tasks[0].id)); await W(400);
  eq('task form has project & goal selects', [await p.locator('#tfProj').count(), await p.locator('#tfGoal').count()], [1, 1]);
  await p.click('#taskForm button[type=submit]'); await W(400);
  // More tiles, settings
  await p.goto('http://localhost:8765/#more'); await W(300);
  eq('More has projects+goals tiles', [await p.locator('a.tile[href="#projects"]').count(), await p.locator('a.tile[href="#goals"]').count()], [1, 1]);
  await p.goto('http://localhost:8765/#settings'); await W(300);
  await p.fill('#workStart', '08:00'); await p.dispatchEvent('#workStart', 'change'); await W(200);
  await p.click('[data-setting=showTasksInCalendar] [data-value=false]'); await W(250);
  eq('work hours + show-tasks setting saved', await p.evaluate(() => [db.settings.workStart, db.settings.showTasksInCalendar]), ['08:00', false]);
  // event reminder fires
  await p.evaluate(() => { const n = new Date(), m = n.getHours() * 60 + n.getMinutes() - 45, ev = db.events.find(e => e.title.startsWith('Team')); ev.date = m < 0 ? addDays(isoDate(n), -1) : isoDate(n); ev.start = minToHm((m + 1440) % 1440); ev.end = null; });   // make the 'Team call' reminder already due, whatever time the test runs
  await p.evaluate(() => { const n = new Date(); const d = isoDate(n); const m = n.getHours() * 60 + n.getMinutes() + 20; createEvent({ title: 'Soon', date: d, allDay: false, start: minToHm(m % 1440), end: null, remind: [30] }); });
  await p.evaluate(() => checkReminders()); await W(300);
  eq('both due event reminders fired (missed one + new one), each once', await p.evaluate(() => [db.events.filter(e => e.fired.length).map(e => e.title).sort(), (checkReminders(), db.events.reduce((n, e) => n + e.fired.length, 0))]), [['Soon', 'Team <b>call</b>'], 2]);
  // bangla
  await p.evaluate(() => { db.settings.lang = 'bn'; setLang('bn'); }); await p.goto('http://localhost:8765/#calendar'); await W(400);
  eq('Bangla calendar renders without errors', await p.locator('.cal-cell').count() >= 28, true);
  eq('no JS errors', errors, []);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
