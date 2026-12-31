import type { AuthMethod, Lang } from '@shared/types';
import { intlLocale, LANGUAGE_OPTIONS } from '@shared/languages';
import type { Copy } from '../i18n';

export type SettingsSearchTab = 'general' | 'notifications' | 'security' | 'data';

export const SETTINGS_SEARCH_TAB_ORDER: readonly SettingsSearchTab[] = [
  'general',
  'notifications',
  'security',
  'data',
];

export interface SettingsSearchContext {
  openAtLogin: boolean;
  hasPassword: boolean;
  authMethod: AuthMethod;
  method: AuthMethod;
  hasRecovery: boolean;
  accessLogEnabled: boolean;
}

export interface SettingsSearchEntry {
  id: string;
  tab: SettingsSearchTab;
  available?: (context: SettingsSearchContext) => boolean;
  texts: (copy: Copy, context: SettingsSearchContext) => string[];
}

export function settingsTabLabel(copy: Copy, tab: SettingsSearchTab): string {
  switch (tab) {
    case 'general':
      return copy.general;
    case 'notifications':
      return copy.notifications;
    case 'security':
      return copy.security;
    case 'data':
      return copy.data;
  }
}

export const SETTINGS_SEARCH_ENTRIES: readonly SettingsSearchEntry[] = [
  {
    id: 'general.language',
    tab: 'general',
    texts: (copy) => [copy.language, ...LANGUAGE_OPTIONS.map((option) => option.label)],
  },
  {
    id: 'general.theme',
    tab: 'general',
    texts: (copy) => [copy.theme, copy.themeHint, copy.themeCyber, copy.themeGray, copy.themeLight],
  },
  {
    id: 'general.tint',
    tab: 'general',
    texts: (copy) => [copy.tint, copy.tintHint, ...Object.values(copy.tints)],
  },
  {
    id: 'general.intensity',
    tab: 'general',
    texts: (copy) => [copy.intensity, copy.intensityHint, copy.intensitySoft, copy.intensityMax],
  },
  {
    id: 'general.startWithWindows',
    tab: 'general',
    texts: (copy) => [copy.startWithWindows, copy.trayHint],
  },
  {
    id: 'general.showSuiteRecommendations',
    tab: 'general',
    texts: (copy) => [copy.showSuiteRecommendations, copy.showSuiteRecommendationsHint],
  },
  {
    id: 'general.startMinimized',
    tab: 'general',
    available: (context) => context.openAtLogin,
    texts: (copy) => [copy.startMinimized, copy.startMinimizedHint],
  },
  {
    id: 'general.updateNotifications',
    tab: 'general',
    texts: (copy) => [copy.about.autoCheck, copy.about.autoCheckHint],
  },
  {
    id: 'general.welcomeGuide',
    tab: 'general',
    texts: (copy) => [copy.welcomeGuideTitle, copy.welcomeGuideDesc, copy.showWelcomeGuide],
  },
  {
    id: 'notifications.sound',
    tab: 'notifications',
    texts: (copy) => [
      copy.sound,
      copy.soundOn,
      copy.soundOff,
      copy.chooseSound,
      copy.defaultSound,
      copy.testSound,
      copy.soundHelp,
    ],
  },
  {
    id: 'notifications.display',
    tab: 'notifications',
    texts: (copy) => [
      copy.displayAndPosition,
      copy.displayAndPositionHelp,
      copy.displayMonitor,
      copy.activeMonitor,
      copy.notificationPosition,
      ...Object.values(copy.positions),
      copy.previewNotification,
      copy.previewingNotification,
    ],
  },
  {
    id: 'security.lockLevel',
    tab: 'security',
    texts: (copy) => [
      copy.lockLevel,
      copy.lockVisible,
      copy.lockVisibleHelp,
      copy.lockSoft,
      copy.lockSoftHelp,
      copy.lockHard,
      copy.lockHardHelp,
    ],
  },
  {
    id: 'security.lockOnLaunch',
    tab: 'security',
    texts: (copy, context) => [
      copy.lockOnLaunch,
      copy.lockOnLaunchPin,
      copy.lockOnLaunchPassword,
      ...(context.method === 'pin' ? [copy.pinDigits] : []),
      ...(!context.hasPassword ? [copy.noPassword] : []),
    ],
  },
  {
    id: 'security.credentials',
    tab: 'security',
    texts: (copy, context) => {
      const texts = [
        copy.kind,
        copy.password,
        copy.authPin,
        ...(context.method === 'pin' ? [copy.pinDigits] : []),
        copy.hint,
        copy.hintOptional,
      ];
      if (context.hasPassword) {
        texts.push(context.authMethod === 'pin' ? copy.currentPin : copy.currentPassword);
      }
      texts.push(context.method === 'pin'
        ? (context.hasPassword ? copy.newPin : copy.authPin)
        : (context.hasPassword ? copy.newPassword : copy.password));
      if (context.hasPassword) {
        texts.push(
          context.method === 'pin' ? copy.changePin : copy.changePassword,
          context.authMethod === 'pin' ? copy.removePin : copy.removePassword,
          copy.confirmRemoveCredentials,
          copy.confirmRemoveCredentialsBody,
          copy.lockNow,
        );
      } else {
        texts.push(context.method === 'pin' ? copy.setPin : copy.setPassword);
      }
      if (context.hasRecovery) texts.push(copy.recoveryCode, copy.recoveryHelp, copy.recoverySaved);
      return texts;
    },
  },
  {
    id: 'security.accessLog',
    tab: 'security',
    texts: (copy, context) => [
      copy.accessLog,
      copy.accessLogHelp,
      copy.accessLogEnabled,
      context.accessLogEnabled ? copy.accessLogRetention : copy.accessLogDisabled,
      copy.accessLogEmpty,
      copy.clearAccessLog,
      copy.confirmClearAccessLog,
      copy.confirmClearAccessLogBody,
      copy.accessLogCleared,
    ],
  },
  {
    id: 'data.autobackup',
    tab: 'data',
    texts: (copy) => [
      copy.automaticBackupTitle,
      copy.automaticBackupHelp,
      copy.autobackup,
      copy.keepLast,
    ],
  },
  {
    id: 'data.actions',
    tab: 'data',
    texts: (copy) => [
      copy.dataActionsTitle,
      copy.dataActionsHelp,
      copy.backupNow,
      copy.backupNowHelp,
      copy.openFolder,
      copy.openFolderHelp,
    ],
  },
  {
    id: 'data.transfer',
    tab: 'data',
    texts: (copy) => [
      copy.transferTitle,
      copy.transferHelp,
      copy.exportTitle,
      copy.exportHelp,
      copy.exportCsv,
      copy.importTitle,
      copy.importHelp,
      copy.importCsv,
      copy.importIcs,
      copy.csvHelp,
      copy.icsHelp,
    ],
  },
  {
    id: 'data.backupList',
    tab: 'data',
    texts: (copy) => [
      copy.backupListTitle,
      copy.noBackups,
      copy.noBackupsBody,
      copy.preRestore,
      copy.restoreBackup,
      copy.confirmRestore,
      copy.confirmRestoreBody,
    ],
  },
];

export function normalizeSettingsSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getSettingsSearchTokens(query: string): string[] {
  const normalized = normalizeSettingsSearchText(query);
  if (!normalized) return [];
  return [...new Set(normalized.split(' '))];
}

export function settingsTextMatchesTokens(text: string, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return false;
  const normalized = normalizeSettingsSearchText(text);
  return tokens.every((token) => normalized.includes(token));
}

export interface SettingsSearchResult {
  tokens: string[];
  matchedIds: Set<string>;
  matchedTabs: Set<SettingsSearchTab>;
}

export function matchSettingsSearch(
  query: string,
  copy: Copy,
  context: SettingsSearchContext,
): SettingsSearchResult {
  const tokens = getSettingsSearchTokens(query);
  const matchedIds = new Set<string>();
  const matchedTabs = new Set<SettingsSearchTab>();
  if (tokens.length === 0) return { tokens, matchedIds, matchedTabs };

  for (const entry of SETTINGS_SEARCH_ENTRIES) {
    if (entry.available && !entry.available(context)) continue;
    const corpus = [
      ...entry.texts(copy, context),
      settingsTabLabel(copy, entry.tab),
    ].join(' ');
    if (!settingsTextMatchesTokens(corpus, tokens)) continue;
    matchedIds.add(entry.id);
    matchedTabs.add(entry.tab);
  }
  return { tokens, matchedIds, matchedTabs };
}

export function settingsSearchResultsText(copy: Copy, lang: Lang, count: number): string {
  const family = copy.settingsSearchResults as Record<string, string | undefined>;
  const category = new Intl.PluralRules(intlLocale(lang)).select(count);
  const template = family[category] ?? family.other ?? '';
  return template.replace('{count}', String(count));
}
