// Renders the banner and share card for the Project Umbra post from scripts/og/umbra-post.html.
// Needs Playwright and a Chrome install, like render-og.mjs:
//   PLAYWRIGHT=/path/to/node_modules/playwright/index.mjs node scripts/og/render-umbra-post.mjs
// Writes src/assets/umbra-banner.webp (1672x400, transparent) and umbra-cover.webp (1672x941).

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '../../src/assets');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const browser = await chromium.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.goto(pathToFileURL(join(here, 'umbra-post.html')).href);
const images = await page.evaluate(() => render());
for (const [name, url] of Object.entries(images)) {
  const out = join(assets, `umbra-${name}.webp`);
  writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log(out);
}
await browser.close();
