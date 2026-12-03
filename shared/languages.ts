import registry from './languages.json';

/**
 * Single source of truth for the languages the UI can render.
 *
 * `languages.json` is read by four runtimes: the React renderer, the Electron
 * main process (tray menu, native dialogs, sample reminders), the Node guards
 * that check the catalogs and the installer, and electron-builder through
 * `package.json`. Adding a language is one entry there plus its locale file, so
 * the app, the guards and the installer agree by construction.
 *
 * `htmlLang` goes to `document.documentElement.lang`; `intlLocale` drives Intl
 * date, number and plural formatting. `weekStart` is a CLDR property of the
 * locale, not a product preference: it says whether the calendar starts on
 * Sunday or Monday. `nsisLanguage` is the name electron-builder expects for the
 * NSIS installer, kept so the installer languages can be checked against the
 * same registry instead of a second hand-written list.
 */
export type WeekStart = 'sunday' | 'monday';

/**
 * Shipped codes, derived from the registry keys.
 *
 * The registry widens `defaultLanguage` to `string` because a JSON import
 * carries no literal types, but the key set survives, so this union cannot
 * drift from the list the way a hand-written one would.
 */
export type LanguageCode = keyof typeof registry.languages & string;

export interface LanguageEntry {
  code: LanguageCode;
  nativeName: string;
  htmlLang: string;
  intlLocale: string;
  weekStart: WeekStart;
  nsisLanguage: string;
}

interface Registry {
  defaultLanguage: string;
  languages: Record<string, Omit<LanguageEntry, 'code'>>;
}

const registryData = registry as Registry;

/** Every language this build ships, in registry order. */
export const LANGUAGES: readonly LanguageEntry[] = Object.keys(registryData.languages).map(
  (code) => ({ code: code as LanguageCode, ...registryData.languages[code]! }),
);

/** Shipped codes, in registry order. */
export const LANGUAGE_CODES = LANGUAGES.map((language) => language.code);

/** Language used when the setting is missing, unknown or unsupported. */
export const DEFAULT_LANGUAGE = registryData.defaultLanguage as LanguageCode;

/** Options for a language picker, labelled in the language's own name. */
export const LANGUAGE_OPTIONS: readonly { value: LanguageCode; label: string }[] = LANGUAGES.map(
  (language) => ({ value: language.code, label: language.nativeName }),
);

/**
 * Bare lowercase language subtag, with the region dropped ("es-419" -> "es").
 *
 * The system locale arrives as a full tag, and a stored setting can carry a
 * regional variant from an older build, so every comparison goes through here.
 */
export function baseCode(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().split(/[-_]/)[0] ?? '';
}

/** True when `value` names a language the UI ships translations for. */
export function isSupportedLanguage(value?: string | null): boolean {
  return LANGUAGE_CODES.includes(baseCode(value) as LanguageCode);
}

/**
 * Resolve a stored setting into a shipped code.
 *
 * `systemLanguage` is the second chance: a database written by a build with a
 * different language set may hold a code this build no longer ships, and the OS
 * locale is a better answer than dropping straight to the default.
 * `DEFAULT_LANGUAGE` is the last resort.
 */
export function resolveLanguage(
  value?: string | null,
  systemLanguage?: string | null,
): LanguageCode {
  if (isSupportedLanguage(value)) return baseCode(value) as LanguageCode;
  if (isSupportedLanguage(systemLanguage)) return baseCode(systemLanguage) as LanguageCode;
  return DEFAULT_LANGUAGE;
}

/** Entry for a code, or the default entry when the code is unknown. */
export function languageInfo(value?: string | null): LanguageEntry {
  const code = resolveLanguage(value);
  return LANGUAGES.find((language) => language.code === code) ?? LANGUAGES[0]!;
}

/** Intl locale for a stored code, never empty. */
export function intlLocale(value?: string | null): string {
  return languageInfo(value).intlLocale;
}

/** BCP 47 tag for the document, never empty. */
export function htmlLang(value?: string | null): string {
  return languageInfo(value).htmlLang;
}

/**
 * First day of the week for a stored code.
 *
 * The registry carries it because the calendar grid needs the answer on every
 * render, and because the Node guards have to read the same value.
 * `scripts/check-i18n.mjs` compares it with `Intl.Locale.prototype.getWeekInfo()`
 * so the table cannot drift from CLDR.
 */
export function weekStart(value?: string | null): WeekStart {
  return languageInfo(value).weekStart;
}

/** 0 for Sunday, 1 for Monday: the shape `Date.getDay()` uses. */
export function weekStartIndex(value?: string | null): 0 | 1 {
  return weekStart(value) === 'monday' ? 1 : 0;
}
