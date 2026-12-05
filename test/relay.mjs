import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs = [];
const URL = 'http://localhost:8124/?broker=ws://localhost:8888';
const mk = async (name, w=1280, hh=760) => { const ctx = await b.newContext({ viewport: { width: w, height: hh } }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto(URL); return p; };
const h = await mk('host');
await h.fill('#nick', '한스'); await h.fill('#cSB', '25'); await h.fill('#cBB', '50'); await h.click('#create');
await h.waitForSelector('#game:not(.hidden)', { timeout: 15000 });
const code = await h.textContent('#roomCode'); console.log('code', code);
const ps = [];
for (const [i,n] of ['민수','지은'].entries()) { const p = await mk(n); await p.fill('#nick', n);
  await p.click('#lobAv'); await p.click(`.tile >> nth=${i*3}`); await p.click('#avUse');
  await p.fill('#jcode', code); await p.click('#join'); await p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, { timeout: 60000, polling: 500 }); ps.push(p); }
await h.waitForTimeout(1000);
await h.click('#hostStart'); await h.waitForTimeout(2000);
await ps[0].screenshot({ path: 'test/r1.png' });
const all=[h,...ps];
for (let i=0;i<6;i++) for (const p of all) if (await p.isVisible('#acts')) { await p.click('#bCall'); await p.waitForTimeout(600); }
await h.waitForTimeout(800);
await ps[1].screenshot({ path: 'test/r2.png' });
console.log('stage', await h.textContent('#stage'), await h.textContent('#potTxt'));
console.log('log', await h.textContent('#log'));
console.log(errs.join('\n') || 'no errors');
await b.close();
