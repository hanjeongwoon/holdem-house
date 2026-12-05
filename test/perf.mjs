import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => console.log('C', m.text().slice(0,200)));
await p.goto('http://localhost:8124/?net=local'); await p.waitForTimeout(3000);
let t = Date.now(); await p.click('#lobAv', { timeout: 120000 }); console.log('modal', Date.now() - t);
await p.waitForTimeout(1000); await p.screenshot({ path: '/tmp/g_modal.png' });
t = Date.now(); await p.click('.tile >> nth=1', { timeout: 120000 }); console.log('tile', Date.now() - t);
await b.close();
