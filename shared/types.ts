import type { LanguageCode } from './languages';
import type { TintId } from '../src/lib/tints';

/**
 * A shipped UI language. Derived from `shared/languages.json`, never written by
 * hand: the registry is the only list of codes in the app.
 */
export type Lang = LanguageCode;
export type ThemeId = 'cybergo' | 'gray' | 'light';
export type Kind = 'event' | 'task';
export type Importance = 'low' | 'normal' | 'high';
export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';
/**
 * What happens to the reminders while the session is locked.
 *
 * - visible: the reminders and their content are shown.
 * - soft: the reminder comes through, with its sound, but not its content.
 * - hard: nothing comes through at all.
 */
export type LockLevel = 'visible' | 'soft' | 'hard';
export type AuthMethod = 'password' | 'pin';
export type AccessLogEvent = 'success' | 'failure' | 'recovery-success' | 'recovery-failure' | 'blocked';
export type AccessLogMethod = AuthMethod | 'recovery';
export type ReminderPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

export interface DisplayBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DisplayInfo extends DisplayBounds {
  id: number;
  label: string;
  isPrimary: boolean;
  workArea: DisplayBounds;
}

export interface AppInfo {
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  arch: string;
  osRelease: string;
}

/** The result of comparing this build against the newest GitHub release. */
export interface UpdateCheck {
  /** True when the newest release tag is newer than the running version. */
  available: boolean;
  /** The tag of the newest release, e.g. "v0.1.0-alpha.7". */
  latest: string | null;
  /** Where that release lives, for the download link. */
  url: string | null;
  /** Set when the check itself could not run. */
  error: string | null;
  canInstall?: boolean;
  downloaded?: boolean;
  releaseNotes?: string;
  publishedAt?: string;
}

export type UpdateDownloadResult = 'ready' | 'cancelled' | 'failed';

export interface Recurrence {
  freq: Freq;
  interval: number;
  /** YYYY-MM-DD, inclusive. Null means no end. */
  until: string | null;
  /** Optional calendar day to preserve for monthly recurrences, from 1 to 31. */
  dayOfMonth?: number | null;
  /**
   * Optional weekday rule for monthly recurrences, such as the first Monday or
   * the last Friday. `weekday` is 0 for Sunday. `weekOfMonth` is 1 to 4, or -1
   * for the last one. When this rule is set, `dayOfMonth` stays null: the
   * weekday and its ordinal already pick the day.
   */
  weekday?: number | null;
  weekOfMonth?: number | null;
}

export interface Group {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
}

export interface Item {
  id: string;
  kind: Kind;
  title: string;
  notes: string;
  allDay: boolean;
  startAt: string | null;
  endAt: string | null;
  importance: Importance;
  color: string;
  groupId: string | null;
  recurrence: Recurrence | null;
  remindMinutes: number;
  occurrenceAt: string | null;
  nextFireAt: string | null;
  snoozeUntil: string | null;
  /** fireKey already announced, or "dismissed" when this occurrence will not fire again. */
  alertKey: string | null;
  completedAt: string | null;
  deletedAt: string | null;
  remoteId: string | null;
  syncRev: number;
  createdAt: string;
  updatedAt: string;
}

export interface ItemDraft {
  id?: string;
  kind: Kind;
  title: string;
  notes: string;
  allDay: boolean;
  /** YYYY-MM-DD or YYYY-MM-DDTHH:mm, local. */
  startLocal: string | null;
  endLocal: string | null;
  importance: Importance;
  color: string;
  groupId: string | null;
  recurrence: Recurrence | null;
  remindMinutes: number;
}

export interface PublicSettings {
  theme: ThemeId;
  /** Accent tint. Unknown or missing values fall back to the default. */
  tint: TintId;
  /** Accent intensity, 0 to 100. 100 is the certified tint and the slider only mutes it. */
  colorIntensity: number;
  language: Lang;
  soundEnabled: boolean;
  soundPath: string;
  lockLevel: LockLevel;
  lockOnLaunch: boolean;
  autobackup: boolean;
  autobackupKeep: number;
  openAtLogin: boolean;
  /** Opens in the tray when Windows starts the app at login. */
  startMinimized: boolean;
  reminderAlwaysOnTop: boolean;
  reminderDisplayId: number;
  reminderDisplayBounds: DisplayBounds | null;
  reminderPosition: ReminderPosition;
  passwordHint: string;
  /** How the lock secret is entered. The hash itself stays out of this object. */
  authMethod: AuthMethod;
  accessLogEnabled: boolean;
  onboardingDone: boolean;
  /** Shows the CyberGems suite flyout in the tray menu. Defaults to on. */
  showSuiteRecommendations: boolean;
}

export interface RecoveryNotice {
  /** What the recovery had to do. */
  kind: 'backup' | 'set-aside' | 'empty' | 'unreadable';
  /** Name of the file involved, when there is one. */
  file?: string;
  /** Name of the damaged file that was kept as a copy, when there is one. */
  keptAs?: string;
}

export interface Bootstrap {
  items: Item[];
  groups: Group[];
  settings: PublicSettings;
  locked: boolean;
  hasPassword: boolean;
  /** Set when the database had to be recovered from a backup or set aside. */
  recovery: RecoveryNotice | null;
}

export interface BackupInfo {
  name: string;
  createdAt: string;
  bytes: number;
}

export interface AccessLogEntry {
  id: number;
  occurredAt: string;
  event: AccessLogEvent;
  method: AccessLogMethod;
}

export interface CsvResult {
  added: number;
  errors: string[];
  total?: number;
  fileName?: string;
  format?: 'cybergo' | 'legacy' | 'unknown' | 'ics';
}

export const SWATCHES = [
  '#6c63e6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#3b82f6',
  '#d946ef',
];
