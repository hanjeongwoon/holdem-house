import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 1000, height: 650 } });
const mk = async (vp) => { const p = await ctx.newPage(); if (vp) await p.setViewportSize(vp); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8124/?net=local'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:60000});
const h = await mk(); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const m = await mk({ width: 390, height: 844 }); await m.fill('#nick','폰'); await m.fill('#jcode', code); await m.click('#join'); await enter(m);
await h.click('#hostStart'); await h.waitForTimeout(1200);
for (let i=0;i<3;i++) { if (await m.isVisible('#acts')) break; if (await h.isVisible('#acts')) await h.click('#bCall'); await h.waitForTimeout(500); }
await m.bringToFront(); await m.waitForTimeout(1500); await m.screenshot({ path: 'test/m_turn.png' });
await m.click('#reactBtn'); await m.waitForTimeout(300); await m.screenshot({ path: 'test/m_react.png' });
console.log(errs.join('\n')||'ok'); await b.close();
