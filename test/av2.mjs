import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8124/?net=local');
await p.click('#lobAv');
for (const i of [0,1,2,3]) { await p.click(`.tile >> nth=${i}`); await p.waitForTimeout(400); await p.locator('#avPrev').screenshot({ path: `test/av_${i}.png` }); }
for (const i of [4,5,6,7]) { await p.click(`.tile >> nth=${i}`); await p.waitForTimeout(400); await p.locator('#avPrev').screenshot({ path: `test/av_${i}.png` }); }
console.log(errs.join('\n')||'ok'); await b.close();
