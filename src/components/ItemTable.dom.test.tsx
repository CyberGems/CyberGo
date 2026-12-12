import assert from 'node:assert/strict';
import test from 'node:test';
import type { Item } from '@shared/types';
import { setupDom } from '../test/dom';

const { mount, act, dom } = await setupDom();
const { default: ItemTable } = await import('./ItemTable');
const { copyOf } = await import('../i18n');

const copy = copyOf('en');

function item(id: string, title: string): Item {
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
  };
}

const items = [item('a', 'Alpha'), item('b', 'Beta')];

async function render(disabled: boolean, onSelect: (ids: string[]) => void) {
  return mount(
    <ItemTable
      copy={copy}
      lang="en"
      items={items}
      groups={[]}
      selectedIds={[]}
      onSelect={onSelect}
      onOpen={() => {}}
      sort={null}
      onSort={() => {}}
      disabled={disabled}
    />,
  );
}

function press(key: string) {
  return act(async () => {
    document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

test('the list keys are off while a dialog owns the keyboard', async () => {
  const picked: string[][] = [];
  const view = await render(true, (ids) => picked.push(ids));
  await press('ArrowDown');
  assert.deepEqual(picked, []);
  await view.unmount();
});

test('the list keys work when nothing else owns the keyboard', async () => {
  const picked: string[][] = [];
  const view = await render(false, (ids) => picked.push(ids));
  await press('ArrowDown');
  assert.deepEqual(picked, [['a']]);
  await view.unmount();
});
