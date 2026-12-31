/**
 * Accent tints.
 *
 * Every face of the app carries an accent, and a tint has to supply it in the
 * shapes those faces use:
 *
 * - `base` fills buttons, chips and the today marker behind white text, and is
 *   also read as text (the About section headings), so it has to clear 4.5:1
 *   in both directions.
 * - `light` is the text-facing value: active rows, hover states, small labels.
 * - `glow`/`dim` are the accent at low alpha, for halos and selected rows.
 *
 * A colour that reads as text on navy is not the one that reads on off-white,
 * so each tint carries one entry per face. `src/lib/tints.test.ts` measures
 * every value against the surfaces of its face, and `scripts/check-i18n` is
 * not involved: a new tint only has to pass that test and gain labels.
 *
 * The ten ids are the suite standard (SUITE-TINTS.md): cyan first and silver
 * last, the same list in every app. The hex values stay local to this app.
 *
 * Kept free of DOM access: the app and the tests both import it.
 */

import { contrast, hslToRgb, luminance, parseHex, type Rgb } from '../../shared/palette';

export const TINT_IDS = [
  'cyan',
  'blue',
  'violet',
  'pink',
  'rose',
  'red',
  'coral',
  'amber',
  'green',
  'silver',
] as const;

export type TintId = (typeof TINT_IDS)[number];

export interface TintFace {
  /** Fills that carry white text, and the value read as text. */
  base: string;
  /** The value used for text on the face's own surfaces. */
  light: string;
  /** The accent at low alpha, for halos and selected rows. */
  glow: string;
  dim: string;
}

export interface Tint {
  id: TintId;
  cybergo: TintFace;
  light: TintFace;
}

/**
 * The values are not free. Each one was picked by starting at the tint's hue
 * and moving lightness until the measurement cleared 4.5:1:
 *
 * - `cybergo.base` and `light.base`: white text on it, and the value itself on
 *   every dark surface (the fill also shows up as small uppercase text).
 * - `cybergo.light` and `light.light`: as text on every surface of the face.
 */
export const TINTS: readonly Tint[] = [
  {
    id: 'cyan',
    cybergo: {
      base: '#0d818d',
      light: '#a6ebf2',
      glow: 'rgba(13,129,141,0.22)',
      dim: 'rgba(13,129,141,0.16)',
    },
    light: {
      base: '#0d818c',
      light: '#0b707c',
      glow: 'rgba(13,129,140,0.18)',
      dim: 'rgba(13,129,140,0.10)',
    },
  },
  {
    id: 'blue',
    cybergo: {
      base: '#2e74d2',
      light: '#aec8ea',
      glow: 'rgba(46,116,210,0.22)',
      dim: 'rgba(46,116,210,0.16)',
    },
    light: {
      base: '#2f74d3',
      light: '#2866bb',
      glow: 'rgba(47,116,211,0.18)',
      dim: 'rgba(47,116,211,0.10)',
    },
  },
  {
    id: 'violet',
    cybergo: {
      base: '#705eef',
      light: '#b0a6f2',
      glow: 'rgba(112,94,239,0.24)',
      dim: 'rgba(112,94,239,0.18)',
    },
    light: {
      base: '#5a46ec',
      light: '#5a46ec',
      glow: 'rgba(90,70,236,0.18)',
      dim: 'rgba(90,70,236,0.10)',
    },
  },
  {
    id: 'pink',
    cybergo: {
      base: '#c723ac',
      light: '#f1b1e7',
      glow: 'rgba(199,35,172,0.22)',
      dim: 'rgba(199,35,172,0.16)',
    },
    light: {
      base: '#bf22a5',
      light: '#a01c8a',
      glow: 'rgba(191,34,165,0.18)',
      dim: 'rgba(191,34,165,0.10)',
    },
  },
  {
    id: 'rose',
    cybergo: {
      base: '#c2456b',
      light: '#e3b5c3',
      glow: 'rgba(194,69,107,0.22)',
      dim: 'rgba(194,69,107,0.16)',
    },
    light: {
      base: '#c44a6f',
      light: '#b33b5f',
      glow: 'rgba(196,74,111,0.18)',
      dim: 'rgba(196,74,111,0.10)',
    },
  },
  {
    id: 'red',
    cybergo: {
      base: '#ad1f2f',
      light: '#f1b1b8',
      glow: 'rgba(173,31,47,0.22)',
      dim: 'rgba(173,31,47,0.16)',
    },
    light: {
      base: '#a51d2d',
      light: '#8b1826',
      glow: 'rgba(165,29,45,0.18)',
      dim: 'rgba(165,29,45,0.10)',
    },
  },
  {
    id: 'coral',
    cybergo: {
      base: '#c64d28',
      light: '#f6b39c',
      glow: 'rgba(198,77,40,0.22)',
      dim: 'rgba(198,77,40,0.16)',
    },
    light: {
      base: '#c24924',
      light: '#a93d1c',
      glow: 'rgba(194,73,36,0.18)',
      dim: 'rgba(194,73,36,0.10)',
    },
  },
  {
    id: 'amber',
    cybergo: {
      base: '#9b6a0d',
      light: '#f3d8a5',
      glow: 'rgba(155,106,13,0.24)',
      dim: 'rgba(155,106,13,0.18)',
    },
    light: {
      base: '#9b6b0d',
      light: '#8b5f0c',
      glow: 'rgba(155,107,13,0.18)',
      dim: 'rgba(155,107,13,0.10)',
    },
  },
  {
    id: 'green',
    cybergo: {
      base: '#278450',
      light: '#b3e5c9',
      glow: 'rgba(39,132,80,0.22)',
      dim: 'rgba(39,132,80,0.16)',
    },
    light: {
      base: '#27844f',
      light: '#227446',
      glow: 'rgba(39,132,79,0.18)',
      dim: 'rgba(39,132,79,0.10)',
    },
  },
  {
    id: 'silver',
    cybergo: {
      base: '#5c6470',
      light: '#d1d5db',
      glow: 'rgba(156,163,175,0.20)',
      dim: 'rgba(156,163,175,0.16)',
    },
    light: {
      base: '#525a66',
      light: '#475569',
      glow: 'rgba(82,90,102,0.18)',
      dim: 'rgba(82,90,102,0.10)',
    },
  },
];

export const DEFAULT_TINT: TintId = 'cyan';

/** Current intensity scale: 100 is the certified tint and the slider only mutes it. */
export const COLOR_INTENSITY_SCALE = '2';
export const DEFAULT_COLOR_INTENSITY = 100;
/** Softest saturation multiplier at intensity 0: the reviewed suite floor. */
export const MIN_COLOR_INTENSITY_MULTIPLIER = 0.35;

export function normalizeColorIntensity(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return DEFAULT_COLOR_INTENSITY;
  return Math.max(0, Math.min(100, Math.round(parsed / 5) * 5));
}

function intensityMultiplier(intensity: number): number {
  return MIN_COLOR_INTENSITY_MULTIPLIER + (normalizeColorIntensity(intensity) / 100) * (1 - MIN_COLOR_INTENSITY_MULTIPLIER);
}

function rgbToHsl([r, g, b]: readonly [number, number, number]): { h: number; s: number; l: number } {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const delta = max - min;
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h: number;
  if (max === red) h = ((green - blue) / delta + (green < blue ? 6 : 0)) * 60;
  else if (max === green) h = ((blue - red) / delta + 2) * 60;
  else h = ((red - green) / delta + 4) * 60;
  return { h, s: s * 100, l: l * 100 };
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Mutes a colour by scaling its HSL saturation while keeping its relative
 * luminance. WCAG contrast depends on luminance alone, so every certified
 * text and fill ratio survives any intensity unchanged.
 */
function muteRgb(rgb: Rgb, multiplier: number): Rgb {
  if (multiplier === 1) return rgb;
  const hsl = rgbToHsl(rgb);
  if (hsl.s === 0) return rgb;
  const newS = Math.max(5, Math.min(100, Math.round(hsl.s * multiplier)));
  const target = luminance(rgb);
  let low = 0;
  let high = 100;
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (luminance(hslToRgb(hsl.h, newS, middle)) < target) low = middle;
    else high = middle;
  }
  return hslToRgb(hsl.h, newS, (low + high) / 2);
}

/** Mutes a hex or rgba colour, never above the certified value. */
function muteColor(value: string, multiplier: number): string {
  if (multiplier === 1) return value;
  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    return rgbToHex(muteRgb(parseHex(value)!, multiplier));
  }
  const match = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (!match) return value;
  const [r, g, b] = muteRgb([Number(match[1]), Number(match[2]), Number(match[3])], multiplier);
  return `rgba(${r},${g},${b},${match[4]})`;
}

/**
 * Read a stored tint.
 *
 * Profiles written before the tints existed have no value at all, and a
 * profile can be edited by hand, so anything that is not a known id falls back
 * to the default instead of leaving the app without an accent.
 */
export function normalizeTintId(value: unknown): TintId {
  return TINTS.some((tint) => tint.id === value) ? (value as TintId) : DEFAULT_TINT;
}

export function getTint(id: unknown): Tint {
  const normalized = normalizeTintId(id);
  return TINTS.find((tint) => tint.id === normalized)!;
}

export type BrandSurface = 'default' | 'gray' | 'light';

export interface BrandIconPalette {
  base: string;
  mid: string;
  bright: string;
  tab: string;
  line: string;
}

/**
 * Decoupled calibrated icon & wordmark palettes copied from
 * C:/CyberGems/_Branding/palette.json (global theme × tint matrix).
 */
export const BRAND_ICON_PALETTES: Readonly<Record<BrandSurface, Readonly<Record<TintId, BrandIconPalette>>>> = {
  default: {
    cyan: { base: '#11161f', mid: '#249bb3', bright: '#5fd4e8', tab: '#7bc6d4', line: '#e6e8ec' },
    blue: { base: '#11161f', mid: '#4b83d6', bright: '#7caef5', tab: '#9fc2f5', line: '#e6e8ec' },
    violet: { base: '#11161f', mid: '#8c6dc7', bright: '#b89ced', tab: '#cab5f2', line: '#e6e8ec' },
    pink: { base: '#11161f', mid: '#c45b8f', bright: '#e88cb8', tab: '#f0b0ce', line: '#e6e8ec' },
    rose: { base: '#11161f', mid: '#c2526b', bright: '#e88298', tab: '#f0a8b8', line: '#e6e8ec' },
    red: { base: '#11161f', mid: '#c45454', bright: '#eb8383', tab: '#f2a8a8', line: '#e6e8ec' },
    coral: { base: '#11161f', mid: '#c76d50', bright: '#eb977a', tab: '#f2b8a2', line: '#e6e8ec' },
    amber: { base: '#11161f', mid: '#bf8b38', bright: '#e5b865', tab: '#edd093', line: '#e6e8ec' },
    green: { base: '#11161f', mid: '#439c68', bright: '#76cc98', tab: '#9fd9b6', line: '#e6e8ec' },
    silver: { base: '#11161f', mid: '#87919e', bright: '#bcc5d1', tab: '#d2d8e0', line: '#e6e8ec' },
  },
  gray: {
    cyan: { base: '#1c1c20', mid: '#249bb3', bright: '#5fd4e8', tab: '#7bc6d4', line: '#e2e2e6' },
    blue: { base: '#1c1c20', mid: '#4b83d6', bright: '#7caef5', tab: '#9fc2f5', line: '#e2e2e6' },
    violet: { base: '#1c1c20', mid: '#8c6dc7', bright: '#b89ced', tab: '#cab5f2', line: '#e2e2e6' },
    pink: { base: '#1c1c20', mid: '#c45b8f', bright: '#e88cb8', tab: '#f0b0ce', line: '#e2e2e6' },
    rose: { base: '#1c1c20', mid: '#c2526b', bright: '#e88298', tab: '#f0a8b8', line: '#e2e2e6' },
    red: { base: '#1c1c20', mid: '#c45454', bright: '#eb8383', tab: '#f2a8a8', line: '#e2e2e6' },
    coral: { base: '#1c1c20', mid: '#c76d50', bright: '#eb977a', tab: '#f2b8a2', line: '#e2e2e6' },
    amber: { base: '#1c1c20', mid: '#bf8b38', bright: '#e5b865', tab: '#edd093', line: '#e2e2e6' },
    green: { base: '#1c1c20', mid: '#439c68', bright: '#76cc98', tab: '#9fd9b6', line: '#e2e2e6' },
    silver: { base: '#1c1c1c', mid: '#8e8e8e', bright: '#c2c2c2', tab: '#d6d6d6', line: '#e2e2e2' },
  },
  light: {
    cyan: { base: '#1a2430', mid: '#1f8499', bright: '#1993ad', tab: '#5cb3c4', line: '#f0f3f7' },
    blue: { base: '#19202e', mid: '#3b6fc2', bright: '#3f78d1', tab: '#7fa6e0', line: '#f0f4fa' },
    violet: { base: '#1e1a2b', mid: '#7658b5', bright: '#7e5ec2', tab: '#a892d6', line: '#f4f1fa' },
    pink: { base: '#241821', mid: '#b0487c', bright: '#bd4d85', tab: '#d689b0', line: '#f8f0f5' },
    rose: { base: '#24181e', mid: '#b0405a', bright: '#bd4560', tab: '#d68396', line: '#f8f0f3' },
    red: { base: '#241818', mid: '#b04545', bright: '#bd4a4a', tab: '#d68989', line: '#f8f1f1' },
    coral: { base: '#211c1e', mid: '#b55b3e', bright: '#c46243', tab: '#d99882', line: '#f5f2f0' },
    amber: { base: '#241e16', mid: '#a67326', bright: '#b87e28', tab: '#cfa96b', line: '#f8f5ee' },
    green: { base: '#18241e', mid: '#338556', bright: '#37945e', tab: '#76b891', line: '#f0f7f2' },
    silver: { base: '#1f242c', mid: '#7a8391', bright: '#626c7a', tab: '#a5adb8', line: '#f1f3f6' },
  },
};

export function brandPaletteForSurface(id: unknown, themeId: string): BrandIconPalette {
  const surface: BrandSurface = themeId === 'light' ? 'light' : themeId === 'gray' ? 'gray' : 'default';
  return BRAND_ICON_PALETTES[surface][normalizeTintId(id)];
}

/**
 * The accent a tray popup needs, derived from the same certified faces as
 * `tintVars`. `accent` is the fill value (text-facing on dark faces, darkened
 * on light), `accentLight` is the pale text value used on dark faces, and
 * `rgbComma` lets the tray stylesheet keep alpha hovers and borders in step
 * with the tint. `onAccent` is the ink that stays readable on a solid fill.
 */
/**
 * The ink that stays readable on a solid accent fill.
 *
 * A dark ink wins only when it measures better than white, which is the case
 * for the light neutral fills (Gray's own accent). Every tint fill keeps white,
 * because white clears the threshold on it while dark ink does not.
 */
function onAccentFor(base: string): string {
  const rgb = parseHex(base);
  if (!rgb) return '#ffffff';
  const white = contrast([255, 255, 255], rgb);
  const dark = contrast([17, 17, 17], rgb);
  return dark > white ? '#111111' : '#ffffff';
}

export function trayAccentForSurface(id: unknown, themeId: string, intensity: number = DEFAULT_COLOR_INTENSITY): { accent: string; accentLight: string; rgbComma: string; onAccent: string } {
  const tint = getTint(id);
  const face = themeId === 'light' ? tint.light : tint.cybergo;
  const multiplier = intensityMultiplier(intensity);
  const accent = muteColor(face.base, multiplier);
  const accentLight = muteColor(face.light, multiplier);
  const clean = accent.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return {
    accent,
    accentLight,
    rgbComma: `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`,
    onAccent: onAccentFor(accent),
  };
}

/**
 * The accent variables a face needs across CyberGo, Gray, and Light.
 *
 * `--text-on-accent` follows the fill it is painted on instead of being
 * white everywhere: Gray's neutral accent is too light for white ink, so the
 * theme's own dark ink is kept. `--logo-glow` is not written here: each theme
 * carries its own calibrated glow, and a tint must not overwrite it.
 */
export function tintVars(id: unknown, themeId: string, intensity: number = DEFAULT_COLOR_INTENSITY): Record<string, string> {
  const tint = getTint(id);
  const face = themeId === 'light' ? tint.light : tint.cybergo;
  const brand = brandPaletteForSurface(tint.id, themeId);
  const multiplier = intensityMultiplier(intensity);
  const accent = muteColor(face.base, multiplier);
  return {
    '--accent': accent,
    '--accent-light': muteColor(face.light, multiplier),
    '--border-focus': accent,
    '--accent-dim': muteColor(face.dim, multiplier),
    '--accent-glow': muteColor(face.glow, multiplier),
    '--text-on-accent': onAccentFor(accent),
    '--brand-base': brand.base,
    '--brand-mid': brand.mid,
    '--brand-bright': brand.bright,
    '--brand-tab': brand.tab,
    '--brand-line': brand.line,
    '--brand-wordmark-suffix': `color-mix(in srgb, ${brand.bright} 55%, var(--text-primary))`,
  };
}

/**
 * Swatch colour for the active theme at the live intensity: the accent the
 * theme renders at the current slider position.
 */
export function tintSwatchColor(
  id: unknown,
  themeId: string,
  intensity: number = DEFAULT_COLOR_INTENSITY,
): string {
  return tintVars(id, themeId, intensity)['--accent'];
}

/**
 * Arrow-key navigation for a row of tint radios.
 */
type RadioKeyEvent = Pick<KeyboardEvent, 'key' | 'preventDefault' | 'currentTarget'>;

export function tintRadioKeys(
  event: RadioKeyEvent,
  selector = '[role="radio"]:not(:disabled)'
): void {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const group = event.currentTarget as HTMLElement | null;
  if (!group) return;
  const options = [...group.querySelectorAll<HTMLButtonElement>(selector)];
  const index = options.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  event.preventDefault();
  const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
  const next = options[(index + step + options.length) % options.length];
  next.focus();
  next.click();
}
