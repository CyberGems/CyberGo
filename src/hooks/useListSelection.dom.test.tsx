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

test('a focused button keeps Enter and Space instead of activating the selected row', async () => {
  let activations = 0;
  let deletes = 0;
  function ListWithButton() {
    const [selected, setSelected] = useState<string[]>(['a']);
    const listRef = useRef<HTMLDivElement>(null);
    useListSelection({
      listRef,
      rows,
      selected,
      onChange: setSelected,
      onActivate: () => { activations += 1; },
      onDelete: () => { deletes += 1; },
    });
    return (
      <div>
        <div ref={listRef}>
          {rows.map((row) => (
            <div key={row.id} data-id={row.id} tabIndex={0}>{row.id}</div>
          ))}
        </div>
        <button type="button">Action</button>
        <output>{selected.join(',')}</output>
      </div>
    );
  }
  const view = await mount(<ListWithButton />);
  const button = document.querySelector('button');
  assert.ok(button);
  button.focus();
  for (const [key, init] of [
    ['Enter', {}],
    [' ', {}],
    ['Delete', {}],
    ['a', { ctrlKey: true }],
  ] as const) {
    const event = new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    await act(async () => {
      button.dispatchEvent(event);
    });
    assert.equal(event.defaultPrevented, false, `${key} must stay native on a focused button`);
  }
  assert.equal(activations, 0);
  assert.equal(deletes, 0);
  assert.equal(selectedText(), 'a');
  await view.unmount();
});

test('Shift+F10 and the ContextMenu key open the focused row menu', async () => {
  const opened: string[] = [];
  function ListWithMenu() {
    const [selected, setSelected] = useState<string[]>([]);
    const listRef = useRef<HTMLDivElement>(null);
    useListSelection({ listRef, rows, selected, onChange: setSelected, contextMenu: true });
    return (
      <div ref={listRef}>
        {rows.map((row) => (
          <div
            key={row.id}
            data-id={row.id}
            tabIndex={0}
            onContextMenu={(event) => {
              event.preventDefault();
              opened.push(row.id);
            }}
          >
            {row.id}
          </div>
        ))}
      </div>
    );
  }
  const view = await mount(<ListWithMenu />);
  const row = document.querySelector<HTMLElement>('[data-id="b"]');
  assert.ok(row);
  row.focus();
  for (const [key, init] of [
    ['F10', { shiftKey: true }],
    ['ContextMenu', {}],
  ] as const) {
    const event = new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    await act(async () => {
      row.dispatchEvent(event);
    });
    assert.equal(event.defaultPrevented, true, `${key} should be handled by the list`);
  }
  assert.deepEqual(opened, ['b', 'b']);
  await view.unmount();
});

test('Shift+F10 on a nested button opens the row menu instead of a native menu', async () => {
  const opened: string[] = [];
  function ListWithRowButton() {
    const [selected, setSelected] = useState<string[]>([]);
    const listRef = useRef<HTMLDivElement>(null);
    useListSelection({ listRef, rows, selected, onChange: setSelected, contextMenu: true });
    return (
      <div ref={listRef}>
        {rows.map((row) => (
          <div
            key={row.id}
            data-id={row.id}
            tabIndex={0}
            onContextMenu={(event) => {
              event.preventDefault();
              opened.push(row.id);
            }}
          >
            {row.id}
            <button type="button">Nested</button>
          </div>
        ))}
      </div>
    );
  }
  const view = await mount(<ListWithRowButton />);
  const button = document.querySelector<HTMLButtonElement>('[data-id="c"] button');
  assert.ok(button);
  button.focus();
  const event = new dom.window.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
  await act(async () => {
    button.dispatchEvent(event);
  });
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(opened, ['c']);
  await view.unmount();
});

test('the arrows move from the focused row instead of the selection', async () => {
  const view = await mount(<List />);
  await press('ArrowDown');
  await press('ArrowDown');
  assert.equal(selectedText(), 'b');
  // Focus moves to the first row without changing the selection; the next
  // arrow has to start from the focused row, not from the selected one.
  const first = document.querySelector<HTMLElement>('[data-id="a"]');
  assert.ok(first);
  first.focus();
  await press('ArrowDown');
  assert.equal(selectedText(), 'b');
  assert.equal(document.activeElement?.getAttribute('data-id'), 'b');
  await view.unmount();
});
