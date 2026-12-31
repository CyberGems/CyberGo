import type { CSSProperties } from 'react';
import type { ThemeId } from '@shared/types';
import { THEMES } from '../themes';
import { DEFAULT_COLOR_INTENSITY, tintVars, type TintId } from '../lib/tints';

/**
 * A miniature of one theme with the live accent tint painted in.
 *
 * The theme picker and the tint picker are one card, so the preview has to
 * answer both questions at once: the surfaces come from the theme, the accent
 * chip and the rail pip from the tint the user has selected. Purely
 * decorative: the card's own label is the accessible name.
 */
export default function ThemePreview({ theme, tint, intensity = DEFAULT_COLOR_INTENSITY }: { theme: ThemeId; tint: TintId; intensity?: number }) {
  const vars = THEMES.find((entry) => entry.id === theme)?.vars ?? {};
  const style = {
    '--preview-bg': vars['--bg-app'],
    '--preview-sidebar': vars['--bg-sidebar'],
    '--preview-text': vars['--text-primary'],
    '--preview-subtext': vars['--text-secondary'],
    '--preview-border': vars['--border'],
    '--preview-accent': tintVars(tint, theme, intensity)['--accent'],
  } as CSSProperties;

  return (
    <span className="theme-preview" style={style} aria-hidden="true">
      <span className="theme-preview-rail">
        <span className="theme-preview-pip is-accent" />
        <span className="theme-preview-pip" />
        <span className="theme-preview-pip is-short" />
      </span>
      <span className="theme-preview-body">
        <span className="theme-preview-line" />
        <span className="theme-preview-line is-dim" />
        <span className="theme-preview-line is-short" />
        <span className="theme-preview-chip" />
      </span>
    </span>
  );
}
