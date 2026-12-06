import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 800, height: 500 } });
const mk = async () => { const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto('http://localhost:8124/?net=local&ts=6'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:120000});
const h = await mk(); await h.fill('#nick','a'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const p2 = await mk(); await p2.fill('#nick','b'); await p2.fill('#jcode', code); await p2.click('#join'); await enter(p2); await p2.setViewportSize({ width: 200, height: 130 });
await h.bringToFront(); await h.addStyleTag({ content: '.bottom,#log,.top,#toasts,#banner,.hint{visibility:hidden!important}' });
await h.waitForFunction(() => !document.getElementById('hostStart').classList.contains('hidden'), null, {timeout:120000}); await h.evaluate(() => document.getElementById('hostStart').click());
const legal = p => p.evaluate(() => !document.getElementById('acts').classList.contains('hidden'));
for (let i = 0; i < 60; i++) {
  for (const p of [h, p2]) if (await legal(p)) { await p.evaluate(() => { document.querySelector('[data-r=max]').click(); const r = document.getElementById('bRaise'); if (!r.disabled && !r.closest('.hidden')) r.click(); else document.getElementById('bCall').click(); }); }
  await h.waitForTimeout(1000);
  if (await h.evaluate(() => window.__scene.view?.hand?.tabled)) break;
}
for (let k = 0; k < 5; k++) { await h.waitForTimeout(5000); await h.screenshot({ path: `/tmp/ai_${k}.png` }); }
await b.close();
