import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('test/pose');
const srv = http.createServer((q, s) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.end(fs.readFileSync(f)); }).listen(8765);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.goto('http://localhost:8765/');
console.log(await p.evaluate(() => window.nanCheck()));
await b.close(); srv.close();
