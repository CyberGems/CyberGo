import assert from 'node:assert/strict';
import test from 'node:test';
import { LOGIN_ITEM_NAME, loginItemArgs, loginItemEnabledFromOs, reconcileOpenAtLogin, startsHidden } from './startup';

test('a launch from the login item starts hidden', () => {
  assert.equal(startsHidden(['C:\\CyberGo\\CyberGo.exe', '--hidden']), true);
});

test('a manual launch shows the window', () => {
  assert.equal(startsHidden(['C:\\CyberGo\\CyberGo.exe']), false);
  assert.equal(startsHidden([]), false);
});

test('the login item carries the hidden flag only when the app starts minimized', () => {
  assert.deepEqual(loginItemArgs('C:\\project', true, true), ['--hidden']);
  assert.deepEqual(loginItemArgs('C:\\project', true, false), []);
  assert.deepEqual(loginItemArgs('C:\\project', false, true), ['C:\\project', '--hidden']);
  assert.deepEqual(loginItemArgs('C:\\project', false, false), ['C:\\project']);
});

test('the OS login registration only counts the app entry when it is enabled', () => {
  assert.equal(loginItemEnabledFromOs(undefined), false);
  assert.equal(loginItemEnabledFromOs([]), false);
  assert.equal(loginItemEnabledFromOs([{ name: 'another-app', enabled: true }]), false);
  assert.equal(loginItemEnabledFromOs([{ name: LOGIN_ITEM_NAME, enabled: false }]), false);
  assert.equal(loginItemEnabledFromOs([{ name: LOGIN_ITEM_NAME, enabled: true }]), true);
  assert.equal(loginItemEnabledFromOs([
    { name: 'another-app', enabled: false },
    { name: LOGIN_ITEM_NAME, enabled: true },
  ]), true);
});

test('saved startup state reconciles to the OS registration in both directions', () => {
  assert.deepEqual(reconcileOpenAtLogin(false, [{ name: LOGIN_ITEM_NAME, enabled: true }]), {
    openAtLogin: true,
    changed: true,
  });
  assert.deepEqual(reconcileOpenAtLogin(true, []), {
    openAtLogin: false,
    changed: true,
  });
  assert.deepEqual(reconcileOpenAtLogin(true, [{ name: LOGIN_ITEM_NAME, enabled: false }]), {
    openAtLogin: false,
    changed: true,
  });
  assert.deepEqual(reconcileOpenAtLogin(true, [{ name: LOGIN_ITEM_NAME, enabled: true }]), {
    openAtLogin: true,
    changed: false,
  });
  assert.deepEqual(reconcileOpenAtLogin(false, []), {
    openAtLogin: false,
    changed: false,
  });
});
