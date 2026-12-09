import { chromium } from 'playwright-core';
import { PRESETS } from './presets.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 1000, height: 620 } });
const mk = async (av) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  if (av) await p.addInitScript(a => localStorage.setItem('khold-avatar', JSON.stringify(a)), av);
  await p.goto('http://localhost:8124/?net=local&ts=6'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:120000});
const h = await mk(PRESETS[0]); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const ps = [h];
for (const [n, t] of [['철수', 1], ['민수', 5]]) { const p = await mk(PRESETS[t]); await p.fill('#nick', n); await p.fill('#jcode', code); await p.click('#join', { timeout: 120000 }); await enter(p); await p.setViewportSize({ width: 240, height: 150 }); ps.push(p); }
await h.bringToFront(); await h.addStyleTag({ content: '#log,#toasts,.hint{visibility:hidden!important}' }); await h.waitForTimeout(4000);
console.log('top', (await h.textContent('.top')).replace(/\s+/g,' ')); await h.screenshot({ path: '/tmp/k_1000.png' });
await h.evaluate(() => { document.getElementById('sChips').value = 10000; document.getElementById('setSave').click(); });
await h.waitForTimeout(5000);
await h.screenshot({ path: '/tmp/k_10000.png' });
console.log('chips', await h.textContent('#myChips'));
await h.evaluate(() => document.getElementById('hostStart').click());
// buttons must not appear before my cards have landed
let early = false;
for (let i = 0; i < 30; i++) { const s = await h.evaluate(() => ({ vis: !document.getElementById('acts').classList.contains('hidden'), ok: __scene.T > (__scene.dealEnd||0) })); if (s.vis && !s.ok) early = true; await h.waitForTimeout(150); }
console.log('early buttons', early);
const act = async (key) => { for (const p of ps) { if (await p.evaluate(() => !document.getElementById('acts').classList.contains('hidden'))) { await p.bringToFront(); await p.keyboard.press(key); await h.bringToFront(); return true; } } return false; };
let n = 0;
for (let i = 0; i < 60 && n < 3; i++) { if (await act(n === 0 ? 'r' : 'c')) { n++; if (n === 1) { await h.waitForTimeout(500); await h.screenshot({ path: '/tmp/k_bet.png' }); } } else await h.waitForTimeout(400); }
await h.waitForTimeout(6000); await h.screenshot({ path: '/tmp/k_pot.png' });
for (let i = 0; i < 120; i++) { await act('c'); await h.waitForTimeout(400); if (await h.evaluate(() => !document.getElementById('banner').classList.contains('hidden'))) break; }
await h.screenshot({ path: '/tmp/k_show.png' });
await h.waitForTimeout(5000); await h.screenshot({ path: '/tmp/k_rake.png' });
console.log('chips after', await h.textContent('#myChips'));
console.log([...new Set(errs)].filter(x=>!/404|GPU stall/.test(x)).join('\n')||'ok'); await b.close();
