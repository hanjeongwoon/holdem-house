import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 1100, height: 700 } });
const mk = async (name, vp) => { const p = await ctx.newPage(); if (vp) await p.setViewportSize(vp); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto('http://localhost:8124/?net=local'); return p; };
const enter = async p => p.waitForFunction(() => !document.getElementById('game').classList.contains('hidden'), null, {timeout:60000});
const h = await mk('host'); await h.fill('#nick', '한스'); await h.click('#create'); await enter(h);
const code = await h.textContent('#roomCode');
const m = await mk('폰', { width: 390, height: 844 }); await m.fill('#nick', '폰유저'); await m.fill('#jcode', code); await m.click('#join'); await enter(m);
const c = await mk('철수'); await c.fill('#nick', '철수'); await c.click('#lobAv'); await c.click('.tile >> nth=2'); await c.click('#avUse'); await c.fill('#jcode', code); await c.click('#join'); await enter(c);
await h.waitForTimeout(600);
await h.click('#hostStart'); await h.waitForTimeout(1500);
// reactions: 철수 claps
await c.keyboard.press('1'); await h.waitForTimeout(700);
await h.screenshot({ path: 'test/f_react.png' });
// mobile screenshot
await m.waitForTimeout(500); await m.screenshot({ path: 'test/f_mobile.png' });
// people panel + seat move + kick by host (after hand) 
await h.click('#peopleBtn'); await h.waitForTimeout(400); await h.screenshot({ path: 'test/f_people.png' }); await h.click('#pplClose');
// play out the hand
for (let i=0;i<10;i++) for (const p of [h,m,c]) if (await p.isVisible('#acts')) { await p.click('#bCall'); await p.waitForTimeout(300); }
await h.waitForTimeout(500);
await h.click('#peopleBtn'); await h.waitForTimeout(300);
const kb = h.locator('#seatList button', { hasText: '내보내기' }).first(); await kb.click(); await h.waitForTimeout(200); await h.locator('#seatList button', { hasText: '정말 내보내기' }).first().click({ force: true });
await h.waitForTimeout(800);
console.log('철수 sees:', await c.textContent('#wait'));
console.log('seats:', await h.textContent('#seatList'));
console.log(errs.join('\n')||'no errors'); await b.close();
