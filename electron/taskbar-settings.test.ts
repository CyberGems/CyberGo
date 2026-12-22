import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import {
  openTaskbarIconSettings,
  resolveOpenTaskbarSettingsExe,
  TASKBAR_SETTINGS_URI,
  type OpenTaskbarSettingsOptions,
} from './taskbar-settings';

const baseOptions = (overrides: Partial<OpenTaskbarSettingsOptions> = {}): OpenTaskbarSettingsOptions => ({
  platform: 'win32',
  packaged: true,
  resourcesPath: 'C:/Program Files/CyberGo/resources',
  appPath: 'C:/app',
  mainDirectory: 'C:/app/dist-electron',
  openExternal: () => {},
  exists: () => true,
  ...overrides,
});

test('the packaged helper resolves from extraResources', () => {
  const resolved = resolveOpenTaskbarSettingsExe(true, 'C:/res', 'C:/app', 'C:/app/dist-electron', () => true);
  assert.equal(resolved, path.join('C:/res', 'open-taskbar-settings.exe'));
});

test('the development helper resolves from the project electron folder', () => {
  const resolved = resolveOpenTaskbarSettingsExe(
    false,
    'C:/res',
    'C:/app',
    'C:/app/dist-electron',
    (candidate) => candidate === path.join('C:/app', 'electron', 'open-taskbar-settings.exe'),
  );
  assert.equal(resolved, path.join('C:/app', 'electron', 'open-taskbar-settings.exe'));
});

test('a missing helper resolves to null', () => {
  assert.equal(resolveOpenTaskbarSettingsExe(true, 'C:/res', 'C:/app', 'C:/app/dist-electron', () => false), null);
});

test('the helper is spawned detached with no window', async () => {
  const calls: Array<{ command: string; options: unknown }> = [];
  let unrefCalled = false;
  const spawnHelper = ((command: string, _args: readonly string[], options: unknown) => {
    calls.push({ command, options });
    return {
      once: () => {},
      unref: () => { unrefCalled = true; },
    } as never;
  }) as OpenTaskbarSettingsOptions['spawnHelper'];
  let openedUri: string | null = null;
  const method = await openTaskbarIconSettings(baseOptions({
    spawnHelper,
    openExternal: (uri) => { openedUri = uri; },
  }));

  assert.equal(method, 'native');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, path.join('C:/Program Files/CyberGo/resources', 'open-taskbar-settings.exe'));
  assert.deepEqual(calls[0].options, { detached: true, stdio: 'ignore', windowsHide: true });
  assert.equal(unrefCalled, true);
  assert.equal(openedUri, null);
});

test('a helper spawn error falls back to the settings URI', async () => {
  let errorHandler: (() => void) | null = null;
  let openedUri: string | null = null;
  const spawnHelper = (() => ({
    once: (event: string, handler: () => void) => {
      if (event === 'error') errorHandler = handler;
    },
    unref: () => {},
  }) as never) as OpenTaskbarSettingsOptions['spawnHelper'];

  const method = await openTaskbarIconSettings(baseOptions({
    spawnHelper,
    openExternal: (uri) => { openedUri = uri; },
  }));
  assert.equal(method, 'native');
  assert.ok(errorHandler);
  (errorHandler as () => void)();
  assert.equal(openedUri, TASKBAR_SETTINGS_URI);
});

test('a missing helper falls back to the settings URI', async () => {
  let openedUri: string | null = null;
  const method = await openTaskbarIconSettings(baseOptions({
    exists: () => false,
    openExternal: (uri) => { openedUri = uri; },
  }));
  assert.equal(method, 'uri');
  assert.equal(openedUri, TASKBAR_SETTINGS_URI);
});

test('a synchronous spawn failure falls back to the settings URI', async () => {
  let openedUri: string | null = null;
  const method = await openTaskbarIconSettings(baseOptions({
    spawnHelper: (() => { throw new Error('spawn failed'); }) as never,
    openExternal: (uri) => { openedUri = uri; },
  }));
  assert.equal(method, 'uri');
  assert.equal(openedUri, TASKBAR_SETTINGS_URI);
});

test('non-Windows platforms go straight to the settings URI', async () => {
  let openedUri: string | null = null;
  const method = await openTaskbarIconSettings(baseOptions({
    platform: 'linux',
    openExternal: (uri) => { openedUri = uri; },
  }));
  assert.equal(method, 'uri');
  assert.equal(openedUri, TASKBAR_SETTINGS_URI);
});
