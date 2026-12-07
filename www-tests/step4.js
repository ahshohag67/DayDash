// DayDash Step 4: habits logic (Node). "Today" is fixed to Sunday 2026-12-06; week starts Saturday.
const { fresh } = require('./harness');
let pass = 0, fail = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
const B = () => { const b = fresh(); b.run(`db = loadDb(); todayIso = () => '2026-12-06';`); return b; };

// create / edit / validation
{ const b = B();
  eq('empty name refused', b.run(`createHabit({name:'   '})`), null);
  const h = b.run(`createHabit({name:'Read <b>10</b> pages', start:'2026-12-01'})`);
  eq('defaults: daily, id prefix h, start kept', [h.type, h.id[0], h.start, h.name], ['daily', 'h', '2026-12-01', 'Read <b>10</b> pages']);
  eq('bad type/count/days/colour/time repaired', b.run(`(() => { const x = createHabit({name:'X', type:'zzz', count:99, days:[9,'a'], color:'red', remind:'25:99', goal:-4}); return [x.type, x.count, x.days, PALETTE.includes(x.color), x.remind, x.goal]; })()`), ['daily', 3, [], true, null, null]);
  eq('"days" with no weekday falls back to daily', b.run(`createHabit({name:'Y', type:'days', days:[]}).type`), 'daily');
  eq('edit name to empty refused', b.run(`editHabit('${h.id}', {name:' '})`), null);
  eq('edit works', b.run(`editHabit('${h.id}', {goal:30}).goal`), 30);
}
// day marks
{ const b = B(); const h = b.run(`createHabit({name:'Walk', start:'2026-11-20'})`);
  eq('future date refused', b.run(`setHabitDay('${h.id}', '2026-12-07', 'done')`), false);
  b.run(`setHabitDay('${h.id}', '2026-12-05', 'done')`); b.run(`setHabitDay('${h.id}', '2026-12-05', 'done')`);
  eq('one mark per day (no doubles)', b.run(`db.habitLogs.length`), 1);
  eq('cycle: done → skip → empty', b.run(`[cycleHabitDay('${h.id}','2026-12-04'), logOf('${h.id}','2026-12-04').status, cycleHabitDay('${h.id}','2026-12-04'), logOf('${h.id}','2026-12-04').status, cycleHabitDay('${h.id}','2026-12-04'), logOf('${h.id}','2026-12-04')]`), [true, 'done', true, 'skip', true, null]);
  eq('toggleHabitDone twice = back to nothing', b.run(`(toggleHabitDone('${h.id}'), toggleHabitDone('${h.id}'), logOf('${h.id}','2026-12-06'))`), null);
}
// daily streak rules
{ const b = B(); const h = b.run(`createHabit({name:'Daily', start:'2026-12-01'})`);
  for (const d of ['01', '02', '03', '04', '05']) b.run(`setHabitDay('${h.id}','2026-12-${d}','done')`);
  eq('5 done, today still open: streak 5 (today does not break it)', b.run(`habitStreaks(habitById('${h.id}'))`), { current: 5, best: 5 });
  b.run(`setHabitDay('${h.id}','2026-12-06','done')`);
  eq('today done: 6', b.run(`habitStreaks(habitById('${h.id}')).current`), 6);
  const g = b.run(`createHabit({name:'Gap', start:'2026-12-01'})`);
  for (const d of ['01', '02', '04', '05']) b.run(`setHabitDay('${g.id}','2026-12-${d}','done')`);
  eq('missed 12-03: current 2, best 2', b.run(`habitStreaks(habitById('${g.id}'))`), { current: 2, best: 2 });
  b.run(`setHabitDay('${g.id}','2026-12-03','skip')`);
  eq('skip keeps the run alive, does not count: 4', b.run(`habitStreaks(habitById('${g.id}')).current`), 4);
  const p = b.run(`createHabit({name:'Pause', start:'2026-12-01', pausedFrom:'2026-12-03', pausedUntil:'2026-12-04'})`);
  for (const d of ['01', '02', '05']) b.run(`setHabitDay('${p.id}','2026-12-${d}','done')`);
  eq('paused days do not break the streak', b.run(`habitStreaks(habitById('${p.id}')).current`), 3);
  eq('paused → status paused, and not listed today when pause covers today', b.run(`[habitDayStatus(habitById('${p.id}'),'2026-12-03'), (editHabit('${p.id}',{pausedFrom:'2026-12-05',pausedUntil:'2026-12-09'}), habitsToday().some(x => x.h.id === '${p.id}'))]`), ['paused', false]);
  eq('pausedUntil without pausedFrom is dropped', b.run(`createHabit({name:'Q', pausedUntil:'2026-12-20'}).pausedUntil`), null);
}
// chosen weekdays
{ const b = B(); const h = b.run(`createHabit({name:'Gym', type:'days', days:[1,3], start:'2026-11-30'})`);  // Mon, Wed
  eq('due only on Mon/Wed', b.run(`['2026-11-30','2026-12-01','2026-12-02','2026-12-03'].map(d => isDueDay(habitById('${h.id}'), d))`), [true, false, true, false]);
  b.run(`setHabitDay('${h.id}','2026-11-30','done'); setHabitDay('${h.id}','2026-12-02','done')`);   // Mon done, Wed 12-02 done
  eq('streak counts due days only: Mon, Wed(12-02)... 12-02 is Wednesday', b.run(`habitStreaks(habitById('${h.id}')).current`), 2);
  eq('Sunday today: not due, not shown', b.run(`habitsToday().length`), 0);
  eq('off day status', b.run(`habitDayStatus(habitById('${h.id}'),'2026-12-01')`), 'off');
}
// weekly / monthly (flexible)
{ const b = B(); const h = b.run(`createHabit({name:'Run', type:'weekly', count:3, start:'2026-11-01'})`);
  for (const d of ['2026-11-30', '2026-12-01', '2026-12-02']) b.run(`setHabitDay('${h.id}','${d}','done')`);   // week Sat 11-28..Fri 12-04
  eq('week of 11-28 has 3 → streak 1; current week (12-05..) has 0 and is ongoing', b.run(`habitStreaks(habitById('${h.id}'))`), { current: 1, best: 1 });
  eq('shown today with progress 0/3', b.run(`habitsToday()[0].progress`), { n: 0, g: 3 });
  for (const d of ['2026-12-05', '2026-12-06']) b.run(`setHabitDay('${h.id}','${d}','done')`);
  eq('2 this week; still shown', b.run(`habitsToday()[0].progress.n`), 2);
  const m = b.run(`createHabit({name:'Call mum', type:'monthly', count:2, start:'2026-10-01'})`);
  for (const d of ['2026-10-05', '2026-10-20', '2026-11-03']) b.run(`setHabitDay('${m.id}','${d}','done')`);
  eq('monthly: Oct met (2), Nov missed (1 of 2), Dec ongoing → current 0, best 1', b.run(`habitStreaks(habitById('${m.id}'))`), { current: 0, best: 1 });
  eq('period count', b.run(`periodCount(habitById('${m.id}'), '2026-10-31')`), 2);
}
// stats
{ const b = B(); const h = b.run(`createHabit({name:'S', start:'2026-11-27'})`);   // 10 days up to today (11-27..12-06)
  for (const d of ['11-27', '11-28', '11-29', '12-01', '12-02', '12-03']) b.run(`setHabitDay('${h.id}','2026-${d}','done')`);
  b.run(`setHabitDay('${h.id}','2026-11-30','skip')`);
  // due & not skipped: 11-27..12-05 minus skip = 8 days (today open, not counted). done 6, missed 12-04 and 12-05
  eq('stats 30d: done 6, due 8, missed 2, rate 75', b.run(`(() => { const s = habitStats(habitById('${h.id}'), 30); return [s.done, s.due, s.missed, s.rate, s.total]; })()`), [6, 8, 2, 75, 6]);
  const n = b.run(`createHabit({name:'New', start:'2026-12-06'})`);
  eq('brand-new habit: rate null (nothing to measure), not 0%', b.run(`habitStats(habitById('${n.id}'), 30).rate`), null);
  eq('trend has 8 bars, last bar = this week', b.run(`(() => { const t = habitTrend(habitById('${h.id}')); return [t.length, t[7].from]; })()`), [8, '2026-12-05']);
  eq('monthly trend has 6 bars', b.run(`habitTrend(createHabit({name:'M', type:'monthly', count:1})).length`), 6);
}
// reminders
{ const b = B(); const h = b.run(`createHabit({name:'Water', start:'2026-12-01', remind:'08:00'})`);
  const at = (hh, mm) => b.run(`new Date(2026, 11, 6, ${hh}, ${mm}).getTime()`);
  eq('before time: nothing', b.run(`dueHabitReminders(${at(7, 59)})`), []);
  eq('after time: fires', b.run(`dueHabitReminders(${at(8, 1)}).map(x => x.title)`), ['Water']);
  b.run(`markHabitReminderFired('${h.id}')`);
  eq('once per day', b.run(`dueHabitReminders(${at(9, 0)})`), []);
  const h2 = b.run(`createHabit({name:'Done already', start:'2026-12-01', remind:'08:00'})`); b.run(`setHabitDay('${h2.id}','2026-12-06','done')`);
  eq('already done: no reminder', b.run(`dueHabitReminders(${at(9, 0)}).length`), 0);
  const h3 = b.run(`createHabit({name:'Late', start:'2026-12-01', remind:'01:00'})`);
  eq('more than 12 h late: dropped', b.run(`dueHabitReminders(${at(14, 0)}).length`), 0);
}
// trash / restore / templates / grouping
{ const b = B(); const h = b.run(`createHabit({name:'Bin', start:'2026-12-01'})`);
  b.run(`setHabitDay('${h.id}','2026-12-04','done'); setHabitDay('${h.id}','2026-12-05','done')`);
  eq('trash takes marks along', b.run(`[trashHabit('${h.id}'), db.habits.length, db.habitLogs.length, db.trash[0].logs.length]`), [true, 0, 0, 2]);
  eq('restore brings habit and marks back, streak intact', b.run(`[restoreFromTrash('${h.id}'), db.habits.length, db.habitLogs.length, habitStreaks(habitById('${h.id}')).current]`), [true, 1, 2, 2]);
  const bb = B();
  eq('morning template adds 3, again adds 0 (no doubles)', [bb.run(`addHabitTemplate('morning')`), bb.run(`addHabitTemplate('morning')`), bb.run(`db.habits.every(h => h.routine === 'morning')`)], [3, 0, true]);
  bb.run(`addHabitTemplate('evening'); createHabit({name:'Anytime one'})`);
  eq('today grouped morning → anytime → evening', bb.run(`habitsToday().map(x => x.h.routine)`), ['morning', 'morning', 'morning', '', 'evening', 'evening', 'evening']);
  eq('unknown template → 0', bb.run(`addHabitTemplate('night')`), 0);
  eq('duplicate habit has no marks, new id', b.run(`(() => { const d = duplicateHabit('${h.id}'); return [d.id !== '${h.id}', db.habitLogs.filter(l => l.habitId === d.id).length]; })()`), [true, 0]);
}
// data safety: backup / reload / damaged data
{ const b = B(); const h = b.run(`createHabit({name:'Keep', start:'2026-12-01'})`); b.run(`setHabitDay('${h.id}','2026-12-05','done')`);
  eq('survives reload', b.run(`(() => { db = loadDb(); return [db.habits.length, db.habitLogs.length]; })()`), [1, 1]);
  eq('backup validates and counts habits', b.run(`(() => { const v = validateBackup(JSON.parse(JSON.stringify(buildBackup()))); return [v.ok, v.counts.habits]; })()`), [true, 1]);
  eq('orphan + duplicate + bad-date logs are dropped on load', b.run(`(() => { const raw = JSON.parse(localStorage.getItem(STORAGE_KEY)); const hid = raw.habits[0].id;
    raw.habitLogs.push({id:'l1',habitId:'nope',date:'2026-12-01',status:'done'},{id:'l2',habitId:hid,date:'2026-12-05',status:'skip'},{id:'l3',habitId:hid,date:'bad',status:'done'},{id:'l4',habitId:hid,date:'2026-12-02',status:'weird'});
    const d = normalizeDb(raw); return [d.habitLogs.length, d.habitLogs.map(l => l.status).sort()]; })()`), [2, ['done', 'done']]);
  eq('bad habit data repaired, nameless dropped', b.run(`(() => { const d = normalizeDb({habits:[{name:'', type:'daily'},{name:'ok', type:'??', start:'xx', count:'7', days:'no'}]}); return [d.habits.length, d.habits[0].type, d.habits[0].days, /^\\d{4}-\\d\\d-\\d\\d$/.test(d.habits[0].start)]; })()`), [1, 'daily', [], true]);
  eq('trash entry keeps only valid logs', b.run(`(() => { const d = normalizeDb({trash:[{coll:'habits', rec:{id:'h9',name:'T'}, logs:[{date:'2026-12-01'},{date:'bad'},5]}]}); return d.trash[0].logs.length; })()`), 1);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
