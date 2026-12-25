// Takes the poster of every game from its moving preview. Run `npm run build` first.
// Usage: node scripts/make-posters.mjs [slug ...]
import { mkdir } from 'node:fs/promises';
import { serve, launch } from './browser.mjs';

const only = process.argv.slice(2);
const { url, close } = await serve();
const browser = await launch();
await mkdir('public/posters', { recursive: true });
const page = await browser.newPage({ viewport: { width: 480, height: 640 }, deviceScaleFactor: 1 });
await page.goto(`${url}?capture`);
await page.waitForFunction(() => window.__arcade);
const slugs = (await page.evaluate(() => window.__arcade.games)).filter((s) => !only.length || only.includes(s));
for (const slug of slugs) {
  await page.goto(`${url}?capture#/g/${slug}`);
  await page.reload();
  await page.waitForFunction(() => window.__arcade?.host.state === 'running', null, { timeout: 30000 });
  await page.addStyleTag({ content: '.feed-ui { display: none !important; }' });
  await page.waitForTimeout(slug === 'toy-defence' ? 16000 : 7000); // let the preview get into the action
  await page.locator('.stage canvas').screenshot({ path: `public/posters/${slug}.jpg`, type: 'jpeg', quality: 82 });
  console.log('poster', slug);
}
await browser.close(); await close();
