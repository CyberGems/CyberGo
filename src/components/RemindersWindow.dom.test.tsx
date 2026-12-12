import assert from 'node:assert/strict';
import test from 'node:test';
import type { Item, PublicSettings } from '@shared/types';
import { setupDom } from '../test/dom';

const { mount, act, dom } = await setupDom();
// RemindersWindow registers Enter/Escape through ModalKeys when it loads, so
// it is imported after the DOM exists.
const { default: RemindersWindow } = await import('./RemindersWindow');
const { copyOf } = await import('../i18n');

const copy = copyOf('en');

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'item-1',
    kind: 'task',
    title: 'Buy milk',
    notes: '',
    allDay: false,
    startAt: null,
    endAt: null,
    importance: 'normal',
    color: '',
    groupId: null,
    recurrence: null,
    remindMinutes: 0,
    occurrenceAt: null,
    nextFireAt: null,
    snoozeUntil: null,
    alertKey: null,
    completedAt: null,
    deletedAt: null,
    remoteId: null,
    syncRev: 0,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

const settings = {
  language: 'en',
  theme: 'cybergo',
  lockLevel: 'hard',
  reminderAlwaysOnTop: true,
  passwordHint: '',
  authMethod: 'password',
} as unknown as PublicSettings;

const task = item({ id: 'task-1', kind: 'task', title: 'Pay rent', occurrenceAt: '2026-01-01T10:00:00' });
const event = item({ id: 'event-1', kind: 'event', title: 'Standup', occurrenceAt: '2026-01-02T10:00:00' });

function createApi(items: Item[]) {
  const calls: string[] = [];
  const api = {
    dueReminders: async () => items,
    getBootstrap: async () => ({ settings, locked: false, hasPassword: false }),
    onDataChanged: () => () => {},
    onReminderUpdate: () => () => {},
    onReminderPreview: () => () => {},
    dismissAll: async () => { calls.push('dismissAll'); },
    snooze: async (id: string, minutes: number) => { calls.push(`snooze:${id}:${minutes}`); },
    snoozeTomorrow: async (id: string) => { calls.push(`tomorrow:${id}`); },
    openItem: async (id: string) => { calls.push(`open:${id}`); },
    dismiss: async (id: string) => { calls.push(`dismiss:${id}`); },
    completeItem: async (id: string) => { calls.push(`complete:${id}`); },
    deleteItem: async (id: string) => { calls.push(`delete:${id}`); },
    setAlwaysOnTop: async (value: boolean) => { calls.push(`onTop:${value}`); },
    isMaximized: async () => false,
    onMaximized: () => () => {},
  };
  (dom.window as unknown as { cyberGoAPI: unknown }).cyberGoAPI = api;
  return calls;
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function render(items: Item[] = [task, event]) {
  const calls = createApi(items);
  const view = await mount(<RemindersWindow />);
  await flush();
  return { view, calls };
}

function rows() {
  return Array.from(document.querySelectorAll<HTMLElement>('.reminder-row'));
}

function selectedIds() {
  return rows().filter((row) => row.classList.contains('selected')).map((row) => row.dataset.id);
}

function row(id: string) {
  return document.querySelector<HTMLElement>(`.reminder-row[data-id="${id}"]`)!;
}

async function press(key: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

async function click(target: HTMLElement, init: MouseEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, ...init }));
  });
}

test('the reminders are listed and the first one starts selected', async () => {
  const { view } = await render();
  assert.deepEqual(rows().map((node) => node.dataset.id), ['task-1', 'event-1']);
  assert.deepEqual(selectedIds(), ['task-1']);
  assert.equal(document.querySelector('.reminder-inspector-title')?.textContent, 'Pay rent');
  await view.unmount();
});

test('the arrows move the selection', async () => {
  const { view } = await render();
  await press('ArrowDown');
  assert.deepEqual(selectedIds(), ['event-1']);
  assert.equal(document.querySelector('.reminder-inspector-title')?.textContent, 'Standup');
  await press('ArrowUp');
  assert.deepEqual(selectedIds(), ['task-1']);
  await view.unmount();
});

test('Delete dismisses the selected reminder', async () => {
  const { view, calls } = await render();
  await press('Delete');
  assert.deepEqual(calls, ['dismiss:task-1']);
  await view.unmount();
});

test('Enter opens the selected reminder', async () => {
  const { view, calls } = await render();
  await press('Enter');
  assert.deepEqual(calls, ['open:task-1']);
  await view.unmount();
});

test('a click selects a row and Ctrl+click adds another', async () => {
  const { view } = await render();
  await click(row('event-1'));
  assert.deepEqual(selectedIds(), ['event-1']);
  await click(row('task-1'), { ctrlKey: true });
  assert.deepEqual(selectedIds().sort(), ['event-1', 'task-1']);
  await view.unmount();
});

test('the filter chips narrow the list', async () => {
  const { view } = await render();
  const chip = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('.chip')).find((node) => node.textContent === label)!;
  await click(chip(copy.filterTasks));
  assert.deepEqual(rows().map((node) => node.dataset.id), ['task-1']);
  await click(chip(copy.filterEvents));
  assert.deepEqual(rows().map((node) => node.dataset.id), ['event-1']);
  await click(chip(copy.filterAll));
  assert.equal(rows().length, 2);
  await view.unmount();
});

test('the header button selects everything and clears it', async () => {
  const { view } = await render();
  const header = () => document.querySelector<HTMLButtonElement>('.reminder-head-actions button')!;
  await click(header());
  assert.deepEqual(selectedIds().sort(), ['event-1', 'task-1']);
  assert.equal(header().getAttribute('aria-label'), copy.clearSelection);
  await click(header());
  assert.deepEqual(selectedIds(), []);
  await view.unmount();
});

test('the row dismiss button dismisses that reminder', async () => {
  const { view, calls } = await render();
  const button = row('event-1').querySelector<HTMLButtonElement>(`.row-action[aria-label="${copy.dismiss}"]`)!;
  await click(button);
  assert.deepEqual(calls, ['dismiss:event-1']);
  await view.unmount();
});

test('the right click menu acts on the reminder', async () => {
  const { view, calls } = await render();
  await act(async () => {
    row('event-1').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  });
  const menu = document.querySelector('.reminder-context-menu');
  assert.notEqual(menu, null);
  const dismiss = Array.from(menu!.querySelectorAll<HTMLElement>('.text-context-menu-item'))
    .find((node) => node.textContent === copy.dismiss)!;
  await click(dismiss);
  assert.deepEqual(calls, ['dismiss:event-1']);
  await view.unmount();
});
