// DayDash Step 5a: notes + global search in a real browser (390x844). Needs server on 8765.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(() => { new MutationObserver(() => document.querySelectorAll('details.fold').forEach(d => { if (!d.dataset.t) { d.dataset.t = 1; d.open = true; } })).observe(document, { childList: true, subtree: true }); });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|403/.test(m.text())) errors.push(m.text()); }); p.on('dialog', d => d.accept());
  const W = ms => p.waitForTimeout(ms), U = 'http://localhost:8765/';
  await p.goto(U + '#notes'); await W(500);
  eq('empty state', (await p.textContent('#main')).includes('No notes yet'), true);
  // new note with markdown + XSS attempt
  await p.click('[data-action=newNote]'); await W(350);
  eq('editor opens at #note/new', await p.evaluate(() => location.hash), '#note/new');
  await p.fill('#ntTitle', 'Plan <img src=x onerror=window.__x=1>');
  await p.fill('#ntBody', '# Heading\n**bold** and [[Second]]\n- [x] done\n- [ ] open\n<script>window.__y=1</script>\n[bad](javascript:window.__z=1)');
  await p.fill('#ntFolder', 'Work'); await p.fill('#ntTags', 'Ideas, urgent');
  await p.click('[data-action=notePreview][data-id="1"]'); await W(250);
  eq('preview renders markdown, keeps the text', [await p.locator('.md h2').count(), await p.locator('.md b').count(), await p.inputValue('#ntTitle')], [1, 1, 'Plan <img src=x onerror=window.__x=1>']);
  await p.click('[data-action=notePreview][data-id="0"]'); await W(250);
  eq('back to write keeps body', (await p.inputValue('#ntBody')).startsWith('# Heading'), true);
  await p.click('#ntForm button[type=submit]'); await W(500);
  let n = await p.evaluate(() => db.notes[0]);
  eq('saved: folder, tags cleaned, kind', [n.folder, n.tags, n.kind], ['Work', ['ideas', 'urgent'], 'note']);
  eq('moved to view page', await p.evaluate(() => location.hash === '#note/' + db.notes[0].id), true);
  eq('XSS: nothing executed, no injected elements', await p.evaluate(() => [window.__x, window.__y, window.__z, document.querySelectorAll('#main img, #main script').length]), [undefined, undefined, undefined, 0]);
  eq('javascript: link has no href', await p.evaluate(() => [...document.querySelectorAll('.md a')].every(a => !/^javascript/i.test(a.getAttribute('href') || ''))), true);
  eq('checkbox lines rendered', await p.locator('.md ul.tick li').count(), 2);
  // wiki link to missing note creates it
  await p.click('.md a.wiki.missing'); await W(450);
  eq('missing wiki link creates note and opens editor', await p.evaluate(() => [db.notes.length, db.notes[1].title, !!document.querySelector('#ntForm')]), [2, 'Second', true]);
  await p.fill('#ntBody', 'Back to [[Plan <img src=x onerror=window.__x=1>]]'); await p.click('#ntForm button[type=submit]'); await W(400);
  eq('saved; note view shows', await p.locator('.md').count() >= 1, true);
  // backlinks: Plan is linked from Second
  await p.evaluate(() => { location.hash = '#note/' + db.notes[0].id; }); await W(400);
  eq('backlinks list on Plan', await p.locator('.card.list .note-row').count(), 1);
  // edit with link + version
  await p.click('[data-action=editNoteBtn]'); await W(300);
  await p.evaluate(() => { createTask({ title: 'Linked task' }); render(); }); await W(100);
  await p.click('[data-action=editNoteBtn]').catch(() => {});
  await p.fill('#ntBody', 'Second draft'); 
  await p.selectOption('#ntLinkPick', { index: 1 }); await p.click('[data-action=ntLinkAdd]'); await W(250);
  eq('draft kept after adding link', [await p.inputValue('#ntBody'), await p.locator('.link-chip').count()], ['Second draft', 1]);
  await p.click('#ntForm button[type=submit]'); await W(450);
  eq('version saved, link saved', await p.evaluate(() => [db.notes[0].versions.length, db.notes[0].links.length]), [1, 1]);
  eq('linked item chip on view', await p.locator('.link-chip').count(), 1);
  await p.click('[data-action=restoreVersion]'); await W(350);
  eq('restore version brings old body back', (await p.evaluate(() => db.notes[0].body)).startsWith('# Heading'), true);
  // pin / fav / dup / archive / delete+undo
  await p.click('[data-action=togglePin]'); await W(250); await p.click('[data-action=toggleFav]'); await W(250);
  eq('pinned+fav', await p.evaluate(() => [db.notes[0].pinned, db.notes[0].fav]), [true, true]);
  await p.click('[data-action=dupNote]'); await W(400);
  eq('duplicate', await p.evaluate(() => db.notes.length), 3);
  await p.click('[data-action=archiveNote]'); await W(300);
  eq('archived', await p.evaluate(() => db.notes.filter(x => x.archived).length), 1);
  await p.click('[data-action=deleteNote]'); await W(400);
  eq('deleted → trash, back to list', await p.evaluate(() => [db.notes.length, db.trash.length, location.hash]), [2, 1, '#notes']);
  await p.click('#toast button'); await W(300);
  eq('undo restores', await p.evaluate(() => db.notes.length), 3);
  // list: filters/search
  await p.goto(U + '#notes'); await W(400);
  await p.fill('#noteSearch', 'heading'); await W(250);
  eq('search keeps focus, filters', [await p.locator('.note-row').count() >= 1, await p.evaluate(() => document.activeElement.id)], [true, 'noteSearch']);
  await p.fill('#noteSearch', ''); await W(200);
  await p.selectOption('#noteFolder', 'Work'); await W(250);
  eq('folder filter', await p.evaluate(() => noteUi.folder), 'Work');
  await p.selectOption('#noteFolder', ''); await W(200);
  await p.click('[data-action=setNoteView][data-id=pinned]'); await W(250);
  eq('pinned tab', await p.locator('.note-row').count(), 1);
  // daily + journal
  await p.click('[data-action=todayNote]'); await W(400);
  const dn = await p.evaluate(() => db.notes.filter(x => x.kind === 'daily').length);
  await p.goto(U + '#notes'); await W(300); await p.click('[data-action=todayNote]'); await W(400);
  eq('today note opens the same one again', [dn, await p.evaluate(() => db.notes.filter(x => x.kind === 'daily').length)], [1, 1]);
  await p.goto(U + '#notes'); await W(300); await p.click('[data-action=newJournal]'); await W(400);
  eq('journal entry opens in editor', await p.evaluate(() => [db.notes.filter(x => x.kind === 'journal').length, !!document.querySelector('#ntForm')]), [1, true]);
  await p.click('[data-action=cancelNote]'); await W(250);
  // export
  await p.goto(U + '#note/' + await p.evaluate(() => db.notes[0].id)); await W(400);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-action=exportNoteMd]')]);
  eq('markdown download name', dl.suggestedFilename().endsWith('.md'), true);
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('[data-action=exportNoteHtml]')]);
  eq('html download name', dl2.suggestedFilename().endsWith('.html'), true);
  // global search
  await p.evaluate(() => { createTask({ title: 'Buy heading paper' }); createProject({ name: 'Heading project' }); });
  await p.goto(U + '#search'); await W(400); await p.fill('#gsInput', 'heading'); await W(300);
  eq('global search groups', await p.evaluate(() => [...document.querySelectorAll('.block-head h2')].map(x => x.textContent)), ['Tasks', 'Notes', 'Projects']);
  await p.click('a[data-action=openTask]'); await W(400);
  eq('task result opens task form, page stays on search', [await p.locator('#taskForm').count(), await p.evaluate(() => location.hash)], [1, '#search']);
  await p.evaluate(() => closeSheet(true));
  eq('More has notes + search tiles', await p.evaluate(() => { location.hash = '#more'; return 1; }) && (await W(300), [await p.locator('a.tile[href="#notes"]').count(), await p.locator('a.tile[href="#search"]').count()]), [1, 1]);
  // Bangla
  await p.evaluate(() => { db.settings.lang = 'bn'; setLang('bn'); }); await p.goto(U + '#notes'); await W(400);
  eq('Bangla notes page', (await p.textContent('#main')).includes('নোট'), true);
  eq('no JS errors', errors, []);
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
