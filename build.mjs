import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

await mkdir('dist/client', { recursive: true });
await cp('public', 'dist/client', { recursive: true });
await build({ entryPoints: ['src/app.mjs'], bundle: true, outdir: 'dist/client', format: 'esm', target: 'es2022', minify: true });
await build({ entryPoints: ['src/worker.mjs'], bundle: true, outfile: 'dist/server/index.js', format: 'esm', target: 'es2022', minify: true, external: ['canvas', 'node:*'] });
if (existsSync('.openai/hosting.json')) {
  await mkdir('dist/.openai', { recursive: true });
  await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
  await writeFile('dist/server/wrangler.json', JSON.stringify({
    main: 'index.js',
    compatibility_date: '2026-05-15',
    compatibility_flags: ['nodejs_compat'],
    assets: { directory: '../client', binding: 'ASSETS', run_worker_first: ['/api/*'] }
  }, null, 2));
}
