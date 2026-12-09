import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseNotesHighlights } from './releaseNotes';

test('previews the matching language and excludes release-page instructions', () => {
  const body = [
    '## Release Notes',
    '<!-- Release template instructions -->',
    '- 🔄 **Faster** [search](https://example.invalid)',
    '<details>',
    '<summary><b>🇪🇸 Español</b></summary>',
    '- 🔄 **Búsqueda** más rápida',
    '### ℹ️ Antes de instalar',
    '- Instrucciones de instalación',
    '</details>',
    '### 📦 Downloads & Packages',
    '- Installer',
  ].join('\n');
  assert.deepEqual(releaseNotesHighlights(body, 'en'), ['Faster search']);
  assert.deepEqual(releaseNotesHighlights(body, 'es'), ['Búsqueda más rápida']);
});

test('falls back to the available language and returns every highlight', () => {
  assert.deepEqual(releaseNotesHighlights(undefined, 'es'), []);
  assert.deepEqual(releaseNotesHighlights('### Notes\n- A\n- B\n- B\n- C\n- D\n- E', 'es'), ['A', 'B', 'C', 'D', 'E']);
});
