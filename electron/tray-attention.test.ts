import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTrayAttention, TRAY_BLINK_INTERVAL_MS } from './tray-attention';

function harness() {
  const frames: string[] = [];
  const slots: Array<{ run: () => void; active: boolean }> = [];
  let cleared = 0;
  const tray = { setImage: (image: unknown) => frames.push(String(image)) };
  const api = createTrayAttention(
    { normal: 'calm', alert: 'hot' },
    tray,
    {
      setInterval: (cb, ms) => {
        assert.equal(ms, TRAY_BLINK_INTERVAL_MS);
        const slot = { active: true, run: () => { if (slot.active) cb(); } };
        slots.push(slot);
        return slots.length;
      },
      clearInterval: (handle) => {
        const slot = slots[Number(handle) - 1];
        if (slot && slot.active) { slot.active = false; cleared += 1; }
      },
    },
  );
  return { api, frames, slots, cleared: () => cleared };
}

test('no blink is started without pending reminders', () => {
  const h = harness();
  h.api.update(false);
  assert.deepEqual(h.frames, []);
  assert.equal(h.slots.length, 0);
});

test('the alert frame shows at once and alternates on the tick', () => {
  const h = harness();
  h.api.update(true);
  assert.equal(h.frames[0], 'hot');
  h.slots[0].run();
  assert.equal(h.frames[1], 'calm');
  h.slots[0].run();
  assert.equal(h.frames[2], 'hot');
});

test('update while blinking does not stack a second timer', () => {
  const h = harness();
  h.api.update(true);
  h.api.update(true);
  assert.equal(h.slots.length, 1);
});

test('the calm frame returns when the last reminder is answered', () => {
  const h = harness();
  h.api.update(true);
  h.api.update(false);
  assert.equal(h.frames.at(-1), 'calm');
  assert.equal(h.cleared(), 1);
  // A stopped blink ignores a stray tick.
  const before = h.frames.length;
  h.slots[0].run();
  assert.equal(h.frames.length, before);
});

test('stop is safe before anything started and idempotent', () => {
  const h = harness();
  h.api.stop();
  h.api.update(true);
  h.api.stop();
  h.api.stop();
  assert.equal(h.frames.at(-1), 'calm');
  assert.equal(h.cleared(), 1);
});
