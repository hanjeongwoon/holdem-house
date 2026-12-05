import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs = []; const p = await b.newPage({ viewport: { width: 1000, height: 760 } });
p.on('pageerror', e => errs.push(e.message));
// old-format saved avatar (round-character era) must still load
await p.addInitScript(() => localStorage.setItem('khold-avatar', JSON.stringify({ head: 'square', skin: '#b97b52', hair: 'ponytail', hairColor: '#e84393', eyes: 'glasses', mouth: 'mustache', hat: 'none', top: '#16a085', outfit: 'tee', brows: 'angry', acc: 'none', blush: true, faceImg: '' })));
await p.goto('http://localhost:8124/?net=local'); await p.waitForTimeout(4000);
await p.click('#lobAv', { timeout: 120000 }); await p.click('[data-tab=make]', { timeout: 120000 }); await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/g_ed.png' });
await p.click('.opt button:has-text("남성")', { timeout: 120000 }); await p.waitForTimeout(1500); await p.screenshot({ path: '/tmp/g_ed2.png' });
await p.click('#avUse'); await p.fill('#nick', '테스트'); await p.click('#create', { timeout: 120000 });
await p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, { timeout: 120000 });
await p.waitForTimeout(2000); await p.keyboard.press('4'); await p.waitForTimeout(700); await p.screenshot({ path: '/tmp/g_self.png' });
console.log(errs.join('\n') || 'ok'); await b.close();
