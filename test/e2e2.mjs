import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 760 } });
const errs = [];
const mk = async (name) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto('http://localhost:8123/?net=local'); return p; };
const h = await mk('host');
await h.fill('#nick', '한스'); await h.click('#create');
await h.waitForSelector('#game:not(.hidden)');
const code = await h.textContent('#roomCode');
const ps = [];
const names = ['민수', '지은', '철수', '영희', '도윤'];
for (let i=0;i<5;i++) { const n=names[i]; const p = await mk(n); await p.fill('#nick', n);
  await p.click('#lobAv'); await p.click(`.tile >> nth=${i+1}`); await p.click('#avUse');
  await p.fill('#jcode', code); await p.click('#join'); await p.waitForSelector('#game:not(.hidden)'); ps.push(p); }
await h.waitForTimeout(500);
await h.click('#hostStart');
await h.waitForTimeout(1200);
// a raise and calls
const all=[h,...ps];
for (let i=0;i<3;i++) for (const p of all) if (await p.isVisible('#acts')) { await p.click(i===0?'#bRaise':'#bCall'); await p.waitForTimeout(250); }
await h.waitForTimeout(400);
await h.screenshot({ path: 'test/g6.png' });
await h.mouse.move(640,300); await h.mouse.down(); await h.mouse.move(400,330,{steps:5}); await h.mouse.up();
await h.waitForTimeout(400);
await h.screenshot({ path: 'test/g6turn.png' });
await h.click('#avBtn'); await h.click('[data-tab=make]'); await h.waitForTimeout(500);
await h.screenshot({ path: 'test/avmake.png' });
const m = await ctx.newPage(); await m.setViewportSize({width:390,height:800}); m.on('pageerror', e => errs.push('mobile: ' + e.message));
await m.goto('http://localhost:8123/?net=local#'+code); 
console.log(errs.join('\n') || 'no errors');
await b.close();
