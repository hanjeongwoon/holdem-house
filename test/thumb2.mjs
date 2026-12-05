import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[]; const ctx = await b.newContext({ viewport: { width: 900, height: 600 } });
const mk = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8124/?net=local'); return p; };
const enter = p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:60000});
const h = await mk(); await h.fill('#nick','한스'); await h.click('#create'); await enter(h);
await h.waitForTimeout(800);
for (const [k,n] of [['4','thumb'],['2','wave'],['1','clap']]) { await h.keyboard.press(k); await h.waitForTimeout(900); await h.screenshot({ path: `test/self_${n}.png` }); await h.waitForTimeout(2500); }
console.log(errs.join('\n')||'ok'); await b.close();
