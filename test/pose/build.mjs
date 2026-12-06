import * as esbuild from 'esbuild';
await esbuild.build({ entryPoints: ['test/pose/entry.js'], bundle: true, format: 'iife', outfile: 'test/pose/out.js', loader: { '.glb': 'binary', '.wav': 'binary' } });
import fs from 'fs'; fs.writeFileSync('test/pose/index.html', '<!doctype html><body style="margin:0"><script src="out.js"></script>');
