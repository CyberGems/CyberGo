import type { ThemeId } from '@shared/types';
import { DEFAULT_COLOR_INTENSITY, normalizeColorIntensity, normalizeTintId, tintVars } from './lib/tints';

export const THEMES: { id: ThemeId; vars: Record<string, string> }[] = [
  {
    // The default face of the app, adapted from the CyberPaste default
    // palette: deep navy surfaces with the steel teal accent that CyberPaste
    // uses for its quiet highlights.
    id: 'cybergo',
    vars: {
      '--bg-app': '#0d0f17',
      '--bg-sidebar': '#10131d',
      '--bg-list': '#131622',
      '--bg-surface': '#1b1f33',
      '--bg-hover': 'rgba(230,240,255,0.06)',
      '--bg-active': 'rgba(58,148,158,0.18)',
      '--bg-input': '#191d2b',
      '--bg-modal': '#171a28',
      '--bg-tooltip': 'rgba(13, 15, 23, 0.97)',
      '--border': '#262d40',
      '--border-strong': '#313a56',
      '--border-focus': '#0d818d',
      '--accent': '#0d818d',
      '--accent-light': '#a6ebf2',
      '--accent-dim': 'rgba(13,129,141,0.16)',
      '--accent-glow': 'rgba(13,129,141,0.22)',
      // The lock-screen halo and the bell shadow read against different
      // surfaces in every theme, so they carry their own glow: a pale glow
      // that works on navy disappears on off-white.
      '--logo-glow': 'rgba(58,148,158,0.62)',
      '--brand-accent': '#7ccdd6',
      '--brand-base': '#11161f',
      '--brand-mid': '#249bb3',
      '--brand-bright': '#5fd4e8',
      '--brand-tab': '#7bc6d4',
      '--brand-line': '#e6e8ec',
      '--brand-wordmark-suffix': 'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
      '--text-primary': '#e6f0ff',
      '--text-secondary': '#a0b4d2',
      '--text-muted': '#6e82a0',
      '--text-on-accent': '#ffffff',
      '--scrollbar-thumb': '#2b3350',
      '--shadow-sm': '0 4px 14px rgba(0,0,0,0.16)',
      '--shadow-md': '0 16px 34px rgba(0,0,0,0.26)',
      '--shadow-lg': '0 26px 70px rgba(0,0,0,0.36)',
      // A danger label is ink on the cards too, where the neon pink this
      // face shipped read at 4.17:1. Lifted until it clears 4.5:1.
      '--danger': '#ff3176',
      '--danger-dim': 'rgba(255,49,118,0.15)',
      '--warning': '#f59e0b',
      '--success': '#22c55e',
      // The tasks kind reads as pending work, not as done, so it keeps its
      // own warm tone instead of borrowing the green of completion.
      '--kind-task': '#f2b34c',
    },
  },
  {
    id: 'gray',
    vars: {
      '--bg-app': '#1a1a1a',
      '--bg-sidebar': '#121212',
      '--bg-list': '#161616',
      '--bg-surface': '#242424',
      '--bg-hover': '#2c2c2c',
      '--bg-active': '#333333',
      '--bg-input': '#121212',
      '--bg-modal': '#1e1e1e',
      '--bg-tooltip': 'rgba(20, 20, 20, 0.97)',
      '--border': '#2d2d2d',
      '--border-strong': '#454545',
      '--border-focus': '#9ca3af',
      '--accent': '#9ca3af',
      '--accent-light': '#d1d5db',
      '--accent-dim': 'rgba(156,163,175,0.15)',
      '--accent-glow': 'rgba(156,163,175,0.20)',
      '--logo-glow': 'rgba(156,163,175,0.60)',
      '--brand-accent': '#7ccdd6',
      '--brand-base': '#1c1c20',
      '--brand-mid': '#249bb3',
      '--brand-bright': '#5fd4e8',
      '--brand-tab': '#7bc6d4',
      '--brand-line': '#e2e2e6',
      '--brand-wordmark-suffix': 'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
      '--text-primary': '#f9fafb',
      '--text-secondary': '#c9d1d9',
      '--text-muted': '#9aa3ad',
      '--text-on-accent': '#111111',
      '--scrollbar-thumb': '#3a3a3a',
      '--shadow-sm': '0 4px 14px rgba(0,0,0,0.18)',
      '--shadow-md': '0 16px 34px rgba(0,0,0,0.3)',
      '--shadow-lg': '0 26px 70px rgba(0,0,0,0.42)',
      '--danger': '#f87171',
      '--danger-dim': 'rgba(248,113,113,0.16)',
      // Gray keeps its own semantic tones instead of collapsing warning,
      // success and task into the accent-light neutral: each one clears 4.5:1
      // on #161616 and #242424, so state stays readable without colour alone.
      '--warning': '#f59e0b',
      '--success': '#22c55e',
      '--kind-task': '#f2b34c',
    },
  },
  {
    id: 'light',
    vars: {
      '--bg-app': '#f4f5f9',
      '--bg-sidebar': '#e8eaf2',
      '--bg-list': '#ffffff',
      '--bg-surface': '#ffffff',
      '--bg-hover': '#eef5f7',
      '--bg-active': '#d9ecf1',
      '--bg-input': '#eef5f7',
      '--bg-modal': '#ffffff',
      '--bg-tooltip': 'rgba(255, 255, 255, 0.98)',
      '--border': '#d0dfe4',
      '--border-strong': '#aec2c9',
      /*
       * The light face is built on cyan, the same family CyberViewer uses for
       * its pale surface. That theme is the reference for how the colour has
       * to change there: a neon cyan reads as a smudge on white, so the fills
       * keep a mid cyan and the text-facing values are darkened until they
       * clear the contrast a violet that size would have had.
       */
      '--border-focus': '#0e7490',
      '--accent': '#0e7490',
      '--accent-light': '#0b6f89',
      '--accent-dim': 'rgba(14,116,144,0.10)',
      // The other two faces sit at 0.20. The light one shipped at 0.12, half
      // of that, and against a white surface it reads as almost nothing: the
      // halos, toggles and button shadows that carry it elsewhere in the app
      // had no presence in this theme. 0.18 is the value that lands on the
      // same perceived contrast the darker surfaces have.
      '--accent-glow': 'rgba(14,116,144,0.18)',
      // The light face needs a different kind of glow, not a stronger one.
      // A wash over a white card subtracts light, so it reads as a smudge
      // around the bell instead of a halo. This is a pale tint of the accent:
      // it colours the card while keeping it bright, which is the only way a
      // glow can read on an off-white surface.
      '--logo-glow': 'rgba(178,226,235,0.85)',
      '--brand-accent': '#0b6f89',
      '--brand-base': '#1a2430',
      '--brand-mid': '#1f8499',
      '--brand-bright': '#1993ad',
      '--brand-tab': '#5cb3c4',
      '--brand-line': '#f0f3f7',
      '--brand-wordmark-suffix': 'color-mix(in srgb, var(--brand-bright) 55%, var(--text-primary))',
      '--text-primary': '#0f2b33',
      '--text-secondary': '#3f6070',
      '--text-muted': '#54707c',
      '--text-on-accent': '#ffffff',
      '--scrollbar-thumb': '#bdd1d8',
      '--shadow-sm': '0 4px 14px rgba(17,45,54,0.08)',
      '--shadow-md': '0 16px 34px rgba(17,45,54,0.12)',
      '--shadow-lg': '0 26px 70px rgba(17,45,54,0.18)',
      '--danger': '#c92020',
      '--danger-dim': 'rgba(201,32,32,0.10)',
      // The active row paints #d9ecf1, the darkest surface of this face, and
      // these three sat at 4.12 there.
      '--warning': '#a74d08',
      '--success': '#137739',
      '--kind-task': '#a74d08',
    },
  },
];

let appliedThemeId: string | null = null;
let appliedTintId: string | null = null;
let appliedIntensity: number | null = null;

/**
 * Applies a theme, and the tint on top of it.
 *
 * The palette in THEMES is the default face; a tint only rewrites the accent
 * variables, so the two are applied together and remembered separately.
 * Rewriting every custom property invalidates the whole style tree, so a
 * switch that only changes the tint writes five values, not the whole palette.
 */
export function applyTheme(id: string, tintId?: string, intensity: number = DEFAULT_COLOR_INTENSITY) {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  const tint = normalizeTintId(tintId);
  const normalizedIntensity = normalizeColorIntensity(intensity);
  if (appliedThemeId === theme.id && appliedTintId === tint && appliedIntensity === normalizedIntensity) return;
  const paletteChanged =
    appliedThemeId !== theme.id || !document.documentElement.style.getPropertyValue('--bg-app');
  appliedThemeId = theme.id;
  appliedTintId = tint;
  appliedIntensity = normalizedIntensity;
  if (paletteChanged) {
    for (const [key, value] of Object.entries(theme.vars)) {
      document.documentElement.style.setProperty(key, value);
    }
  }
  for (const [key, value] of Object.entries(tintVars(tint, theme.id, normalizedIntensity))) {
    document.documentElement.style.setProperty(key, value);
  }
  document.documentElement.style.colorScheme = theme.id === 'light' ? 'light' : 'dark';
  localStorage.setItem('cybergo-theme', theme.id);
  localStorage.setItem('cybergo-tint', tint);
  localStorage.setItem('cybergo-intensity', String(normalizedIntensity));
}
