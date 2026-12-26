// The automatic player. It opens every listed game at phone and desktop sizes, lets the game's own bot play at high
// speed, and checks that the game starts, scores, ends and logs no errors. Run `npm run build` first.
// Usage: node scripts/autoplay.mjs [slug ...]
import { serve, launch, SIZES } from './browser.mjs';

const SPEED = 24, TIMEOUT = 150000, PARALLEL = 4;
const only = process.argv.slice(2);
const { url, close } = await serve();
const browser = await launch();
const first = await browser.newPage();
await first.goto(url);
await first.waitForFunction(() => window.__arcade);
const slugs = (await first.evaluate(() => window.__arcade.games)).filter((s) => !only.length || only.includes(s));
await first.close();

async function run(slug, size) {
  const page = await browser.newPage({ viewport: SIZES[size] });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const t0 = Date.now();
  let started = false, ended = false, score = '0', frames = 0, cardShown = false, lost = false;
  try {
    await page.goto(`${url}#/g/${slug}?bot&speed=${SPEED}`);
    await page.waitForFunction(() => window.__arcade?.host.state === 'running', null, { timeout: 30000 });
    started = true;
    await page.waitForFunction(() => window.__arcade.host.state === 'ended' && document.querySelector('.veil.on .result'), null, { timeout: TIMEOUT });
    ended = true;
    cardShown = await page.locator('.veil.on .result').isVisible();
  } catch (e) { if (!String(e).includes('Timeout')) errors.push(String(e)); }
  try {
    ({ score, frames, lost } = await page.evaluate(() => ({ score: document.querySelector('.hud-score b')?.textContent ?? '0', frames: window.__arcade.host.frames, lost: window.__arcade.host.result?.won === false })));
    errors.push(...(await page.evaluate(() => window.__arcade.host.errors)));
  } catch { /* page gone */ }
  await page.close();
  const scored = Number(score) > 0 || lost; // a lost match may fairly score nothing
  const ok = started && ended && cardShown && scored && frames > 5 && errors.length === 0;
  return { slug, size, ok, started, ended, scored, score, seconds: ((Date.now() - t0) / 1000).toFixed(0), errors: [...new Set(errors)].slice(0, 3) };
}

const jobs = slugs.flatMap((s) => Object.keys(SIZES).map((z) => [s, z]));
const results = [];
await Promise.all(Array.from({ length: PARALLEL }, async () => { while (jobs.length) { const [s, z] = jobs.shift(); const r = await run(s, z); results.push(r);
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.slug.padEnd(18)} ${r.size.padEnd(8)} score ${String(r.score).padStart(6)}  ${r.seconds}s${r.ok ? '' : `  started=${r.started} ended=${r.ended} scored=${r.scored} ${r.errors.join(' | ')}`}`); } }));
await browser.close(); await close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} runs passed.`);
process.exit(failed.length ? 1 : 0);
