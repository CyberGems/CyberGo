import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { analyze, checkScript, resolveLanguages } from './check-installer-langs.mjs';

const require = createRequire(import.meta.url);
const langs = require('app-builder-lib/out/util/langs');
const shipped = ['en', 'es', 'de', 'fr', 'it', 'pt'];

test('every shipped language resolves to an LCID and an NSIS name', () => {
  const { problems, resolved } = resolveLanguages(shipped, shipped, langs);
  assert.deepEqual(problems, []);
  assert.equal(resolved.size, shipped.length);
  assert.equal(resolved.get('en').lcid, '1033');
  assert.equal(resolved.get('pt').withRegion, 'pt_BR');
});

test('a code that is not shipped is reported', () => {
  const { problems } = resolveLanguages(['en', 'xx'], shipped, langs);
  assert.ok(problems.some((problem) => problem.includes('"xx" is not a shipped UI language')));
});

test('a missing installer language is reported by analyze', () => {
  const { problems } = analyze({
    configured: ['en', 'es', 'de', 'fr', 'it'],
    shippedCodes: shipped,
    nsh: '',
    langs,
    displayLanguageSelector: true,
  });
  assert.ok(problems.some((problem) => problem.includes('does not ship every UI language')));
});

test('the language selector cannot be silently disabled', () => {
  const { problems } = analyze({
    configured: shipped,
    shippedCodes: shipped,
    nsh: '',
    langs,
    displayLanguageSelector: false,
  });
  assert.ok(problems.some((problem) => problem.includes('displayLanguageSelector')));
});

test('a referenced LangString needs every configured LCID', () => {
  const nsh = [
    'LangString instFoo 1033 "Hello"',
    'Section',
    '  DetailPrint "$(instFoo)"',
    'SectionEnd',
  ].join('\n');
  const expected = new Map([['1033', 'en_US'], ['3082', 'es_ES']]);
  const problems = checkScript(nsh, expected);
  assert.ok(problems.some((problem) => problem.includes('3082')));
});

test('an unreferenced LangString is reported', () => {
  const nsh = 'LangString instBar 1033 "Hello"';
  const expected = new Map([['1033', 'en_US']]);
  const problems = checkScript(nsh, expected);
  assert.ok(problems.some((problem) => problem.includes('never referenced')));
});
