/* global document, window, getComputedStyle, NodeFilter */
// The back office in a real browser, at a phone's width: the part no unit
// test and no reading of the source can see.
//
//   pnpm run demo && node test/browser.mjs
//
// Each check is something heidi's back office, or a page like it, shipped
// broken with every test green:
//  - nothing scrolls sideways at 320 and 390px, in German and English, and no
//    element reaches past the screen (the document can hide that; elements
//    are measured)
//  - everything that can be pressed is at least 44px tall
//  - the navigation is ONE row that scrolls, never pills wrapping into a box
//  - an Overview with nothing waiting says so and offers one button
//  - text that is typed into is 16px, so a phone does not zoom the page
//  - the screen somebody is on is scrolled into view in the navigation
//  - no interface word is cut across two lines
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(path);
    res
      .writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/demo/index.html`;

let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) failures++;
};

// CHROMIUM_PATH: a machine whose Chromium is not the one this Playwright
// version downloads (a sandbox with a pre-installed browser) points at it.
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  for (const lang of ['de', 'en']) {
    for (const width of [320, 390]) {
      const where = `${lang} at ${width}px`;
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(`${base}?lang=${lang}`);
      await page.waitForSelector('[data-demo="join-dead"]');
      // Everything folded is opened: a fold is where the long strings are.
      await page.evaluate(() => {
        for (const d of document.querySelectorAll('details')) d.open = true;
      });
      check(
        errors.length === 0,
        `the page renders without an error: ${where} ${errors.join(' | ')}`,
      );

      const cases = await page.locator('[data-demo]').count();
      check(cases === 21, `every screen is on the page, filled and empty (${cases}): ${where}`);
      const langs = await page.evaluate(() => [
        ...new Set([...document.querySelectorAll('.adk, .adk-screen')].map((el) => el.lang)),
      ]);
      check(
        langs.length === 1 && langs[0] === lang,
        `every screen declares lang="${lang}": ${where}`,
      );

      const scroll = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      check(
        scroll.scrollWidth <= scroll.innerWidth,
        `no sideways scroll (${scroll.scrollWidth} in ${scroll.innerWidth}): ${where}`,
      );

      // Element by element: `overflow-x: clip` on a host's body would hide the
      // document symptom. The navigation row scrolls on purpose and is left out.
      const outside = await page.evaluate(() =>
        [...document.querySelectorAll('.adk *')]
          .filter((el) => !el.closest('.adk-nav-row'))
          // A chart's table for screen readers: clipped to a pixel, never seen.
          .filter((el) => !el.closest('.ck-sr'))
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return box.width > 0 && (box.right > window.innerWidth + 0.5 || box.left < -0.5);
          })
          .map(
            (el) =>
              `${el.closest('[data-demo]')?.dataset.demo}: <${el.tagName.toLowerCase()} class="${el.className}"> ${Math.round(el.getBoundingClientRect().right)}px`,
          ),
      );
      check(
        outside.length === 0,
        `no element reaches past the screen: ${where} ${outside.slice(0, 5).join(' | ')}`,
      );

      // Text that runs out of its own box without widening the page.
      const spilling = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.adk p, .adk span, .adk dt, .adk dd, .adk a, .adk button, .adk summary, .adk h1, .adk h2, .adk label, .adk legend',
          ),
        ]
          // chartkit's hover labels wait outside their mark; chartkit tests them.
          .filter((el) => !el.closest('[class^="ck-"]'))
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
          .filter((el) => getComputedStyle(el).display !== 'inline')
          .map(
            (el) => `${el.closest('[data-demo]')?.dataset.demo}: ${el.textContent.slice(0, 40)}`,
          ),
      );
      check(
        spilling.length === 0,
        `no text runs out of its box: ${where} ${spilling.slice(0, 5).join(' | ')}`,
      );

      const short = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.adk button, .adk a, .adk summary, .adk label.adk-choice, .adk textarea, .adk input.adk-input',
          ),
        ]
          .map((el) => ({ el, box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 0 && box.height < 44)
          .map(
            ({ el, box }) =>
              `${el.closest('[data-demo]')?.dataset.demo}: ${el.textContent.trim().slice(0, 30)} ${Math.round(box.height)}px`,
          ),
      );
      const pressable = await page.locator('.adk button, .adk a, .adk summary').count();
      check(pressable > 80, `the page has things to press (${pressable}): ${where}`);
      check(
        short.length === 0,
        `everything that can be pressed is at least 44px tall: ${where} ${short.slice(0, 5).join(' | ')}`,
      );

      const touching = await page.evaluate(() =>
        [...document.querySelectorAll('.adk-card')].flatMap((card) => {
          const boxes = [...card.querySelectorAll('.adk-button')].map((el) => ({
            label: el.textContent.trim(),
            box: el.getBoundingClientRect(),
          }));
          return boxes.flatMap((a, i) =>
            boxes
              .slice(i + 1)
              .filter(
                (b) =>
                  b.box.top - a.box.bottom < 8 &&
                  b.box.left - a.box.right < 8 &&
                  a.box.left - b.box.right < 8,
              )
              .map((b) => `${a.label} / ${b.label}`),
          );
        }),
      );
      check(
        touching.length === 0,
        `no two buttons in a card touch: ${where} ${touching.slice(0, 5).join(' | ')}`,
      );

      const navs = await page.evaluate(() =>
        [...document.querySelectorAll('.adk-nav')].map((nav) => {
          const links = [...nav.querySelectorAll('.adk-nav-link')];
          const tops = new Set(links.map((a) => Math.round(a.getBoundingClientRect().top)));
          const current = nav.querySelector('[aria-current="page"]').getBoundingClientRect();
          return {
            links: links.length,
            rows: tops.size,
            height: nav.getBoundingClientRect().height,
            scrolls: nav.scrollWidth > nav.clientWidth,
            overflowX: getComputedStyle(nav).overflowX,
            currentVisible: current.left >= 0 && current.right <= window.innerWidth,
            edgeToEdge:
              Math.round(nav.getBoundingClientRect().left) === 0 &&
              Math.round(nav.getBoundingClientRect().right) === window.innerWidth,
          };
        }),
      );
      check(navs.length === 18, `eighteen frames, eighteen navigations (${navs.length}): ${where}`);
      check(
        navs.every((n) => n.links === 8),
        `eight screens in each navigation: ${where}`,
      );
      check(
        navs.every((n) => n.rows === 1),
        `the navigation is a single row: ${where}`,
      );
      check(
        navs.every((n) => n.height < 80),
        `the navigation is one row tall: ${where}`,
      );
      check(
        navs.every((n) => n.scrolls && n.overflowX === 'auto'),
        `eight screens do not fit a phone, so the row scrolls: ${where}`,
      );
      check(
        navs.every((n) => n.currentVisible),
        `the current screen is scrolled into view: ${where}`,
      );
      check(
        navs.every((n) => n.edgeToEdge),
        `the row runs to both edges of the screen: ${where}`,
      );

      const empty = page.locator('[data-demo="overview-empty"] [data-adk-empty]');
      check(
        (await empty.count()) === 1,
        `an Overview with nothing waiting shows the empty state: ${where}`,
      );
      check(
        (await empty.locator('p').innerText()) ===
          (lang === 'de' ? 'Nichts wartet auf dich.' : 'Nothing is waiting for you.'),
        `the empty state is one sentence: ${where}`,
      );
      const emptyButtons = empty.locator('a, button');
      check((await emptyButtons.count()) === 1, `the empty state has one button: ${where}`);
      const emptyBox = await emptyButtons.first().boundingBox();
      check(
        emptyBox.height >= 44 && emptyBox.x + emptyBox.width <= width,
        `that button is 44px and on the screen: ${where}`,
      );
      check(
        (await page.locator('[data-demo="overview-empty"] .adk-card').count()) === 0,
        `and no card: ${where}`,
      );

      const primaries = await page.evaluate(() =>
        [...document.querySelectorAll('[data-demo]')]
          .map((el) => [el.dataset.demo, el.querySelectorAll('.adk-primary').length])
          .filter(([, n]) => n > 1),
      );
      check(
        primaries.length === 0,
        `at most one primary button per screen: ${where} ${JSON.stringify(primaries)}`,
      );

      const fieldSizes = await page.evaluate(() =>
        [...document.querySelectorAll('.adk textarea, .adk input.adk-input')].map((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        ),
      );
      check(
        fieldSizes.length > 0 && fieldSizes.every((size) => size >= 16),
        `every field that is typed into is 16px text: ${where}`,
      );

      // A word of the interface drawn across two lines: lay out every word of
      // text that is not `.adk-user` and compare the line of its first and
      // last letter.
      const cut = await page.evaluate(() => {
        const found = [];
        const walker = document.createTreeWalker(
          document.querySelector('#root'),
          NodeFilter.SHOW_TEXT,
        );
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement.closest('.adk-user, textarea')) continue;
          for (const match of node.data.matchAll(/[\p{L}\p{N}]{2,}/gu)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            if (range.getClientRects().length > 1) found.push(match[0]);
          }
        }
        return found;
      });
      check(
        cut.length === 0,
        `no interface word is cut across two lines: ${where} ${cut.slice(0, 5).join(' | ')}`,
      );

      await page.close();
    }
  }

  // The link shown once can be copied; the button says so.
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  await page.goto(`${base}?lang=de`);
  const copy = page.locator('[data-demo="people"] [data-adk-fresh] button').first();
  await copy.click();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-demo="people"] [data-adk-fresh] button').textContent ===
      'Kopiert',
  );
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check(
    copied.startsWith('https://beispiel.example/de/manage/join?t='),
    'the invitation link is on the clipboard',
  );
  check((await copy.innerText()) === 'Kopiert', 'the button says it was copied');
  await context.close();

  // The phone guide, as it is used: an answer shows the reply and chooses the
  // result, another step forgets the answer, back returns.
  const call = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await call.goto(`${base}?lang=en`);
  const guide = call.locator('[data-demo="call-guide"]');
  const press = (name) => guide.getByRole('button', { name, exact: true }).click();
  await press('Send an e-mail');
  check(
    (await guide.locator('[data-adk-reply]').innerText()).includes('To which address?') &&
      (await guide.getByLabel('Wants an e-mail').isChecked()),
    'an answer that ends the call shows what to say and chooses the result',
  );
  check(
    (await guide.getByRole('button', { name: 'Next', exact: true }).count()) === 0,
    'after an answer that ends the call there is no next step',
  );
  await press('That is me');
  await press('Next');
  check(
    (await guide.locator('[data-adk-step="question"]').count()) === 1 &&
      (await guide.locator('[data-adk-reply]').count()) === 0,
    'the next step starts without the last answer',
  );
  await press('Back');
  check(
    (await guide.locator('[data-adk-step="right-person"]').count()) === 1,
    'back returns to the step before',
  );
  // A conversation: a note stays when another part is opened and after a reload.
  const talk = call.locator('[data-demo="interview"]');
  await talk.locator('[name="note.day"]').fill('Three lists');
  await talk.getByRole('button', { name: 'Try it', exact: true }).click();
  check(
    (await talk.locator('[name="note.demo"]').isVisible()) &&
      !(await talk.locator('[name="note.day"]').isVisible()) &&
      (await talk.getByRole('button', { name: 'Save', exact: true }).isVisible()),
    'any part is one press away, and the last one saves',
  );
  await call.reload();
  check(
    (await talk.locator('[name="note.day"]').inputValue()) === 'Three lists',
    'what was typed during a conversation survives a reload',
  );
  await call.close();

  // A product with a dark back office maps --adk-* only: its charts follow.
  const night = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await night.goto(`${base}?lang=en`);
  const { words, dark } = await night.evaluate(() => {
    const root = document.documentElement.style;
    for (const [name, value] of [
      ['--adk-bg', 'rgb(10, 10, 10)'],
      ['--adk-fg', 'rgb(250, 250, 250)'],
      ['--adk-fg-3', 'rgb(180, 180, 180)'],
    ])
      root.setProperty(name, value);
    const texts = [
      ...document.querySelectorAll('[data-demo="numbers"] [class*="ck-"]:not([class*="adk-"])'),
    ].filter((el) => !el.children.length && el.textContent.trim() && !el.closest('.ck-sr'));
    const light = (el) => getComputedStyle(el).color.match(/\d+/g).slice(0, 3).map(Number);
    return {
      words: texts.length,
      dark: texts
        .filter((el) => Math.max(...light(el)) < 120)
        .map((el) => `${el.className}: ${el.textContent}`),
    };
  });
  check(
    words > 0 && dark.length === 0,
    `chart labels are light on a dark back office (${words}) ${dark.slice(0, 5).join(' | ')}`,
  );
  await night.close();
} finally {
  await browser.close();
  server.close();
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall browser checks passed');
