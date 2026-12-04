/**
 * Measures every tint against the surfaces of the face it is painted on.
 *
 * The values in `tints.ts` were chosen by measurement, so this test is what
 * keeps them honest: a tint can be added or nudged, but not in a way that
 * leaves its ink unreadable or its fill unable to carry a white label.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AA_NORMAL, contrast, parseHex } from '../../shared/palette';
import { DEFAULT_TINT, TINTS, normalizeTintId, tintVars } from './tints';

const ratio = (a: string, b: string) => contrast(parseHex(a)!, parseHex(b)!);

/**
 * The surfaces each face paints behind ink, read from `src/themes.ts` by hand:
 * app, sidebar, list, surface, input and modal. A tint used as text has to
 * clear the ratio on the lightest of the dark ones and the darkest of the
 * pale ones, so every surface is measured and the worst one decides.
 */
const DARK_SURFACES = ['#0d0f17', '#10131d', '#131622', '#1b1f33', '#191d2b', '#171a28'];
const LIGHT_SURFACES = ['#f4f5f9', '#e8eaf2', '#ffffff', '#d9ecf1', '#eef5f7'];

const worstOn = (hex: string, surfaces: string[]) =>
  Math.min(...surfaces.map((surface) => ratio(hex, surface)));

describe('accent tints', () => {
  it('ships a default tint and every id maps to an entry', () => {
    assert.ok(TINTS.some((tint) => tint.id === DEFAULT_TINT));
    for (const tint of TINTS) {
      assert.equal(normalizeTintId(tint.id), tint.id);
    }
  });

  it('falls back to the default for unknown and missing values', () => {
    for (const value of [undefined, null, '', 'magenta', 7, {}]) {
      assert.equal(normalizeTintId(value), DEFAULT_TINT);
    }
  });

  for (const tint of TINTS) {
    describe(tint.id, () => {
      // Only `light` is used as ink. `base` fills buttons behind a white label
      // and is too dark to read as text, which is why the two roles are split.
      it('reads as text on every dark surface', () => {
        const worst = worstOn(tint.cybergo.light, DARK_SURFACES);
        assert.ok(
          worst >= AA_NORMAL,
          `light ${tint.cybergo.light} is ${worst.toFixed(2)}:1 on the dark face`,
        );
      });

      it('carries a white label on its dark fill', () => {
        const fill = ratio('#ffffff', tint.cybergo.base);
        assert.ok(fill >= AA_NORMAL, `white on ${tint.cybergo.base} is ${fill.toFixed(2)}:1`);
      });

      it('reads as text on every pale surface', () => {
        const worst = worstOn(tint.light.light, LIGHT_SURFACES);
        assert.ok(
          worst >= AA_NORMAL,
          `light ${tint.light.light} is ${worst.toFixed(2)}:1 on the pale face`,
        );
      });

      it('carries a white label on its pale fill', () => {
        const fill = ratio('#ffffff', tint.light.base);
        assert.ok(fill >= AA_NORMAL, `white on ${tint.light.base} is ${fill.toFixed(2)}:1`);
      });
    });
  }

  it('leaves the gray face alone', () => {
    assert.deepEqual(tintVars('teal', 'gray'), {});
    assert.deepEqual(tintVars('rose', 'gray'), {});
  });

  it('writes the five accent variables the stylesheet reads', () => {
    const vars = tintVars('blue', 'cybergo');
    assert.equal(vars['--accent'], TINTS.find((t) => t.id === 'blue')!.cybergo.base);
    assert.equal(vars['--accent-light'], TINTS.find((t) => t.id === 'blue')!.cybergo.light);
    assert.equal(vars['--border-focus'], vars['--accent']);
    assert.ok(vars['--accent-dim'].startsWith('rgba('));
    assert.ok(vars['--accent-glow'].startsWith('rgba('));
  });
});
