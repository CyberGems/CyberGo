import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KeyboardEvent, PointerEvent } from 'react';
import { setupDom } from '../test/dom';
import {
  PEEK_IDLE_MS,
  PEEK_RELEASE_MS,
  createAppearancePeek,
  sliderPeekHandlers,
} from './appearancePeek';

await setupDom();

test('appearance peek keeps the settings backdrop hidden while a slider is held', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const overlay = document.createElement('div');
  overlay.className = 'panel-overlay';
  const slider = document.createElement('input');
  slider.type = 'range';
  overlay.append(slider);
  document.body.append(overlay);
  const peek = createAppearancePeek();
  const handlers = sliderPeekHandlers(peek);
  try {
    handlers.onPointerDown!({
      currentTarget: slider,
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
    } as unknown as PointerEvent<HTMLInputElement>);
    assert.equal(overlay.classList.contains('is-peeking'), true);
    peek.start(slider);
    t.mock.timers.tick(PEEK_IDLE_MS + 3000);
    assert.equal(overlay.classList.contains('is-peeking'), true, 'hold survives past the idle window');

    window.dispatchEvent(new window.Event('pointerup'));
    t.mock.timers.tick(PEEK_RELEASE_MS - 1);
    assert.equal(overlay.classList.contains('is-peeking'), true);
    t.mock.timers.tick(1);
    assert.equal(overlay.classList.contains('is-peeking'), false);

    handlers.onKeyDown!({
      key: 'ArrowRight',
      currentTarget: slider,
    } as unknown as KeyboardEvent<HTMLInputElement>);
    assert.equal(overlay.classList.contains('is-peeking'), true);
    t.mock.timers.tick(PEEK_IDLE_MS);
    assert.equal(overlay.classList.contains('is-peeking'), false);

    handlers.onPointerDown!({
      currentTarget: slider,
      pointerType: 'mouse',
      button: 0,
      pointerId: 2,
    } as unknown as PointerEvent<HTMLInputElement>);
    window.dispatchEvent(new window.Event('pointercancel'));
    assert.equal(overlay.classList.contains('is-peeking'), false);
  } finally {
    peek.dispose();
    overlay.remove();
    t.mock.timers.reset();
  }
});
