import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 900, height: 600 } });
const mk = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8124/?net=local'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:60000});
const h = await mk(); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const p = await mk(); await p.fill('#nick','철수'); await p.click('#lobAv'); await p.click('.tile >> nth=2'); await p.click('#avUse'); await p.fill('#jcode', code); await p.click('#join'); await enter(p);
await h.bringToFront(); await h.waitForTimeout(1500);
const clip = { x: 300, y: 60, width: 300, height: 300 };
await h.screenshot({ path: 'test/p_0.png', clip });
for (let i = 1; i <= 6; i++) { await p.keyboard.press(String(i)); await h.bringToFront(); await h.waitForTimeout(1300); await h.screenshot({ path: `test/p_${i}.png`, clip }); await h.waitForTimeout(2400); }
console.log(errs.join('\n')||'ok'); await b.close();
