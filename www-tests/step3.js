// DayDash Step 3: calendar, events, projects, goals (Node)
const { fresh } = require('./harness');
let pass = 0, fail = 0;
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
const B = () => { const b = fresh(); b.run(`db = loadDb(); todayIso = () => '2026-12-06';`); return b; };

// calendars
{ const b = B();
  eq('fresh db has the main calendar; name shown in the language', b.run(`[db.calendars.length, db.calendars[0].id, calendarName(db.calendars[0])]`), [1, 'k_main', 'Personal']);
  const w = b.run(`createCalendar('Work', '#4f6fa0')`); eq('create calendar', [w.name, w.color], ['Work', '#4f6fa0']);
  eq('bad color falls back; empty name refused', [b.run(`PALETTE.includes(createCalendar('X','red').color)`), b.run(`createCalendar('  ')`)], [true, null]);
  const e = b.run(`createEvent({title:'Standup', date:'2026-12-07', calendarId:'${w.id}'})`);
  eq('deleting a calendar moves its events to the main one; main cannot be deleted', [b.run(`deleteCalendar('${w.id}')`), b.run(`getRecord('events','${e.id}').calendarId`), b.run(`deleteCalendar('k_main')`)], [true, 'k_main', false]);
  b.store.daydash_v1 = JSON.stringify({ calendars: [], events: [{ id: 'e1', title: 'x', date: '2026-12-01', calendarId: 'ghost' }] }); b.run('db = loadDb()');
  eq('missing main calendar is recreated; event with unknown calendar goes to main', b.run(`[db.calendars[0].id, db.events[0].calendarId]`), ['k_main', 'k_main']); }

// event validation
{ const b = B();
  eq('event needs title and a valid date', b.run(`[createEvent({title:'', date:'2026-12-01'}), createEvent({title:'a', date:'2026-02-30'})]`), [null, null]);
  eq('no start time → all-day', b.run(`createEvent({title:'a', date:'2026-12-01', allDay:false}).allDay`), true);
  eq('timed event: end must be after start', b.run(`(()=>{const x=createEvent({title:'t', date:'2026-12-01', allDay:false, start:'10:00', end:'09:00'}); return [x.start,x.end,x.allDay]})()`), ['10:00', null, false]);
  eq('all-day event drops times; endDate must be after date', b.run(`(()=>{const x=createEvent({title:'t', date:'2026-12-01', allDay:true, start:'10:00', endDate:'2026-11-01'}); return [x.start,x.endDate]})()`), [null, null]);
  eq('multi-day event cannot also repeat', b.run(`createEvent({title:'t', date:'2026-12-01', endDate:'2026-12-03', repeat:{every:'day',interval:1}}).repeat`), null);
  eq('reminders limited to allowed minutes, sorted, unique', b.run(`createEvent({title:'r', date:'2026-12-01', remind:[60,7,10,10,0]}).remind`), [0, 10, 60]);
  eq('HTML-ish title kept as text; control chars removed', b.run(`createEvent({title:'<b>x</b>\\u0001', date:'2026-12-01'}).title`), '<b>x</b>'); }

// occurrences
{ const b = B(); const D = (id, f, t) => b.run(`eventDays(getRecord('events','${id}'), '${f}', '${t}')`);
  const one = b.run(`createEvent({title:'one', date:'2026-12-10'})`).id;
  eq('single event: only inside range', [D(one, '2026-12-01', '2026-12-31'), D(one, '2026-12-11', '2026-12-31')], [['2026-12-10'], []]);
  const multi = b.run(`createEvent({title:'trip', date:'2026-12-10', endDate:'2026-12-13'})`).id;
  eq('multi-day event covers each day, also when the range starts in the middle', [D(multi, '2026-12-01', '2026-12-31').length, D(multi, '2026-12-12', '2026-12-31')], [4, ['2026-12-12', '2026-12-13']]);
  const daily = b.run(`createEvent({title:'d', date:'2026-12-01', repeat:{every:'day',interval:2}, until:'2026-12-09'})`).id;
  eq('every 2 days until a date', D(daily, '2026-12-01', '2026-12-31'), ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07', '2026-12-09']);
  const wk = b.run(`createEvent({title:'w', date:'2026-12-07', repeat:{every:'week',interval:1,days:[1,3]}})`).id;
  eq('weekly Mon+Wed', D(wk, '2026-12-07', '2026-12-16'), ['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16']);
  const mo = b.run(`createEvent({title:'m', date:'2027-01-31', repeat:{every:'month',interval:1}})`).id;
  eq('monthly from 31st: 31 Jan, 28 Feb, 31 Mar (no drift)', D(mo, '2027-01-01', '2027-03-31'), ['2027-01-31', '2027-02-28', '2027-03-31']);
  const yr = b.run(`createEvent({title:'y', date:'2028-02-29', repeat:{every:'year',interval:1}})`).id;
  eq('yearly on 29 Feb: 2029 → 28 Feb, 2032 → 29 Feb', [D(yr, '2029-01-01', '2029-12-31'), D(yr, '2032-01-01', '2032-12-31')], [['2029-02-28'], ['2032-02-29']]);
  eq('skip one occurrence', (b.run(`skipOccurrence('${daily}', '2026-12-03')`), D(daily, '2026-12-01', '2026-12-09')), ['2026-12-01', '2026-12-05', '2026-12-07', '2026-12-09']);
  eq('skipOccurrence on a non-repeating event is refused', b.run(`skipOccurrence('${one}', '2026-12-10')`), false);
  eq('a very long range is capped (no hang)', b.run(`eventDays(getRecord('events','${daily}'), '2026-12-01', '2999-01-01').length <= 5000`), true); }

// day lists, marks, tasks
{ const b = B(); b.run(`createEvent({title:'late', date:'2026-12-08', allDay:false, start:'15:00', end:'16:00'}); createEvent({title:'early', date:'2026-12-08', allDay:false, start:'08:00'}); createEvent({title:'all', date:'2026-12-08'}); createTask({title:'T', due:'2026-12-08'}); createTask({title:'done', due:'2026-12-09', done:true});`);
  eq('eventsOn: all-day first, then by time', b.run(`eventsOn('2026-12-08').map(x=>x.ev.title)`), ['all', 'early', 'late']);
  eq('dayMarks counts events and open tasks; honours the setting', [b.run(`dayMarks('2026-12-01','2026-12-31')['2026-12-08']`), b.run(`dayMarks('2026-12-01','2026-12-31')['2026-12-09']`)], [{ colors: ['#9a5a2c'], events: 3, tasks: 1 }, undefined]);
  eq('hidden calendar hides its events from lists and marks', (b.run(`db.calendars[0].hidden = true`), [b.run(`eventsOn('2026-12-08').length`), b.run(`eventsOn('2026-12-08', true).length`), b.run(`Object.keys(dayMarks('2026-12-01','2026-12-31')).length`)]), [0, 3, 1]);
  b.run(`db.calendars[0].hidden = false; db.settings.showTasksInCalendar = false`); eq('tasks off → no task marks', b.run(`dayMarks('2026-12-01','2026-12-31')['2026-12-08'].tasks`), 0);
  eq('tasksOn lists open and done tasks of that day', b.run(`tasksOn('2026-12-09').map(x=>x.title)`), ['done']);
  eq('search events', [b.run(`searchEvents('EAR').length`), b.run(`searchEvents('').length`), b.run(`searchEvents('zzz').length`)], [1, 0, 0]);
  eq('agenda: in order, from today for N days', b.run(`agenda('2026-12-06', 5).map(x=>x.ev.title)`), ['all', 'early', 'late']); }

// conflicts, working hours, free slots
{ const b = B(); b.run(`createEvent({title:'A', date:'2026-12-07', allDay:false, start:'10:00', end:'11:00'}); createEvent({title:'B', date:'2026-12-07', allDay:false, start:'13:00'});`);
  const c = (s, e, x) => b.run(`conflictsFor('2026-12-07','${s}',${e ? `'${e}'` : 'null'},${x ? `'${x}'` : 'undefined'}).map(x=>x.title)`);
  eq('overlap detected', c('10:30', '11:30'), ['A']);
  eq('touching ends are not a conflict (11:00 start after 10-11)', c('11:00', '12:00'), []);
  eq('no end → 60 minutes assumed', [c('13:30', null), c('14:00', null)], [['B'], []]);
  eq('editing an event does not conflict with itself', c('10:00', '11:00', b.run(`db.events[0].id`)), []);
  eq('all-day / no start → no conflicts', b.run(`conflictsFor('2026-12-07', null, null)`), []);
  eq('outside working hours (09:00–17:00)', [b.run(`outsideWorkingHours('08:30','09:30')`), b.run(`outsideWorkingHours('10:00','11:00')`), b.run(`outsideWorkingHours('16:30','17:30')`), b.run(`outsideWorkingHours(null,null)`)], [true, false, true, false]);
  eq('free slots between events inside working hours', b.run(`freeSlots('2026-12-07', 30).map(([a,z])=>minToHm(a)+'-'+minToHm(z))`), ['09:00-10:00', '11:00-13:00', '14:00-17:00']);
  eq('bad work hours in settings fall back', (b.store.daydash_v1 = JSON.stringify({ settings: { workStart: '18:00', workEnd: '09:00' } }), b.run('db = loadDb(); [db.settings.workStart, db.settings.workEnd]')), ['18:00', '23:59']); }

// event reminders
{ const b = B(); const e = b.run(`createEvent({title:'Meet', date:'2026-12-06', allDay:false, start:'15:00', remind:[10, 60]})`);
  const at = (h, m) => new Date(2026, 11, 6, h, m).getTime();
  eq('reminders at 60 and 10 min before', [b.run(`dueEventReminders(${at(13, 59)}).length`), b.run(`dueEventReminders(${at(14, 0)}).length`), b.run(`dueEventReminders(${at(14, 50)}).length`)], [0, 1, 2]);
  b.run(`markEventReminderFired('${e.id}', '2026-12-06|60')`); eq('fired ones do not repeat', b.run(`dueEventReminders(${at(14, 55)}).map(x=>x.key)`), ['2026-12-06|10']);
  eq('very old (over 36 h) reminders are dropped, not shown late', b.run(`dueEventReminders(${new Date(2026, 11, 8, 12, 0).getTime()}).length`), 0);
  b.run(`editEvent('${e.id}', {start:'16:00'})`); eq('re-timing an event re-arms its reminders', b.run(`getRecord('events','${e.id}').fired`), []);
  const r = b.run(`createEvent({title:'Rep', date:'2026-12-06', allDay:false, start:'09:00', repeat:{every:'day',interval:1}, remind:[0]})`);
  eq('repeating event reminds per day', b.run(`dueEventReminders(${new Date(2026, 11, 7, 9, 5).getTime()}).filter(x=>x.id==='${r.id}').map(x=>x.date)`), ['2026-12-06', '2026-12-07']);
  const ad = b.run(`createEvent({title:'AllDay', date:'2026-12-06', remind:[0]})`); eq('all-day reminder fires at 09:00', [b.run(`dueEventReminders(${at(8, 59)}).some(x=>x.id==='${ad.id}')`), b.run(`dueEventReminders(${at(9, 0)}).some(x=>x.id==='${ad.id}')`)], [false, true]); }

// projects
{ const b = B(); const p = b.run(`createProject({name:'Website', deadline:'2026-12-16'})`);
  eq('project refuses empty name; color from palette', [b.run(`createProject({name:' '})`), p.color], [null, '#9a5a2c']);
  b.run(`const a=createTask({title:'A', projectId:'${p.id}', due:'2026-12-01', estimate:60, actual:30}); const c=createTask({title:'B', projectId:'${p.id}', priority:3, estimate:30}); const d=createTask({title:'C', projectId:'${p.id}'}); completeTask(d.id,true); setDoing(c.id,true); createTask({title:'sub', parentId:a.id, projectId:'${p.id}'}); createTask({title:'other'});`);
  const st = b.run(`projectStats('${p.id}')`);
  eq('stats: totals, percent, overdue, doing, time, days left (subtasks and other projects excluded)', [st.total, st.done, st.open, st.pct, st.overdue, st.doing, st.estimate, st.actual, st.daysLeft], [3, 1, 2, 33, 1, 1, 90, 30, 10]);
  eq('by priority counts open tasks', st.byPriority, [{ priority: 3, open: 1 }, { priority: 2, open: 0 }, { priority: 1, open: 0 }, { priority: 0, open: 1 }]);
  eq('kanban columns', b.run(`(()=>{const k=kanbanColumns('${p.id}'); return [k.todo.map(x=>x.title), k.doing.map(x=>x.title), k.done.map(x=>x.title)]})()`), [['A'], ['B'], ['C']]);
  const aid = b.run(`db.tasks.find(x=>x.title==='A').id`);
  b.run(`moveTaskColumn('${aid}','doing')`); eq('move todo → doing', b.run(`taskById('${aid}').doing`), true);
  b.run(`moveTaskColumn('${aid}','done')`); eq('move → done clears doing', b.run(`[taskById('${aid}').done, taskById('${aid}').doing]`), [true, false]);
  b.run(`moveTaskColumn('${aid}','doing')`); eq('move done → doing reopens', b.run(`[taskById('${aid}').done, taskById('${aid}').doing]`), [false, true]);
  b.run(`moveTaskColumn('${aid}','todo')`); eq('move → todo', b.run(`[taskById('${aid}').done, taskById('${aid}').doing]`), [false, false]);
  b.run(`addMilestone('${p.id}','Design ready','2026-12-10'); addMilestone('${p.id}','  ')`);
  const mid = b.run(`projectById('${p.id}').milestones[0].id`);
  eq('milestone add (blank refused), toggle, count', [b.run(`projectById('${p.id}').milestones.length`), (b.run(`toggleMilestone('${p.id}','${mid}')`), b.run(`projectStats('${p.id}').milestonesDone`))], [1, 1]);
  b.run(`removeMilestone('${p.id}','${mid}')`); eq('milestone remove', b.run(`projectById('${p.id}').milestones.length`), 0);
  const dup = b.run(`duplicateProject('${p.id}')`); eq('duplicate project copies tasks as open, links them to the copy', [b.run(`projectTasks('${dup.id}').length`), b.run(`projectTasks('${dup.id}').every(x=>!x.done && !x.doing)`)], [3, true]);
  b.run(`trashProject('${p.id}')`); eq('trashing a project keeps tasks; restore reconnects', [b.run(`db.tasks.filter(x=>x.projectId==='${p.id}').length`), (b.run(`restoreFromTrash('${p.id}')`), b.run(`projectTasks('${p.id}').length`))], [4, 3]);
  eq('activity feed is newest first and limited', b.run(`projectActivity('${p.id}', 2).length`), 2);
  eq('linking to a missing project clears the link', b.run(`(linkTaskToProject('${aid}', 'nope'), taskById('${aid}').projectId)`), null); }

// goals
{ const b = B(); const g = b.run(`createGoal({title:'Learn guitar', target:'2027-06-01', manual:40})`);
  eq('goal with no tasks uses the manual percentage', b.run(`goalProgress('${g.id}')`), 40);
  b.run(`const x=createTask({title:'x'}), y=createTask({title:'y'}); linkTaskToGoal(x.id,'${g.id}'); linkTaskToGoal(y.id,'${g.id}'); completeTask(x.id,true);`);
  eq('with tasks, progress = done tasks / tasks', b.run(`goalProgress('${g.id}')`), 50);
  eq('archived tasks do not count', (b.run(`archiveTask(db.tasks.find(t=>t.title==='y').id)`), b.run(`goalProgress('${g.id}')`)), 100);
  eq('done goal = 100%; empty goal title refused; link to missing goal clears', [(b.run(`editRecordGeneric('goals','${g.id}',{status:'done'})`), b.run(`goalProgress('${g.id}')`)), b.run(`createGoal({title:' '})`), b.run(`(linkTaskToGoal(db.tasks[0].id,'zzz'), db.tasks[0].goalId)`)], [100, null, null]);
  eq('manual percent clamps (0..100 else none)', [b.run(`createGoal({title:'a', manual:150}).manual`), b.run(`createGoal({title:'b', manual:-3}).manual`)], [null, null]); }

// hostile load
{ const b = B(); b.store.daydash_v1 = JSON.stringify({ events: [{ id: 'a', title: 'ok', date: '2026-12-01', remind: 'x', exceptions: 5, repeat: 7 }, { id: 'b', title: '', date: '2026-12-01' }, { id: 'c', title: 'bad date', date: 'nope' }], projects: [{ id: 'p1', name: 'P', milestones: [{ text: 'm', date: 'zz' }, 5, { text: '' }], color: 'red', status: 'weird' }, { id: 'p2', name: '' }], goals: [{ id: 'g1', title: 'G', status: 'x', manual: 'a' }, { id: 'g2' }], calendars: [{ id: 'k1', name: 'X', color: 'bad' }] });
  b.run('db = loadDb()');
  eq('events: bad ones dropped, odd fields repaired', b.run(`[db.events.length, db.events[0].remind, db.events[0].exceptions, db.events[0].repeat]`), [1, [], [], null]);
  eq('projects/goals/calendars repaired; unnamed dropped', b.run(`[db.projects.length, db.projects[0].milestones.length, db.projects[0].color, db.projects[0].status, db.goals.length, db.goals[0].status, db.goals[0].manual, db.calendars.map(c=>c.id), db.calendars.find(c=>c.id==='k1').color]`), [1, 1, '#9a5a2c', 'active', 1, 'active', null, ['k_main', 'k1'], '#9a5a2c']); }
// backup counts
{ const b = B(); b.run(`createEvent({title:'e', date:'2026-12-01'}); createProject({name:'p'}); createGoal({title:'g'})`);
  const v = b.run(`validateBackup(JSON.parse(JSON.stringify(buildBackup())))`); eq('backup round trip keeps events, projects, goals, calendars', [v.ok, v.counts.events, v.counts.projects, v.counts.goals, v.counts.calendars], [true, 1, 1, 1, 1]); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
