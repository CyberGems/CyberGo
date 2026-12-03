import type { Lang } from '@shared/types';
import { DEFAULT_LANGUAGE, resolveLanguage } from '../shared/languages';
import de from './i18n/locales/de.json';
import en from './i18n/locales/en.json';
import es from './i18n/locales/es.json';
import fr from './i18n/locales/fr.json';
import it from './i18n/locales/it.json';
import pt from './i18n/locales/pt.json';

/**
 * The shape every catalog must have, taken from the English reference.
 *
 * A locale with a missing key, a renamed key or a string where the reference
 * has an array fails the build instead of falling back to English at runtime.
 */
export type Copy = typeof en;

const CATALOGS: Record<Lang, Copy> = { de, en, es, fr, it, pt };

/** The catalog for a language, always a complete one. */
export function copyOf(lang: Lang | string | null | undefined): Copy {
  return CATALOGS[resolveLanguage(lang)] ?? CATALOGS[DEFAULT_LANGUAGE];
}

export type { Lang };
