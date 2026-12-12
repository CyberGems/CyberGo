import assert from 'node:assert/strict';
import test from 'node:test';
import type { Item } from '@shared/types';
import { setupDom } from '../test/dom';

const { mount, act, flushFrames, dom } = await setupDom();
// The Escape/Enter listener is registered on the window when ModalKeys loads,
// so the palette is imported after the DOM exists.
const { default: CommandPalette } = await import('./CommandPalette');
const { copyOf } = await import('../i18n');

const copy = copyOf('en');

// jsdom does not implement scrollIntoView, which the palette uses to keep the
// highlighted row in sight.
dom.window.Element.prototype.scrollIntoView = () => {};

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

type Handlers = {
  onClose: () => void;
  onOpenItem: (item: Item) => void;
  onNew: (kind: 'event' | 'task') => void;
  onGoFilter: (filter: string) => void;
  onShowReminders: () => void;
  onLock: () => void;
  onOpenSettings: () => void;
};

function handlers(overrides: Partial<Handlers> = {}): Handlers {
  return {
    onClose: () => {},
    onOpenItem: () => {},
    onNew: () => {},
    onGoFilter: () => {},
    onShowReminders: () => {},
    onLock: () => {},
    onOpenSettings: () => {},
    ...overrides,
  };
}

async function render(h: Handlers, items: Item[] = []) {
  const view = await mount(
    <CommandPalette copy={copy} lang="en" items={items} {...h} />,
  );
  await flushFrames();
  return view;
}

function input() {
  return document.querySelector('.palette input') as HTMLInputElement;
}

function rows() {
  return Array.from(document.querySelectorAll<HTMLElement>('.palette-row'));
}

function selectedLabel() {
  return document.querySelector('.palette-row.selected .subject')?.textContent;
}

function type(value: string) {
  const inputEl = input();
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!;
  return act(async () => {
    setter.call(inputEl, value);
    inputEl.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function press(key: string, target: HTMLElement = document.body) {
  return act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

test('the empty query lists the actions and the filters', async () => {
  const view = await render(handlers());
  assert.equal(rows().length, 14);
  assert.equal(rows()[0].textContent, `${copy.newItem}: ${copy.event}`);
  await view.unmount();
});

test('Enter runs the highlighted row and closes the palette', async () => {
  const calls: string[] = [];
  const view = await render(handlers({
    onNew: (kind) => calls.push(`new:${kind}`),
    onClose: () => calls.push('close'),
  }));
  await press('Enter');
  await view.unmount();
  assert.deepEqual(calls, ['new:event', 'close']);
});

test('the arrow moves the highlight before Enter runs it', async () => {
  const calls: string[] = [];
  const view = await render(handlers({ onNew: (kind) => calls.push(`new:${kind}`) }));
  await press('ArrowDown', input());
  await press('Enter');
  await view.unmount();
  assert.deepEqual(calls, ['new:task']);
});

test('Escape closes the palette', async () => {
  const calls: string[] = [];
  const view = await render(handlers({ onClose: () => calls.push('close') }));
  await press('Escape');
  await view.unmount();
  assert.deepEqual(calls, ['close']);
});

test('a new query filters the rows and restarts the highlight', async () => {
  const view = await render(handlers());
  await press('ArrowDown', input());
  await press('ArrowDown', input());
  assert.notEqual(selectedLabel(), rows()[0].textContent);
  await type('next');
  assert.equal(rows().length, 2);
  assert.equal(selectedLabel(), copy.next7);
  await view.unmount();
});

test('an item that matches the query opens from its row', async () => {
  const opened: Item[] = [];
  const view = await render(
    handlers({ onOpenItem: (found) => opened.push(found), onClose: () => {} }),
    [item()],
  );
  await type('milk');
  assert.equal(rows().length, 1);
  await act(async () => {
    rows()[0].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await view.unmount();
  assert.equal(opened[0]?.title, 'Buy milk');
});

test('a query without matches shows the empty message', async () => {
  const view = await render(handlers());
  await type('zzz');
  assert.equal(rows().length, 0);
  assert.equal(document.querySelector('.palette-empty')?.textContent, copy.cmdEmpty);
  await view.unmount();
});
