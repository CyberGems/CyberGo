import assert from 'node:assert/strict';
import test from 'node:test';
import { copyOf } from '../i18n';
import {
  SETTINGS_SEARCH_ENTRIES,
  getSettingsSearchTokens,
  matchSettingsSearch,
  normalizeSettingsSearchText,
  settingsSearchResultsText,
  settingsTextMatchesTokens,
  type SettingsSearchContext,
} from './settingsSearch';

const en = copyOf('en');
const es = copyOf('es');

const context: SettingsSearchContext = {
  openAtLogin: true,
  hasPassword: false,
  authMethod: 'password',
  method: 'password',
  hasRecovery: false,
  accessLogEnabled: false,
};

function ids(query: string, copy = en, overrides: Partial<SettingsSearchContext> = {}) {
  return [...matchSettingsSearch(query, copy, { ...context, ...overrides }).matchedIds].sort();
}

test('normalizes accents, case and repeated whitespace', () => {
  assert.equal(normalizeSettingsSearchText('  Configuración   AUTOMÁTICA '), 'configuracion automatica');
  assert.deepEqual(getSettingsSearchTokens('  Tema tema  '), ['tema']);
  assert.deepEqual(getSettingsSearchTokens('   '), []);
});

test('requires every token and rejects blank queries', () => {
  assert.equal(settingsTextMatchesTokens('Daily automatic backup', ['daily', 'backup']), true);
  assert.equal(settingsTextMatchesTokens('Daily automatic backup', ['daily', 'window']), false);
  assert.equal(settingsTextMatchesTokens('Daily automatic backup', []), false);
});

test('search entry ids are unique', () => {
  const entryIds = SETTINGS_SEARCH_ENTRIES.map((entry) => entry.id);
  assert.equal(new Set(entryIds).size, entryIds.length);
});

test('matches localized labels with accent folding in the active language', () => {
  const result = matchSettingsSearch('automatica', es, context);
  assert.equal(result.matchedIds.has('data.autobackup'), true);
  assert.equal(result.matchedTabs.has('data'), true);
});

test('searches every tab and reports each matching tab', () => {
  const result = matchSettingsSearch('file', en, context);
  assert.deepEqual(
    [...result.matchedIds].sort(),
    ['data.actions', 'data.transfer', 'notifications.sound'],
  );
  assert.deepEqual([...result.matchedTabs].sort(), ['data', 'notifications']);
});

test('indexes labels, help text, option labels, buttons and tab names', () => {
  assert.equal(ids('language').includes('general.language'), true);
  assert.equal(ids('silver').includes('general.tint'), true);
  assert.equal(ids('accent intensity').includes('general.intensity'), true);
  assert.equal(ids('soft').includes('security.lockLevel'), true);
  assert.equal(ids('restore').includes('data.backupList'), true);
  assert.equal(ids('position').includes('notifications.display'), true);
  assert.equal(ids('history').includes('security.accessLog'), true);
  assert.equal(ids('quick setup').includes('general.welcomeGuide'), true);
  const byTab = matchSettingsSearch('backup', en, context);
  assert.equal(byTab.matchedTabs.has('data'), true);
  assert.equal(byTab.matchedTabs.has('notifications'), false);
});

test('hides entries whose control is not available', () => {
  assert.deepEqual(ids('minimized', en, { openAtLogin: false }), []);
  assert.deepEqual(ids('minimized', en, { openAtLogin: true }), ['general.startMinimized']);
});

test('follows the visible credential labels and actions', () => {
  assert.equal(ids('set password', en, { hasPassword: false, method: 'password' }).includes('security.credentials'), true);
  assert.equal(ids('remove password', en, { hasPassword: false }).includes('security.credentials'), false);
  assert.equal(ids('remove password', en, { hasPassword: true, authMethod: 'password' }).includes('security.credentials'), true);
  assert.equal(ids('current password', en, { hasPassword: false }).includes('security.credentials'), false);
  assert.equal(ids('current password', en, { hasPassword: true, authMethod: 'password' }).includes('security.credentials'), true);
  assert.equal(ids('recovery code', en, { hasRecovery: true }).includes('security.credentials'), true);
  assert.equal(ids('recovery code', en, { hasRecovery: false }).includes('security.credentials'), false);
});

test('an empty or unmatched query leaves every set empty', () => {
  const empty = matchSettingsSearch('   ', en, context);
  assert.deepEqual(empty.tokens, []);
  assert.equal(empty.matchedIds.size, 0);
  assert.equal(empty.matchedTabs.size, 0);

  const none = matchSettingsSearch('zzzz', en, context);
  assert.deepEqual(none.tokens, ['zzzz']);
  assert.equal(none.matchedIds.size, 0);
});

test('formats the result count with the catalog plural rules', () => {
  assert.equal(settingsSearchResultsText(en, 'en', 1), '1 setting found');
  assert.equal(settingsSearchResultsText(en, 'en', 2), '2 settings found');
  assert.equal(settingsSearchResultsText(es, 'es', 1), '1 ajuste encontrado');
  assert.equal(settingsSearchResultsText(es, 'es', 2), '2 ajustes encontrados');
  assert.equal(settingsSearchResultsText(es, 'es', 1_000_000), '1000000 ajustes encontrados');
  assert.equal(settingsSearchResultsText(copyOf('fr'), 'fr', 1_000_000), '1000000 paramètres trouvés');
});
