import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { AA_NORMAL, contrast, isCyan, parseHex } from '../../shared/palette';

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

  // The colour math lives in shared/palette.ts, where it is tested on its own.
  // This file only reads the palette and asserts what the numbers must be.
  const rgb = (hex: string) => {
    const parsed = parseHex(hex);
    assert.ok(parsed, `${hex} is not a colour`);
    return parsed;
  };
  const ratio = (a: string, b: string) => contrast(rgb(a), rgb(b));

  for (const hex of [accent[1], accentLight[1]]) {
    assert.ok(isCyan(rgb(hex)), `${hex} is not a cyan tone`);
  }
  assert.ok(ratio(accent[1], '#ffffff') >= AA_NORMAL, `the light accent is ${ratio(accent[1], '#ffffff').toFixed(2)}:1 on white`);
  assert.ok(ratio(accentLight[1], '#ffffff') >= AA_NORMAL, `the light hover accent is ${ratio(accentLight[1], '#ffffff').toFixed(2)}:1 on white`);
  // The label on a filled button is white, so the fill has to carry it too.
  assert.ok(ratio('#ffffff', accent[1]) >= AA_NORMAL, 'white text on the accent fill does not clear 4.5:1');
  // The accent is also body ink on the lightest tinted surfaces, which are the
  // real background of an active nav row, a selected segment and a filled
  // pill. Those are the hardest surfaces for this colour, not the white card.
  for (const surface of ['#f4f5f9', '#d9ecf1', '#eef5f7']) {
    assert.ok(
      ratio(accentLight[1], surface) >= AA_NORMAL,
      `the light hover accent is ${ratio(accentLight[1], surface).toFixed(2)}:1 as text on ${surface}`,
    );
  }

  // Muted text sits on both the white card and the grey app background, so it
  // is the one value that has to clear the ratio on the darker of the two.
  const muted = /'--text-muted':\s*'(#[0-9a-fA-F]{6})'/.exec(light);
  assert.ok(muted, 'the light theme has no muted text colour');
  assert.ok(ratio(muted[1], '#f4f5f9') >= AA_NORMAL, `muted text is ${ratio(muted[1], '#f4f5f9').toFixed(2)}:1 on the app background`);

  // The onboarding used to paint each theme thumbnail with literal colours,
  // a copy of the palette that drifted the moment the accent changed (it did
  // when the light face moved to cyan). It now renders the shared
  // ThemePreview, which reads THEMES and the live tint, so the guard is that
  // the hand-copied swatch cannot come back.
  const onboarding = fs.readFileSync(path.join(root, 'src', 'components', 'OnboardingModal.tsx'), 'utf8');
  assert.match(
    onboarding,
    /<ThemePreview theme=\{theme\.id\} tint=\{settings\.tint\} intensity=\{settings\.colorIntensity\} \/>/,
    'the onboarding previews must come from ThemePreview',
  );
  assert.doesNotMatch(css, /\.onboarding-swatch/, 'the onboarding still paints a hand-copied theme swatch');
});
