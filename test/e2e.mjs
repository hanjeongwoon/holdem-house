import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 760 } });
const errs = [];
const mk = async (name) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text()); }); await p.goto('http://localhost:8123/?net=local'); return p; };
const h = await mk('host');
await h.screenshot({ path: 'test/lobby.png' });
await h.fill('#nick', '한스'); await h.click('#create');
await h.waitForSelector('#game:not(.hidden)'); 
const code = await h.textContent('#roomCode'); console.log('code', code);
const ps = [];
for (const n of ['민수', '지은', '철수']) { const p = await mk(n); await p.fill('#nick', n); await p.fill('#jcode', code); await p.click('#join'); await p.waitForSelector('#game:not(.hidden)'); ps.push(p); }
await h.waitForTimeout(800);
await h.click('#hostStart');
await h.waitForTimeout(1500);
await h.screenshot({ path: 'test/game1.png' });
// play: whoever has actions acts call/check a few rounds
const all = [h, ...ps];
for (let i = 0; i < 14; i++) {
  for (const p of all) { if (await p.isVisible('#acts')) { await p.click('#bCall'); await p.waitForTimeout(300); } }
}
await h.waitForTimeout(500);
await ps[0].screenshot({ path: 'test/game2.png' });
// board post
await ps[1].click('#boardBtn'); await ps[1].fill('#btext', '안녕하세요! 좋은 게임 해요'); await ps[1].press('#btext', 'Enter');
await h.waitForTimeout(600);
await ps[1].screenshot({ path: 'test/board.png' });
console.log('host stage', await h.textContent('#stage'), '| log', await h.textContent('#log'));
console.log(errs.join('\n') || 'no errors');
await b.close();
