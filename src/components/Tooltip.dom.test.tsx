import assert from 'node:assert/strict';
import test from 'node:test';
import { setupDom } from '../test/dom';
import Tooltip from './Tooltip';

const { mount, act, flushFrames, dom } = await setupDom();

function tip() {
  return document.querySelector('.tooltip-card');
}

async function focus(button: HTMLElement) {
  await act(async () => {
    button.focus();
  });
}

async function blur(button: HTMLElement) {
  await act(async () => {
    button.blur();
  });
}

test('a keyboard focus opens the tip after the delay', async () => {
  const view = await mount(
    <Tooltip label="tip" delay={20}><button id="target">target</button></Tooltip>,
  );
  const button = document.getElementById('target')!;
  await focus(button);
  assert.equal(tip(), null);
  await flushFrames(50);
  assert.equal(tip()?.textContent, 'tip');
  await blur(button);
  assert.equal(tip(), null);
  await view.unmount();
});

test('leaving before the delay cancels the tip', async () => {
  const view = await mount(
    <Tooltip label="tip" delay={40}><button id="target">target</button></Tooltip>,
  );
  const button = document.getElementById('target')!;
  await focus(button);
  await blur(button);
  await flushFrames(70);
  assert.equal(tip(), null);
  await view.unmount();
});

test('opening a dialog takes a visible tip away', async () => {
  const view = await mount(
    <Tooltip label="tip" delay={10}><button id="target">target</button></Tooltip>,
  );
  const button = document.getElementById('target')!;
  await focus(button);
  await flushFrames(40);
  assert.notEqual(tip(), null);
  await act(async () => {
    window.dispatchEvent(new dom.window.Event('cybergo:dialog-open'));
  });
  assert.equal(tip(), null);
  await view.unmount();
});

test('the shortcut is shown as a chip next to the label', async () => {
  const view = await mount(
    <Tooltip label="tip" shortcut="Ctrl+K" delay={10}><button id="target">target</button></Tooltip>,
  );
  await focus(document.getElementById('target')!);
  await flushFrames(40);
  assert.equal(tip()?.querySelector('.tooltip-shortcut-key')?.textContent, 'Ctrl+K');
  await view.unmount();
});
