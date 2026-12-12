import assert from 'node:assert/strict';
import test from 'node:test';
import { setupDom } from '../test/dom';

const { mount, act, dom } = await setupDom();
// The Escape/Enter listener is registered on the window when the module
// loads, so it is imported after the DOM exists.
const { useModalKeys } = await import('./ModalKeys');

function press(key: string, target: HTMLElement = document.body, init: KeyboardEventInit = {}) {
  return act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

function Child({ calls }: { calls: string[] }) {
  useModalKeys(true, { esc: () => calls.push('child') });
  return null;
}

function Parent({ calls, onEnter }: { calls: string[]; onEnter?: () => void }) {
  useModalKeys(true, { esc: () => calls.push('parent'), enter: onEnter });
  return <Child calls={calls} />;
}

test('the innermost dialog answers Escape', async () => {
  const calls: string[] = [];
  const view = await mount(<Parent calls={calls} />);
  await press('Escape');
  await view.unmount();
  assert.deepEqual(calls, ['child']);
});

test('a dialog opened later answers over one that was already open', async () => {
  const calls: string[] = [];
  function Dialog({ name }: { name: string }) {
    useModalKeys(true, { esc: () => calls.push(name) });
    return null;
  }
  const first = await mount(<Dialog name="first" />);
  const second = await mount(<Dialog name="second" />);
  await press('Escape');
  await first.unmount();
  await second.unmount();
  assert.deepEqual(calls, ['second']);
});

test('Enter falls through to a dialog below that handles it', async () => {
  const calls: string[] = [];
  const view = await mount(<Parent calls={calls} onEnter={() => calls.push('enter')} />);
  await press('Enter');
  await view.unmount();
  assert.deepEqual(calls, ['enter']);
});

test('Enter is left to a button that handles it itself', async () => {
  const calls: string[] = [];
  const button = document.createElement('button');
  document.body.appendChild(button);
  const view = await mount(<Parent calls={calls} onEnter={() => calls.push('enter')} />);
  await press('Enter', button);
  await view.unmount();
  button.remove();
  assert.deepEqual(calls, []);
});

test('a disabled dialog does not take the key', async () => {
  const calls: string[] = [];
  function Disabled() {
    useModalKeys(false, { esc: () => calls.push('disabled') });
    return null;
  }
  const view = await mount(<Disabled />);
  await press('Escape');
  await view.unmount();
  assert.deepEqual(calls, []);
});
