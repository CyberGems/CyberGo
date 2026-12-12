import assert from 'node:assert/strict';
import test from 'node:test';
import type { Bootstrap, Item, PublicSettings } from '@shared/types';
import { setupDom } from './test/dom';

const { mount, act, flushFrames, dom } = await setupDom();
const { copyOf } = await import('./i18n');

const copy = copyOf('en');

function item(id: string, title: string, at: string): Item {
  return {
    id,
    kind: 'task',
    title,
    notes: '',
    allDay: false,
    startAt: null,
    endAt: null,
    importance: 'normal',
    color: '',
    groupId: null,
    recurrence: null,
    remindMinutes: 0,
    occurrenceAt: at,
    nextFireAt: null,
    snoozeUntil: null,
    alertKey: null,
    completedAt: null,
    deletedAt: null,
    remoteId: null,
    syncRev: 0,
    createdAt: '',
    updatedAt: '',
  };
}

const settings: PublicSettings = {
  theme: 'cybergo',
  tint: 'teal',
  language: 'en',
  soundEnabled: false,
  soundPath: '',
  lockLevel: 'hard',
  lockOnLaunch: false,
  autobackup: false,
  autobackupKeep: 3,
  openAtLogin: false,
  reminderAlwaysOnTop: true,
  reminderDisplayId: 0,
  reminderDisplayBounds: null,
  reminderPosition: 'bottom-right',
  passwordHint: '',
  authMethod: 'password',
  accessLogEnabled: false,
  onboardingDone: true,
};

const boot: Bootstrap = {
  items: [item('a', 'Alpha', '2026-01-01T10:00:00'), item('b', 'Beta', '2026-01-02T10:00:00')],
  groups: [],
  settings,
  locked: false,
  hasPassword: false,
  recovery: null,
};

/**
 * The whole preload API. Unknown members answer like the real ones: a
 * subscription returns its unsubscribe, a list returns an empty array and
 * everything else resolves.
 */
function createApi() {
  const base: Record<string, unknown> = {
    getBootstrap: async () => boot,
    getAppInfo: async () => ({
      version: '0.0.0',
      electron: '',
      chrome: '',
      node: '',
      platform: 'win32',
      arch: 'x64',
      osRelease: '',
    }),
  };
  const api = new Proxy(base, {
    get(target, prop) {
      if (typeof prop === 'symbol' || prop in target) return Reflect.get(target, prop);
      const name = String(prop);
      return () => {
        if (name.startsWith('on')) return () => {};
        if (name.startsWith('list')) return Promise.resolve([]);
        return Promise.resolve(undefined);
      };
    },
  });
  (dom.window as unknown as { cyberGoAPI: unknown }).cyberGoAPI = api;
}

async function render() {
  createApi();
  localStorage.clear();
  const { default: App } = await import('./App');
  const view = await mount(<App />);
  await flushFrames();
  return view;
}

function rows() {
  return Array.from(document.querySelectorAll<HTMLElement>('.row'));
}

function selectedRows() {
  return rows().filter((row) => row.classList.contains('selected')).map((row) => row.getAttribute('data-id'));
}

function press(key: string) {
  return act(async () => {
    document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

test('the table keeps its selection while a dialog owns the keyboard', async () => {
  const view = await render();
  assert.equal(rows().length, 2);

  await press('ArrowDown');
  assert.deepEqual(selectedRows(), ['a']);

  const settingsButton = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.settings}"]`)!;
  await act(async () => {
    settingsButton.click();
  });
  await flushFrames();
  assert.notEqual(document.querySelector('[role="dialog"]'), null);

  await press('ArrowDown');
  assert.deepEqual(selectedRows(), ['a']);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('[role="dialog"]'), null);

  await press('ArrowDown');
  assert.deepEqual(selectedRows(), ['b']);
  await view.unmount();
});
