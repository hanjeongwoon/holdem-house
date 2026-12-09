import { chromium } from 'playwright-core';
import { PRESETS } from './presets.mjs';
const TS = +(process.env.TS || 2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 900, height: 560 } });
const mk = async (av, ts) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  if (av) await p.addInitScript(a => localStorage.setItem('khold-avatar', JSON.stringify(a)), av);
  await p.goto(`http://localhost:8124/?net=local&ts=${ts}`); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:120000});
const h = await mk(PRESETS[0], TS); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const ps = [h];
for (const [n, t] of [['철수', 1], ['민수', 5]]) { const p = await mk(PRESETS[t], 6); await p.fill('#nick', n); await p.fill('#jcode', code); await p.click('#join', { timeout: 120000 }); await enter(p); await p.setViewportSize({ width: 240, height: 150 }); ps.push(p); }
await h.bringToFront(); await h.addStyleTag({ content: '.bottom,#log,.top,#toasts,#banner,.hint,#acts,#wait{visibility:hidden!important}' }); await h.waitForTimeout(3000);
console.log('top', await h.evaluate(() => __scene.mySeat));
await h.screenshot({ path: '/tmp/d_room.png' });
await h.evaluate(() => { document.getElementById('sSec').value = 120; document.getElementById('setSave').click(); }); await h.waitForTimeout(1500); await h.evaluate(() => document.getElementById('hostStart').click());
const T = () => h.evaluate(() => __scene.T);
const at = async (n, sceneT) => { while (await T() < sceneT) await h.waitForTimeout(30); await h.screenshot({ path: `/tmp/d_${n}.png` }); console.log('shot', n, (await T()).toFixed(2)); };
await h.waitForFunction(() => __scene.dealEnd > 0, null, { timeout: 60000 });
const t0 = await h.evaluate(() => __scene.dealEnd) - 6 * .3 - .4 - .6;

await at('dealt', t0 + 3.2);
const act = async (key) => { for (const p of ps) { if (await p.evaluate(() => !document.getElementById('acts').classList.contains('hidden'))) { if (p !== h) await p.bringToFront(); await p.keyboard.press(key); await h.bringToFront(); return true; } } return false; };
let n = 0; for (let i = 0; i < 80 && n < 3; i++) { if (await act('c')) n++; else await h.waitForTimeout(300); }
await h.waitForFunction(() => __scene.board.length >= 3, null, { timeout: 120000 });
const f0 = await T();
for (let i = 0; i < 4; i++) await at('f' + i, f0 + .3 + i * .5);
await h.keyboard.down(' '); await h.waitForTimeout(2500); await h.screenshot({ path: '/tmp/d_zoom.png' }); await h.keyboard.up(' ');
console.log([...new Set(errs)].filter(x=>!/404|GPU stall/.test(x)).join('\n')||'ok'); await b.close();
