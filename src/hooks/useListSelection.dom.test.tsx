import assert from 'node:assert/strict';
import test from 'node:test';
import { useRef, useState } from 'react';
import { setupDom } from '../test/dom';
import { useListSelection } from './useListSelection';

const { mount, act, dom } = await setupDom();

const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

function List() {
  const [selected, setSelected] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  useListSelection({ listRef, rows, selected, onChange: setSelected });
  return (
    <div>
      <div ref={listRef}>
        {rows.map((row) => (
          <div key={row.id} data-id={row.id} tabIndex={0}>{row.id}</div>
        ))}
      </div>
      <output>{selected.join(',')}</output>
    </div>
  );
}

function selectedText() {
  return document.querySelector('output')?.textContent ?? '';
}

function press(key: string, init: KeyboardEventInit = {}) {
  return act(async () => {
    window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

test('the arrows move the selection and the focus', async () => {
  const view = await mount(<List />);
  await press('ArrowDown');
  assert.equal(selectedText(), 'a');
  assert.equal(document.activeElement?.getAttribute('data-id'), 'a');
  await press('ArrowDown');
  assert.equal(selectedText(), 'b');
  await press('ArrowUp');
  assert.equal(selectedText(), 'a');
  await view.unmount();
});

test('Shift extends the selection as a range from the anchor', async () => {
  const view = await mount(<List />);
  await press('ArrowDown');
  await press('ArrowDown', { shiftKey: true });
  assert.equal(selectedText(), 'a,b');
  await press('ArrowDown', { shiftKey: true });
  assert.equal(selectedText(), 'a,b,c');
  await view.unmount();
});

test('Space toggles the focused row and Ctrl+A takes everything', async () => {
  const view = await mount(<List />);
  await press('ArrowDown');
  await press(' ');
  assert.equal(selectedText(), '');
  await press(' ');
  assert.equal(selectedText(), 'a');
  await press('a', { ctrlKey: true });
  assert.equal(selectedText(), 'a,b,c');
  await press('a', { ctrlKey: true });
  assert.equal(selectedText(), '');
  await view.unmount();
});
