import assert from 'node:assert/strict';
import test from 'node:test';
import { isContextMenuKey, openContextMenuFromKey } from './contextMenu';

test('the context menu key and Shift+F10 are recognised', () => {
  assert.equal(isContextMenuKey({ key: 'ContextMenu', shiftKey: false }), true);
  assert.equal(isContextMenuKey({ key: 'F10', shiftKey: true }), true);
  assert.equal(isContextMenuKey({ key: 'F10', shiftKey: false }), false);
  assert.equal(isContextMenuKey({ key: 'Enter', shiftKey: false }), false);
});

test('opening from a key without an anchor does nothing', () => {
  const event = { key: 'ContextMenu', shiftKey: false, preventDefault() {}, stopPropagation() {} };
  assert.equal(openContextMenuFromKey(event, null), false);
});

test('opening from a key other than the menu key does nothing', () => {
  const event = { key: 'Enter', shiftKey: false, preventDefault() {}, stopPropagation() {} };
  const anchor = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, bottom: 10 }), dispatchEvent: () => true };
  assert.equal(openContextMenuFromKey(event, anchor as unknown as HTMLElement), false);
});
