import assert from 'node:assert/strict';
import test from 'node:test';
import { setupDom } from '../test/dom';
import Tooltip from './Tooltip';

const { mount, act, flushFrames, dom } = await setupDom();

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function tip() {
  return document.querySelector('.tooltip-card');
}

function layer() {
  return document.querySelector<HTMLElement>('.tooltip-layer');
}

type Placement = 'top' | 'bottom' | 'left' | 'right';

function stubCardRect(width = 80, height = 30) {
  dom.window.HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if ((this as HTMLElement).classList.contains('tooltip-card')) return rect(0, 0, width, height);
    return rect(0, 0, 0, 0);
  };
}

async function open(options: { placement?: Placement; left?: number; top?: number } = {}) {
  stubCardRect();
  Object.defineProperty(dom.window, 'innerWidth', { value: 400, configurable: true });
  Object.defineProperty(dom.window, 'innerHeight', { value: 300, configurable: true });
  const view = await mount(
    <Tooltip label="tip" delay={10} placement={options.placement}>
      <button id="target">target</button>
    </Tooltip>,
  );
  const button = document.getElementById('target')!;
  button.getBoundingClientRect = () => rect(options.left ?? 100, options.top ?? 100, 50, 20);
  await act(async () => {
    button.focus();
  });
  await flushFrames(40);
  return view;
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

test('the tip is placed under the control by default', async () => {
  const view = await open({ placement: 'bottom' });
  assert.equal(layer()?.style.visibility, 'visible');
  assert.equal(layer()?.style.left, '85px');
  assert.equal(layer()?.style.top, '128px');
  await view.unmount();
});

test('the tip is placed above the control', async () => {
  const view = await open({ placement: 'top' });
  assert.equal(layer()?.style.top, '62px');
  await view.unmount();
});

test('the tip is placed to the right and to the left of the control', async () => {
  const right = await open({ placement: 'right' });
  assert.equal(layer()?.style.left, '158px');
  assert.equal(layer()?.style.top, '95px');
  await right.unmount();

  const left = await open({ placement: 'left' });
  assert.equal(layer()?.style.left, '12px');
  await left.unmount();
});

test('the tip stays inside the window', async () => {
  const view = await open({ placement: 'bottom', left: 380 });
  assert.equal(layer()?.style.left, '312px');
  await view.unmount();

  const vertical = await open({ placement: 'right', top: 280 });
  assert.equal(layer()?.style.top, '262px');
  await vertical.unmount();
});
