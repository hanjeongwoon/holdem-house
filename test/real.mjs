import { chromium } from 'playwright-core';
import { PRESETS } from './presets.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 900, height: 560 } });
const mk = async (av) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  if (av) await p.addInitScript(a => localStorage.setItem('khold-avatar', JSON.stringify(a)), av);
  await p.goto('http://localhost:8124/?net=local'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:120000});
const h = await mk(PRESETS[3]); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const ps = [];
for (const [n, t] of [['철수', 1], ['민수', 5]]) { const p = await mk(PRESETS[t]); await p.fill('#nick', n); await p.fill('#jcode', code); await p.click('#join', { timeout: 120000 }); await enter(p); ps.push(p); }
await h.bringToFront(); await h.waitForTimeout(4000);
await h.screenshot({ path: '/tmp/g_table.png' });
await h.keyboard.press('4'); await h.waitForTimeout(500); await h.screenshot({ path: '/tmp/g_self.png' });
await h.waitForTimeout(3000);
await h.click('text=게임 시작', { timeout: 120000 }); await h.waitForTimeout(5000); await h.screenshot({ path: '/tmp/g_play.png' });
console.log([...new Set(errs)].filter(x=>!/404|GPU stall/.test(x)).join('\n')||'ok'); await b.close();
