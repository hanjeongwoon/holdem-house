import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('test/pose');
const srv = http.createServer((q, s) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.end(fs.readFileSync(f)); }).listen(8765);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1400, height: 800 } });
p.on('console', m => console.log('console', m.text())); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:8765/');
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const j of jobs) {
  await p.evaluate(j => window.go(j.list.map(it => ({ ...it, a: typeof it.a === 'number' ? window.PRESETS[it.a] : it.a })), j.cam, j.look), j);
  await p.screenshot({ path: j.out });
  console.log('shot', j.out);
}
await b.close(); srv.close();
