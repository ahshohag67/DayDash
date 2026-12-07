// DayDash Step 1: real browser (Chromium, 390x844). Needs: python3 -m http.server 8765 in the project folder.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
  const U = 'http://localhost:8765/';
  const mk = async (opts = {}) => { const ctx = await b.newContext(Object.assign({ viewport: { width: 390, height: 844 }, acceptDownloads: true }, opts)); await ctx.addInitScript(() => { new MutationObserver(() => document.querySelectorAll('details.fold').forEach(d => { if (!d.dataset.t) { d.dataset.t = 1; d.open = true; } })).observe(document, { childList: true, subtree: true }); });
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|403/.test(m.text())) p.errors.push(m.text()); }); p.on('dialog', d => d.accept()); return { ctx, p }; };
  const add = async (p, title) => { await p.click('#fab'); await p.waitForTimeout(350); await p.fill('#capTitle', title); await p.keyboard.press('Enter'); await p.waitForTimeout(450); };
  const { ctx, p } = await mk();
  await p.goto(U); await p.waitForTimeout(500);
  eq('title, header name, logo loads', [await p.title(), await p.textContent('.brand-text strong'), await p.evaluate(() => document.querySelector('.brand-mark').naturalWidth > 0)], ['DayDash', 'DayDash', true]);
  eq('empty state shown first', (await p.textContent('#main')).includes('add your first task'), true);
  await add(p, 'Pay bill'); await add(p, '<img src=x onerror=window.__x=1> Call mom');
  eq('two tasks listed; HTML in title is shown as text, not run', [await p.locator('.task-row').count(), await p.evaluate(() => window.__x === undefined)], [2, true]);
  eq('empty title is refused (nothing added)', (await p.click('#fab'), await p.waitForTimeout(350), await p.fill('#capTitle', '   '), await p.keyboard.press('Enter'), await p.waitForTimeout(300), await p.evaluate(() => db.tasks.length)), 2);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.locator('.check-btn').first().click(); await p.waitForTimeout(300);
  eq('check marks done; it moves from Inbox to "Done today"', [await p.evaluate(() => db.tasks.filter(t => t.done).length), await p.locator('.task-row.is-done').count(), await p.locator('.task-row:not(.is-done)').count()], [1, 1, 1]);
  await p.locator('.task-row:not(.is-done) [data-action=openTask]').first().click(); await p.waitForTimeout(500); await p.click('#tfDel'); await p.waitForTimeout(300);
  eq('delete → trash, undo button on toast', [await p.evaluate(() => [db.tasks.length, db.trash.length]), (await p.textContent('#toast')).includes('Undo')], [[1, 1], true]);
  await p.click('#toast button'); await p.waitForTimeout(300);
  eq('undo restores', await p.evaluate(() => [db.tasks.length, db.trash.length]), [2, 0]);
  await p.locator('.task-row:not(.is-done) [data-action=openTask]').first().click(); await p.waitForTimeout(500); await p.click('#tfDel'); await p.waitForTimeout(300);
  await p.goto(U + '#trash'); await p.waitForTimeout(300);
  eq('trash page lists it; restore works', [await p.locator('.row').count(), (await p.click('[data-action=restoreItem]'), await p.waitForTimeout(300), await p.evaluate(() => db.trash.length))], [1, 0]);
  // persistence
  await p.goto(U); await p.reload(); await p.waitForTimeout(400);
  eq('tasks survive reload', await p.evaluate(() => db.tasks.length), 2);
  // theme + language
  await p.click('#themeBtn'); await p.waitForTimeout(300); await p.click('[data-pick=night]'); await p.waitForTimeout(400);
  eq('sun/moon switches Sepia ⇄ Night and saves', await p.evaluate(() => [document.documentElement.dataset.theme, db.settings.theme]), ['night', 'night']);
  await p.goto(U + '#settings'); await p.waitForTimeout(300);
  await p.click('[data-setting=lang] button[data-value=bn]'); await p.waitForTimeout(300);
  eq('Bangla: nav + heading translated, html lang=bn', [await p.textContent('.bottom-nav a[data-nav=today] span'), await p.evaluate(() => document.documentElement.lang), (await p.textContent('h1')).includes('সেটিংস')], ['আজ', 'bn', true]);
  await p.click('[data-setting=lang] button[data-value=en]'); await p.waitForTimeout(200);
  for (const th of ['black', 'morrow-dark', 'paper', 'mist', 'morrow-light', 'sepia', 'system']) { await p.click(`[data-setting=theme] button[data-value=${th}]`); await p.waitForTimeout(80); }
  eq('all 7 themes + system selectable without error', p.errors, []);
  await p.click('[data-setting=motion] button[data-value=off]'); eq('motion off sets data-motion', await p.evaluate(() => document.documentElement.dataset.motion), 'off');
  await p.click('[data-setting=motion] button[data-value=on]');
  // backup → download
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#doBackup')]);
  const path = '/tmp/dd-backup.json'; await dl.saveAs(path); const bk = JSON.parse(fs.readFileSync(path, 'utf8'));
  eq('backup downloads: DayDash file name, 2 tasks, no pin, lastBackup noted', [/^daydash-backup-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), bk.tasks.length, bk.settings.pin, await p.evaluate(() => !!db.settings.lastBackup)], [true, 2, null, true]);
  // restore: bad files first
  const bad = async (name, content) => { fs.writeFileSync('/tmp/' + name, content); await p.setInputFiles('#restoreFile', '/tmp/' + name); await p.waitForTimeout(400); const shown = await p.locator('.sheet').count(); const same = await p.evaluate(() => db.tasks.length); await p.keyboard.press('Escape'); await p.waitForTimeout(300); return [shown, same]; };
  eq('garbage file: problem sheet, data untouched', await bad('g.json', 'not json {{'), [1, 2]);
  eq('CashDash file: refused, data untouched', await bad('c.json', JSON.stringify({ app: 'CashDash', settings: {} })), [1, 2]);
  eq('newer schema: refused, data untouched', await bad('n.json', JSON.stringify({ app: 'DayDash', schema: 9, settings: {} })), [1, 2]);
  // good restore into a fresh phone, with safety copy when data exists
  await add(p, 'Extra task');
  const dls = []; p.on('download', d => dls.push(d.suggestedFilename()));
  await p.setInputFiles('#restoreFile', path); await p.waitForTimeout(800);
  eq('restore replaces data (back to 2 tasks) and downloads a safety copy first', [await p.evaluate(() => db.tasks.length), dls.some(n => n.startsWith('daydash-before-restore'))], [2, true]);
  // PIN
  await p.goto(U + '#settings'); await p.waitForTimeout(300);
  await p.click('#pinBtn'); await p.waitForTimeout(400); await p.fill('#pinForm input', '1234'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  eq('PIN stored as sha256 hash, not plain', await p.evaluate(() => /^sha256:[0-9a-f]{64}$/.test(db.settings.pin) && !JSON.stringify(localStorage).includes('1234')), true);
  const bk2 = await p.evaluate(() => JSON.stringify(buildBackup())); eq('PIN not in backup', JSON.parse(bk2).settings.pin, null);
  await p.reload(); await p.waitForTimeout(500);
  eq('lock screen appears after reload, app hidden behind', [await p.locator('.lock').count(), (await p.locator('.lock-box h1').textContent())], [1, 'DayDash']);
  await p.fill('.pin-input', '0000'); await p.waitForTimeout(400);
  eq('wrong PIN: message, still locked', [await p.locator('.lock').count(), (await p.textContent('.lock-err')).length > 0], [1, true]);
  await p.fill('.pin-input', '1234'); await p.waitForTimeout(500);
  eq('right PIN unlocks', await p.locator('.lock').count(), 0);
  for (let i = 0; i < 5; i++) { await p.reload(); await p.waitForTimeout(350); await p.fill('.pin-input', '9999'); await p.waitForTimeout(250); }
  await p.reload(); await p.waitForTimeout(350); await p.fill('.pin-input', '1234'); await p.waitForTimeout(400);
  eq('after 5 wrong tries even the right PIN waits', [await p.locator('.lock').count(), /\d+/.test(await p.textContent('.lock-err'))], [1, true]);
  await p.evaluate(() => localStorage.removeItem('daydash_pinfail')); await p.reload(); await p.waitForTimeout(350); await p.fill('.pin-input', '1234'); await p.waitForTimeout(400);
  // reset
  await p.goto(U + '#settings'); await p.waitForTimeout(300); await p.click('#doReset'); await p.waitForTimeout(400);
  await p.click('#rsNext'); await p.waitForTimeout(200);
  eq('reset step 2: continue disabled until RESET typed', await p.locator('#rsNext2').isDisabled(), true);
  await p.fill('#rsWord', 'RESET'); await p.click('#rsNext2'); await p.waitForTimeout(200); await p.click('#rsGo'); await p.waitForTimeout(500);
  eq('reset erases tasks, keeps PIN + theme + language', await p.evaluate(() => [db.tasks.length, !!db.settings.pin, db.settings.theme, db.settings.lang]), [0, true, 'system', 'en']);
  eq('no errors so far', p.errors, []);
  // two tabs
  const p2 = await ctx.newPage(); await p2.goto(U); await p2.waitForTimeout(500);
  eq('second tab asks PIN too (PIN is set)', await p2.locator('.lock').count(), 1);
  await p2.close();
  await ctx.close();

  // damaged data
  { const { ctx, p } = await mk(); await p.addInitScript(() => { if (!localStorage.getItem('__s')) { localStorage.setItem('__s', '1'); localStorage.setItem('daydash_v1', '{broken'); } });
    await p.goto(U); await p.waitForTimeout(600);
    eq('damaged data: notice sheet shown, recovery copy saved', [await p.locator('.sheet').count(), await p.evaluate(() => Object.keys(localStorage).some(k => k.includes('_corrupt_')))], [1, true]);
    await ctx.close(); }
  // two tabs live sync
  { const { ctx, p } = await mk(); await p.goto(U); await p.waitForTimeout(400); const q = await ctx.newPage(); await q.goto(U); await q.waitForTimeout(400);
    await add(q, 'From tab two'); await p.waitForTimeout(600);
    eq('tab 1 sees the task added in tab 2 (no overwrite with old data)', await p.evaluate(() => db.tasks.map(t => t.title)), ['From tab two']);
    await ctx.close(); }
  // offline
  { const { ctx, p } = await mk(); await p.goto(U); await p.waitForTimeout(1500); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(800);
    const names = await p.evaluate(() => caches.keys()); eq('service worker cache named daydash-app-v1.2.0', names.includes('daydash-app-v1.2.0'), true);
    await add(p, 'Offline task'); await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(1200);
    eq('offline reload works and keeps data', [await p.title(), await p.evaluate(() => db.tasks.length)], ['DayDash', 1]);
    await ctx.close(); }
  // layout
  { const { ctx, p } = await mk(); await p.goto(U); await p.waitForTimeout(400);
    for (const r of ['#today', '#tasks', '#calendar', '#more', '#trash', '#settings']) { await p.goto(U + r); await p.waitForTimeout(250); }
    eq('no horizontal scroll at 390px, no errors on any page', [await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p.errors], [true, []]);
    await p.setViewportSize({ width: 320, height: 640 }); await p.goto(U + '#settings'); await p.waitForTimeout(300);
    eq('no horizontal scroll at 320px', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await p.setViewportSize({ width: 1280, height: 800 }); await p.goto(U); await p.waitForTimeout(300);
    eq('desktop width renders without error', p.errors, []);
    await ctx.close(); }
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
