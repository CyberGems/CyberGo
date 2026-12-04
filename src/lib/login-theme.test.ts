import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * The stylesheet is not rendered here, so these tests read the rules as text.
 * They guard the geometry that was fixed by hand and would be easy to undo:
 * a gradient that does not end on the clip edge, or a glow token that was
 * lowered again in one theme.
 */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const css = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');

/** The declarations of one rule, with comments removed. */
function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `${selector} is missing from index.css`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  assert.notEqual(close, -1, `${selector} has no closing brace`);
  return css.slice(open + 1, close).replace(/\/\*[\s\S]*?\*\//g, '');
}

test('the halo fades to the clip edge instead of being cut', () => {
  // The halo box is square and the border-radius clips a circle. With the
  // default farthest-corner radius the fade ended past the clip, so the tint
  // was still painted where the shape stopped and the rim looked cut.
  // closest-side puts transparent exactly on the circle.
  const body = ruleBody('.login-logo-halo');
  const gradient = /background:\s*radial-gradient\(([^;]*)\);/.exec(body);
  assert.ok(gradient, 'the halo has no radial gradient');
  assert.match(gradient[1], /\bclosest-side\b/, 'the halo gradient must be sized with closest-side');
  assert.doesNotMatch(gradient[1], /\bfarthest-(corner|side)\b/, 'farthest-corner leaves the tint painted at the cut');
  assert.match(gradient[1], /transparent\s+100%/, 'the fade has to reach transparent at the end');
});

test('the halo glow has its own token in every theme', () => {
  // A single glow cannot read against both navy and off-white: the light face
  // needed a pale tint where the dark ones keep a strong glow.
  const themes = fs.readFileSync(path.join(root, 'src', 'themes.ts'), 'utf8');
  const entries = themes.match(/'--logo-glow':/g) ?? [];
  assert.equal(entries.length, 3, 'every theme defines --logo-glow');
  assert.match(css, /var\(--logo-glow\)/, 'the stylesheet reads the per-theme glow');
});

test('the light theme glow is not left at half strength', () => {
  // The light face shipped at 0.12 against 0.20 in the others, which painted
  // almost nothing on white. It is 0.18 now, the value that matches the
  // perceived contrast of the darker surfaces. The colour is the theme's own
  // accent, so only the alpha is fixed here.
  const themes = fs.readFileSync(path.join(root, 'src', 'themes.ts'), 'utf8');
  const light = themes.slice(themes.indexOf("id: 'light'"));
  const glow = /'--accent-glow':\s*'rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)'/.exec(light);
  assert.ok(glow, 'the light theme has no accent glow');
  assert.ok(Number(glow[1]) >= 0.18, `the light accent glow is ${glow[1]}, which reads as nothing on white`);
});

test('the light theme is built on cyan and keeps its contrast', () => {
  // A neon cyan reads as a smudge on white (CyberViewer is the reference for
  // this), so the light face darkens it for text and borders. These are the
  // two values that carry every accent in that theme: if either lightens, the
  // ink it paints stops clearing 4.5:1 against the white card.
  const themes = fs.readFileSync(path.join(root, 'src', 'themes.ts'), 'utf8');
  const light = themes.slice(themes.indexOf("id: 'light'"));
  const accent = /'--accent':\s*'(#[0-9a-fA-F]{6})'/.exec(light);
  const accentLight = /'--accent-light':\s*'(#[0-9a-fA-F]{6})'/.exec(light);
  assert.ok(accent && accentLight, 'the light theme has no accent pair');

  const channel = (hex: string, index: number) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const luminance = (hex: string) => {
    const linear = [0, 1, 2].map((index) => {
      const value = channel(hex, index) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const contrast = (a: string, b: string) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };

  // Cyan, not violet: the blue channel dominates and the red one is the
  // smallest, which is what makes it read as this family at all.
  for (const hex of [accent[1], accentLight[1]]) {
    assert.ok(channel(hex, 2) > channel(hex, 0) && channel(hex, 2) > channel(hex, 1), `${hex} is not a cyan tone`);
  }
  assert.ok(contrast(accent[1], '#ffffff') >= 4.5, `the light accent is ${contrast(accent[1], '#ffffff').toFixed(2)}:1 on white`);
  assert.ok(contrast(accentLight[1], '#ffffff') >= 4.5, `the light hover accent is ${contrast(accentLight[1], '#ffffff').toFixed(2)}:1 on white`);
  // The label on a filled button is white, so the fill has to carry it too.
  assert.ok(contrast('#ffffff', accent[1]) >= 4.5, 'white text on the accent fill does not clear 4.5:1');
  // The accent is also body ink on the lightest tinted surfaces, which are the
  // real background of an active nav row, a selected segment and a filled
  // pill. Those are the hardest surfaces for this colour, not the white card.
  for (const surface of ['#f4f5f9', '#d9ecf1', '#eef5f7']) {
    assert.ok(
      contrast(accentLight[1], surface) >= 4.5,
      `the light hover accent is ${contrast(accentLight[1], surface).toFixed(2)}:1 as text on ${surface}`,
    );
  }

  // Muted text sits on both the white card and the grey app background, so it
  // is the one value that has to clear the ratio on the darker of the two.
  const muted = /'--text-muted':\s*'(#[0-9a-fA-F]{6})'/.exec(light);
  assert.ok(muted, 'the light theme has no muted text colour');
  assert.ok(contrast(muted[1], '#f4f5f9') >= 4.5, `muted text is ${contrast(muted[1], '#f4f5f9').toFixed(2)}:1 on the app background`);

  // The onboarding shows a thumbnail of each theme, painted with literal
  // colours because no theme is applied yet. It is a copy of the palette, so
  // it drifts the moment the accent changes, which is exactly what happened
  // when the light face moved to cyan.
  const swatch = /\.onboarding-swatch\.is-light i:last-child\s*\{\s*background:\s*(#[0-9a-fA-F]{6})/.exec(css);
  assert.ok(swatch, 'the onboarding has no light-theme swatch');
  assert.equal(
    swatch[1].toLowerCase(),
    accent[1].toLowerCase(),
    'the onboarding swatch paints the old light accent',
  );
});
