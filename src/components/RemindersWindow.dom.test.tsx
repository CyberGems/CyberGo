import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_SNOOZE_MINUTES } from '@shared/schedule';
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
  let preview: ((payload: { items: Item[]; settings: PublicSettings }) => void) | null = null;
  let dataChanged: (() => void) | null = null;
  const api = {
    dueReminders: async () => items,
    getBootstrap: async () => ({ settings, locked: false, hasPassword: false }),
    onDataChanged: (callback: () => void) => { dataChanged = callback; return () => {}; },
    onReminderUpdate: () => () => {},
    onReminderPreview: (callback: typeof preview) => { preview = callback; return () => {}; },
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
  return {
    calls,
    preview: (payload: { items: Item[]; settings: PublicSettings }) => preview!(payload),
    dataChanged: () => dataChanged!(),
  };
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function render(items: Item[] = [task, event]) {
  const api = createApi(items);
  const view = await mount(<RemindersWindow />);
  await flush();
  return { view, ...api };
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

test('Shift+F10 opens the focused reminder menu and Escape restores focus', async () => {
  const { view } = await render();
  const target = row('event-1');
  target.focus();
  const openEvent = new dom.window.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
  await act(async () => {
    target.dispatchEvent(openEvent);
  });
  assert.equal(openEvent.defaultPrevented, true);
  const menu = document.querySelector('.reminder-context-menu');
  assert.ok(menu);
  const first = document.activeElement;
  assert.equal(first?.getAttribute('role'), 'menuitem');
  await act(async () => {
    first!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  });
  assert.notEqual(document.activeElement, first);
  await act(async () => {
    document.activeElement!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(document.querySelector('.reminder-context-menu'), null);
  assert.equal(document.activeElement, target);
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

test('a preview shows its banner and survives a real reload', async () => {
  const { view, preview, dataChanged } = await render();
  const previewItems = [
    item({ id: 'preview-1', title: 'Demo reminder', occurrenceAt: '2026-01-03T10:00:00' }),
    item({ id: 'preview-2', title: 'Another demo', occurrenceAt: '2026-01-04T10:00:00' }),
  ];
  await act(async () => {
    preview({ items: previewItems, settings });
  });
  assert.notEqual(document.querySelector('.reminder-preview-banner'), null);
  assert.deepEqual(rows().map((node) => node.dataset.id), ['preview-1', 'preview-2']);
  assert.deepEqual(selectedIds(), ['preview-1']);
  // The keyboard selection is off during a preview.
  await press('ArrowDown');
  assert.deepEqual(selectedIds(), ['preview-1']);
  // The row actions are off as well.
  assert.equal(row('preview-1').querySelector<HTMLButtonElement>('.row-action')?.disabled, true);
  // A real reload does not overwrite the preview.
  await act(async () => {
    dataChanged();
  });
  await flush();
  assert.deepEqual(rows().map((node) => node.dataset.id), ['preview-1', 'preview-2']);
  await view.unmount();
});

async function openSnooze() {
  const footer = Array.from(document.querySelectorAll<HTMLElement>('.reminder-summary-actions .btn'))
    .find((node) => node.textContent?.includes(copy.snoozeAll))!;
  await click(footer);
  assert.notEqual(document.querySelector('.snooze-menu'), null);
  return {
    input: document.querySelector<HTMLInputElement>('.snooze-menu-custom input')!,
    select: document.querySelector<HTMLSelectElement>('.snooze-menu-custom select')!,
  };
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!;
  return act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function choose(select: HTMLSelectElement, value: string) {
  return act(async () => {
    select.value = value;
    select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
}

test('a snooze preset applies to every reminder and closes the menu', async () => {
  const { view, calls } = await render();
  await openSnooze();
  const ten = Array.from(document.querySelectorAll<HTMLElement>('.snooze-menu-item'))
    .find((node) => node.textContent === copy.min10)!;
  await click(ten);
  assert.deepEqual(calls, ['snooze:task-1:10', 'snooze:event-1:10']);
  assert.equal(document.querySelector('.snooze-menu'), null);
  await view.unmount();
});

test('the custom amount uses the chosen unit', async () => {
  const { view, calls } = await render();
  const { input, select } = await openSnooze();
  await choose(select, 'minutes');
  await typeInto(input, '2');
  await click(document.querySelector<HTMLElement>('.snooze-menu-apply')!);
  assert.deepEqual(calls, ['snooze:task-1:2', 'snooze:event-1:2']);
  await view.unmount();
});

test('the amount is clamped to the maximum and never becomes NaN', async () => {
  const { view } = await render();
  const { input, select } = await openSnooze();
  await choose(select, 'minutes');
  await typeInto(input, '999999999');
  assert.equal(input.value, String(MAX_SNOOZE_MINUTES));
  await typeInto(input, '');
  assert.equal(input.value, '1');
  await view.unmount();
});

test('a press outside closes the snooze menu', async () => {
  const { view } = await render();
  await openSnooze();
  await act(async () => {
    document.body.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true }));
  });
  assert.equal(document.querySelector('.snooze-menu'), null);
  await view.unmount();
});

function confirmDialog() {
  const title = document.querySelector('#reminder-confirm-title');
  return title ? (title.closest('.modal') as HTMLElement) : null;
}

async function openConfirm() {
  const dismissAll = Array.from(document.querySelectorAll<HTMLElement>('.reminder-summary-actions .btn'))
    .find((node) => node.textContent?.includes(copy.dismissAll))!;
  await click(dismissAll);
  await flush();
  assert.notEqual(confirmDialog(), null);
  return confirmDialog()!;
}

test('the more menu offers the snooze and the dismiss of everything', async () => {
  const { view } = await render();
  const more = document.querySelector<HTMLButtonElement>(`.head-action[aria-label="${copy.moreActions}"]`)!;
  await click(more);
  const items = Array.from(document.querySelectorAll<HTMLElement>('.reminder-more-menu .text-context-menu-item'));
  assert.deepEqual(items.map((node) => node.textContent), [copy.snoozeAll, copy.dismissAll]);
  await click(items[1]);
  await flush();
  assert.equal(document.querySelector('#reminder-confirm-title')?.textContent, copy.confirmDismissAllTitle);
  await view.unmount();
});

test('Escape and the backdrop close the confirmation', async () => {
  const { view } = await render();
  await openConfirm();
  await press('Escape');
  assert.equal(confirmDialog(), null);

  await openConfirm();
  await act(async () => {
    confirmDialog()!.parentElement!.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true }));
  });
  assert.equal(confirmDialog(), null);
  await view.unmount();
});

test('the confirmation dismisses every reminder from its button', async () => {
  const { view, calls } = await render();
  const dialog = await openConfirm();
  const action = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.row-actions .btn')).at(-1)!;
  await click(action);
  await flush();
  assert.deepEqual(calls, ['dismissAll']);
  assert.equal(confirmDialog(), null);
  await view.unmount();
});

test('Enter confirms the dismiss of everything', async () => {
  const { view, calls } = await render();
  await openConfirm();
  await press('Enter');
  await flush();
  // Regression: the list behind the modal used to open the selected item on
  // the same Enter that confirmed the dismiss.
  assert.deepEqual(calls, ['dismissAll']);
  assert.equal(confirmDialog(), null);
  await view.unmount();
});

test('the list shortcuts are off while a menu owns the keyboard', async () => {
  const { view, calls } = await render();
  await openSnooze();
  await press('ArrowDown');
  assert.deepEqual(selectedIds(), ['task-1']);
  await press('Delete');
  assert.deepEqual(calls, []);
  await view.unmount();
});

function stubRowRects() {
  rows().forEach((node, index) => {
    node.getBoundingClientRect = () => rect(0, index * 30, 200, 30);
  });
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

test('a drag selects the rows it touches and swallows the closing click', async () => {
  const { view } = await render();
  stubRowRects();
  const list = document.querySelector<HTMLElement>('.reminder-list')!;
  await act(async () => {
    list.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 5, clientY: 5 }));
  });
  await act(async () => {
    document.dispatchEvent(new dom.window.MouseEvent('mousemove', { bubbles: true, clientX: 5, clientY: 40 }));
  });
  assert.notEqual(document.querySelector('.drag-marquee'), null);
  await act(async () => {
    document.dispatchEvent(new dom.window.MouseEvent('mouseup', { bubbles: true }));
  });
  assert.equal(document.querySelector('.drag-marquee'), null);
  assert.deepEqual(selectedIds().sort(), ['event-1', 'task-1']);

  // The click that ends the drag must not reset the selection.
  await click(row('task-1'));
  assert.deepEqual(selectedIds().sort(), ['event-1', 'task-1']);
  await view.unmount();
});
