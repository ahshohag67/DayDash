// DayDash Step 5b: focus page in a real browser (390x844). Needs server on 8765.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(() => { new MutationObserver(() => document.querySelectorAll('details.fold').forEach(d => { if (!d.dataset.t) { d.dataset.t = 1; d.open = true; } })).observe(document, { childList: true, subtree: true }); });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|403/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => d.accept());
  const W = ms => p.waitForTimeout(ms), U = 'http://localhost:8765/';
  await p.goto(U + '#focus'); await W(500);
  eq('idle: modes, clock, start button', [await p.locator('[data-action=fcMode]').count(), (await p.textContent('.clock')).trim(), await p.locator('[data-action=fcStart]').count()], [4, '25:00', 1]);
  // pomodoro start → ticking clock (real second-by-second)
  await p.evaluate(() => { createTask({ title: 'Write report', estimate: 30 }); render(); }); await W(200);
  await p.selectOption('#fcTask', { index: 1 }); await p.click('[data-action=fcStart]'); await W(300);
  const c1 = await p.textContent('#timerClock'); await W(2200); const c2 = await p.textContent('#timerClock');
  eq('clock counts down by itself', [c1 !== c2, c2 < c1], [true, true]);
  eq('timer stored, task chip shown', await p.evaluate(() => [!!localStorage.getItem('daydash_timer_v1'), document.querySelectorAll('.timer-card .chip').length]), [true, 1]);
  await p.click('[data-action=fcPause]'); await W(300); const pz = await p.textContent('#timerClock'); await W(1500);
  eq('paused clock stands still', await p.textContent('#timerClock'), pz);
  await p.click('[data-action=fcResume]'); await W(300);
  // survive reload
  await p.reload(); await W(600);
  eq('timer survives page reload', await p.locator('#timerClock').count(), 1);
  // stop early: under 1 minute not saved
  await p.click('[data-action=fcStop]'); await W(400);
  eq('stop under 1 minute: nothing saved, toast says so', [await p.evaluate(() => db.sessions.length), (await p.textContent('#toast')).includes('Under 1 minute')], [0, true]);
  // fake: running 30 minutes ago → stop saves
  await p.evaluate(() => { startFocus({ mode: 'stopwatch', taskId: db.tasks[0].id }, Date.now() - 30 * 60000); render(); }); await W(300);
  await p.click('[data-action=fcStop]'); await W(400);
  eq('stopwatch 30 min saved to the task', await p.evaluate(() => [db.sessions.length, Math.round(db.sessions[0].seconds / 60), db.sessions[0].taskId === db.tasks[0].id]), [1, 30, true]);
  // pomodoro finishing while app open: started 24:58 ago
  await p.evaluate(() => { startFocus({ mode: 'pomodoro' }, Date.now() - (25 * 60 - 2) * 1000); render(); }); await W(3500);
  eq('pomodoro completes by itself → session logged, break running, toast', await p.evaluate(() => [db.sessions.length, timer && timer.phase, document.querySelector('#toast').textContent.includes('break')]), [2, 'break', true]);
  await p.click('[data-action=fcSkipBreak]'); await W(300);
  eq('skip break clears timer', await p.evaluate(() => timer), null);
  // app closed during session: opens later, session already there
  await p.evaluate(() => { startFocus({ mode: 'countdown', minutes: 10 }, Date.now() - 3 * 3600 * 1000); localStorage.setItem('x', '1'); });
  await p.reload(); await W(1800);
  eq('closed-app catch-up: counted once as 10 min, timer gone', await p.evaluate(() => [db.sessions.filter(s => s.mode === 'countdown').length, db.sessions.find(s => s.mode === 'countdown').seconds, timer]), [1, 600, null]);
  // custom + countdown inputs
  await p.click('[data-action=fcMode][data-id=custom]'); await W(250);
  eq('custom shows minute fields', [await p.locator('#fcMin').count(), await p.locator('#fcBrk').count()], [1, 1]);
  await p.fill('#fcMin', '40'); await p.fill('#fcBrk', '10'); await p.click('[data-action=fcStart]'); await W(300);
  eq('custom timer planned 40 min', await p.evaluate(() => [timer.mode, timer.planned, timer.brk]), ['custom', 2400, 10]);
  await p.evaluate(() => { timer = null; saveTimer(); render(); }); await W(200);
  await p.click('[data-action=fcDeep]'); await W(300);
  eq('deep work preset 90/15', await p.evaluate(() => [timer.planned, timer.brk]), [5400, 15]);
  await p.evaluate(() => { timer = null; saveTimer(); render(); }); await W(200);
  // manual time + edit + delete/undo
  await p.click('[data-action=fcAddTime]'); await W(350); await p.fill('#fsMin', '45'); await p.fill('#fsNote', 'Read <b>docs</b>'); await p.click('#fcForm button[type=submit]'); await W(450);
  eq('manual entry added', await p.evaluate(() => db.sessions.filter(s => s.mode === 'manual').length), 1);
  eq('note escaped on page', await p.locator('#main b:text-is("docs")').count(), 0);
  await p.click('[data-action=fcEdit] >> nth=0'); await W(350);
  const m0 = await p.inputValue('#fsMin'); await p.fill('#fsMin', '50'); await p.click('#fcForm button[type=submit]'); await W(400);
  eq('edit saved', await p.evaluate(() => db.sessions.some(s => s.seconds === 3000)), true);
  await p.click('[data-action=fcEdit] >> nth=0'); await W(350); await p.click('#fsDel'); await W(400); const nAfter = await p.evaluate(() => db.sessions.length);
  await p.click('#toast button'); await W(300);
  eq('delete then undo', [nAfter, await p.evaluate(() => db.sessions.length)], [nAfter, nAfter + 1]);
  // goals + settings
  await p.click('[data-action=fcSettings]'); await W(350); await p.fill('#fs_focusMin', '50'); await p.fill('#fs_dailyGoal', '60'); await p.click('#fsForm button[type=submit]'); await W(400);
  eq('settings saved', await p.evaluate(() => [db.settings.focusMin, db.settings.dailyGoal]), [50, 60]);
  await p.click('[data-action=fcMode][data-id=pomodoro]'); await W(250);
  eq('idle clock now 50:00', (await p.textContent('.clock')).trim(), '50:00');
  eq('stats cards + last 7 days bars', [await p.locator('.stat-grid .stat').count(), await p.locator('.trend .bar').count()], [4, 7]);
  eq('by-task section appears', (await p.textContent('#main')).includes('By task'), true);
  // task form: tracked info + focus button
  await p.evaluate(() => openTaskForm(db.tasks[0].id)); await W(400);
  eq('task form shows focus tracked + focus button', [(await p.textContent('#taskForm')).includes('Focus tracked'), await p.locator('[data-action=focusTask]').count()], [true, 1]);
  await p.click('[data-action=focusTask]'); await W(400);
  eq('Focus-on-this opens Focus page with task chosen', await p.evaluate(() => [location.hash, document.querySelector('#fcTask').value === db.tasks[0].id]), ['#focus', true]);
  // export
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-action=fcExport]')]);
  eq('CSV download', dl.suggestedFilename().endsWith('.csv'), true);
  // More tile + Bangla
  await p.goto(U + '#more'); await W(300);
  eq('More has Focus tile', await p.locator('a.tile[href="#focus"]').count(), 1);
  await p.evaluate(() => { db.settings.lang = 'bn'; setLang('bn'); }); await p.goto(U + '#focus'); await W(500);
  eq('Bangla focus page: Bangla digits in clock, heading', [/[০-৯]/.test(await p.textContent('.clock')), (await p.textContent('#main')).includes('ফোকাস')], [true, true]);
  eq('no JS errors', errors, []);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
