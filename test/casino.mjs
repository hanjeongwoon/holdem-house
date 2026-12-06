import { chromium } from 'playwright-core';
import { PRESETS } from './presets.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 1000, height: 620 } });
const small = await b.newContext({ viewport: { width: 360, height: 240 } });
const mk = async (av, c = ctx) => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  if (av) await p.addInitScript(a => localStorage.setItem('khold-avatar', JSON.stringify(a)), av);
  await p.goto('http://localhost:8124/?net=local&ts=6'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:120000});
const h = await mk(PRESETS[0]); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const ps = [h];
for (const [n, t] of [['철수', 1], ['민수', 5]]) { const p = await mk(PRESETS[t]); await p.fill('#nick', n); await p.fill('#jcode', code); await p.click('#join', { timeout: 120000 }); await enter(p); await p.setViewportSize({ width: 240, height: 150 }); ps.push(p); }
await h.bringToFront(); await h.addStyleTag({ content: '.bottom,#log,.top,#toasts,#banner,.hint{visibility:hidden!important}' }); await h.waitForTimeout(3000);
await h.screenshot({ path: '/tmp/c_room.png' });
await h.waitForFunction(() => !document.getElementById('hostStart').classList.contains('hidden'), null, {timeout:120000}); await h.evaluate(() => document.getElementById('hostStart').click());
const shot = async (n, w = 0) => { if (w) await h.waitForTimeout(w); await h.screenshot({ path: `/tmp/c_${n}.png` }); console.log('shot', n); };
await shot('deal', 2500);
await shot('dealt', 16000);
await h.keyboard.down('v'); await shot('peek', 4000); await h.keyboard.up('v');
const act = async (key = 'c') => { for (const p of ps) { if (await p.evaluate(() => !document.getElementById('acts').classList.contains('hidden'))) { await p.bringToFront(); await p.keyboard.press(key); await h.bringToFront(); return true; } } return false; };
// one player raises, the others call; then check it down
let did = 0;
for (let i = 0; i < 40 && did < 3; i++) { if (await act(did === 0 ? 'r' : 'c')) { did++; if (did === 1) await shot('push', 400); } else await h.waitForTimeout(400); }
await shot('gather', 3000);
await shot('flop', 9000);
await h.keyboard.press(' '); await shot('lean', 1500); await h.keyboard.press(' ');
for (let i = 0; i < 80; i++) { await act('c'); await h.waitForTimeout(500); if (await h.evaluate(() => !document.getElementById('banner').classList.contains('hidden'))) break; }
await shot('showdown', 300);
await shot('rake', 6000);
await shot('after', 3000);
console.log([...new Set(errs)].filter(x=>!/404|GPU stall/.test(x)).join('\n')||'ok'); await b.close();
