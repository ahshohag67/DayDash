// Android bridge test: a fake window.DayDashAndroid records what the web app sends. Needs server on 8765.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want))); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    window.__sent = []; window.__fired = '["t|T1|0"]'; window.__calls = [];
    window.DayDashAndroid = { setReminders: j => window.__sent.push(JSON.parse(j)), takeFired: () => { const f = window.__fired; window.__fired = '[]'; return f; },
      status: () => JSON.stringify({ notif: false, exact: true }), requestPermission: () => window.__calls.push('perm'), testNotification: () => window.__calls.push('test'), openBatterySettings: () => window.__calls.push('batt') };
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(600);
  const iso = await p.evaluate(() => { const d = new Date(Date.now() + 3 * 3600e3); const pad = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; });
  await p.evaluate(iso => { const tk = createTask({ title: 'Call bank', remind: [{ at: iso, fired: false }] }); window.__tid = tk.id; }, iso).catch(e => console.log('create', e.message));
  await p.waitForTimeout(900);
  const last = await p.evaluate(() => window.__sent[window.__sent.length - 1]);
  eq('app sends reminder list after a change', last && last.items.some(i => i.title === 'Call bank' && i.k.startsWith('t|')), true);
  eq('reminder time is in the future (ms)', last.items.find(i => i.title === 'Call bank').at > Date.now(), true);
  eq('language sent', last.lang, 'en');
  // phone already showed reminder -> absorbed, marked fired, not sent again
  await p.evaluate(() => { const tk = db.tasks[0]; window.__fired = JSON.stringify(['t|' + tk.id + '|0']); absorbNativeFired(); });
  eq('absorbed reminder marked fired', await p.evaluate(() => db.tasks[0].remind[0].fired), true);
  await p.waitForTimeout(700);
  eq('fired reminder not scheduled again', await p.evaluate(() => window.__sent[window.__sent.length - 1].items.some(i => i.title === 'Call bank')), false);
  eq('bell has an entry', await p.evaluate(() => JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]').length >= 1), true);
  // event reminder
  await p.evaluate(() => { const d = addDays(todayIso(), 1); createEvent({ title: 'Dentist', date: d, allDay: false, start: '10:00', end: '11:00', remind: [30] }); });
  await p.waitForTimeout(700);
  eq('event reminder scheduled 30 min before', await p.evaluate(() => { const i = window.__sent[window.__sent.length - 1].items.find(x => x.title === 'Dentist'); return i && i.k.startsWith('e|') && new Date(i.at).getHours() === 9 && new Date(i.at).getMinutes() === 30; }), true);
  // settings block
  await p.goto('http://localhost:8765/#settings'); await p.waitForTimeout(500);
  eq('Settings shows phone-notification block', (await p.textContent('#main')).includes('Phone notifications'), true);
  await p.click('[data-action=nativePerm]'); await p.click('[data-action=nativeTest]'); await p.click('[data-action=nativeBattery]');
  eq('buttons reach the bridge', await p.evaluate(() => window.__calls), ['perm', 'test', 'batt']);
  eq('no JS errors', errs, []);
  // normal browser: no block, no crash
  const p2 = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
  await p2.goto('http://localhost:8765/#settings'); await p2.waitForTimeout(500);
  eq('plain browser: no phone block, no errors', [(await p2.textContent('#main')).includes('Phone notifications'), e2], [false, []]);
  console.log(`${pass} passed, ${fail} failed`); await b.close();
})();
