import type { Freq, Importance, Recurrence } from './types';
import { formatLocalInput, nextDate, nthWeekdayOfMonth, normalizeRecurrence } from './schedule';

export interface QuickDraft {
  title: string;
  allDay: boolean;
  start: Date | null;
  importance: Importance;
  recurrence: Recurrence | null;
}

export type QuickPreset = '10m' | '1h' | 'tonight' | 'tomorrow9';

/**
 * Word edges that work around accents.
 *
 * JavaScript's `\b` is ASCII only: it never matches before "übermorgen" or
 * after "lunedì", so a phrase in German, French, Italian or Portuguese kept
 * its day word in the title. These lookarounds treat any letter or digit as a
 * word character.
 */
const WB = String.raw`(?<![\p{L}\p{N}])`;
const WE = String.raw`(?![\p{L}\p{N}])`;

/**
 * Weekday names of every language Quick Add reads, folded, with the
 * `Date.getDay()` index. A word shared by two languages means the same day.
 */
const WEEKDAY_INDEX: Record<string, number> = {
  domingo: 0, sunday: 0, sonntag: 0, dimanche: 0, domenica: 0,
  lunes: 1, monday: 1, montag: 1, lundi: 1, lunedi: 1, 'lunedì': 1, segunda: 1,
  martes: 2, tuesday: 2, dienstag: 2, mardi: 2, martedi: 2, 'martedì': 2, terca: 2,
  miercoles: 3, 'miércoles': 3, wednesday: 3, mittwoch: 3, mercredi: 3, mercoledi: 3,
  'mercoledì': 3, quarta: 3,
  jueves: 4, thursday: 4, donnerstag: 4, jeudi: 4, giovedi: 4, 'giovedì': 4, quinta: 4,
  viernes: 5, friday: 5, freitag: 5, vendredi: 5, venerdi: 5, 'venerdì': 5, sexta: 5,
  sabado: 6, 'sábado': 6, saturday: 6, samstag: 6, samedi: 6, sabato: 6,
};

/**
 * Number words. The alternation is longest first, so a compound such as
 * "treinta y uno" is not cut down to "treinta" before it can match.
 */
const NUMBER_WORDS: Record<string, number> = {
  cero: 0, zero: 0,
  uno: 1, una: 1, un: 1, one: 1, eins: 1, ein: 1, eine: 1, une: 1, uma: 1,
  dos: 2, two: 2, zwei: 2, deux: 2, due: 2, dois: 2, duas: 2,
  tres: 3, three: 3, drei: 3, trois: 3, tre: 3,
  cuatro: 4, four: 4, vier: 4, quatre: 4, quattro: 4, quatro: 4,
  cinco: 5, five: 5, fünf: 5, funf: 5, cinq: 5, cinque: 5,
  seis: 6, six: 6, sechs: 6, sei: 6,
  siete: 7, seven: 7, sieben: 7, sept: 7, sette: 7, sete: 7,
  ocho: 8, eight: 8, acht: 8, huit: 8, otto: 8, oito: 8,
  nueve: 9, nine: 9, neun: 9, neuf: 9, nove: 9,
  diez: 10, ten: 10, zehn: 10, dix: 10, dieci: 10, dez: 10,
  once: 11, eleven: 11, elf: 11, onze: 11, undici: 11,
  doce: 12, twelve: 12, zwölf: 12, zwolf: 12, douze: 12, dodici: 12, doze: 12,
  trece: 13, thirteen: 13, dreizehn: 13, treize: 13, tredici: 13, treze: 13,
  catorce: 14, fourteen: 14, vierzehn: 14, quatorze: 14, quattordici: 14, catorze: 14,
  quince: 15, fifteen: 15, fünfzehn: 15, funfzehn: 15, quinze: 15, quindici: 15,
  dieciseis: 16, dieciséis: 16, sixteen: 16, sechzehn: 16, seize: 16, sedici: 16,
  dezesseis: 16, dezasseis: 16,
  diecisiete: 17, seventeen: 17, siebzehn: 17, diciassette: 17, dezessete: 17,
  dixsept: 17, 'dix-sept': 17,
  dieciocho: 18, eighteen: 18, achtzehn: 18, diciotto: 18, dezoito: 18,
  dixhuit: 18, 'dix-huit': 18,
  diecinueve: 19, nineteen: 19, neunzehn: 19, diciannove: 19, dezenove: 19,
  dixneuf: 19, 'dix-neuf': 19,
  veinte: 20, twenty: 20, zwanzig: 20, vingt: 20, venti: 20, vinte: 20,
  veintiuno: 21, twentyone: 21, einundzwanzig: 21,
  ventuno: 21, 'vingt et un': 21, vingtetun: 21, 'vinte e um': 21, vinteeum: 21,
  veintidos: 22, veintidós: 22, twentytwo: 22, 'twenty two': 22,
  zweiundzwanzig: 22, ventidue: 22, 'vingt-deux': 22, vingtdeux: 22,
  'vinte e dois': 22, vinteedois: 22,
  veintitres: 23, veintitrés: 23, twentythree: 23, dreiundzwanzig: 23, ventitre: 23,
  veinticuatro: 24, twentyfour: 24, vierundzwanzig: 24, ventiquattro: 24,
  veinticinco: 25, twentyfive: 25, fünfundzwanzig: 25, funfundzwanzig: 25, venticinque: 25,
  veintiseis: 26, veintiséis: 26, twentysix: 26, ventisei: 26,
  veintisiete: 27, twentyseven: 27, ventisette: 27,
  veintiocho: 28, twentyeight: 28, ventotto: 28,
  veintinueve: 29, twentynine: 29, ventinove: 29,
  treinta: 30, thirty: 30, dreissig: 30, dreißig: 30, trente: 30, trenta: 30, trinta: 30,
  treintauno: 31, treintayuno: 31, 'treinta y uno': 31, thirtyone: 31, 'thirty one': 31,
  einunddreissig: 31, einunddreißig: 31, 'trente et un': 31, trentuno: 31,
  'trinta e um': 31,
};

const NUMBER_TOKEN = String.raw`(?:\d{1,2}|${
  Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length)
    .join('|')
})`;

const WEEKDAY_TOKEN = String.raw`(?:${
  Object.keys(WEEKDAY_INDEX)
    .sort((a, b) => b.length - a.length)
    .join('|')
})(?:-feira)?`;

/**
 * Words that turn a plain hour into a moment of the day. A bare number is
 * never a time, so "buy 3 apples" stays intact.
 */
const TIME_MARKER = String.raw`(?:a\.?\s*m\.?|p\.?\s*m\.?|am|pm|in\s+the\s+(?:morning|afternoon|evening)|in\s+(?:morning|afternoon|evening)|morning|afternoon|evening|night|de\s+la\s+ma[nñ]ana|por\s+la\s+ma[nñ]ana|de\s+la\s+tarde|por\s+la\s+tarde|de\s+la\s+noche|por\s+la\s+noche|la\s+ma[nñ]ana|la\s+tarde|la\s+noche|morgens|vormittags|mittags|nachmittags|abends|nachts|fr[uü]h|du\s+matin|de\s+l'apr[eè]s-midi|du\s+soir|le\s+matin|l'apr[eè]s-midi|le\s+soir|la\s+nuit|matin|apr[eè]s-midi|soir|nuit|di\s+mattina|del\s+mattino|di\s+pomeriggio|del\s+pomeriggio|di\s+sera|della\s+sera|di\s+notte|della\s+notte|mattina|mattino|pomeriggio|sera|notte|da\s+manh[aã]|[aà]\s+tarde|da\s+tarde|de\s+tarde|[aà]\s+noite|da\s+noite|de\s+noite|manh[aã]|tarde|noite)${WE}`;

/** Prepositions that introduce an hour on their own. */
const TIME_PREFIX = String.raw`(?:a\s+las?|at|from|desde|de\s+las|um|alle|ore|às|as\s+la)`;

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function at(day: Date, hour: number, minute: number): Date {
  const next = new Date(day.getTime());
  next.setHours(hour, minute, 0, 0);
  return next;
}

function isPmMarker(marker: string): boolean {
  const mark = fold(marker).replace(/[.\s]/g, '');
  return mark.includes('pm') || mark.includes('tarde') || mark.includes('noche')
    || mark.includes('evening') || mark.includes('afternoon') || mark.includes('night')
    || mark.includes('nachmittag') || mark.includes('abend') || mark.includes('nacht')
    || mark.includes('apresmidi') || mark.includes('soir') || mark.includes('nuit')
    || mark.includes('pomeriggio') || mark.includes('sera') || mark.includes('notte')
    || mark.includes('noite');
}

function isAmMarker(marker: string): boolean {
  const mark = fold(marker).replace(/[.\s]/g, '');
  return mark.includes('am') || mark.includes('manana') || mark.includes('morning')
    || mark.includes('morgens') || mark.includes('vormittag') || mark.includes('fruh')
    || mark.includes('matin') || mark.includes('mattina') || mark.includes('mattino')
    || mark.includes('manha');
}

/**
 * Turns an hour into a 24 hour value. A written meridian wins, otherwise the
 * business hours rule keeps the same phrase meaning the same thing no matter
 * which day word surrounds it.
 */
function resolveHour(hour: number, marker: string | null): number {
  if (marker) {
    if (hour > 12) return hour;
    if (isPmMarker(marker)) return hour === 12 ? 12 : hour + 12;
    return hour === 12 ? 0 : hour;
  }
  if (hour >= 13) return hour;
  if (hour >= 1 && hour <= 6) return hour + 12;
  return hour;
}

interface TimeFragment {
  rest: string;
  hour: number;
  minute: number;
  marker: string | null;
}

/** Pulls a time out of the sentence, wherever it sits, and removes it. */
function extractTime(rest: string): TimeFragment | null {
  // Each pattern is tried against the untouched text, so a match that turns
  // out to be an impossible hour leaves the sentence alone. The language
  // specific shapes come first: German "um 15 Uhr" and French "15h30" would
  // otherwise leave "Uhr" or "h30" behind in the title.
  const patterns: { source: string; marker: boolean }[] = [
    { source: String.raw`${WB}(?:um\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*uhr${WE}`, marker: false },
    // Portuguese "às 15h" has to be tried before the French "15h" shape,
    // because that one would match the hour and leave "às" in the title.
    { source: String.raw`${WB}(?:às|as)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(?:horas?|h)${WE}`, marker: false },
    { source: String.raw`${WB}(?:à\s+)?(\d{1,2})\s*h(?:\s*(\d{2}))?${WE}`, marker: false },
    { source: String.raw`${WB}${TIME_PREFIX}\s+(\d{1,2})(?:[:.](\d{2}))?(?:\s*(${TIME_MARKER}))?`, marker: true },
    { source: String.raw`${WB}(\d{1,2})(?:[:.](\d{2}))?\s*(${TIME_MARKER})`, marker: true },
    { source: String.raw`${WB}(\d{1,2}):(\d{2})`, marker: false },
  ];
  for (const pattern of patterns) {
    const hit = consume(rest, pattern.source);
    if (!hit) continue;
    const hour = Number(hit.match[1]);
    const minute = Number(hit.match[2] || 0);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) continue;
    return {
      rest: hit.rest,
      hour,
      minute,
      marker: pattern.marker ? hit.match[3] ?? null : null,
    };
  }
  return null;
}

type DaySpec =
  | { kind: 'offset'; days: number }
  | { kind: 'fixed'; hour: number; minute: number }
  | { kind: 'weekday'; index: number; strict: boolean };

interface DayFragment {
  rest: string;
  day: DaySpec;
}

/**
 * Day words, most specific first.
 *
 * Compounds have to be checked before their parts: "heute Abend" contains
 * "heute", "dopodomani" contains "domani" and "übermorgen" contains "morgen".
 * The morning forms come before the tomorrow forms for the same reason in
 * Spanish ("esta mañana" is this morning, "mañana" is tomorrow).
 */
const DAY_PATTERNS: { source: string; day: DaySpec }[] = [
  {
    source: String.raw`${WB}(?:pasado\s+ma[nñ]ana|day\s+after\s+tomorrow|[uü]bermorgen|apr[eè]s-demain|dopodomani|depois\s+de\s+amanh[aã])${WE}`,
    day: { kind: 'offset', days: 2 },
  },
  {
    source: String.raw`${WB}(?:esta\s+ma[nñ]ana|this\s+morning|heute\s+(?:morgen|fr[uü]h)|ce\s+matin|stamattina|stamani|questa\s+mattina|esta\s+manh[aã]|hoje\s+de\s+manh[aã])${WE}`,
    day: { kind: 'fixed', hour: 9, minute: 0 },
  },
  {
    source: String.raw`${WB}(?:esta\s+noche|tonight|heute\s+(?:abend|nacht)|ce\s+soir|stasera|questa\s+sera|hoje\s+[aà]\s+noite|esta\s+noite)${WE}`,
    day: { kind: 'fixed', hour: 21, minute: 0 },
  },
  {
    source: String.raw`${WB}(?:esta\s+tarde|this\s+afternoon|this\s+evening|heute\s+nachmittag|cet\s+apr[eè]s-midi|questo\s+pomeriggio|oggi\s+pomeriggio|hoje\s+[aà]\s+tarde)${WE}`,
    day: { kind: 'fixed', hour: 18, minute: 0 },
  },
  {
    // Spanish keeps its guard against "de la mañana" and "por la mañana",
    // which are time markers; German keeps its guard against "heute morgen".
    source: String.raw`${WB}(?:(?<!de\s)(?<!por\s)(?<!esta\s)(?:la\s+ma[nñ]ana|ma[nñ]ana)|tomorrow|(?<!heute\s)morgen|demain|domani|amanh[aã])${WE}`,
    day: { kind: 'offset', days: 1 },
  },
  {
    // The typographic apostrophe (’) is what a French keyboard produces, so
    // both spellings are accepted.
    source: String.raw`${WB}(?:hoy|today|heute|aujourd['’]?hui|oggi|hoje)${WE}`,
    day: { kind: 'offset', days: 0 },
  },
];

/** Pulls a day out of the sentence, wherever it sits, and removes it. */
function extractDay(rest: string): DayFragment | null {
  for (const pattern of DAY_PATTERNS) {
    const hit = consume(rest, pattern.source);
    if (hit) return { rest: hit.rest, day: pattern.day };
  }
  const weekday = consume(
    rest,
    String.raw`${WB}(?:el\s+|la\s+|los\s+|on\s+|the\s+|am\s+|an\s+|ce\s+|le\s+|il\s+|na\s+|no\s+|o\s+|questo\s+|questa\s+|neste\s+|nesta\s+)?(?:pr[oó]xim[oa]?|next|este|esta|this|n[aä]chsten|naechsten|prochain|prossim[oa]|pr[oó]xim[ao])?\s*(${WEEKDAY_TOKEN})${WE}`,
  );
  if (weekday) {
    const name = fold(weekday.match[1]);
    const index = WEEKDAY_INDEX[name];
    if (index !== undefined) {
      const strict = /\b(?:proximo|next|n[aä]chsten|naechsten|prochain|prossimo)\b/.test(fold(weekday.match[0]));
      return { rest: weekday.rest, day: { kind: 'weekday', index, strict } };
    }
  }
  const days = consume(
    rest,
    String.raw`${WB}(?:en|dentro\s+de|in|dans|tra|fra|em)\s+(${NUMBER_TOKEN})\s*(?:d[ií]as?|days?|tage?n?|jours?|giorni|dias?)${WE}`,
  );
  const dayCount = days ? numberValue(days.match[1]) : null;
  if (days && dayCount !== null) {
    return { rest: days.rest, day: { kind: 'offset', days: dayCount } };
  }
  return null;
}

/**
 * Combines a day and a time. A written day is fixed, so it never rolls over.
 * Without a day the target is today, moved to tomorrow when the moment has
 * already passed.
 */
function combineDayAndTime(day: DaySpec | null, time: TimeFragment | null, now: Date): Date | null {
  if (!day && !time) return null;
  const hour = time ? resolveHour(time.hour, time.marker) : 9;
  const minute = time ? time.minute : 0;
  if (!day) {
    const today = at(now, hour, minute);
    return today.getTime() >= now.getTime() ? today : addDays(today, 1);
  }
  if (day.kind === 'offset') return at(addDays(now, day.days), hour, minute);
  if (day.kind === 'fixed') return time ? at(now, hour, minute) : at(now, day.hour, day.minute);
  const delta = (day.index - now.getDay() + 7) % 7;
  if (day.strict) {
    const next = delta === 0 ? 7 : delta;
    return at(addDays(now, next), hour, minute);
  }
  const when = at(addDays(now, delta), hour, minute);
  return when.getTime() < now.getTime() ? addDays(when, 7) : when;
}

interface RelativeFragment {
  rest: string;
  start: Date;
}

/** Pulls an offset from now, such as "en 10 minutos" or "in 2 hours". */
function extractRelative(rest: string, now: Date): RelativeFragment | null {
  const minutes = consume(
    rest,
    String.raw`${WB}(?:en|dentro\s+de|in|dans|tra|fra|em)\s+(${NUMBER_TOKEN})\s*(?:minutos?|mins?|min|minutes?|minuten?|minuti)${WE}`,
  );
  const minuteCount = minutes ? numberValue(minutes.match[1]) : null;
  if (minutes && minuteCount !== null) {
    return { rest: minutes.rest, start: new Date(now.getTime() + minuteCount * 60_000) };
  }
  const half = consume(
    rest,
    String.raw`${WB}(?:en\s+media\s+hora|en\s+medio\s+hora|in\s+half\s+an\s+hour|in\s+einer\s+halben\s+stunde|dans\s+une\s+demi-heure|mezz'?ora|meia\s+hora)${WE}`,
  );
  if (half) return { rest: half.rest, start: new Date(now.getTime() + 30 * 60_000) };
  const hours = consume(
    rest,
    String.raw`${WB}(?:en|dentro\s+de|in|dans|tra|fra|em)\s+(${NUMBER_TOKEN})\s*(?:horas?|hrs?|hours?|stunden?|heures?|ore)${WE}`,
  );
  const hourCount = hours ? numberValue(hours.match[1]) : null;
  if (hours && hourCount !== null) {
    return { rest: hours.rest, start: new Date(now.getTime() + hourCount * 3_600_000) };
  }
  const oneHour = consume(
    rest,
    String.raw`${WB}(?:en\s+una\s+hora|en\s+1\s+hora|dentro\s+de\s+una\s+hora|in\s+an\s+hour|in\s+1\s+hour|in\s+einer\s+stunde|dans\s+une\s+heure|tra\s+un'?ora|em\s+uma\s+hora)${WE}`,
  );
  if (oneHour) return { rest: oneHour.rest, start: new Date(now.getTime() + 3_600_000) };
  return null;
}

interface RecurrenceMatch {
  rest: string;
  recurrence: Recurrence;
  start: Date;
}

function numberValue(raw: string | undefined): number | null {
  if (!raw) return null;
  const normalized = fold(raw).replace(/[-\s]/g, '');
  if (/^\d+$/.test(normalized)) return Number(normalized);
  return NUMBER_WORDS[normalized] ?? null;
}

function frequencyForUnit(raw: string): Freq | null {
  const unit = fold(raw);
  if (
    unit.startsWith('dia') || unit.startsWith('diari') || unit === 'daily' || unit.startsWith('day')
    || unit.startsWith('tag') || unit.startsWith('jour') || unit.startsWith('quotidien')
    || unit.startsWith('giorn')
  ) return 'daily';
  if (
    unit.startsWith('semana') || unit.startsWith('semanal') || unit.startsWith('week')
    || unit.startsWith('woche') || unit.startsWith('hebdo') || unit.startsWith('settiman')
  ) return 'weekly';
  // "semaine" is the French week, and "mois" the French month; both are
  // separate words from the Spanish and Italian ones, so they need their own
  // prefix here instead of matching a shared stem.
  if (unit.startsWith('semaine')) return 'weekly';
  if (
    unit.startsWith('mes') || unit.startsWith('mensual') || unit.startsWith('month')
    || unit.startsWith('monat') || unit.startsWith('mois') || unit.startsWith('mensil')
    || unit === 'mese' || unit === 'mesi'
  ) return 'monthly';
  if (
    unit.startsWith('ano') || unit.startsWith('anual') || unit.startsWith('year')
    || unit.startsWith('jahr') || unit.startsWith('annee') || unit.startsWith('ann')
    || unit === 'an' || unit.startsWith('ans') || unit.startsWith('anno') || unit.startsWith('anni')
  ) return 'yearly';
  return null;
}

/**
 * The end of a repetition, when it is a real calendar date.
 *
 * The shape alone is not enough: 2026-02-31 would be rolled over by the date
 * constructor to a March day and the series would end when it should not.
 */
function recurrenceUntil(raw: string): string | null {
  let value = raw;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parts = raw.split(/[/-]/).map(Number);
    if (parts.length !== 3) return null;
    const [day, month, year] = parts;
    if (!day || !month || !year) return null;
    value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (!year || month < 1 || month > 12 || day < 1) return null;
  const probe = new Date(2000, 0, 1);
  probe.setFullYear(year, month - 1, day);
  probe.setHours(0, 0, 0, 0);
  if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) return null;
  return value;
}

function nextMonthlyDay(day: number, hour: number, minute: number, now: Date): Date {
  for (let offset = 0; offset <= 24; offset += 1) {
    const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const candidate = new Date(month.getFullYear(), month.getMonth(), Math.min(day, last), hour, minute, 0, 0);
    if (candidate.getTime() > now.getTime()) return candidate;
  }
  return at(addDays(now, 31), hour, minute);
}

function nextWeekday(weekday: number, hour: number, minute: number, now: Date): Date {
  let delta = (weekday - now.getDay() + 7) % 7;
  let candidate = at(addDays(now, delta), hour, minute);
  if (candidate.getTime() <= now.getTime()) {
    delta += 7;
    candidate = at(addDays(now, delta), hour, minute);
  }
  return candidate;
}

/**
 * The first occurrence of an ordinal weekday on or after now, looking ahead a
 * whole year so a monthly rule always finds one.
 */
function nextWeekdayOccurrence(weekday: number, weekOfMonth: number, hour: number, minute: number, now: Date): Date | null {
  const baseMonth = now.getMonth();
  for (let offset = 0; offset <= 12; offset += 1) {
    const month = baseMonth + offset;
    const day = nthWeekdayOfMonth(now.getFullYear(), month, weekday, weekOfMonth);
    if (!day) continue;
    const candidate = at(day, hour, minute);
    if (candidate.getTime() > now.getTime()) return candidate;
  }
  return null;
}

/** Every word that can introduce a repeat, in any shipped language. */
const EVERY_MARKER = String.raw`(?:a\s+cada|cada|todos\s+los|todas\s+as|todos\s+os|todo|toda|los|every|each|jeden|jede|jedes|alle|chaque|tous\s+les|toutes\s+les|ogni|tutti\s+i|tutte\s+le)`;

/**
 * The ordinal that names an occurrence inside a month, such as "the first
 * Monday" or "the last Friday". `-1` marks the last one, the other values are
 * the 1-based position. `fold` strips the accents before this table is read.
 */
const WEEK_ORDINAL: Record<string, number> = {
  primer: 1, primero: 1, primera: 1, first: 1, erste: 1, erster: 1, erstes: 1,
  premier: 1, premiere: 1, 'première': 1, primo: 1, prima: 1, primeiro: 1, primeira: 1,
  segundo: 2, segunda: 2, second: 2, seconde: 2, zweite: 2, zweiter: 2, zweites: 2,
  secondo: 2, seconda: 2,
  tercer: 3, tercero: 3, tercera: 3, third: 3, dritte: 3, dritter: 3, drittes: 3,
  troisieme: 3, 'troisième': 3, terzo: 3, terza: 3, terceiro: 3, terceira: 3,
  cuarto: 4, cuarta: 4, fourth: 4, vierte: 4, vierter: 4, viertes: 4,
  quatrieme: 4, 'quatrième': 4, quarto: 4, quarta: 4,
  ultimo: -1, 'último': -1, ultima: -1, 'última': -1, last: -1,
  letzte: -1, letzter: -1, letztes: -1,
  dernier: -1, derniere: -1, 'dernière': -1,
};

/** The set of writeable ordinals for the month rule regex. */
const ORDINAL_TOKEN = Object.keys(WEEK_ORDINAL).sort((a, b) => b.length - a.length).join('|');

const MONTH_SUFFIX = String.raw`(?:del\s+mes|of\s+the\s+month|des\s+monats|du\s+mois|del\s+mese|do\s+m[eê]s|de\s+cada\s+mes(?:es)?|of\s+every\s+month(?:s)?|de\s+chaque\s+mois|di\s+ogni\s+mese|de\s+cada\s+m[eê]s)`;

/**
 * Reads "the first Monday of the month" and its equivalents, which the plain
 * day-of-month anchor cannot express. The article in front of the ordinal is
 * part of the phrase and is removed with it.
 */
function extractNthWeekday(rest: string): { rest: string; weekday: number; weekOfMonth: number } | null {
  const hit = consume(
    rest,
    String.raw`${WB}(?:el\s+|los\s+|la\s+|las\s+|the\s+|il\s+|le\s+|la\s+|l['’]|una\s+|der\s+|den\s+|am\s+|o\s+|a\s+|na\s+|no\s+)?(${ORDINAL_TOKEN})\s+(${WEEKDAY_TOKEN})\s+${MONTH_SUFFIX}${WE}`,
  );
  if (!hit) return null;
  const ordinal = WEEK_ORDINAL[fold(hit.match[1])];
  const weekday = WEEKDAY_INDEX[fold(hit.match[2])];
  if (ordinal == null || weekday == null) return null;
  return { rest: hit.rest, weekday, weekOfMonth: ordinal };
}

/**
 * Normalizes a parsed rule. Daily and weekly rules carry no day anchor, so the
 * empty field the normalizer adds is dropped to keep their shape unchanged.
 */
function normalizedRecurrence(rec: Recurrence, start: Date): Recurrence {
  const normalized = normalizeRecurrence(rec, formatLocalInput(start)) ?? rec;
  if (normalized.freq === 'daily' || normalized.freq === 'weekly') {
    return { freq: normalized.freq, interval: normalized.interval, until: normalized.until };
  }
  return normalized;
}

function consumeRecurrenceUntil(rest: string): { rest: string; until: string } | null {
  const hit = consume(
    rest,
    String.raw`${WB}(?:hasta|until|bis|jusqu'au|jusqu\s+au|fino\s+al|at[eé])(?:\s+(?:el|the|dem|le|il|o))?\s+(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})${WE}`,
  );
  if (!hit) return null;
  const until = recurrenceUntil(hit.match[1]);
  return until ? { rest: hit.rest, until } : null;
}

function parseRecurrence(rest: string, now: Date): RecurrenceMatch | null {
  const nth = extractNthWeekday(rest);
  if (nth) {
    // "the first Monday of the month" pins the day by weekday and ordinal, so
    // it is a monthly series with no day-of-month anchor.
    let remaining = nth.rest;
    const until = consumeRecurrenceUntil(remaining);
    if (until) remaining = until.rest;
    const time = extractTime(remaining);
    if (time) remaining = time.rest;
    const hour = time ? resolveHour(time.hour, time.marker) : 9;
    const minute = time?.minute ?? 0;
    const base: Recurrence = {
      freq: 'monthly',
      interval: 1,
      until: until?.until ?? null,
      dayOfMonth: null,
      weekday: nth.weekday,
      weekOfMonth: nth.weekOfMonth,
    };
    const start = nextWeekdayOccurrence(nth.weekday, nth.weekOfMonth, hour, minute, now);
    if (!start) return null;
    const recurrence = normalizedRecurrence(base, start);
    return { rest: remaining, recurrence, start };
  }
  const dayMonthly = consume(
    rest,
    String.raw`${WB}(?:cada\s+|an\s+jedem\s+|jedem\s+|jeden\s+|no\s+dia\s+|o\s+dia\s+|dia\s+)?(?:el\s+|los\s+|the\s+|on\s+the\s+|il\s+|le\s+|dem\s+|den\s+|am\s+)?(?:d[ií]a|day|tag)?\s*(${NUMBER_TOKEN})(?:st|nd|rd|th|\.)?\s+(?:de\s+cada\s+mes(?:es)?|of\s+every\s+month(?:s)?|de\s+chaque\s+mois|di\s+ogni\s+mese|de\s+cada\s+m[eê]s|des\s+monats)${WE}`,
  );
  // "on monday" is a single day, not a repeat, so "on" is not a repeat marker.
  const weekday = dayMonthly
    ? null
    : consume(rest, String.raw`${WB}${EVERY_MARKER}\s+(${WEEKDAY_TOKEN})s?${WE}`);
  const interval = dayMonthly || weekday
    ? null
    : consume(
      rest,
      String.raw`${WB}${EVERY_MARKER}\s+(?:(` + NUMBER_TOKEN + String.raw`)\s+)?(d[ií]a?s?|diari[oa]s?|daily|days?|semanas?|semanal(?:es)?|weekly|weeks?|m[eê]s(?:es)?|mensual(?:es)?|monthly|months?|a[nñ]os?|anual(?:es)?|yearly|years?|tage?n?|t[aä]glich|wochen?|w[oö]chentlich|monate?n?|monatlich|jahre?n?|j[aä]hrlich|jours?|quotidien(?:ne)?|semaines?|hebdomadaire|mois|mensuel(?:le)?|ann[eé]es?|ans?|annuel(?:le)?|giorn[oi]|giornalier[oa]|settimane?|settimanale|mese|mesi|mensile|anno|anni|annuale|dias?|diariamente|semanalmente|mensalmente|anualmente)${WE}`,
    );
  const monthlyDay = dayMonthly ? numberValue(dayMonthly.match[1].replace(/(?:st|nd|rd|th|\.)$/i, '')) : null;
  const weekdayName = weekday ? fold(weekday.match[1]) : null;
  const weekdayIndex = weekdayName !== null ? (WEEKDAY_INDEX[weekdayName] ?? -1) : -1;
  const unit = interval ? frequencyForUnit(interval.match[2]) : null;
  if (!dayMonthly && !weekday && !interval) return null;
  if (dayMonthly && (!monthlyDay || monthlyDay < 1 || monthlyDay > 31)) return null;
  if (weekday && weekdayIndex < 0) return null;
  if (interval && !unit) return null;

  let remaining = (dayMonthly || weekday || interval)!.rest;
  const until = consumeRecurrenceUntil(remaining);
  if (until) remaining = until.rest;
  const time = extractTime(remaining);
  if (time) remaining = time.rest;
  const hour = time ? resolveHour(time.hour, time.marker) : 9;
  const minute = time?.minute ?? 0;
  let recurrence: Recurrence;
  let start: Date;

  if (dayMonthly) {
    recurrence = { freq: 'monthly', interval: 1, until: until?.until ?? null, dayOfMonth: monthlyDay };
    start = nextMonthlyDay(monthlyDay!, hour, minute, now);
    recurrence = normalizeRecurrence(recurrence, formatLocalInput(start)) ?? recurrence;
  } else if (weekday) {
    const base: Recurrence = { freq: 'weekly', interval: 1, until: until?.until ?? null };
    start = nextWeekday(weekdayIndex, hour, minute, now);
    recurrence = normalizedRecurrence(base, start);
  } else {
    const count = Math.max(1, numberValue(interval!.match[1]) ?? 1);
    const base: Recurrence = { freq: unit!, interval: count, until: until?.until ?? null };
    // The anchor is the day the user asked for, not the day the first
    // occurrence had to be shortened to. A series created on the 31st keeps
    // the 31st, instead of settling on the 28th of a shorter month.
    const anchored: Recurrence = base.freq === 'monthly' || base.freq === 'yearly'
      ? { ...base, dayOfMonth: now.getDate() }
      : base;
    const first = nextDate(now, anchored) ?? addDays(now, count);
    start = at(first, hour, minute);
    // Every rule goes through the same normalizer, so an invalid end date or
    // an out-of-range field is dropped for every frequency, not only monthly.
    recurrence = normalizedRecurrence(anchored, start);
  }
  return { rest: remaining, recurrence, start };
}

function consume(rest: string, source: string): { rest: string; match: RegExpExecArray } | null {
  // The `u` flag is required: without it p{L} is read as a literal class of
  // the letters p, L, N, and the accent-aware word edges stop working.
  const match = new RegExp(source, 'iu').exec(rest);
  if (!match) return null;
  const blank = ' '.repeat(match[0].length);
  return { rest: `${rest.slice(0, match.index)}${blank}${rest.slice(match.index + match[0].length)}`, match };
}

export function presetStart(preset: QuickPreset, now = new Date()): Date {
  if (preset === '10m') return new Date(now.getTime() + 10 * 60_000);
  if (preset === '1h') return new Date(now.getTime() + 60 * 60_000);
  if (preset === 'tonight') {
    const night = at(now, 21, 0);
    return night.getTime() > now.getTime() ? night : addDays(night, 1);
  }
  const morning = at(addDays(now, 1), 9, 0);
  return morning;
}

export function parseQuick(text: string, now = new Date()): QuickDraft {
  let rest = text;
  let importance: Importance = 'normal';
  let allDay = false;
  let start: Date | null = null;
  let recurrence: Recurrence | null = null;

  const important = consume(
    rest,
    String.raw`${WB}(importante|urgente|alta\s+importancia|important|urgent|high\s+importance|wichtig|dringend|prioritaire)${WE}`,
  );
  if (important) {
    rest = important.rest;
    importance = 'high';
  }
  const dayLong = consume(
    rest,
    String.raw`${WB}(todo\s+el\s+d[ií]a|all\s+day|ganzt[aä]gig|den\s+ganzen\s+tag|toute\s+la\s+journ[eé]e|tutto\s+il\s+giorno|dia\s+inteiro|o\s+dia\s+inteiro)${WE}`,
  );
  if (dayLong) {
    rest = dayLong.rest;
    allDay = true;
  }

  const recurring = parseRecurrence(rest, now);
  if (recurring) {
    rest = recurring.rest;
    recurrence = recurring.recurrence;
    start = recurring.start;
  } else {
    const relative = extractRelative(rest, now);
    if (relative) {
      rest = relative.rest;
      start = relative.start;
    } else {
      // The time and the day are read on their own, so their order in the
      // sentence does not matter and neither leaks into the title.
      const time = extractTime(rest);
      if (time) rest = time.rest;
      const day = extractDay(rest);
      if (day) rest = day.rest;
      start = combineDayAndTime(day?.day ?? null, time, now);
    }
  }

  const title = rest
    .replace(
      /^\s*(?:recordarme|recuérdame|recordar|tarea|task|remind me to|remind me|erinnere\s+mich\s+an|erinnere\s+mich|erinnerung|aufgabe|rappelle-moi\s+de|rappelle\s+moi\s+de|rappel|t[aâ]che|ricordami\s+di|promemoria|attivit[aà]|lembre-me\s+de|lembrar-me\s+de|lembrete|tarefa)\b\s*/i,
      '',
    )
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .trim();

  return {
    title: title ? title.charAt(0).toUpperCase() + title.slice(1) : '',
    allDay,
    start: start ?? (allDay ? at(now, 9, 0) : null),
    importance,
    recurrence,
  };
}
