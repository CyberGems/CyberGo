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
import fs from 'node:fs';
import {
  BRAND_ICON_PALETTES,
  DEFAULT_COLOR_INTENSITY,
  DEFAULT_TINT,
  TINT_IDS,
  TINTS,
  brandPaletteForSurface,
  normalizeColorIntensity,
  normalizeTintId,
  tintSwatchColor,
  tintVars,
  trayAccentForSurface,
} from './tints';

const ratio = (a: string, b: string) => contrast(parseHex(a)!, parseHex(b)!);

const hslSaturation = (hex: string) => {
  const [r, g, b] = parseHex(hex)!;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const lightness = (max + min) / 2 / 255;
  return (max - min) / 255 / (1 - Math.abs(2 * lightness - 1));
};

/**
 * The surfaces each face paints behind ink, read from `src/themes.ts` by hand:
 * app, sidebar, list, surface, input and modal. A tint used as text has to
 * clear the ratio on the lightest of the dark/gray ones and the darkest of the
 * pale ones, so every surface is measured and the worst one decides.
 */
const DARK_SURFACES = ['#0d0f17', '#10131d', '#131622', '#1b1f33', '#191d2b', '#171a28'];
const GRAY_SURFACES = ['#1a1a1a', '#242424', '#1e1e1e', '#161616', '#121212'];
const LIGHT_SURFACES = ['#f4f5f9', '#e8eaf2', '#ffffff', '#d9ecf1', '#eef5f7'];

const worstOn = (hex: string, surfaces: string[]) =>
  Math.min(...surfaces.map((surface) => ratio(hex, surface)));

describe('accent tints', () => {
  it('ships cyan first, silver included, and every id maps to an entry', () => {
    assert.equal(TINT_IDS[0], 'cyan', 'Cyan must stay first in the tint list');
    assert.equal(DEFAULT_TINT, 'cyan');
    assert.equal(TINT_IDS.length, 10, 'The suite standard is ten tints');
    assert.deepEqual(TINTS.map((tint) => tint.id), [...TINT_IDS], 'The table follows the id order');
    assert.ok(TINT_IDS.includes('pink'), 'Pink ships in every app');
    assert.ok(TINT_IDS.includes('red'), 'Red ships in every app');
    assert.ok(TINT_IDS.includes('coral'), 'Coral must be shipped as a distinct warm tint');
    assert.ok(!TINT_IDS.includes('teal' as unknown as (typeof TINT_IDS)[number]), 'Near-duplicate teal must not be shipped');
    assert.equal(normalizeTintId('teal'), DEFAULT_TINT);
    assert.ok(TINT_IDS.includes('silver'), 'Silver must stay available for monochrome Gray');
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

  it('keeps every chromatic tint saturated enough to be seen', () => {
    // A tint that clears the ratio but turns grey is still a failure: the
    // swatch has to look like its name on both faces. Silver is the one
    // tint that is achromatic on purpose.
    const saturation = (hex: string) => {
      const [r, g, b] = parseHex(hex)!;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max === min) return 0;
      const lightness = (max + min) / 2 / 255;
      return (max - min) / 255 / (1 - Math.abs(2 * lightness - 1));
    };
    for (const tint of TINTS) {
      if (tint.id === 'silver') continue;
      for (const [face, value] of [['cybergo', tint.cybergo.base], ['light', tint.light.base]] as const) {
        assert.ok(
          saturation(value) >= 0.35,
          `${tint.id} ${face} ${value} is washed out (${saturation(value).toFixed(2)} saturation)`,
        );
      }
    }
  });

  it('keeps every pair of tints visibly apart', () => {
    // Two swatches that differ only in name are a trap: the colour is the
    // whole control now, so every pair is measured in CIE Lab and has to
    // clear the floor the suite standard sets (SUITE-TINTS.md).
    const lab = (hex: string) => {
      const [r, g, b] = parseHex(hex)!.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
      const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
    };
    const deltaE = (a: string, b: string) => {
      const [a1, a2, a3] = lab(a);
      const [b1, b2, b3] = lab(b);
      return Math.hypot(a1 - b1, a2 - b2, a3 - b3);
    };
    const MIN_DELTA_E = 20;
    for (const tint of TINTS) {
      for (const other of TINTS) {
        if (tint.id >= other.id) continue;
        for (const face of ['cybergo', 'light'] as const) {
          const distance = deltaE(tint[face].base, other[face].base);
          assert.ok(
            distance >= MIN_DELTA_E,
            `${tint.id}/${other.id} on ${face} are only ${distance.toFixed(1)} apart`,
          );
        }
      }
    }
  });

  for (const tint of TINTS) {
    describe(tint.id, () => {
      // Only `light` is used as ink. `base` fills buttons behind a white label
      // and is too dark to read as text, which is why the two roles are split.
      it('reads as text on every dark and gray surface', () => {
        const worstDark = worstOn(tint.cybergo.light, DARK_SURFACES);
        assert.ok(
          worstDark >= AA_NORMAL,
          `light ${tint.cybergo.light} is ${worstDark.toFixed(2)}:1 on the dark face`,
        );
        const worstGray = worstOn(tint.cybergo.light, GRAY_SURFACES);
        assert.ok(
          worstGray >= AA_NORMAL,
          `light ${tint.cybergo.light} is ${worstGray.toFixed(2)}:1 on the gray face`,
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

  it('keeps the selected tint active on gray with white button text', () => {
    const violet = tintVars('violet', 'gray');
    assert.equal(violet['--accent'], TINTS.find((t) => t.id === 'violet')!.cybergo.base);
    assert.equal(violet['--accent-light'], TINTS.find((t) => t.id === 'violet')!.cybergo.light);
    assert.equal(violet['--text-on-accent'], '#ffffff');
    const silver = tintVars('silver', 'gray');
    assert.equal(silver['--accent'], TINTS.find((t) => t.id === 'silver')!.cybergo.base);
  });

  it('writes the accent variables the stylesheet reads', () => {
    const vars = tintVars('blue', 'cybergo');
    assert.equal(vars['--accent'], TINTS.find((t) => t.id === 'blue')!.cybergo.base);
    assert.equal(vars['--accent-light'], TINTS.find((t) => t.id === 'blue')!.cybergo.light);
    assert.equal(vars['--border-focus'], vars['--accent']);
    assert.equal(vars['--text-on-accent'], '#ffffff');
    assert.ok(vars['--accent-dim'].startsWith('rgba('));
    assert.ok(vars['--accent-glow'].startsWith('rgba('));
  });

  it('chooses the ink that clears the contrast on every accent fill', () => {
    for (const themeId of ['cybergo', 'gray', 'light']) {
      for (const tintId of TINT_IDS) {
        const vars = tintVars(tintId, themeId);
        const ink = ratio(vars['--text-on-accent'], vars['--accent']);
        assert.ok(ink >= AA_NORMAL, `${themeId}/${tintId} ink on accent is ${ink.toFixed(2)}:1`);
      }
    }
  });

  it('leaves the per-theme logo glow alone', () => {
    for (const themeId of ['cybergo', 'gray', 'light']) {
      assert.equal('--logo-glow' in tintVars('blue', themeId), false, `${themeId} tint must not override --logo-glow`);
    }
  });

  it('defaults intensity to 100 and rounds or clamps stored values to the five point step', () => {
    assert.equal(DEFAULT_COLOR_INTENSITY, 100);
    assert.equal(normalizeColorIntensity(undefined), 100);
    assert.equal(normalizeColorIntensity('62'), 60);
    assert.equal(normalizeColorIntensity(140), 100);
    assert.equal(normalizeColorIntensity(-5), 0);
  });

  it('keeps 100 as the certified identity and only mutes the accent below it', () => {
    for (const themeId of ['cybergo', 'gray', 'light']) {
      for (const tint of TINTS) {
        const base = tintVars(tint.id, themeId);
        const full = tintVars(tint.id, themeId, 100);
        const mid = tintVars(tint.id, themeId, 50);
        const soft = tintVars(tint.id, themeId, 0);
        assert.deepEqual(full, base, `${themeId}/${tint.id} at 100 must equal the certified tint`);
        if (tint.id === 'silver') {
          assert.ok(
            hslSaturation(soft['--accent']) <= hslSaturation(full['--accent']),
            `${themeId}/silver stays neutral as intensity drops`,
          );
          assert.ok(hslSaturation(soft['--accent']) < 0.15, `${themeId}/silver stays achromatic`);
        } else {
          assert.notEqual(mid['--accent'], full['--accent'], `${themeId}/${tint.id} must mute at 50`);
          assert.notEqual(soft['--accent'], full['--accent'], `${themeId}/${tint.id} must mute at 0`);
          assert.notEqual(soft['--accent'], mid['--accent'], `${themeId}/${tint.id} must keep muting toward 0`);
          assert.ok(
            hslSaturation(soft['--accent']) < hslSaturation(full['--accent']),
            `${themeId}/${tint.id} saturation must drop at 0`,
          );
        }
        assert.equal(soft['--brand-base'], full['--brand-base'], 'brand tokens never scale');
        for (const key of Object.keys(full)) {
          assert.ok(
            !/^--(?:bg-|surface|input|border$|text-primary|text-secondary|text-muted|danger|warning|success|kind-|switch-)/.test(key),
            `${themeId}/${tint.id} tint must not own ${key}`,
          );
        }
        const trayFull = trayAccentForSurface(tint.id, themeId, 100);
        assert.equal(trayFull.accent, base['--accent']);
        assert.equal(trayAccentForSurface(tint.id, themeId, 0).accent, soft['--accent']);
      }
    }
  });

  it('paints swatches with the active theme and live intensity', () => {
    for (const themeId of ['cybergo', 'gray', 'light']) {
      for (const tint of TINTS) {
        for (const intensity of [0, 50, 100]) {
          assert.equal(
            tintSwatchColor(tint.id, themeId, intensity),
            tintVars(tint.id, themeId, intensity)['--accent'],
            `${themeId}/${tint.id}/${intensity} swatch must match the rendered accent`,
          );
        }
        const full = tintSwatchColor(tint.id, themeId, 100);
        const mid = tintSwatchColor(tint.id, themeId, 50);
        const soft = tintSwatchColor(tint.id, themeId, 0);
        if (tint.id === 'silver') {
          assert.ok(hslSaturation(soft) <= hslSaturation(full), `${themeId}/silver swatch stays neutral`);
          assert.ok(hslSaturation(soft) < 0.15, `${themeId}/silver swatch stays achromatic`);
        } else {
          assert.notEqual(mid, full, `${themeId}/${tint.id} swatch mutes at 50`);
          assert.notEqual(soft, mid, `${themeId}/${tint.id} swatch mutes at 0`);
          assert.ok(hslSaturation(soft) < hslSaturation(full), `${themeId}/${tint.id} swatch saturation drops`);
        }
      }
    }
  });

  it('paints picker swatches at the live intensity and checks the selected tint', () => {
    const settingsModal = fs.readFileSync(new URL('../components/SettingsModal.tsx', import.meta.url), 'utf8');
    const onboardingModal = fs.readFileSync(new URL('../components/OnboardingModal.tsx', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    assert.match(settingsModal, /tintSwatchColor\(tint\.id, settings\.theme, intensityDraft\)/);
    assert.match(settingsModal, /settings\.tint === tint\.id && <Check size=\{14\} className="tint-check"/);
    assert.match(onboardingModal, /tintSwatchColor\(tint\.id, settings\.theme, settings\.colorIntensity\)/);
    assert.match(onboardingModal, /settings\.tint === tint\.id && <Check size=\{14\} className="tint-check"/);
    assert.match(css, /\.tint-check\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*margin:\s*auto;/);
  });

  it('titles the intensity control Accent intensity in every shipped catalog', () => {
    const expected: Record<string, string> = {
      en: 'Accent Intensity',
      es: 'Intensidad de acento',
      de: 'Akzentintensität',
      fr: 'Intensité de l’accent',
      it: 'Intensità dell’accento',
      pt: 'Intensidade do acento',
    };
    for (const [language, title] of Object.entries(expected)) {
      const catalog = JSON.parse(fs.readFileSync(new URL(`../i18n/locales/${language}.json`, import.meta.url), 'utf8'));
      assert.equal(catalog.intensity, title, `${language} intensity title`);
    }
  });

  it('keeps text and fill contrast readable at every intensity', () => {
    for (const themeId of ['cybergo', 'gray', 'light']) {
      for (const tint of TINTS) {
        for (const intensity of [0, 50, 100]) {
          const vars = tintVars(tint.id, themeId, intensity);
          const ink = ratio(vars['--text-on-accent'], vars['--accent']);
          assert.ok(ink >= AA_NORMAL, `${themeId}/${tint.id}/${intensity} ink on accent is ${ink.toFixed(2)}:1`);
          const text = themeId === 'light'
            ? worstOn(vars['--accent-light'], LIGHT_SURFACES)
            : worstOn(vars['--accent-light'], themeId === 'gray' ? GRAY_SURFACES : DARK_SURFACES);
          assert.ok(text >= AA_NORMAL, `${themeId}/${tint.id}/${intensity} accent text is ${text.toFixed(2)}:1`);
        }
      }
    }
  });

  it('uses suite adaptive branding across in-app surfaces and never disables tints on gray', () => {
    const hexColor = /^#[0-9a-f]{6}$/;
    for (const [themeId, surface] of [['cybergo', 'default'], ['gray', 'gray'], ['light', 'light']] as const) {
      for (const tintId of TINT_IDS) {
        const palette = brandPaletteForSurface(tintId, themeId);
        assert.deepEqual(palette, BRAND_ICON_PALETTES[surface][tintId]);
        const vars = tintVars(tintId, themeId);
        for (const key of ['--brand-base', '--brand-mid', '--brand-bright', '--brand-tab', '--brand-line']) {
          assert.match(vars[key], hexColor, `${themeId}/${tintId} ${key}`);
        }
        assert.equal(
          vars['--brand-wordmark-suffix'],
          `color-mix(in srgb, ${palette.bright} 55%, var(--text-primary))`,
        );
      }
    }
    assert.deepEqual(brandPaletteForSurface('silver', 'gray'), {
      base: '#1c1c1c',
      mid: '#8e8e8e',
      bright: '#c2c2c2',
      tab: '#d6d6d6',
      line: '#e2e2e2',
    });

    const settingsModal = fs.readFileSync(new URL('../components/SettingsModal.tsx', import.meta.url), 'utf8');
    const onboardingModal = fs.readFileSync(new URL('../components/OnboardingModal.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(settingsModal, /disabled=\{settings\.theme\s*===\s*'gray'\}/);
    assert.doesNotMatch(onboardingModal, /disabled=\{settings\.theme\s*===\s*'gray'\}/);

    const brandIcon = fs.readFileSync(new URL('../components/BrandIcon.tsx', import.meta.url), 'utf8');
    for (const token of ['--brand-base', '--brand-tab', '--brand-mid', '--brand-bright']) {
      assert.ok(brandIcon.includes(token), `BrandIcon.tsx missing ${token}`);
    }

    for (const rel of [
      '../components/TitleBar.tsx',
      '../components/AboutModal.tsx',
      '../components/LockScreen.tsx',
      '../components/OnboardingModal.tsx',
      '../components/SettingsModal.tsx',
      '../components/UpdateNotice.tsx',
    ]) {
      const source = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
      assert.ok(source.includes('<BrandIcon'), `${rel} must render <BrandIcon`);
      assert.ok(!source.includes('src="icon.png"'), `${rel} must not use fixed src="icon.png"`);
    }

    const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    assert.ok(css.includes('.brand-wordmark'));
    assert.ok(css.includes('.brand-wordmark__prefix'));
    assert.ok(css.includes('.brand-wordmark__suffix'));
    assert.ok(!css.includes('.about-title span { color: var(--brand-accent); }'));

    const trayJs = fs.readFileSync(new URL('../../public/tray/tray-menu.js', import.meta.url), 'utf8');
    const trayCss = fs.readFileSync(new URL('../../public/tray/tray-menu.css', import.meta.url), 'utf8');
    assert.ok(trayJs.includes('applyBrandPalette'));
    assert.ok(trayJs.includes('brand-wordmark__suffix'));
    assert.ok(!trayJs.includes('../icon.png'));
    assert.ok(!trayCss.includes('grayscale(0.5)'));

    const pinHtml = fs.readFileSync(new URL('../../public/tray/tray-pin-tip.html', import.meta.url), 'utf8');
    const pinJs = fs.readFileSync(new URL('../../public/tray/tray-pin-tip.js', import.meta.url), 'utf8');
    assert.ok(pinHtml.includes('<svg class="pin-app-icon"'));
    assert.ok(pinHtml.includes('tray-pin-anim-drag-icon'));
    assert.ok(pinHtml.includes('<img src="../icon.png" alt="" draggable="false">'));
    assert.ok(pinJs.includes('applyBrandPalette'));
    assert.ok(pinJs.includes('pink:'));
    assert.ok(pinJs.includes('red:'));
  });
});

/**
 * The semantic colours are ink too: a late row, a completed task, a destructive
 * label. They live in `src/themes.ts`, not in the tint table, and each face has
 * its own. The surfaces below are the ones each face paints behind text.
 */
const SEMANTIC_SURFACES = {
  cybergo: ['#0d0f17', '#1b1f33', '#171a28', '#131622', '#191d2b'],
  gray: ['#1a1a1a', '#242424', '#1e1e1e', '#161616', '#121212'],
  light: ['#f4f5f9', '#ffffff', '#d9ecf1', '#eef5f7'],
} as const;

const themesSource = fs.readFileSync(new URL('../themes.ts', import.meta.url), 'utf8');
const faceBlock = (id: string): string => {
  const start = themesSource.indexOf(`id: '${id}'`);
  assert.notEqual(start, -1, `themes.ts has no ${id} face`);
  return themesSource.slice(start, themesSource.indexOf('},', start));
};
const semantic = (face: string, token: string): string => {
  const match = new RegExp(`'${token}':\\s*'(#[0-9a-fA-F]{6})'`).exec(faceBlock(face));
  assert.ok(match, `the ${face} face has no ${token}`);
  return match[1];
};

describe('semantic colours', () => {
  for (const face of ['cybergo', 'gray', 'light'] as const) {
    const surfaces = SEMANTIC_SURFACES[face];
    for (const token of ['--danger', '--warning', '--success', '--kind-task']) {
      it(`${face} ${token} reads on every surface`, () => {
        const color = semantic(face, token);
        const worst = Math.min(...surfaces.map((surface) => ratio(color, surface)));
        assert.ok(worst >= AA_NORMAL, `${color} is ${worst.toFixed(2)}:1 on the ${face} face`);
      });
    }
    it(`${face} danger-dim follows danger`, () => {
      const color = semantic(face, '--danger');
      const dim = new RegExp(`'--danger-dim':\\s*'rgba\\((\\d+),(\\d+),(\\d+),`).exec(
        faceBlock(face),
      );
      assert.ok(dim, `the ${face} face has no danger-dim`);
      assert.deepEqual(
        [dim[1], dim[2], dim[3]].map(Number),
        [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)),
      );
    });
  }
});
