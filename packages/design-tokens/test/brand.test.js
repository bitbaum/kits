/**
 * The brand contract. Every product's name, header, titles and mail sender
 * come from defineBrand, and brand-check keeps the name typed in one place:
 * a defect here renames products wrongly, or lets the name spread again.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
/** @returns {Promise<any>} */
const brand = () => import(path.join(root, 'brand/index.mjs'));
/** @returns {Promise<any>} */
const check = () => import(path.join(root, 'brand/check.mjs'));

const INPUT = {
  name: 'OrangeCat',
  slug: 'orangecat',
  domain: 'orangecat.ch',
  promise: 'Turn who you are into income.',
  promiseHow: 'Get paid in Bitcoin.',
};

test('the package exports ./brand and the check', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.exports['./brand'].default, './brand/index.mjs');
  assert.equal(pkg.bin['design-tokens-brand-check'], './brand/check.mjs');
  assert.ok(pkg.files.includes('brand'));
});

test('defineBrand derives everything from the one object', async () => {
  const { defineBrand, brandChrome, brandMetadata, brandHtmlAttributes, brandMessageValues } =
    await brand();
  const b = defineBrand(INPUT);
  assert.equal(b.url, 'https://orangecat.ch');
  assert.equal(b.tagline, 'Turn who you are into income');
  assert.equal(b.description, 'Turn who you are into income. Get paid in Bitcoin.');
  assert.equal(b.emailFrom(), 'OrangeCat <notifications@orangecat.ch>');
  assert.equal(b.title('Pricing'), 'Pricing · OrangeCat');
  assert.equal(b.title(), 'OrangeCat');
  assert.ok(b.mark, 'orangecat has a mark in MARKS');
  assert.ok(Object.isFrozen(b));
  assert.deepEqual(brandChrome(b), {
    name: 'OrangeCat',
    tagline: 'Turn who you are into income',
    footerNote: b.description,
    host: 'orangecat.ch',
  });
  const meta = brandMetadata(b);
  assert.equal(meta.title.template, '%s · OrangeCat');
  assert.equal(meta.openGraph.siteName, 'OrangeCat');
  assert.deepEqual(brandHtmlAttributes(b), { 'data-brand': 'orangecat' });
  assert.deepEqual(brandMessageValues(b), { brand: 'OrangeCat', domain: 'orangecat.ch' });
});

test('renaming is one edit: every derived value follows the name', async () => {
  const { defineBrand, brandChrome, brandMetadata } = await brand();
  const b = defineBrand({ ...INPUT, name: 'Eurekius', slug: 'eurekius', domain: 'eurekius.com' });
  assert.equal(brandChrome(b).name, 'Eurekius');
  assert.equal(brandMetadata(b).title.template, '%s · Eurekius');
  assert.equal(b.emailFrom('hello'), 'Eurekius <hello@eurekius.com>');
  assert.equal(b.mark, null, 'a product without a mark yet gets null, not a crash');
});

test('defineBrand names every problem at once', async () => {
  const { defineBrand, BrandError } = await brand();
  assert.throws(
    () => defineBrand({ name: '', slug: 'Orange Cat', domain: 'https://x.ch', promise: '' }),
    (/** @type {any} */ e) => e instanceof BrandError && e.problems.length === 4,
  );
  assert.throws(() => defineBrand({ ...INPUT, url: 'orangecat.ch' }), /url/);
  assert.throws(() => defineBrand({ ...INPUT, contactEmail: 'nope' }), /contactEmail/);
});

/** @param {Record<string,string>} files @param {any} brandCfg */
function app(files, brandCfg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-check-'));
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'x', bitbaum: { brand: brandCfg } }),
  );
  for (const [f, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), body);
  }
  return dir;
}

const BRAND_FILE = "export const brand = defineBrand({\n  name: 'Solon',\n  slug: 'solon',\n});\n";

test('brand-check reads the name and counts it outside the brand file only', async () => {
  const { readBrandName, findOccurrences } = await check();
  assert.equal(readBrandName(BRAND_FILE), 'Solon');
  assert.equal(readBrandName("export const APP_NAME = 'OrangeCat';"), 'OrangeCat');
  const dir = app(
    {
      'src/config/brand.ts': BRAND_FILE,
      'src/app/page.tsx':
        '<h1>Solon</h1>\n// Solon in a comment\nconst x = "solon"; // lowercase slug\n',
      'src/app/page.test.tsx': 'Solon',
      'messages/en.json': '{"hi": "Welcome to Solon, Solonic Solonist"}',
      'src/legal/terms.ts': 'Solon',
      'README.md': 'Solon',
    },
    { file: 'src/config/brand.ts' },
  );
  const hits = findOccurrences({
    root: dir,
    name: 'Solon',
    brandFile: 'src/config/brand.ts',
    ignore: ['src/legal/'],
  });
  assert.deepEqual(
    hits.map((/** @type {{ file: string, line: number }} */ h) => `${h.file}:${h.line}`).sort(),
    ['messages/en.json:1', 'src/app/page.tsx:1'],
  );
});

test("brand-check looks in a product's own folders and kinds of file only when asked", async () => {
  const { findOccurrences } = await check();
  const dir = app(
    {
      'src/config/brand.ts': BRAND_FILE,
      'player/js/say.js': 't("Ask Solon");\n// Solon in a comment\n',
      'player/index.html': '<title>Solon</title>\n',
      'content/about.md': '* Solon is a list item here, not a comment\n',
      'src/notes.md': 'Solon',
    },
    { file: 'src/config/brand.ts' },
  );
  const found = (/** @type {object} */ more) =>
    findOccurrences({ root: dir, name: 'Solon', brandFile: 'src/config/brand.ts', ...more })
      .map((/** @type {{ file: string, line: number }} */ h) => `${h.file}:${h.line}`)
      .sort();
  assert.deepEqual(found({}), [], 'as before: neither the folders nor the kinds');
  assert.deepEqual(found({ scan: ['player', 'content'] }), ['player/js/say.js:1']);
  assert.deepEqual(found({ scan: ['player', 'content'], extensions: ['html', 'md'] }), [
    'content/about.md:1',
    'player/index.html:1',
    'player/js/say.js:1',
    'src/notes.md:1',
  ]);
});

test('brand-check is a ratchet: rise fails, fall asks to record, equal passes', async () => {
  const { main } = await check();
  const quiet = (/** @type {() => number} */ fn) => {
    const [log, err] = [console.log, console.error];
    console.log = console.error = () => {};
    try {
      return fn();
    } finally {
      [console.log, console.error] = [log, err];
    }
  };
  const dir = app(
    { 'src/brand.ts': BRAND_FILE, 'src/a.tsx': '<p>Solon</p>' },
    { file: 'src/brand.ts' },
  );
  assert.equal(
    quiet(() => main([], dir)),
    1,
    'no baseline yet',
  );
  assert.equal(
    quiet(() => main(['--update'], dir)),
    0,
  );
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).bitbaum.brand.baseline,
    1,
  );
  assert.equal(
    quiet(() => main([], dir)),
    0,
    'equal passes',
  );
  fs.writeFileSync(path.join(dir, 'src/b.tsx'), '<p>Solon</p>');
  assert.equal(
    quiet(() => main([], dir)),
    1,
    'a rise fails',
  );
  fs.rmSync(path.join(dir, 'src/a.tsx'));
  fs.rmSync(path.join(dir, 'src/b.tsx'));
  assert.equal(
    quiet(() => main([], dir)),
    1,
    'a fall must be recorded',
  );
  assert.equal(
    quiet(() => main(['--update'], dir)),
    0,
  );
  assert.equal(
    quiet(() => main([], dir)),
    0,
  );
});
