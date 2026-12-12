import assert from 'node:assert/strict';
import test from 'node:test';
import { setupDom } from '../test/dom';
import DialogPanel from './Dialog';

const { mount, act, flushFrames, dom } = await setupDom();

function pressTab(target: HTMLElement, shiftKey = false) {
  return act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
  });
}

test('the focus moves into the dialog and comes back to the opener', async () => {
  const opener = document.createElement('button');
  opener.textContent = 'open';
  document.body.appendChild(opener);
  opener.focus();

  const view = await mount(
    <DialogPanel>
      <button id="first">first</button>
      <button id="second">second</button>
    </DialogPanel>,
  );
  await flushFrames();
  assert.equal(document.activeElement?.id, 'first');

  await pressTab(document.getElementById('second')!);
  assert.equal(document.activeElement?.id, 'first');

  await pressTab(document.getElementById('first')!, true);
  assert.equal(document.activeElement?.id, 'second');

  await view.unmount();
  assert.equal(document.activeElement, opener);
  opener.remove();
});

test('a focus that leaves the dialog is pulled back in', async () => {
  const outside = document.createElement('button');
  document.body.appendChild(outside);

  const view = await mount(
    <DialogPanel>
      <button id="inside">inside</button>
    </DialogPanel>,
  );
  await flushFrames();
  assert.equal(document.activeElement?.id, 'inside');

  outside.focus();
  await flushFrames();
  assert.equal(document.activeElement?.id, 'inside');

  await view.unmount();
  outside.remove();
});

test('the container itself takes the focus when the dialog asks for it', async () => {
  const view = await mount(
    <DialogPanel focusTarget="container">
      <button id="first">first</button>
    </DialogPanel>,
  );
  await flushFrames();
  assert.equal(document.activeElement?.getAttribute('role'), 'dialog');
  await view.unmount();
});
