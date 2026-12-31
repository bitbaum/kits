#!/usr/bin/env node
/**
 * design-tokens-brand-check: the product's name is typed in one place.
 *
 * Counts the display name (read from the brand file) written anywhere else in
 * the app's code and messages, and compares it with the baseline recorded in
 * package.json. The count may fall, never rise: a rise fails, a fall fails
 * until the lower number is recorded, so the ratchet only ever tightens.
 *
 *   design-tokens-brand-check            check (run it in `verify`)
 *   design-tokens-brand-check --list     every occurrence, file:line
 *   design-tokens-brand-check --update   record the current count
 *
 * package.json:
 *   "bitbaum": { "brand": { "file": "src/config/brand.ts", "baseline": 0,
 *                           "ignore": ["src/app/legal/"],
 *                           "scan": ["player", "content"],
 *                           "extensions": ["html", "md"] } }
 *
 * `scan` names folders of the product's own to look in as well (a static app
 * beside the Next one, written content); `extensions` names kinds of file to
 * read besides code and JSON, in every folder. Both are for a product to opt
 * into: neither changes what is counted anywhere else.
 *
 * Fix an occurrence by reading the name from the brand (`brand.name`,
 * `brand.title()`, `brandChrome(brand)`), or in a message by writing `{brand}`
 * and passing `brandMessageValues(brand)`.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCAN_DIRS = ['src', 'app', 'components', 'lib', 'messages', 'i18n', 'emails'];
const EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json)$/;
const SKIP_DIR = new Set([
  'node_modules',
  '.next',
  'dist',
  'build',
  'coverage',
  '__tests__',
  'e2e',
  'test',
  'tests',
]);
const SKIP_FILE = /(\.(test|spec)\.[cm]?[jt]sx?$)|(\.d\.[cm]?ts$)/;
const COMMENT = /^\s*(\/\/|\/\*|\*|\{\s*\/\*)/;
/** In HTML and Markdown a line that starts with `*` is a list or emphasis, not a comment. */
const PROSE_FILE = /\.(html?|mdx?)$/;

/** Read the display name from a brand file without executing it. */
export function readBrandName(source) {
  const fromDefine = /defineBrand\(\s*\{[\s\S]*?\bname\s*:\s*(['"`])([^'"`\n]+)\1/.exec(source);
  if (fromDefine) return fromDefine[2].trim();
  const fromConst = /\b(?:APP_NAME|BRAND_NAME|SITE_NAME)\s*=\s*(['"`])([^'"`\n]+)\1/.exec(source);
  return fromConst ? fromConst[2].trim() : null;
}

/** @param {string} name */
export function nameMatcher(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\w-])${escaped}(?![\\w])`, 'g');
}

/**
 * Every occurrence of the name outside the brand file.
 * @param {{ root: string, name: string, brandFile: string, ignore?: string[], scan?: string[], extensions?: string[] }} o
 */
export function findOccurrences({
  root,
  name,
  brandFile,
  ignore = [],
  scan = [],
  extensions = [],
}) {
  const re = nameMatcher(name);
  const more = new Set(extensions.map((e) => e.replace(/^\./, '').toLowerCase()));
  const read = (/** @type {string} */ file) =>
    EXT.test(file) || more.has(path.extname(file).slice(1).toLowerCase());
  const brandAbs = path.resolve(root, brandFile);
  const ignored = ignore.map((p) => path.resolve(root, p));
  /** @type {{ file: string, line: number, text: string }[]} */
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (ignored.some((p) => abs === p || abs.startsWith(p.endsWith('/') ? p : `${p}/`))) continue;
      if (entry.isDirectory()) {
        if (!SKIP_DIR.has(entry.name) && !entry.name.startsWith('.')) walk(abs);
      } else if (read(entry.name) && !SKIP_FILE.test(entry.name) && abs !== brandAbs) {
        const lines = fs.readFileSync(abs, 'utf8').split('\n');
        const prose = PROSE_FILE.test(entry.name);
        lines.forEach((text, i) => {
          if (!prose && COMMENT.test(text)) return;
          const hits = text.match(re);
          if (hits)
            for (let k = 0; k < hits.length; k++)
              found.push({ file: path.relative(root, abs), line: i + 1, text: text.trim() });
        });
      }
    }
  };
  for (const d of new Set([...SCAN_DIRS, ...scan])) {
    const abs = path.join(root, d);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) walk(abs);
  }
  return found;
}

/** @param {string[]} argv @param {string} root @returns {number} exit code */
export function main(argv, root = process.cwd()) {
  const pkgPath = path.join(root, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const cfg = pkg.bitbaum?.brand;
  if (!cfg?.file) {
    console.error(
      'brand-check: add "bitbaum": { "brand": { "file": "<path to the brand file>" } } to package.json',
    );
    return 2;
  }
  const brandPath = path.join(root, cfg.file);
  if (!fs.existsSync(brandPath)) {
    console.error(`brand-check: brand file ${cfg.file} does not exist`);
    return 2;
  }
  const name = readBrandName(fs.readFileSync(brandPath, 'utf8'));
  if (!name) {
    console.error(
      `brand-check: no name found in ${cfg.file} (expected defineBrand({ name: '…' }) or APP_NAME = '…')`,
    );
    return 2;
  }
  const hits = findOccurrences({
    root,
    name,
    brandFile: cfg.file,
    ignore: cfg.ignore ?? [],
    scan: cfg.scan ?? [],
    extensions: cfg.extensions ?? [],
  });
  const count = hits.length;

  if (argv.includes('--list'))
    for (const h of hits) console.log(`${h.file}:${h.line}  ${h.text.slice(0, 120)}`);

  if (argv.includes('--update')) {
    pkg.bitbaum.brand.baseline = count;
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
    console.log(`brand-check: recorded "${name}" typed ${count} time(s) outside ${cfg.file}`);
    return 0;
  }
  const baseline = cfg.baseline;
  if (typeof baseline !== 'number') {
    console.error(
      `brand-check: no baseline yet; "${name}" is typed ${count} time(s). Record it with --update.`,
    );
    return 1;
  }
  if (count > baseline) {
    console.error(
      `brand-check: "${name}" is typed ${count} time(s) outside ${cfg.file}, baseline ${baseline}. ` +
        'Read it from the brand instead (brand.name, brand.title(), {brand} in messages). --list shows where.',
    );
    return 1;
  }
  if (count < baseline) {
    console.error(
      `brand-check: down to ${count} from ${baseline}. Good: record it with --update so it cannot rise again.`,
    );
    return 1;
  }
  console.log(
    `brand-check: "${name}" typed ${count} time(s) outside ${cfg.file} (baseline ${baseline})`,
  );
  return 0;
}

const invoked =
  process.argv[1] &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url).pathname);
if (invoked) process.exitCode = main(process.argv.slice(2));
