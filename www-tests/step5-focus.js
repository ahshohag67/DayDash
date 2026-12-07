// DayDash Step 5b: focus timer, sessions, statistics (Node). "Today" fixed to Sunday 2026-12-06.
const { fresh } = require('./harness');
let pass = 0, fail = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
const B = () => { const b = fresh(); b.run(`db = loadDb(); todayIso = () => '2026-12-06';`); return b; };
const at = (h, m, s) => new Date(2026, 11, 6, h, m, s || 0).getTime();

// pomodoro: 25 work, 5 break, long break (15) after 4
{ const b = B();
  eq('start pomodoro', b.run(`startFocus({mode:'pomodoro'}, ${at(9, 0)})`), true);
  eq('cannot start a second timer', b.run(`startFocus({mode:'stopwatch'}, ${at(9, 1)})`), false);
  eq('remaining mid-way = 15 min', b.run(`timerRemainingMs(${at(9, 10)})`), 15 * 60000);
  eq('before the end: no events, no session', b.run(`[tickTimer(${at(9, 24, 59)}), db.sessions.length]`), [[], 0]);
  eq('at 25:00 → work_done, one session of 1500 s, break started', b.run(`[tickTimer(${at(9, 25)}), db.sessions.length, db.sessions[0].seconds, db.sessions[0].completed, db.sessions[0].start, timer.phase, timer.planned]`), [['work_done'], 1, 1500, true, '2026-12-06T09:00', 'break', 300]);
  eq('break ends → break_done, timer cleared', b.run(`[tickTimer(${at(9, 30)}), timer]`), [['break_done'], null]);
  eq('state is saved', b.run(`localStorage.getItem(TIMER_KEY)`), null);
}
// long break after the 4th work block
{ const b = B(); b.run(`startFocus({mode:'pomodoro'}, ${at(8, 0)})`);
  let t = 8 * 60;                                              // minutes after midnight
  const kinds = [];
  for (let i = 0; i < 4; i++) { t += 25; b.run(`tickTimer(${at(Math.floor(t / 60), t % 60)})`); kinds.push(b.run(`timer.phase`)); const brk = kinds[i] === 'long' ? 15 : 5; t += brk; b.run(`tickTimer(${at(Math.floor(t / 60), t % 60)})`); if (i < 3) b.run(`startFocus({mode:'pomodoro'}, ${at(Math.floor(t / 60), t % 60)})`); }
  eq('breaks: short, short, short, long', kinds, ['break', 'break', 'break', 'long']);
  eq('4 sessions logged', b.run(`db.sessions.length`), 4);
}
// pause / resume
{ const b = B(); b.run(`startFocus({mode:'countdown', minutes:10}, ${at(10, 0)})`);
  b.run(`pauseTimer(${at(10, 4)})`);
  eq('paused clock does not run', b.run(`timerRemainingMs(${at(11, 0)})`), 6 * 60000);
  eq('paused timer never finishes', b.run(`tickTimer(${at(12, 0)})`), []);
  b.run(`resumeTimer(${at(12, 0)})`);
  eq('after resume 6 min are left', b.run(`timerRemainingMs(${at(12, 0)})`), 6 * 60000);
  eq('finishes 6 min later; session is 10 min, no break after countdown', b.run(`[tickTimer(${at(12, 6)}), db.sessions[0].seconds, db.sessions[0].mode, timer]`), [['work_done'], 600, 'countdown', null]);
}
// stopwatch + stop
{ const b = B(); b.run(`startFocus({mode:'stopwatch'}, ${at(14, 0)})`);
  eq('stopwatch has no remaining', b.run(`timerRemainingMs(${at(14, 5)})`), null);
  eq('tick never ends a stopwatch', b.run(`tickTimer(${at(20, 0)})`), []);
  eq('stop after 42 min logs 2520 s', b.run(`[stopTimer(${at(14, 42)}), db.sessions[0].seconds, db.sessions[0].completed, timer]`), [{ logged: true, seconds: 2520 }, 2520, true, null]);
  b.run(`startFocus({mode:'stopwatch'}, ${at(15, 0)})`);
  eq('under one minute is not saved', b.run(`[stopTimer(${at(15, 0, 40)}), db.sessions.length]`), [{ logged: false }, 1]);
  b.run(`startFocus({mode:'pomodoro', taskId:'x'}, ${at(16, 0)})`);
  eq('stopping early keeps the time, marked not completed; unknown task ignored', b.run(`[stopTimer(${at(16, 10)}).seconds, db.sessions[1].completed, db.sessions[1].taskId]`), [600, false, null]);
}
// break handling
{ const b = B(); b.run(`startFocus({mode:'custom', minutes:30, breakMinutes:10}, ${at(9, 0)})`); b.run(`tickTimer(${at(9, 30)})`);
  eq('custom mode has its own break length', b.run(`[timer.phase, timer.planned]`), ['break', 600]);
  eq('skip break', b.run(`[skipBreak(), timer]`), [true, null]);
  eq('stop during a break logs nothing', b.run(`(startFocus({mode:'pomodoro'}, ${at(10, 0)}), tickTimer(${at(10, 25)}), [stopTimer(${at(10, 27)}), db.sessions.length])`), [{ logged: false }, 2]);
  eq('bad custom minutes refused', b.run(`[startFocus({mode:'custom', minutes:0}), startFocus({mode:'custom', minutes:9999}), startFocus({mode:'countdown'})]`), [false, false, false]);
}
// app was closed for a long time → catches up, logs once, never invents extra focus
{ const b = B(); b.run(`startFocus({mode:'pomodoro'}, ${at(8, 0)})`);
  eq('closed for 3 hours: one 25-min session, break over, timer gone', b.run(`[tickTimer(${at(11, 0)}), db.sessions.length, db.sessions[0].seconds, timer]`), [['work_done', 'break_done'], 1, 1500, null]);
  eq('timer survives reload', b.run(`(startFocus({mode:'stopwatch'}, ${at(12, 0)}), timer = loadTimer(), timer.mode)`), 'stopwatch');
  eq('damaged timer data is ignored', b.run(`(localStorage.setItem(TIMER_KEY, '{"mode":"x"}'), loadTimer())`), null);
  eq('garbage timer data is ignored', b.run(`(localStorage.setItem(TIMER_KEY, 'nope'), loadTimer())`), null);
}
// manual entries, edit, delete
{ const b = B(); const tk = b.run(`createTask({title:'Write', estimate:60})`);
  eq('manual time', b.run(`(() => { const s = addManualTime({date:'2026-12-05', minutes:45, taskId:'${tk.id}', note:'draft', tags:['#Deep']}); return [s.seconds, s.mode, s.start, s.tags]; })()`), [2700, 'manual', '2026-12-05T09:00', ['deep']]);
  eq('future date / zero / huge refused', b.run(`[addManualTime({date:'2026-12-07', minutes:5}), addManualTime({date:'2026-12-05', minutes:0}), addManualTime({date:'2026-12-05', minutes:5000})]`), [null, null, null]);
  const id = b.run(`db.sessions[0].id`);
  eq('edit minutes/date/note', b.run(`(() => { const s = editSession('${id}', {minutes:30, date:'2026-12-04', note:'x'}); return [s.seconds, s.date, s.start, s.note]; })()`), [1800, '2026-12-04', '2026-12-04T09:00', 'x']);
  eq('bad edit refused, record unchanged', b.run(`[editSession('${id}', {minutes:-3}), editSession('${id}', {date:'2027-01-01'}), db.sessions[0].seconds]`), [null, null, 1800]);
  eq('delete and undo', b.run(`(() => { const r = deleteSession('${id}'); const n = db.sessions.length; undeleteSession(r); return [n, db.sessions.length]; })()`), [0, 1]);
}
// statistics
{ const b = B(); const w = b.run(`createTask({title:'Write', estimate:60})`), o = b.run(`createTask({title:'Other'})`);
  const pr = b.run(`createProject({name:'Book'})`); b.run(`editTask('${w.id}', {projectId:'${pr.id}'})`);
  const add = (d, m, tid) => b.run(`addManualTime({date:'${d}', minutes:${m}, taskId:${tid ? `'${tid}'` : 'null'}})`);
  add('2026-12-06', 30, w.id); add('2026-12-06', 20); add('2026-12-05', 60, w.id); add('2026-12-04', 15, o.id); add('2026-12-02', 40, w.id);
  eq('today / week totals (week starts Sat 12-05)', b.run(`[focusToday() / 60, focusThisWeek() / 60]`), [50, 110]);
  eq('last 3 days', b.run(`focusLastDays(3).map(x => x.seconds / 60)`), [15, 60, 50]);
  eq('streak: 6,5,4 in a row; 3 missing; best 3', b.run(`focusStreak()`), { current: 3, best: 3 });
  eq('today without a session does not break streak', b.run(`(deleteSession(db.sessions.filter(s => s.date === '2026-12-06')[0].id), deleteSession(db.sessions.filter(s => s.date === '2026-12-06')[0].id), focusStreak().current)`), 2);
  eq('by task', b.run(`focusByTask('2026-12-01', '2026-12-06').map(x => [x.label, x.seconds / 60])`), [['Write', 100], ['Other', 15]]);
  eq('by project (no project last)', b.run(`focusByProject('2026-12-01', '2026-12-06').map(x => [x.label, x.seconds / 60])`), [['Book', 100], ['', 15]]);
  eq('estimate vs tracked', b.run(`estimateVsActual()`), [{ id: w.id, title: 'Write', estimate: 60, tracked: 100 }]);
  eq('task total', b.run(`taskFocusSeconds('${w.id}') / 60`), 100);
  eq('csv has header, quotes escaped', b.run(`(() => { editSession(db.sessions[0].id, {note:'say "hi", ok'}); const c = exportSessionsCsv().split('\\n'); return [c[0], c.length, c.some(l => l.includes('"say ""hi"", ok"'))]; })()`), ['date,start,minutes,mode,completed,task,project,note,tags', 5, true]);
  eq('duration text', b.run(`[fmtDuration(90 * 60), fmtDuration(25 * 60), fmtDuration(0)]`), ['1h 30m', '25m', '0m']);
}
// productivity score: only what can be measured
{ const b = B();
  eq('nothing measured → null (never a fake 0)', b.run(`(db.settings.weeklyGoal = 0, productivityScore())`), { score: null, parts: {} });
  b.run(`db.settings.weeklyGoal = 600; addManualTime({date:'2026-12-05', minutes:300})`);
  eq('focus part only: 300 of 600 min = 50', b.run(`productivityScore()`), { score: 50, parts: { focus: 50 } });
  b.run(`createTask({title:'A', due:'2026-12-04'}); const x = createTask({title:'B', due:'2026-12-05'}); completeTask(x.id, true)`);
  eq('task part: 1 of 2 due tasks done = 50; average stays 50', b.run(`productivityScore()`), { score: 50, parts: { focus: 50, tasks: 50 } });
  eq('goals can be capped at 100', b.run(`(addManualTime({date:'2026-12-04', minutes:900}), productivityScore().parts.focus)`), 100);
}
// settings + data safety
{ const b = B();
  eq('default focus settings', b.run(`[db.settings.focusMin, db.settings.breakMin, db.settings.longBreakMin, db.settings.longEvery, db.settings.dailyGoal, db.settings.weeklyGoal]`), [25, 5, 15, 4, 120, 600]);
  eq('bad settings repaired', b.run(`(() => { const s = normalizeSettings({focusMin:0, breakMin:-1, longEvery:1, dailyGoal:'x', weeklyGoal:99999999}); return [s.focusMin, s.breakMin, s.longEvery, s.dailyGoal, s.weeklyGoal]; })()`), [25, 5, 4, 120, 600]);
  eq('custom pomodoro length is used', b.run(`(db.settings.focusMin = 50, startFocus({mode:'pomodoro'}, ${at(9, 0)}), timer.planned)`), 3000);
  b.run(`addManualTime({date:'2026-12-05', minutes:10, note:'keep'})`);
  eq('sessions survive reload and backup', b.run(`(() => { db = loadDb(); const v = validateBackup(JSON.parse(JSON.stringify(buildBackup()))); return [db.sessions.length, v.ok, v.counts.sessions]; })()`), [1, true, 1]);
  eq('damaged sessions repaired / dropped', b.run(`(() => { const d = normalizeDb({sessions:[{start:'2026-12-05T25:00', seconds:60},{start:'2026-12-05T10:00', seconds:'x'},{start:'2026-12-05T10:00', seconds:90, mode:'zz', completed:false, tags:'no'},{date:'2026-12-03', seconds:99999999}]}); return d.sessions.map(s => [s.date, s.seconds, s.mode, s.completed]); })()`), [['2026-12-05', 90, 'manual', false], ['2026-12-03', 86400, 'manual', true]]);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
