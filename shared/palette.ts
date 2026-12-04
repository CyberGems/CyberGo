/**
 * The colour math a palette guard needs.
 *
 * The light themes are changing by hand, and a guard that reads the stylesheet
 * has to agree with what the eye sees. These helpers turn the two notations
 * the apps use, hex and HSL, into the same luminance and contrast figures
 * WCAG defines, so a check can say "this ink is 4.4:1 on that card" instead of
 * trusting a comment.
 *
 * Kept free of DOM and file access: the tests here and the stylesheet readers
 * import it, and the app never does.
 */

export type Rgb = readonly [number, number, number];

const HEX_RE = /^#?([0-9a-f]{6})$/i;

/** `#rrggbb` or `rrggbb`, with or without the hash. */
export function parseHex(value: string): Rgb | null {
  const match = HEX_RE.exec(value.trim());
  if (!match) return null;
  const digits = match[1];
  return [
    parseInt(digits.slice(0, 2), 16),
    parseInt(digits.slice(2, 4), 16),
    parseInt(digits.slice(4, 6), 16),
  ];
}

/**
 * HSL as CSS writes it: a hue in degrees and saturation and lightness as
 * percentages, the three values the `H S% L%` token form carries.
 */
export function hslToRgb(hue: number, saturation: number, lightness: number): Rgb {
  const h = ((hue % 360) + 360) % 360 / 360;
  const s = Math.min(100, Math.max(0, saturation)) / 100;
  const l = Math.min(100, Math.max(0, lightness)) / 100;
  if (s === 0) {
    const grey = Math.round(l * 255);
    return [grey, grey, grey];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  return [
    Math.round(channel(h + 1 / 3) * 255),
    Math.round(channel(h) * 255),
    Math.round(channel(h - 1 / 3) * 255),
  ];
}

/** The relative luminance WCAG 2 uses, from sRGB channels. */
export function luminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio between two colours, always 1 or greater. */
export function contrast(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** The threshold WCAG AA asks of normal-size body text. */
export const AA_NORMAL = 4.5;

/**
 * Whether a colour belongs to the cyan family.
 *
 * Channel order alone is not enough: the Windows blue #0078d7 also has more
 * blue than red, and it is the colour these light faces are moving away from.
 * The hue is what separates them. A cyan sits near 193 degrees, the Windows
 * blue at 206 and the violet face at 249, so the family is drawn at the point
 * where blue stops being cyan.
 */
export function isCyan(color: Rgb): boolean {
  const [r, g, b] = color.map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  // A neutral grey has no hue to test, and a wash this faint reads as grey.
  if (delta < 0.05) return false;
  let hue: number;
  if (max === r) {
    hue = 60 * (((g - b) / delta) % 6);
  } else if (max === g) {
    hue = 60 * ((b - r) / delta + 2);
  } else {
    hue = 60 * ((r - g) / delta + 4);
  }
  if (hue < 0) hue += 360;
  return hue > 180 && hue < 200;
}
