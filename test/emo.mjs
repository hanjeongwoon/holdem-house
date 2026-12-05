import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 1100, height: 700 } });
const mk = async (name) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto('http://localhost:8124/?net=local'); return p; };
const h = await mk('host'); await h.fill('#nick', '한스'); await h.fill('#cChips','1000'); await h.click('#create');
await h.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'));
const code = await h.textContent('#roomCode');
const ps=[];
for (const [i,n] of ['민수','지은'].entries()) { const p = await mk(n); await p.fill('#nick', n); await p.click('#lobAv'); await p.click(`.tile >> nth=${i*4+1}`); await p.click('#avUse'); await p.fill('#jcode', code); await p.click('#join'); await p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:60000}); ps.push(p); }
await h.waitForTimeout(800); await h.click('#hostStart'); await h.waitForTimeout(1500);
// 민수 all-in, others call
const all=[h,...ps];
for (let r=0;r<4;r++) for (const p of all) if (await p.isVisible('#acts')) {
  if (p===ps[0]) { await p.click('[data-r=max]'); await p.click('#bRaise'); } else await p.click('#bCall');
  await p.waitForTimeout(500);
}
await h.waitForTimeout(1200); await h.screenshot({ path: 'test/e_allin.png' });
for (let r=0;r<8;r++) for (const p of all) if (await p.isVisible('#acts')) { await p.click('#bCall'); await p.waitForTimeout(400); }
await h.waitForTimeout(1800); await h.screenshot({ path: 'test/e_result.png' });
await h.keyboard.press('Space'); await h.waitForTimeout(1200); await h.screenshot({ path: 'test/e_zoom.png' });
console.log(await h.textContent('#banner'));
console.log(errs.join('\n')||'no errors'); await b.close();
