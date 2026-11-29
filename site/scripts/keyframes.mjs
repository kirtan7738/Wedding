// Renders the opening video's keyframes (first / last frames for Google Flow) from the live 3D world, 1080×1920,
// no text, no petals. Needs the dev server: npx vite --port 5180, then
//   node scripts/keyframes.mjs [http://localhost:5180] [outDir]
// Re-run whenever the gate or the hero art changes: the video's first and last frames must match the live scenes.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:5180';
const out = process.argv[3] || path.resolve('..', 'video', 'keyframes');
const FRAMES = [
  ['K0-gate-closed', 't=0&door=0'],
  ['K1-garden', 't=0.55&door=1'],
  ['K2-hero', 't=1&door=1'],
];
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
// ART_SWAP=<dir>: art in that folder replaces /img/art/<same name> for this render only (trying an art change)
const swap = process.env.ART_SWAP;
if (swap) {
  await p.route('**/img/art/*', (route) => {
    const file = path.join(swap, path.basename(new URL(route.request().url()).pathname));
    return existsSync(file) ? route.fulfill({ path: file }) : route.continue();
  });
}
const only = process.env.ONLY; // e.g. ONLY=K0-gate-closed
for (const [name, q] of FRAMES.filter(([n]) => !only || n === only)) {
  await p.goto(`${base}/world.html?${q}&amb=0&shower=0&pour=0&dpr=2`);
  await p.waitForFunction(() => window.__worldReady, null, { timeout: 120000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: path.join(out, `${name}.png`) });
  console.log('keyframe', name);
}
await b.close();
