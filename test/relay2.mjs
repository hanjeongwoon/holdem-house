import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const URL = 'http://localhost:8124/?broker=ws://localhost:8888';
const mk = async (name) => { const ctx = await b.newContext({ viewport: { width: 800, height: 500 } }); const p = await ctx.newPage(); p.on('console', m => console.log(name, m.text().slice(0,150))); p.on('pageerror', e => console.log(name,'ERR', e.message)); await p.goto(URL); return p; };
const h = await mk('host');
await h.fill('#nick', '한스'); await h.click('#create');
await h.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'));
const code = await h.textContent('#roomCode');
for (const n of ['민수','지은']) { const p = await mk(n); await p.fill('#nick', n); await p.fill('#jcode', code); await p.click('#join');
  await p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:60000});
  await p.waitForTimeout(3000);
  console.log(n, 'stage', await p.textContent('#potTxt'), await p.textContent('#wait')); }
await b.close();
