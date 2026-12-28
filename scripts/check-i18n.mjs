#!/usr/bin/env node
/**
 * i18n guard: keeps the six catalogs, the registry and the installer aligned.
 *
 * Checks, for every language in `shared/languages.json`:
 *   - a catalog file exists and parses
 *   - missing keys      a reference key the catalog does not have
 *   - orphaned keys     a catalog key the reference does not have
 *   - empty values      a key that resolves to an empty string
 *   - placeholder drift the same `{name}` set on both sides
 *   - plural families   every category `Intl.PluralRules` can select
 *   - registry drift    `weekStart` against `Intl.Locale.prototype.getWeekInfo()`
 *   - installer drift   `installerLanguages` and the NSIS language names
 *   - tray drift        the tray popup reads a catalog section that exists
 *   - unwired keys      a catalog key nothing in src/, electron/ or shared/ reads
 *
 * The reference is `en.json`. It defines `Copy` in `src/i18n.ts`, so the
 * compiler already rejects a catalog with a key missing from the type, but the
 * six JSON files make that check invisible in code review; this guard repeats
 * it in the place a reviewer runs.
 *
 * Usage: npm run i18n:check
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

/**
 * Keys that are read through a shape the static scan does not model, and
 * therefore cannot be proven unused by this guard. Empty today: the scan reads
 * every access in the source, so an unwired key is a real failure.
 */
const DYNAMIC_KEY_ALLOWLIST = new Set();

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const localesDir = path.join(root, 'src', 'i18n', 'locales');
const srcDir = path.join(root, 'src');
const SCAN_DIRS = [srcDir, path.join(root, 'electron'), path.join(root, 'shared')];
const REGISTRY = JSON.parse(fs.readFileSync(path.join(root, 'shared', 'languages.json'), 'utf8'));
const LOCALES = Object.keys(REGISTRY.languages);
const DEFAULT_LOCALE = REGISTRY.defaultLanguage;

// The catalog is read as a whole (`const copy = copyOf(lang)`) and then as
// properties, so a static `copy.key` is the only access shape to scan.
const COPY_ACCESS_RE = /\bcopy\.([A-Za-z_$][\w$]*)/g;

/**
 * Per-category failure counts. Each check records what it found, so the run
 * ends with one summary instead of a dozen scattered messages, the same block
 * CyberPaste, CyberViewer and CyberSnap print.
 */
const failures = new Map();

function recordFailure(category, count = 1) {
  if (count <= 0) return;
  failures.set(category, (failures.get(category) ?? 0) + count);
}

function printFailureSummary() {
  if (failures.size === 0) return;
  const total = [...failures.values()].reduce((sum, count) => sum + count, 0);
  console.error(`\nLocalization: ${total} problem(s) found:`);
  for (const [category, count] of [...failures.entries()].sort((a, b) => b[1] - a[1])) {
    console.error(`  ${category.padEnd(32)} ${count}`);
  }
}

function flatten(value, prefix = '', acc = new Set()) {
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object' && !Array.isArray(child)) flatten(child, `${prefix}${key}.`, acc);
    else acc.add(`${prefix}${key}`);
  }
  return acc;
}

function flattenValues(value, prefix = '', acc = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object' && !Array.isArray(child)) flattenValues(child, `${prefix}${key}.`, acc);
    else if (Array.isArray(child)) child.forEach((item, index) => acc.set(`${prefix}${key}.${index}`, String(item)));
    else acc.set(`${prefix}${key}`, String(child));
  }
  return acc;
}

const PLACEHOLDER_RE = /\{(\w+)\}/g;

function placeholders(value) {
  return [...String(value).matchAll(PLACEHOLDER_RE)].map((match) => match[1]).sort().join(',');
}

// CLDR plural categories: a target language may ship forms English lacks.
// The separator is `.` because the flattened catalog path nests the family under
// a section (`toastPending.many`), while a top-level family uses `_`.
const PLURAL_SUFFIX_RE = /^(.*)[._](zero|one|two|few|many|other)$/;

function pluralBase(key) {
  const match = PLURAL_SUFFIX_RE.exec(key);
  return match ? match[1] : null;
}

function isExtraPluralForm(key, reference) {
  const base = pluralBase(key);
  if (base === null) return false;
  return [...reference.keys()].some((referenceKey) => pluralBase(referenceKey) === base);
}

function pluralReference(reference, base, category) {
  const family = [...reference.entries()].filter(([key]) => pluralBase(key) === base);
  if (family.length === 0) return undefined;
  const exact = family.find(([key]) => key.endsWith(`_${category}`) || key.endsWith(`.${category}`));
  if (exact) return exact[1];
  const other = family.find(([key]) => key.endsWith('_other') || key.endsWith('.other'));
  if (other) return other[1];
  return family[0][1];
}

function* sourceFiles(dir, extensions) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'locales' || entry.name === 'node_modules') continue;
      yield* sourceFiles(full, extensions);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      yield full;
    }
  }
}

/**
 * Catalog keys the source names directly.
 *
 * The catalog is a typed object read through one alias (`copy.settings`), so a
 * static property access is exact. A section that is indexed dynamically
 * (`copy.swatch[name]`, `copy.about.suitePitches[slug]`) counts as read through
 * the prefix the source spelled out, which is why a parent path keeps its
 * children alive.
 */
function collectUsedKeys(referenceKeys) {
  const used = new Set();
  const files = SCAN_DIRS.flatMap((dir) => [...sourceFiles(dir, ['.ts', '.tsx'])]).sort();
  for (const file of files) {
    if (/\.test\.(ts|tsx)$/.test(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(COPY_ACCESS_RE)) {
      if (match[1]) used.add(match[1]);
    }
    // The whole catalog can also arrive through a call: `copyOf(lang).tray`
    // in the main process, or `copyOf(resolveLanguage(navigator.language))`.
    // One level of nested parentheses is enough for every call site here.
    for (const match of source.matchAll(
      /(?:copyOf|mainCopy)\((?:[^()]|\([^()]*\))*\)((?:\.[A-Za-z_$][\w$]*)+)/g,
    )) {
      used.add(match[1].slice(1));
    }

    // `const about = copy.about`, `const ui = copy.updates` and a component
    // that aliases a catalog prop (`const labels = menuLabels`) give the
    // section its own name; every `about.title` then belongs to that section.
    for (const alias of source.matchAll(
      /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:copy((?:\.[A-Za-z_$][\w$]*)+)|(?:menuLabels|copy))\s*;/g,
    )) {
      const prefix = alias[2] ? alias[2].slice(1) : '';
      used.add(prefix);
      const accessRe = prefix
        ? new RegExp(`\\b${alias[1]}((?:\\.[A-Za-z_$][\\w$]*)+)`, 'g')
        : new RegExp(`\\b${alias[1]}\\.([A-Za-z_$][\\w$]*)`, 'g');
      for (const use of source.matchAll(accessRe)) {
        used.add(prefix ? `${prefix}${use[1]}` : use[1]);
      }
    }

    // A component that takes a typed section as a prop reads it as `prop.key`,
    // which is a catalog key one level down. Register both the bare leaf and
    // the leaf under every section that the file mentions, so a `Pick<Copy,
    // 'swatch'>` prop does not look dead.
    const sections = [...source.matchAll(/Pick<Copy,\s*'([A-Za-z_$][\w$]*)'/g)].map((match) => match[1]);
    for (const match of source.matchAll(/\b(?:copy|labels)\.([A-Za-z_$][\w$]*)/g)) {
      used.add(match[1]);
      for (const section of sections) used.add(`${section}.${match[1]}`);
    }
  }
  return { used, files };
}

/** True when the source named `key` or one of its parent paths. */
function isRead(key, used) {
  if (used.has(key)) return true;
  let cut = key.lastIndexOf('.');
  while (cut !== -1) {
    if (used.has(key.slice(0, cut))) return true;
    cut = key.lastIndexOf('.', cut - 1);
  }
  return false;
}

/**
 * Two keys of the same section with the same text in every locale are a string
 * copied under a second name. Reported as a warning, never as a failure: a pair
 * can be legitimate agreement in one language that six languages tell apart.
 */
function duplicateValueProblems(catalog) {
  const duplicates = [];
  for (const [locale, values] of Object.entries(catalog)) {
    const bySection = new Map();
    for (const [key, value] of flattenValues(values)) {
      if (!value.trim()) continue;
      const cut = key.lastIndexOf('.');
      if (cut === -1) continue;
      const section = key.slice(0, cut);
      const entries = bySection.get(section) ?? [];
      entries.push([key, value]);
      bySection.set(section, entries);
    }
    for (const entries of bySection.values()) {
      const byValue = new Map();
      for (const [key, value] of entries) {
        byValue.set(value, [...(byValue.get(value) ?? []), key]);
      }
      for (const [value, keys] of byValue) {
        if (keys.length < 2) continue;
        const identicalEverywhere = keys.every((key) => LOCALES.every((other) => {
          const peer = catalog[other];
          if (!peer) return false;
          const peerValues = flattenValues(peer);
          return keys.every((otherKey) => peerValues.get(otherKey) === peerValues.get(key));
        }));
        if (identicalEverywhere) duplicates.push({ locale, value, keys: keys.sort() });
      }
    }
  }
  if (duplicates.length === 0) return;
  console.warn(`i18n:check: ${duplicates.length} value(s) appear under several keys in every locale (warning):`);
  for (const duplicate of duplicates.slice(0, 20)) {
    console.warn(`  - ${JSON.stringify(duplicate.value)}: ${duplicate.keys.join(', ')}`);
  }
  if (duplicates.length > 20) console.warn(`  ... and ${duplicates.length - 20} more`);
}

/**
 * `Intl.Locale` exposes the week data through a getter and, in newer runtimes,
 * through a method. Node 22 (the CI runtime) only has the getter, so the guard
 * reads whichever one the runtime provides instead of assuming the method.
 */
function weekInfoOf(locale) {
  if (typeof locale.getWeekInfo === 'function') return locale.getWeekInfo();
  if (locale.weekInfo) return locale.weekInfo;
  throw new TypeError('the runtime exposes no Intl.Locale week data');
}

/**
 * The registry is the only list of codes, and `weekStart` is a CLDR property of
 * the locale. Comparing it with the runtime's own answer means the table can be
 * right today and wrong after a Node update, and the guard notices.
 */
function checkWeekStart() {
  let failed = false;
  for (const code of LOCALES) {
    const entry = REGISTRY.languages[code];
    let expected;
    try {
      // The week data is why the app has no `weekStart === 'mon' ? ...` branch.
      expected = weekInfoOf(new Intl.Locale(entry.intlLocale)).firstDay === 1 ? 'monday' : 'sunday';
    } catch (error) {
      console.error(`i18n:check: cannot derive weekStart for ${code} (${entry.intlLocale}): ${error.message}`);
      recordFailure('Week start');
      failed = true;
      continue;
    }
    if (entry.weekStart !== expected) {
      console.error(
        `i18n:check: ${code} declares weekStart "${entry.weekStart}" but ${entry.intlLocale} starts on ${expected}`,
      );
      recordFailure('Week start');
      failed = true;
    }
  }
  if (failed) process.exitCode = 1;
}

/**
 * `installerLanguages` in `package.json` and the names in the registry are the
 * same list, seen by two runtimes. A language missing from one means the app
 * ships a UI the installer cannot offer, or the installer offers a language the
 * app does not have.
 */
function checkInstallerLanguages() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const configured = pkg.build?.nsis?.installerLanguages;
  if (!Array.isArray(configured) || configured.length === 0) {
    console.error('i18n:check: package.json build.nsis.installerLanguages is missing or empty');
    recordFailure('Installer language drift');
    process.exitCode = 1;
    return;
  }
  const missing = LOCALES.filter((code) => !configured.includes(code));
  const extra = configured.filter((code) => !LOCALES.includes(code));
  if (missing.length || extra.length) {
    if (missing.length) console.error(`i18n:check: installerLanguages is missing: ${missing.join(', ')}`);
    if (extra.length) console.error(`i18n:check: installerLanguages has unknown codes: ${extra.join(', ')}`);
    recordFailure('Installer language drift', missing.length + extra.length);
    process.exitCode = 1;
  }
  // The registry promises electron-builder can name every entry; a name it
  // cannot resolve aborts makensis after packaging, so the tables of
  // electron-builder itself decide what a valid code and NSIS name are.
  let langs;
  try {
    langs = require('app-builder-lib/out/util/langs');
  } catch (error) {
    console.error('i18n:check: cannot load the electron-builder language tables:', error);
    recordFailure('Installer language drift');
    process.exitCode = 1;
    return;
  }
  const unknownNames = LOCALES.filter((code) => {
    const withRegion = langs.toLangWithRegion(String(code).replace('-', '_'));
    if (langs.lcid[withRegion] == null) return true;
    const expected = code === 'pt' ? 'PortugueseBR' : langs.langIdToName[code];
    return !expected || REGISTRY.languages[code].nsisLanguage !== expected;
  });
  if (unknownNames.length) {
    console.error(`i18n:check: NSIS language names electron-builder cannot resolve: ${unknownNames.join(', ')}`);
    recordFailure('Installer language drift', unknownNames.length);
    process.exitCode = 1;
  }
}

/**
 * The tray menu and the pin tip render in their own windows, which load the
 * main-process dictionary from the state push. The guard checks that the
 * sections they read still exist in every catalog, so renaming `tray` or
 * `pinTip` in `en.json` fails here instead of leaving a blank popup.
 */
function checkSecondarySections(reference) {
  const required = ['tray', 'pinTip'];
  const missing = required.filter((section) => !(section in reference));
  if (missing.length) {
    console.error(`i18n:check: ${DEFAULT_LOCALE}.json is missing the tray section(s): ${missing.join(', ')}`);
    recordFailure('Tray catalog');
    process.exitCode = 1;
  }
}

function main() {
  const catalog = {};
  for (const locale of LOCALES) {
    const file = path.join(localesDir, `${locale}.json`);
    try {
      catalog[locale] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      console.error(`i18n:check: cannot parse ${locale}.json: ${error.message}`);
      recordFailure('Missing catalogs', 1);
      process.exitCode = 1;
    }
  }

  const reference = catalog[DEFAULT_LOCALE];
  if (!reference || flatten(reference).size === 0) {
    console.error(`i18n:check: ${DEFAULT_LOCALE}.json is empty, so nothing was checked`);
    process.exitCode = 1;
    return;
  }

  const referenceValues = flattenValues(reference);
  const referenceKeys = new Set(referenceValues.keys());

  const { used, files } = collectUsedKeys(referenceKeys);
  if (used.size === 0 || files.length === 0) {
    console.error(
      'i18n:check: no catalog key is read under src/, electron/ or shared/. ' +
        'The renderer moved or the access pattern changed, so the guard checked nothing.',
    );
    process.exitCode = 1;
    return;
  }

  checkSecondarySections(reference);

  for (const locale of Object.keys(catalog)) {
    const values = flattenValues(catalog[locale]);
    const available = new Set(values.keys());

    const missing = [...referenceKeys].filter((key) => !available.has(key)).sort();
    if (missing.length > 0) {
      console.error(`i18n:check: ${missing.length} key(s) missing in ${locale}.json:`);
      for (const key of missing.slice(0, 40)) console.error(`  - ${key}`);
      recordFailure('Missing keys', missing.length);
      process.exitCode = 1;
    } else {
      console.log(`i18n:check: ${locale}.json covers all ${referenceKeys.size} keys`);
    }

    if (locale !== DEFAULT_LOCALE) {
      const orphaned = [...available]
        .filter((key) => !referenceKeys.has(key) && !isExtraPluralForm(key, referenceValues))
        .sort();
      if (orphaned.length > 0) {
        console.error(`i18n:check: ${orphaned.length} orphaned key(s) in ${locale}.json:`);
        for (const key of orphaned.slice(0, 40)) console.error(`  - ${key}`);
        recordFailure('Orphaned keys', orphaned.length);
        process.exitCode = 1;
      }
    }
  }

  // Placeholders and empties are compared in every catalog, English included:
  // a translation that drops `{count}` renders a literal brace.
  for (const locale of Object.keys(catalog)) {
    const values = flattenValues(catalog[locale]);
    const empty = [...values.entries()].filter(([, value]) => value === '').map(([key]) => key);
    if (empty.length > 0) {
      console.error(`i18n:check: ${empty.length} empty value(s) in ${locale}.json:`);
      for (const key of empty.slice(0, 40)) console.error(`  - ${key}`);
      recordFailure('Empty values', empty.length);
      process.exitCode = 1;
    }

    const mismatched = [...values.entries()]
      .map(([key, value]) => {
        if (referenceValues.has(key)) return { key, expected: referenceValues.get(key), actual: value };
        const base = pluralBase(key);
        if (base !== null) {
          const sibling = pluralReference(referenceValues, base, key.slice(base.length + 1));
          if (sibling !== undefined) return { key, expected: sibling, actual: value };
        }
        return null;
      })
      .filter(Boolean)
      .filter((entry) => placeholders(entry.expected) !== placeholders(entry.actual));
    if (mismatched.length > 0) {
      console.error(`i18n:check: ${mismatched.length} placeholder mismatch(es) in ${locale}.json:`);
      for (const entry of mismatched.slice(0, 40)) {
        console.error(
          `  - ${entry.key}: ${DEFAULT_LOCALE} has [${placeholders(entry.expected)}], ${locale} has [${placeholders(entry.actual)}]`,
        );
      }
      recordFailure('Placeholder mismatches', mismatched.length);
      process.exitCode = 1;
    }
  }

  // Plural families come from the runtime, not a table: Spanish, French,
  // Italian and Portuguese select `many` at a million, and a family that only
  // ships one/other would read the English form there.
  let pluralFailed = false;
  for (const locale of LOCALES) {
    const values = flattenValues(catalog[locale] ?? {});
    const keys = [...values.keys()];
    const families = new Set(
      keys.filter((key) => PLURAL_SUFFIX_RE.test(key)).map((key) => key.replace(PLURAL_SUFFIX_RE, '$1')),
    );
    if (families.size === 0) continue;
    const rules = new Intl.PluralRules(REGISTRY.languages[locale].intlLocale);
    for (const family of families) {
      // Every category the language can select at a reachable count must exist.
      // 0, 1, 2, 5 and the million/zero edge sample each category CLDR defines.
      const reachable = new Set([0, 1, 2, 5, 1_000_000, 2_000_000].map((sample) => rules.select(sample)));
      const present = new Set(
        keys
          .filter((key) => key.startsWith(`${family}_`) || key.startsWith(`${family}.`))
          .map((key) => key.slice(family.length + 1)),
      );
      for (const category of reachable) {
        if (!present.has(category)) {
          console.error(`i18n:check: ${locale}.json: ${family}_${category} is missing (the language selects it)`);
          recordFailure('Plural categories');
          pluralFailed = true;
        }
      }
    }
  }
  if (pluralFailed) process.exitCode = 1;

  // A key nothing reads is dead weight. It fails instead of warning, and a
  // key that is really read through a dynamic shape belongs in the curated
  // allowlist above, so a real orphan cannot hide behind a warning.
  const unused = [...referenceKeys]
    .filter((key) => !isRead(key, used) && !DYNAMIC_KEY_ALLOWLIST.has(key))
    .sort();
  if (unused.length > 0) {
    console.error(`i18n:check: ${unused.length} key(s) in ${DEFAULT_LOCALE}.json are not read by the source:`);
    for (const key of unused.slice(0, 40)) console.error(`  - ${key}`);
    if (unused.length > 40) console.error(`  ... and ${unused.length - 40} more`);
    recordFailure('Unwired keys', unused.length);
    process.exitCode = 1;
  }

  duplicateValueProblems(catalog);
  checkWeekStart();
  if (checkInlineLanguageMaps()) process.exitCode = 1;
  checkInstallerLanguages();
  printFailureSummary();
}

/**
 * A description table that lists only some of the shipped languages.
 *
 * Three apps in the suite kept a suite-app list as `{ es, en }` and read it by
 * language index, so the other shipped languages rendered undefined or fell
 * back to the app name. No key is involved, so no other check sees it.
 *
 * The rule counts languages, it does not match a shape. A correct six-language
 * table still writes `en: '…', es: '…'` on one line, so a pair match would fail
 * the fix along with the bug. Each entry is checked on its own: reading the
 * codes for a whole block passes as soon as one entry names them all, which is
 * how a partial revert slips through.
 */
// A typed table writes `: Record<…>` between the name and the initializer, so
// the annotation is skipped instead of requiring a bare `NAME = {`.
const DESC_BLOCK_RE = /\bconst\s+([A-Z_]+)\s*(?::\s*[^=\n]+)?=\s*\{/g;
const ENTRY_HEAD_RE = /([A-Za-z][\w]*)\s*:\s*\{/g;
const LANGUAGE_KEY_RE = /(?:^|[\s{,])([a-z]{2})\s*:\s*['"`]/g;

/** Index of the `}` that closes the `{` at `open`, or -1 when unbalanced. */
function closingBrace(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function checkInlineLanguageMaps() {
  const codes = LOCALES;
  const problems = [];
  for (const file of sourceFiles(srcDir, ['.ts', '.tsx'])) {
    if (/\.test\.tsx?$/.test(file)) continue;
    const relative = path.relative(root, file).split(path.sep).join('/');
    const source = fs.readFileSync(file, 'utf8');
    for (const block of source.matchAll(DESC_BLOCK_RE)) {
      const [, name] = block;
      const open = block.index + block[0].length - 1;
      const close = closingBrace(source, open);
      if (close === -1) continue;
      const body = source.slice(open + 1, close);
      for (const entry of body.matchAll(ENTRY_HEAD_RE)) {
        const entryOpen = entry.index + entry[0].length - 1;
        const entryClose = closingBrace(body, entryOpen);
        const entryBody =
          entryClose === -1 ? body.slice(entryOpen + 1) : body.slice(entryOpen + 1, entryClose);
        const present = new Set([...entryBody.matchAll(LANGUAGE_KEY_RE)].map((m) => m[1]));
        // A per-language entry names a shipped code anywhere inside it.
        if (![...present].some((code) => codes.includes(code))) continue;
        const missing = codes.filter((code) => !present.has(code));
        if (missing.length === 0) continue;
        const line = source.slice(0, open + 1 + entry.index).split('\n').length;
        problems.push(`${relative}:${line}  ${name}.${entry[1]} lacks ${missing.join(', ')}`);
      }
    }
  }
  if (problems.length === 0) return false;
  console.error(`i18n:check: ${problems.length} per-language table(s) miss a shipped language:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  recordFailure('Inline language maps', problems.length);
  return true;
}

main();
