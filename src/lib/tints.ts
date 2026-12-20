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
      base: '#c23a7d',
      light: '#f5b8d6',
      glow: 'rgba(194,58,125,0.22)',
      dim: 'rgba(194,58,125,0.16)',
    },
    light: {
      base: '#bd3577',
      light: '#b32a68',
      glow: 'rgba(189,53,119,0.18)',
      dim: 'rgba(189,53,119,0.10)',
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
      base: '#c0312b',
      light: '#f5b3ae',
      glow: 'rgba(192,49,43,0.22)',
      dim: 'rgba(192,49,43,0.16)',
    },
    light: {
      base: '#b52c26',
      light: '#ad2620',
      glow: 'rgba(181,44,38,0.18)',
      dim: 'rgba(181,44,38,0.10)',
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

/**
 * The accent variables a face needs across CyberGo, Gray, and Light.
 *
 * Gray keeps the selected tint (or Silver when monochrome gray is wanted),
 * paired with dark neutral surfaces, so `--text-on-accent` stays white on
 * every tint fill.
 */
export function tintVars(id: unknown, themeId: string): Record<string, string> {
  const tint = getTint(id);
  const face = themeId === 'light' ? tint.light : tint.cybergo;
  return {
    '--accent': face.base,
    '--accent-light': face.light,
    '--border-focus': face.base,
    '--accent-dim': face.dim,
    '--accent-glow': face.glow,
    '--text-on-accent': '#ffffff',
  };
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
