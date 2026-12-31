/* global window, document */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const styles = readFileSync(new URL('../guide.css', import.meta.url), 'utf8');
const ORIGIN = 'http://sitekit.test';
let browser;
let html;

before(async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./fixtures/guide.jsx', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  html = `<!doctype html><html lang="en"><head><style>*{box-sizing:border-box}</style><style>${styles}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox'],
  });
});
after(async () => {
  await browser?.close();
});

/** A silent recording of two and a half seconds, so that sound has a length. */
function recording(seconds = 2.5, rate = 8000) {
  const data = Buffer.alloc(seconds * rate * 2);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

async function open(width, options = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, ...options });
  const voices = [];
  await context.route(`${ORIGIN}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.startsWith('/voice/'))
      return route.fulfill({ contentType: 'text/html', body: html });
    if (pathname.endsWith('/cues.json'))
      return route.fulfill({ json: { 'coach-1': [0, 0.6, 1.6], 'coach-2': [0, 1] } });
    voices.push(pathname);
    return route.fulfill({ contentType: 'audio/wav', body: recording() });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${ORIGIN}/`);
  const film = page.getByTestId('guide');
  return {
    page,
    voices,
    film,
    light: page.locator('.sk-film-light'),
    press: (name) => page.getByRole('button', { name, exact: true }).click(),
    line: (n) => page.locator(`[data-testid=guide][data-line="${n}"]`).waitFor(),
  };
}

const PHOTOS = process.env.PHOTOS;
const photo = (page, name) =>
  PHOTOS ? page.screenshot({ path: `${PHOTOS}/${name}.png` }) : undefined;

/** The light lies around the part and the words do not cover it. */
async function lit(page, light, spot, what) {
  const part = page.locator(`[data-guide~="${spot}"]`);
  let boxes;
  for (let i = 0; i < 100; i++) {
    boxes = await Promise.all([
      light.boundingBox(),
      part.boundingBox(),
      page.locator('.sk-film-glass').boundingBox(),
    ]);
    const [a, b, glass] = boxes;
    if (
      a &&
      b &&
      Math.abs(a.y + 8 - b.y) < 2 &&
      Math.abs(a.height - 16 - b.height) < 2 &&
      b.y >= 0 &&
      b.y + b.height <= glass.y
    )
      return;
    await page.waitForTimeout(40);
  }
  assert.fail(`${what}: the light is not on «${spot}» ${JSON.stringify(boxes)}`);
}

test('a part in a side column that stays is lit where it is', async () => {
  const { page, light, press, line } = await open(1440);
  await page.evaluate(() => {
    const side = document.createElement('div');
    side.dataset.guide = 'why';
    side.textContent = 'English';
    side.style.cssText = 'position: sticky; top: 740px; width: 120px; height: 40px';
    document.body.prepend(side);
  });
  await press('Without sound');
  await line(1);
  await press('Pause');
  await page.waitForTimeout(1500);
  const lamp = await light.boundingBox();
  const part = await page.getByText('English').boundingBox();
  assert.ok(Math.abs(lamp.y + 4 - part.y) < 2, `the light is at ${lamp.y}, the part at ${part.y}`);
  assert.ok(Math.abs(lamp.height - 8 - part.height) < 2);
  assert.equal(await light.evaluate((element) => element.style.opacity), '1');
});

test('on a narrow phone nothing leaves the glass or shines behind it', async () => {
  const { page, light, press, line } = await open(360);
  await page.evaluate(() => {
    const chat = document.createElement('div');
    chat.dataset.guide = 'why';
    chat.style.cssText = 'position: fixed; inset: 0; background: #fff';
    document.body.prepend(chat);
  });
  const glass = page.locator('.sk-film-glass');
  await press('Without sound');
  await line(1);
  await press('Pause');
  await page.waitForTimeout(900);
  const [lamp, words] = [await light.boundingBox(), await glass.boundingBox()];
  assert.ok(lamp.height > 300 && lamp.y + lamp.height <= words.y, JSON.stringify({ lamp, words }));
  await press('Next');
  await press('Next');
  await line(3);
  // The longest word a product uses there: the German one.
  await page.getByRole('button', { name: 'Let me try' }).evaluate((button) => {
    button.textContent = 'Selbst probieren';
  });
  const cross = await page.getByRole('button', { name: 'Close the walkthrough' }).boundingBox();
  assert.ok(cross.x + cross.width <= words.x + words.width, JSON.stringify({ cross, words }));
});

for (const width of [390, 1440]) {
  test(`the film plays by itself, with its voice, at ${width}`, async () => {
    const { page, voices, film, light, press, line } = await open(width);
    await film.getByText('Too much to remember?').waitFor();
    assert.deepEqual(voices, [], 'nothing speaks before it is asked to');
    const opening = await page.locator('.sk-film-glass').boundingBox();
    assert.ok(opening.height <= 800 * 0.28, `the opening is ${Math.round(opening.height)} high`);
    await photo(page, `offer-${width}`);
    await press('With sound');
    // Stand still on each line to look at it: the film itself does not wait.
    await line(1);
    await press('Pause');
    await lit(page, light, 'why', 'the first sentence');
    await page.waitForTimeout(600);
    await photo(page, `line-1-${width}`);
    const { height } = await page.locator('.sk-film-glass').boundingBox();
    assert.ok(height <= 800 * 0.26, `the words are ${Math.round(height)} high`);
    const small = await film
      .getByRole('button')
      .evaluateAll((all) =>
        all.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.ariaLabel),
      );
    assert.deepEqual(small, []);
    await press('Play');
    await line(2);
    await lit(page, light, 'answer', 'the second sentence');
    await line(3);
    await film.getByRole('button', { name: 'Let me try' }).waitFor();
    await photo(page, `try-${width}`);
    // Nobody presses anything, and it goes to the next page and to its end.
    await page.locator('[data-guide="person"]').waitFor();
    await film.getByText('Client · 2 of 2').waitFor();
    await film.getByRole('button', { name: 'Done', exact: true }).last().waitFor();
    await page.locator('.sk-guide').waitFor();
    const card = await page.locator('.sk-guide').boundingBox();
    const cross = await page.locator('.sk-guide-icon').boundingBox();
    assert.ok(card.x + card.width - cross.x - cross.width < 24, 'the cross is at the edge');
    assert.deepEqual(voices, ['/voice/coach-1.m4a', '/voice/coach-2.m4a']);
    await press('Done');
    assert.equal(await film.count(), 0);
    await page.reload();
    await page.locator('nav').waitFor();
    assert.equal(await film.count(), 0, 'closed stays closed');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  });
}

test('whoever touches the page has it, and one button brings the film back', async () => {
  const { page, film, light, press, line } = await open(390);
  await press('Without sound');
  await line(1);
  await page.locator('[data-guide~="why"]').click();
  await press('Back to the walkthrough');
  await line(1);
  await page.mouse.wheel(0, -4000);
  await film.getByRole('button', { name: 'Back to the walkthrough' }).waitFor();
  assert.equal(await light.count(), 0, 'nothing is dimmed any more');
  await press('Other');
  await press('Back to the walkthrough');
  await lit(page, light, 'why', 'back on the page');
  // Walking on without our button takes the film along.
  await page.mouse.wheel(0, -4000);
  await press('People');
  await press('Back to the walkthrough');
  await film.getByText('Client · 2 of 2').waitFor();
});

test('it can be stepped through by hand, back too, and stands still when paused', async () => {
  const { page, film, light, press, line } = await open(390, { reducedMotion: 'reduce' });
  await press('Without sound');
  await line(0);
  await press('Pause');
  await press('Next');
  await line(1);
  await press('Next');
  await line(2);
  await lit(page, light, 'answer', 'paused, the page still follows');
  await page.waitForTimeout(1200);
  await line(2);
  await press('Back');
  await line(0);
  assert.equal(await film.getAttribute('data-mode'), 'hold');
});

test('somebody who comes back every day is not offered what they closed', async () => {
  const { page, film } = await open(390);
  await page.goto(`${ORIGIN}/?remember`);
  await film.getByRole('button', { name: 'I would rather look around' }).click();
  const tomorrow = await page.context().newPage();
  tomorrow.setDefaultTimeout(8000);
  await tomorrow.goto(`${ORIGIN}/?remember`);
  await tomorrow.getByText('Something else 1', { exact: true }).waitFor();
  assert.equal(await tomorrow.getByTestId('guide').count(), 0);
  // A demo that does not ask for it offers its walkthrough in every new tab.
  await tomorrow.goto(`${ORIGIN}/`);
  await tomorrow.getByTestId('guide').waitFor();
});
