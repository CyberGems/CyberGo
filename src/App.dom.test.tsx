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
  const calls: string[] = [];
  let confirmFirstClose: (() => void) | null = null;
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
    onConfirmFirstClose: (callback: () => void) => {
      confirmFirstClose = callback;
      return () => {};
    },
    respondFirstClose: async (action: string, remember: boolean) => {
      calls.push(`close:${action}:${remember}`);
    },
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
  return { calls, confirmFirstClose: () => confirmFirstClose!() };
}

async function render() {
  const api = createApi();
  localStorage.clear();
  const { default: App } = await import('./App');
  const view = await mount(<App />);
  await flushFrames();
  return { view, ...api };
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

function click(target: HTMLElement) {
  return act(async () => {
    target.click();
  });
}

test('the table keeps its selection while a dialog owns the keyboard', async () => {
  const { view } = await render();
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

test('the palette closes with Escape and runs a row with Enter', async () => {
  const { view } = await render();
  const paletteButton = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.commandShortcut}"]`)!;

  await click(paletteButton);
  await flushFrames();
  assert.notEqual(document.querySelector('.palette'), null);
  await press('Escape');
  assert.equal(document.querySelector('.palette'), null);

  await click(paletteButton);
  await flushFrames();
  await press('Enter');
  await flushFrames();
  assert.equal(document.querySelector('.palette'), null);
  // The first row creates a new event, so its editor is what opens.
  assert.notEqual(document.querySelector('[role="dialog"]'), null);
  await view.unmount();
});

test('a double click opens the item from the table', async () => {
  const { view } = await render();
  await act(async () => {
    rows()[0].dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true }));
  });
  await flushFrames();
  const dialog = document.querySelector('[role="dialog"]');
  assert.notEqual(dialog, null);
  assert.equal(dialog!.querySelector<HTMLInputElement>('input[data-focus]')?.value, 'Alpha');
  await view.unmount();
});

test('the close-window dialog answers with the keyboard', async () => {
  const { view, calls, confirmFirstClose } = await render();

  await act(async () => {
    confirmFirstClose();
  });
  await flushFrames();
  assert.equal(document.querySelector('#close-window-title')?.textContent, copy.closeWindowTitle);
  await press('Escape');
  assert.equal(document.querySelector('#close-window-title'), null);

  await act(async () => {
    confirmFirstClose();
  });
  await flushFrames();
  await press('Enter');
  await flushFrames();
  assert.deepEqual(calls, ['close:tray:false']);

  await act(async () => {
    confirmFirstClose();
  });
  await flushFrames();
  await press(' ');
  await flushFrames();
  assert.deepEqual(calls, ['close:tray:false', 'close:quit:false']);
  await view.unmount();
});
