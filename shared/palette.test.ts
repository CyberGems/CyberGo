import assert from 'node:assert/strict';
import test from 'node:test';
import { AA_NORMAL, contrast, hslToRgb, isCyan, luminance, parseHex } from './palette';

test('a hex colour is read with or without the hash', () => {
  assert.deepEqual(parseHex('#0e7490'), [14, 116, 144]);
  assert.deepEqual(parseHex('0E7490'), [14, 116, 144]);
  assert.deepEqual(parseHex('  #ffffff  '), [255, 255, 255]);
});

test('a value that is not a six digit colour is refused', () => {
  assert.equal(parseHex('#fff'), null);
  assert.equal(parseHex('rebeccapurple'), null);
  assert.equal(parseHex('#gggggg'), null);
});

test('hsl becomes the same rgb the browser paints', () => {
  // The light palettes are written as `H S% L%`, so these are the values the
  // stylesheet declares for the two apps that now use cyan.
  assert.deepEqual(hslToRgb(193, 85, 28), [11, 106, 132]);
  assert.deepEqual(hslToRgb(0, 0, 0), [0, 0, 0]);
  assert.deepEqual(hslToRgb(0, 0, 100), [255, 255, 255]);
  // A hue that is written past the circle comes back to where it belongs.
  assert.deepEqual(hslToRgb(553, 85, 28), hslToRgb(193, 85, 28));
});

test('luminance puts black and white at the ends', () => {
  assert.equal(luminance([0, 0, 0]), 0);
  assert.equal(luminance([255, 255, 255]), 1);
});

test('contrast is symmetric and never below one', () => {
  const white = [255, 255, 255] as const;
  const black = [0, 0, 0] as const;
  assert.equal(contrast(white, black), 21);
  assert.equal(contrast(black, white), 21);
  assert.equal(contrast(white, white), 1);
  assert.equal(contrast(black, black), 1);
});

test('the cyan guard separates cyan from the colours it replaced', () => {
  assert.equal(isCyan([14, 116, 144]), true, 'the CyberGo cyan');
  assert.equal(isCyan([11, 106, 132]), true, 'the CyberPaste cyan');
  assert.equal(isCyan([106, 96, 160]), false, 'the violet light faces shipped');
  assert.equal(isCyan([0, 120, 215]), false, 'the Windows blue');
  assert.equal(isCyan([128, 128, 128]), false, 'a neutral grey has no hue');
});

test('the threshold the guards use is the WCAG one', () => {
  assert.equal(AA_NORMAL, 4.5);
  // A ratio just under and just over the line, so the boundary is exercised
  // rather than assumed.
  const justUnder = contrast(parseHex('#0d7893')!, [217, 236, 241]);
  const justOver = contrast(parseHex('#0b6f89')!, [217, 236, 241]);
  assert.ok(justUnder < AA_NORMAL, `${justUnder} should miss the threshold`);
  assert.ok(justOver >= AA_NORMAL, `${justOver} should clear the threshold`);
});
