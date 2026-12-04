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
  // perceived contrast of the darker surfaces.
  const themes = fs.readFileSync(path.join(root, 'src', 'themes.ts'), 'utf8');
  const light = themes.slice(themes.indexOf("id: 'light'"));
  const glow = /'--accent-glow':\s*'rgba\(106,96,160,([\d.]+)\)'/.exec(light);
  assert.ok(glow, 'the light theme has no accent glow');
  assert.ok(Number(glow[1]) >= 0.18, `the light accent glow is ${glow[1]}, which reads as nothing on white`);
});
