// scenario screenshots: N players, custom stacks, scripted actions. SCEN=name
import { chromium } from 'playwright-core';
import { PRESETS } from './presets.mjs';
const SC = {
  six:   { n: 6, start: 1000, stacks: null, plan: ['c'] },                              // everyone calls, checks down
  side:  { n: 4, start: 10000, stacks: [500, 2000, 8000, 30000], plan: ['a'] },          // everyone all in: side pots
  big:   { n: 2, start: 100000, stacks: null, plan: ['r', 'c'] },                         // big stacks heads up
  fold:  { n: 3, start: 5000, stacks: null, plan: ['r', 'f'] },                          // raise, everybody folds
}[process.env.SCEN || 'six'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] });
const errs = []; const ctx = await b.newContext({ viewport: { width: 1000, height: 620 } });
const mk = async (av, ts) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  if (av) await p.addInitScript(a => localStorage.setItem('khold-avatar', JSON.stringify(a)), av);
  await p.goto(`http://localhost:8124/?net=local&ts=${ts}`); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, { timeout: 120000 });
const h = await mk(PRESETS[0], +(process.env.HTS || 8)); await h.fill('#nick', 'P0'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const ps = [h];
for (let i = 1; i < SC.n; i++) { const p = await mk(PRESETS[i % PRESETS.length], 6); await p.fill('#nick', 'P' + i); await p.fill('#jcode', code); await p.click('#join', { timeout: 120000 }); await enter(p); await p.waitForTimeout(4000); await p.setViewportSize({ width: 200, height: 130 }); ps.push(p); }
await h.bringToFront(); await h.addStyleTag({ content: '#log,#toasts,.hint{visibility:hidden!important}' });
for (let i = 0; i < 40; i++) { const c = await h.evaluate(() => window.__host ? Object.keys(__host.t.players).length : -1); if (c === SC.n) break; if (i % 10 === 9) console.log('players', c, await h.evaluate(() => JSON.stringify({ w: [...__host.watchers.entries()], keys: [...__host.keys.entries()], p: Object.values(__host.t.players).map(p => [p.nick, p.seat]) }))); await h.waitForTimeout(1000); }
await h.evaluate(sc => { const H = __host; H.t.settings.turnSeconds = 120; H.t.settings.startChips = sc.start;
  Object.values(H.t.players).sort((a, b) => a.seat - b.seat).forEach((p, i) => p.chips = sc.stacks ? sc.stacks[i] : sc.start); H.pushState(); }, SC);
await h.waitForTimeout(2500);
let k = 0; const shot = async n => { await h.screenshot({ path: `/tmp/sc_${process.env.SCEN || 'six'}_${String(k++).padStart(2, '0')}_${n}.png` }); };
await shot('seated');
await h.evaluate(() => document.getElementById('hostStart').click());
const doAct = async (p, key) => {
  if (key === 'a') { await p.evaluate(() => { const n = document.getElementById('rNum'); n.value = n.max; document.getElementById('bRaise').disabled ? document.getElementById('bCall').click() : document.getElementById('bRaise').click(); }); return; }
  if (key === 'r') { await p.evaluate(() => { const n = document.getElementById('rNum'); n.value = Math.min(+n.max, +n.min * 3); document.getElementById('bRaise').click(); }); return; }
  if (key === 'f') { await p.evaluate(() => document.getElementById('bFold').click()); return; }
  await p.evaluate(() => document.getElementById('bCall').click());
};
let acts = 0;
const t0 = Date.now(); let lastShot = 0;
for (let i = 0; i < 600 && Date.now() - t0 < 300000; i++) {
  const st = await h.evaluate(() => ({ num: __host.t.hand?.num, res: !!__host.t.hand?.results }));
  if (st.num > 1) break;
  if (st.res) { for (let j = 0; j < 9; j++) { await shot('pay' + j); await h.waitForTimeout(700); } break; }
  let did = false;
  for (const p of ps) { if (await p.evaluate(() => !document.getElementById('acts').classList.contains('hidden'))) { const key = SC.plan[Math.min(acts, SC.plan.length - 1)]; await doAct(p, key); acts++; did = true; await h.waitForTimeout(500); await shot('act' + acts + key); lastShot = Date.now(); break; } }
  if (!did && Date.now() - lastShot > 1400) { const stg = await h.evaluate(() => __host.t.hand?.stage); await shot(stg); lastShot = Date.now(); }
  if (!did) await h.waitForTimeout(200);
}
await h.waitForTimeout(3000); await shot('after');
console.log(await h.evaluate(() => [...document.querySelectorAll('#log div')].map(d => d.textContent).join(' / ')));
console.log([...new Set(errs)].filter(x => !/404|GPU stall/.test(x)).join('\n') || 'ok'); await b.close();
