import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BrandIcon, BrandWordmark } from './BrandIcon';
import {
  AlertTriangle,
  Archive,
  BellRing,
  Check,
  CheckCircle2,
  CircleAlert,
  Download,
  Eye,
  FileSpreadsheet,
  FolderOpen,
  HardDrive,
  Info,
  KeyRound,
  LoaderCircle,
  Database,
  Search,
  Settings2,
  SlidersHorizontal,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { Copy } from '../i18n';
import type {
  AppInfo,
  AccessLogEntry,
  AccessLogEvent,
  AccessLogMethod,
  AuthMethod,
  BackupInfo,
  CsvResult,
  DisplayInfo,
  Lang,
  PublicSettings,
  ReminderPosition,
} from '@shared/types';
import { intlLocale, LANGUAGE_OPTIONS } from '@shared/languages';
import { applyTheme } from '../themes';
import { createAppearancePeek, sliderPeekHandlers } from '../lib/appearancePeek';
import { TINTS, tintRadioKeys, tintSwatchColor } from '../lib/tints';
import ThemePreview from './ThemePreview';
import { builtInSoundUrl, playAlert } from '../lib/sound';
import { matchSettingsSearch, settingsSearchResultsText } from '../lib/settingsSearch';
import { EnterGlyph, EscHint, useModalKeys } from './ModalKeys';
import { useFocusTrap } from './Dialog';
import Tooltip from './Tooltip';

type Tab = 'general' | 'notifications' | 'security' | 'data';

function accessEventLabel(copy: Copy, event: AccessLogEvent) {
  if (event === 'success') return copy.accessSuccess;
  if (event === 'failure') return copy.accessFailure;
  if (event === 'recovery-success') return copy.accessRecoverySuccess;
  if (event === 'recovery-failure') return copy.accessRecoveryFailure;
  return copy.accessBlocked;
}

function accessMethodLabel(copy: Copy, method: AccessLogMethod) {
  if (method === 'pin') return copy.accessMethodPin;
  if (method === 'recovery') return copy.accessMethodRecovery;
  return copy.accessMethodPassword;
}

function accessEventIcon(event: AccessLogEvent) {
  if (event === 'success' || event === 'recovery-success') return <CheckCircle2 size={15} />;
  if (event === 'failure' || event === 'recovery-failure') return <CircleAlert size={15} />;
  return <AlertTriangle size={15} />;
}

function formatAccessTime(iso: string, language: Lang) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(intlLocale(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatBackupDate(iso: string, language: Lang) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(intlLocale(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

function importErrorLabel(copy: Copy, error: string) {
  const match = /^(?:row\s+(\d+):\s*)?(.+)$/.exec(error);
  const row = match?.[1];
  const code = match?.[2] ?? error;
  const labels: Record<string, string> = {
    read: copy.dataReadError,
    'unsupported headers': copy.csvUnsupported,
    'missing title': copy.csvMissingTitle,
    'invalid date': copy.csvInvalidDate,
    'invalid time': copy.csvInvalidTime,
    end: copy.csvInvalidEnd,
    invalid: copy.csvInvalidRow,
  };
  const text = labels[code] ?? code;
  return row ? `${copy.csvRow} ${row}: ${text}` : text;
}

type DataBusy = 'backup' | 'export' | 'csv' | 'ics';
type DataNotice = { tone: 'success' | 'info' | 'error'; title: string; body?: string; details?: string[] };
const positionCells: Array<{ id: ReminderPosition | null; dot: 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br' | 'center' | null }> = [
  { id: 'top-left', dot: 'tl' },
  { id: 'top-center', dot: 'tc' },
  { id: 'top-right', dot: 'tr' },
  { id: null, dot: null },
  { id: null, dot: 'center' },
  { id: null, dot: null },
  { id: 'bottom-left', dot: 'bl' },
  { id: 'bottom-center', dot: 'bc' },
  { id: 'bottom-right', dot: 'br' },
];

export default function SettingsModal({
  copy,
  settings,
  hasPassword,
  onClose,
  onLock,
  appInfo,
  updateNotifications,
  onUpdateNotificationsChange,
  onOpenAbout,
  onOpenOnboarding,
}: {
  copy: Copy;
  settings: PublicSettings;
  hasPassword: boolean;
  onClose: () => void;
  onLock: () => void;
  appInfo: AppInfo | null;
  updateNotifications: boolean;
  onUpdateNotificationsChange: (enabled: boolean) => void;
  onOpenAbout: () => void;
  onOpenOnboarding: () => void;
}) {
  const api = window.cyberGoAPI;
  const [tab, setTab] = useState<Tab>('general');
  const [hint, setHint] = useState(settings.passwordHint);
  const [method, setMethod] = useState<AuthMethod>(settings.authMethod);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState(false);
  const [authError, setAuthError] = useState('');
  const [removeConfirm, setRemoveConfirm] = useState(false);
  // Bumped on every completed settings write so the nav-footer hairline
  // replays its green pulse per save action (suite standard).
  const [savePulse, setSavePulse] = useState(0);
  const savedTimer = useRef<number | null>(null);
  const pulseTimer = useRef<number | null>(null);
  const [recovery, setRecovery] = useState('');
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [backupsLoaded, setBackupsLoaded] = useState(false);
  const [keepText, setKeepText] = useState(() => String(settings.autobackupKeep));
  const previewTimer = useRef<number | null>(null);
  const [restoreName, setRestoreName] = useState<string | null>(null);
  const [accessLog, setAccessLog] = useState<AccessLogEntry[]>([]);
  const [clearAccessConfirm, setClearAccessConfirm] = useState(false);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [previewing, setPreviewing] = useState(false);
  const [dataBusy, setDataBusy] = useState<DataBusy | null>(null);
  const [dataNotice, setDataNotice] = useState<DataNotice | null>(null);
  const [query, setQuery] = useState('');
  const [intensityDraft, setIntensityDraft] = useState(settings.colorIntensity);
  const intensityCommitted = useRef(settings.colorIntensity);
  // Follow the stored value during render instead of an effect that would
  // cascade an extra render when the setting changes.
  const [syncedIntensity, setSyncedIntensity] = useState(settings.colorIntensity);
  if (syncedIntensity !== settings.colorIntensity) {
    setSyncedIntensity(settings.colorIntensity);
    setIntensityDraft(settings.colorIntensity);
  }
  useEffect(() => {
    intensityCommitted.current = settings.colorIntensity;
  }, [settings.colorIntensity]);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [appearancePeek] = useState(() => createAppearancePeek());
  const peekHandlers = sliderPeekHandlers(appearancePeek);

  useFocusTrap(panelRef);
  // An empty or invalid retention field means "not changed", never 0. The
  // effective value is the one that is stored and the one that is shown.
  const parsedKeep = Number.parseInt(keepText, 10);
  const fallbackKeep = settings.autobackupKeep >= 1 ? settings.autobackupKeep : 7;
  const keepValue = Number.isFinite(parsedKeep) && parsedKeep >= 1 ? Math.min(60, parsedKeep) : fallbackKeep;
  const navItems = [
    { id: 'general' as const, label: copy.general, icon: <SlidersHorizontal size={15} /> },
    { id: 'notifications' as const, label: copy.notifications, icon: <BellRing size={15} /> },
    { id: 'security' as const, label: copy.security, icon: <ShieldCheck size={15} /> },
    { id: 'data' as const, label: copy.data, icon: <Database size={15} /> },
  ];

  const searchResult = matchSettingsSearch(query, copy, {
    openAtLogin: settings.openAtLogin,
    hasPassword,
    authMethod: settings.authMethod,
    method,
    hasRecovery: recovery !== '',
    accessLogEnabled: settings.accessLogEnabled,
  });
  const searchActive = searchResult.tokens.length > 0;
  const resultCount = searchResult.matchedIds.size;
  const visible = (id: string) => !searchActive || searchResult.matchedIds.has(id);
  const showingData = tab === 'data' || (searchActive && searchResult.matchedTabs.has('data'));
  const showingSecurity = tab === 'security' || (searchActive && searchResult.matchedTabs.has('security'));
  const showingNotifications = tab === 'notifications' || (searchActive && searchResult.matchedTabs.has('notifications'));

  useModalKeys(true, {
    esc: () => {
      if (searchActive) {
        setQuery('');
        searchInputRef.current?.focus();
      } else if (removeConfirm) setRemoveConfirm(false);
      else if (restoreName) setRestoreName(null);
      else onClose();
    },
    enter: restoreName && !searchActive ? () => {
      void restoreBackup();
      setRestoreName(null);
    } : undefined,
  });

  // Ctrl+F focuses the settings search; nested dialogs and menus keep the keyboard.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f') {
        if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
        const active = document.activeElement;
        if (active instanceof Element) {
          const owningDialog = active.closest('[role="dialog"][aria-modal="true"]');
          if (owningDialog && owningDialog !== panelRef.current) return;
        }
        event.preventDefault();
        event.stopPropagation();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useEffect(() => {
    if (searchActive && contentRef.current) contentRef.current.scrollTop = 0;
  }, [searchActive]);

  const refreshBackups = useCallback(
    () => api.listBackups().then((list) => { setBackups(list); setBackupsLoaded(true); }),
    [api],
  );
  const refreshAccessLog = useCallback(() => api.listAccessLog().then(setAccessLog), [api]);
  useEffect(() => {
    if (showingData) {
      void refreshBackups().catch(() => setDataNotice({ tone: 'error', title: copy.dataLoadError }));
    }
  }, [showingData, refreshBackups, copy.dataLoadError]);
  useEffect(() => { if (showingSecurity) void refreshAccessLog(); }, [showingSecurity, refreshAccessLog]);
  useEffect(() => () => {
    if (previewTimer.current) window.clearTimeout(previewTimer.current);
    appearancePeek.dispose();
  }, [appearancePeek]);
  useEffect(() => {
    if (showingNotifications) {
      void api.listDisplays().then(setDisplays).catch(() => setDisplays([]));
    }
  }, [showingNotifications, api]);

  function showSaved(text = copy.saved) {
    setNotice(text);
    setSaveError(false);
    setSavePulse((p) => p + 1);
    if (savedTimer.current) window.clearTimeout(savedTimer.current);
    if (pulseTimer.current) window.clearTimeout(pulseTimer.current);
    savedTimer.current = window.setTimeout(() => setNotice(''), 2200);
    pulseTimer.current = window.setTimeout(() => setSavePulse(0), 1600);
  }

  function showSaveFailed() {
    // A failed write is not a save: it stays visible until the next successful
    // one, so a setting that did not land cannot be mistaken for a stored one.
    setNotice(copy.settingsSaveError);
    setSaveError(true);
    if (savedTimer.current) window.clearTimeout(savedTimer.current);
    if (pulseTimer.current) window.clearTimeout(pulseTimer.current);
    setSavePulse(0);
  }

  async function patch(partial: Partial<PublicSettings>) {
    try {
      const saved = await api.patchSettings(partial);
      if (saved && (partial.theme || partial.tint || partial.colorIntensity != null)) {
        applyTheme(saved.theme, saved.tint, saved.colorIntensity);
      }
    } catch (err) {
      // The session may have been locked while the panel was open.
      console.error('CyberGo could not save the setting', err);
      showSaveFailed();
      return;
    }
    if (partial.accessLogEnabled != null) void refreshAccessLog();
    showSaved();
  }

  function commitIntensity(value: number) {
    if (value === intensityCommitted.current) return;
    intensityCommitted.current = value;
    void patch({ colorIntensity: value });
  }

  async function previewReminderPlacement(
    override: Partial<Pick<PublicSettings, 'reminderDisplayId' | 'reminderDisplayBounds' | 'reminderPosition'>> = {},
  ) {
    setPreviewing(true);
    try {
      await api.previewReminders({
        reminderDisplayId: override.reminderDisplayId ?? settings.reminderDisplayId,
        reminderDisplayBounds: override.reminderDisplayBounds ?? settings.reminderDisplayBounds,
        reminderPosition: override.reminderPosition ?? settings.reminderPosition,
      });
    } finally {
      if (previewTimer.current) window.clearTimeout(previewTimer.current);
      previewTimer.current = window.setTimeout(() => {
        previewTimer.current = null;
        setPreviewing(false);
      }, 700);
    }
  }

  async function createBackup() {
    setDataBusy('backup');
    setDataNotice(null);
    try {
      await api.backupNow();
      await refreshBackups();
      setDataNotice({ tone: 'success', title: copy.backupDone, body: copy.backupCreatedBody });
    } catch {
      setDataNotice({ tone: 'error', title: copy.backupError });
    } finally {
      setDataBusy(null);
    }
  }

  // Restoring reports the real result of the call: a missing or unreadable
  // backup must not be presented as saved, and the safety copy that the
  // restore leaves behind has to join the list.
  async function restoreBackup() {
    if (!restoreName) return;
    setDataNotice(null);
    try {
      const ok = await api.restoreBackup(restoreName);
      if (ok) {
        await refreshBackups();
        setDataNotice({ tone: 'success', title: copy.restoreDone });
      } else {
        setDataNotice({ tone: 'error', title: copy.restoreError });
      }
    } catch {
      setDataNotice({ tone: 'error', title: copy.restoreError });
    }
  }

  async function exportCsv() {
    setDataBusy('export');
    setDataNotice(null);
    try {
      const exported = await api.exportCsv();
      setDataNotice(exported
        ? { tone: 'success', title: copy.exported, body: copy.exportedBody }
        : { tone: 'info', title: copy.actionCanceled });
    } catch {
      setDataNotice({ tone: 'error', title: copy.exportError });
    } finally {
      setDataBusy(null);
    }
  }

  function importNotice(result: CsvResult, kind: 'csv' | 'ics') {
    if (result.added === 0 && result.errors.length > 0) {
      return {
        tone: 'error' as const,
        title: kind === 'csv' ? copy.csvImportFailed : copy.icsImportFailed,
        body: result.errors.length === 1 ? importErrorLabel(copy, result.errors[0]) : `${result.errors.length} ${copy.importErrors}`,
        details: result.errors.length > 1 ? result.errors.slice(0, 8).map((error) => importErrorLabel(copy, error)) : undefined,
      };
    }
    if (result.errors.length > 0) {
      return {
        tone: 'info' as const,
        title: kind === 'csv' ? copy.csvImportPartial : copy.icsImportPartial,
        body: `${result.added} ${copy.importedItems} · ${result.errors.length} ${copy.importErrors}`,
        details: result.errors.slice(0, 8).map((error) => importErrorLabel(copy, error)),
      };
    }
    return {
      tone: 'success' as const,
      title: kind === 'csv' ? copy.csvImportSuccess : copy.icsImportSuccess,
      body: `${result.added} ${copy.importedItems}${result.fileName ? ` · ${result.fileName}` : ''}`,
    };
  }

  async function importData(kind: 'csv' | 'ics') {
    setDataBusy(kind);
    setDataNotice(null);
    try {
      const result = kind === 'csv' ? await api.importCsv() : await api.importIcs();
      if (!result) {
        setDataNotice({ tone: 'info', title: copy.actionCanceled });
      } else {
        setDataNotice(importNotice(result, kind));
      }
    } catch {
      setDataNotice({ tone: 'error', title: kind === 'csv' ? copy.csvImportFailed : copy.icsImportFailed, body: copy.dataReadError });
    } finally {
      setDataBusy(null);
    }
  }

  function explain(error: string) {
    if (error === 'short') return copy.shortPassword;
    if (error === 'pin') return copy.pinShort;
    if (error === 'wait') return copy.wait;
    if (error === 'wrong') return settings.authMethod === 'pin' ? copy.wrongPin : copy.wrongPassword;
    return error;
  }

  function digits(value: string) {
    return value.replace(/\D/g, '').slice(0, 8);
  }

  function pickMethod(nextMethod: AuthMethod) {
    setMethod(nextMethod);
    if (nextMethod === 'pin') setNext((value) => digits(value));
  }

  async function createPassword() {
    const result = await api.setPassword(next, hint, method);
    if (!result.ok) return setAuthError(explain(result.error));
    setRecovery(result.recoveryCode);
    setNext('');
    setAuthError('');
  }

  async function changePassword() {
    const result = await api.changePassword(current, next, hint, method);
    if (!result.ok) return setAuthError(explain(result.error));
    setRecovery(result.recoveryCode);
    setCurrent('');
    setNext('');
    setAuthError('');
  }

  async function removeCredentials() {
    const ok = await api.removePassword(current).catch(() => false);
    if (ok) {
      setRemoveConfirm(false);
      setCurrent('');
      setNext('');
      setAuthError('');
      showSaved();
    } else {
      setRemoveConfirm(false);
      setAuthError(settings.authMethod === 'pin' ? copy.wrongPin : copy.wrongPassword);
    }
  }

  function renderTabSection(id: Tab, label: string, content: ReactNode) {
    if (searchActive ? !searchResult.matchedTabs.has(id) : tab !== id) return null;
    return (
      <section
        className={searchActive ? 'settings-search-tab' : undefined}
        data-settings-search-tab={searchActive ? id : undefined}
        aria-label={searchActive ? label : undefined}
      >
        {searchActive && (
          <div className="settings-search-tab-heading">
            <span>{label}</span>
          </div>
        )}
        {content}
      </section>
    );
  }

  return (
    <div className="panel-overlay" onMouseDown={onClose}>
      <div ref={panelRef} className="panel settings-panel" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={copy.settings}>
        <header className="settings-header">
          <div className="settings-header-title">
            <span className="settings-header-icon"><Settings2 size={17} /></span>
            <div>
              <strong>{copy.settings}</strong>
              <span>{copy.settingsSubtitle}</span>
            </div>
          </div>
          <Tooltip label={copy.close} placement="left">
            <button type="button" className="settings-header-close" aria-label={copy.close} onClick={onClose}>
              <X size={16} />
            </button>
          </Tooltip>
        </header>
        <div className="settings-layout">
          <aside className="settings-nav">
            <div className="search-wrap settings-search-wrap">
              <Search size={14} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                className="search"
                data-focus
                data-focus-ring="none"
                aria-label={copy.settingsSearchPlaceholder}
                aria-keyshortcuts="Control+F"
                placeholder={copy.settingsSearchPlaceholder}
                value={query}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label={copy.clearSearch}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => { setQuery(''); searchInputRef.current?.focus(); }}
                >
                  <X size={13} />
                </button>
              )}
              <span className="search-underline" aria-hidden="true" />
            </div>
            <nav className="settings-nav-items" aria-label={copy.settings}>
              {navItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`settings-nav-btn${tab === item.id ? ' active' : ''}`}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => { setQuery(''); setTab(item.id); setAuthError(''); setRestoreName(null); setRemoveConfirm(false); setClearAccessConfirm(false); }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="settings-nav-footer">
              {savePulse > 0 && (
                <span key={savePulse} className="settings-save-separator-pulse" aria-hidden="true" />
              )}
              <div
                className={`settings-saved${saveError ? ' is-error' : ''}`}
                role={saveError ? 'alert' : 'status'}
                aria-live="polite"
              >
                {notice ? (
                  <>
                    <span className="settings-saved-dot" aria-hidden="true" />
                    <span>{notice}</span>
                  </>
                ) : (
                  <span className="settings-saved-spacer" aria-hidden="true" />
                )}
              </div>
              <button type="button" className="settings-nav-close" onClick={onClose}>
                <span>{copy.close}</span>
                <EscHint />
              </button>
            </div>
          </aside>
          <div ref={contentRef} className="settings-content">
            {searchActive && (
              <p className="settings-search-status" role="status" aria-live="polite" aria-atomic="true">
                {resultCount > 0
                  ? settingsSearchResultsText(copy, settings.language, resultCount)
                  : copy.settingsSearchNoResults}
              </p>
            )}

        {renderTabSection('general', copy.general, (
          <div className="settings-tab-content">
            {!searchActive && (
              <div className="settings-tab-heading">
                <span className="settings-tab-heading-icon"><SlidersHorizontal size={18} /></span>
                <div>
                  <h2>{copy.general}</h2>
                  <p>{copy.settingsGeneralHelp}</p>
                </div>
              </div>
            )}
            {visible('general.language') && (
              <label className="field" data-settings-search-unit="general.language">
                <span>{copy.language}</span>
                <select value={settings.language} onChange={(e) => void patch({ language: e.target.value as Lang })}>
                  {LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value} lang={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            )}
            {(visible('general.theme') || visible('general.tint') || visible('general.intensity')) && (
              <div className="appearance-card">
                {visible('general.theme') && (
                  <div className="field" data-settings-search-unit="general.theme">
                    <span>{copy.theme}</span>
                    <p className="hint">{copy.themeHint}</p>
                    <div className="themes" role="group" aria-label={copy.theme}>
                      {([['cybergo', copy.themeCyber], ['gray', copy.themeGray], ['light', copy.themeLight]] as const).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={settings.theme === id}
                          className={`theme-card ${settings.theme === id ? 'on' : ''}`}
                          onClick={(e) => {
                            appearancePeek.start(e.currentTarget);
                            void patch({ theme: id });
                          }}
                        >
                          <ThemePreview theme={id} tint={settings.tint} intensity={intensityDraft} />
                          <strong>{label}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {visible('general.tint') && (
                  <div className="field" data-settings-search-unit="general.tint">
                    <span>{copy.tint}</span>
                    <p className="hint">{copy.tintHint}</p>
                    <div
                      className="tints"
                      role="radiogroup"
                      aria-label={copy.tint}
                      onKeyDown={tintRadioKeys}
                    >
                      {TINTS.map((tint) => (
                        <Tooltip key={tint.id} label={copy.tints[tint.id]}>
                          <button
                            type="button"
                            role="radio"
                            data-tint={tint.id}
                            aria-checked={settings.tint === tint.id}
                            aria-label={copy.tints[tint.id]}
                            className={`tint-card ${settings.tint === tint.id ? 'on' : ''}`}
                            onClick={(e) => {
                              appearancePeek.start(e.currentTarget);
                              void patch({ tint: tint.id });
                            }}
                          >
                            <i
                              style={{
                                background: tintSwatchColor(tint.id, settings.theme, intensityDraft),
                              }}
                              aria-hidden="true"
                            />
                            {settings.tint === tint.id && <Check size={14} className="tint-check" aria-hidden="true" />}
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                  </div>
                )}
                {visible('general.intensity') && (
                  <div className="field" data-settings-search-unit="general.intensity">
                    <span>{copy.intensity}</span>
                    <p className="hint">{copy.intensityHint}</p>
                    <div className="intensity-row">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={intensityDraft}
                        aria-label={copy.intensity}
                        aria-valuetext={`${intensityDraft}%`}
                        onPointerDown={peekHandlers.onPointerDown}
                        onKeyDown={peekHandlers.onKeyDown}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          setIntensityDraft(value);
                          applyTheme(settings.theme, settings.tint, value);
                        }}
                        onPointerUp={(e) => commitIntensity(Number((e.target as HTMLInputElement).value))}
                        onKeyUp={(e) => commitIntensity(Number((e.target as HTMLInputElement).value))}
                        onBlur={(e) => {
                          appearancePeek.stop();
                          commitIntensity(Number((e.target as HTMLInputElement).value));
                        }}
                      />
                      <output className="intensity-value">{intensityDraft}%</output>
                    </div>
                    <div className="intensity-scale" aria-hidden="true">
                      <small>{copy.intensitySoft}</small>
                      <small>{copy.intensityMax}</small>
                    </div>
                  </div>
                )}
              </div>
            )}
            {visible('general.startWithWindows') && (
              <div className="settings-check-card" data-settings-search-unit="general.startWithWindows">
                <label className="check">
                  <input type="checkbox" checked={settings.openAtLogin} onChange={(e) => void patch({ openAtLogin: e.target.checked })} />
                  {copy.startWithWindows}
                </label>
                <p className="hint">{copy.trayHint}</p>
              </div>
            )}
            {visible('general.showSuiteRecommendations') && (
              <div className="settings-check-card" data-settings-search-unit="general.showSuiteRecommendations">
                <label className="check">
                  <input type="checkbox" checked={settings.showSuiteRecommendations} onChange={(e) => void patch({ showSuiteRecommendations: e.target.checked })} />
                  {copy.showSuiteRecommendations}
                </label>
                <p className="hint">{copy.showSuiteRecommendationsHint}</p>
              </div>
            )}
            {settings.openAtLogin && visible('general.startMinimized') && (
              <div className="settings-check-card" data-settings-search-unit="general.startMinimized">
                <label className="check">
                  <input type="checkbox" checked={settings.startMinimized} onChange={(e) => void patch({ startMinimized: e.target.checked })} />
                  {copy.startMinimized}
                </label>
                <p className="hint">{copy.startMinimizedHint}</p>
              </div>
            )}
            {visible('general.updateNotifications') && (
              <button
                type="button"
                className="check about-toggle settings-update-notifications"
                role="switch"
                aria-checked={updateNotifications}
                aria-labelledby="go-update-notifications-title"
                aria-describedby="go-update-notifications-desc"
                data-settings-search-unit="general.updateNotifications"
                onClick={() => onUpdateNotificationsChange(!updateNotifications)}
              >
                <span className="settings-update-notifications-copy">
                  <strong id="go-update-notifications-title">{copy.about.autoCheck}</strong>
                  <small id="go-update-notifications-desc">{copy.about.autoCheckHint}</small>
                </span>
                <span aria-hidden="true" className="about-toggle-knob" />
              </button>
            )}
            {visible('general.welcomeGuide') && (
              <div className="settings-welcome-guide" data-settings-search-unit="general.welcomeGuide">
                <div className="settings-welcome-guide-copy">
                  <strong>{copy.welcomeGuideTitle}</strong>
                  <small>{copy.welcomeGuideDesc}</small>
                </div>
                <button type="button" className="btn" onClick={() => { onClose(); onOpenOnboarding(); }}>
                  {copy.showWelcomeGuide}
                </button>
              </div>
            )}
          </div>
        ))}

        {renderTabSection('notifications', copy.notifications, (
          <div className="settings-tab-content">
            {!searchActive && (
              <div className="settings-tab-heading">
                <span className="settings-tab-heading-icon"><BellRing size={18} /></span>
                <div>
                  <h2>{copy.notifications}</h2>
                  <p>{copy.settingsNotificationsHelp}</p>
                </div>
              </div>
            )}
            {visible('notifications.sound') && (
              <div className="settings-sound-card" data-settings-search-unit="notifications.sound">
                <label className="check">
                  <input type="checkbox" checked={settings.soundEnabled} onChange={(e) => void patch({ soundEnabled: e.target.checked })} />
                  {copy.sound}: {settings.soundEnabled ? copy.soundOn : copy.soundOff}
                </label>
                <p className="hint">{settings.soundPath || copy.defaultSound}</p>
                <p className="hint">{copy.soundHelp}</p>
                <div className="row-actions row-actions--start">
                  <button className="btn" onClick={() => void api.pickSound()}>{copy.chooseSound}</button>
                  <button className="btn" disabled={!settings.soundPath} onClick={() => void api.clearSound()}>{copy.defaultSound}</button>
                  <button
                    className="btn btn-primary"
                    onClick={() => void playAlert(settings.soundPath || builtInSoundUrl())}
                  >
                    <Volume2 size={14} />
                    {copy.testSound}
                  </button>
                </div>
              </div>
            )}
            {visible('notifications.display') && (
            <section className="settings-section notification-display-section" data-settings-search-unit="notifications.display">
              <div className="settings-section-heading">
                <div>
                  <h3>{copy.displayAndPosition}</h3>
                  <p className="hint">{copy.displayAndPositionHelp}</p>
                </div>
              </div>
              <label className="field">
                <span>{copy.displayMonitor}</span>
                <select
                  value={settings.reminderDisplayId}
                  onChange={(e) => {
                    const displayId = Number(e.target.value);
                    const selectedDisplay = displays.find((display) => display.id === displayId);
                    void patch({
                      reminderDisplayId: displayId,
                      reminderDisplayBounds: selectedDisplay
                        ? { x: selectedDisplay.x, y: selectedDisplay.y, width: selectedDisplay.width, height: selectedDisplay.height }
                        : null,
                    });
                  }}
                >
                  <option value={-1}>{copy.activeMonitor}</option>
                  {displays.map((display) => (
                    <option key={display.id} value={display.id}>{display.label}</option>
                  ))}
                </select>
              </label>
              <div className="notification-placement-row">
                <div>
                  <span className="label">{copy.notificationPosition}</span>
                  <div className="position-monitor" role="group" aria-label={copy.notificationPosition}>
                    {positionCells.map((cell, index) => {
                      if (!cell.id) {
                        return (
                          <div key={`space-${index}`} className="position-cell is-spacer">
                            {cell.dot === 'center' && <span className="position-center-mark" />}
                          </div>
                        );
                      }
                      const active = settings.reminderPosition === cell.id;
                      return (
                        <Tooltip key={cell.id} label={copy.positions[cell.id]} placement="top">
                          <button
                            type="button"
                            className={`position-cell${active ? ' is-active' : ''}`}
                            aria-label={copy.positions[cell.id]}
                            aria-pressed={active}
                            onClick={() => {
                              void patch({ reminderPosition: cell.id! });
                              void previewReminderPlacement({ reminderPosition: cell.id! });
                            }}
                          >
                            <span className={`position-dot ${cell.dot}`} />
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
                <button className="btn btn-primary notification-preview-btn" disabled={previewing} onClick={() => void previewReminderPlacement()}>
                  {previewing ? <LoaderCircle className="spin" size={15} /> : <Eye size={15} />}
                  {previewing ? copy.previewingNotification : copy.previewNotification}
                </button>
              </div>
            </section>
            )}
          </div>
        ))}

        {renderTabSection('security', copy.security, (
          <div className="settings-tab-content">
            {!searchActive && (
              <div className="settings-tab-heading">
                <span className="settings-tab-heading-icon"><ShieldCheck size={18} /></span>
                <div>
                  <h2>{copy.security}</h2>
                  <p>{copy.settingsSecurityHelp}</p>
                </div>
              </div>
            )}
            {visible('security.lockLevel') && (
              <>
              <div
                className="lock-levels"
                role="radiogroup"
                aria-label={copy.lockLevel}
                data-settings-search-unit="security.lockLevel"
              >
                {([
                  ['visible', copy.lockVisible, copy.lockVisibleHelp],
                  ['soft', copy.lockSoft, copy.lockSoftHelp],
                  ['hard', copy.lockHard, copy.lockHardHelp],
                ] as const).map(([id, label, help]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={settings.lockLevel === id}
                    className={`lock-level-card${settings.lockLevel === id ? ' on' : ''}`}
                    onClick={() => void patch({ lockLevel: id })}
                  >
                    <strong>{label}</strong>
                    <span className="hint">{help}</span>
                  </button>
                ))}
              </div>
              {!hasPassword && <p className="hint lock-level-note">{copy.noPassword}</p>}
              </>
            )}
            {visible('security.lockOnLaunch') && (
              <>
                <label className="check" data-settings-search-unit="security.lockOnLaunch">
                  <input type="checkbox" checked={settings.lockOnLaunch} onChange={(e) => void patch({ lockOnLaunch: e.target.checked })} />
                  {settings.authMethod === 'pin' ? copy.lockOnLaunchPin : copy.lockOnLaunchPassword}
                </label>
              </>
            )}
            {visible('security.credentials') && (
              <>
                <div className="field" data-settings-search-unit="security.credentials">
                  <span>{copy.kind}</span>
                  <div className="seg">
                    <button type="button" className={method === 'password' ? 'on' : ''} onClick={() => pickMethod('password')}>{copy.password}</button>
                    <button type="button" className={method === 'pin' ? 'on' : ''} onClick={() => pickMethod('pin')}>{copy.authPin}</button>
                  </div>
                  {method === 'pin' && <p className="hint">{copy.pinDigits}</p>}
                </div>
                <label className="field"><span>{copy.hint}</span><input value={hint} placeholder={copy.hintOptional} onChange={(e) => setHint(e.target.value)} /></label>
                {hasPassword && (
                  <label className="field">
                    <span>{settings.authMethod === 'pin' ? copy.currentPin : copy.currentPassword}</span>
                    <input
                      type="password"
                      value={current}
                      inputMode={settings.authMethod === 'pin' ? 'numeric' : undefined}
                      className={settings.authMethod === 'pin' ? 'pin-input' : undefined}
                      autoComplete="off"
                      onChange={(e) => setCurrent(settings.authMethod === 'pin' ? digits(e.target.value) : e.target.value)}
                    />
                  </label>
                )}
                <label className="field">
                  <span>{method === 'pin' ? (hasPassword ? copy.newPin : copy.authPin) : (hasPassword ? copy.newPassword : copy.password)}</span>
              <input
                type="password"
                value={next}
                inputMode={method === 'pin' ? 'numeric' : undefined}
                className={method === 'pin' ? 'pin-input' : undefined}
                autoComplete="new-password"
                onChange={(e) => setNext(method === 'pin' ? digits(e.target.value) : e.target.value)}
              />
            </label>
            <div className="row-actions row-actions--start">
              {!hasPassword && <button className="btn btn-primary" onClick={() => void createPassword()}>{method === 'pin' ? copy.setPin : copy.setPassword}</button>}
              {hasPassword && <button className="btn btn-primary" onClick={() => void changePassword()}>{method === 'pin' ? copy.changePin : copy.changePassword}</button>}
              {hasPassword && !removeConfirm && <button className="btn btn-danger" onClick={() => setRemoveConfirm(true)}>{settings.authMethod === 'pin' ? copy.removePin : copy.removePassword}</button>}
              {hasPassword && <button className="btn" onClick={onLock}>{copy.lockNow}</button>}
            </div>
            {authError && (
              <p className="settings-auth-error" role="alert">
                {authError}
              </p>
            )}
            {removeConfirm && (
              <div className="access-log-confirm settings-remove-confirm">
                <strong>{copy.confirmRemoveCredentials}</strong>
                <p className="hint">{copy.confirmRemoveCredentialsBody}</p>
                <div className="row-actions row-actions--start">
                  <button className="btn" onClick={() => setRemoveConfirm(false)}>{copy.cancel}<EscHint /></button>
                  <button className="btn btn-danger" onClick={() => void removeCredentials()}>
                    {settings.authMethod === 'pin' ? copy.removePin : copy.removePassword}<EnterGlyph />
                  </button>
                </div>
              </div>
            )}
            {recovery && (
              <div className="field">
                <span>{copy.recoveryCode}</span>
                <strong>{recovery}</strong>
                <p className="hint">{copy.recoveryHelp}</p>
                <button className="btn" onClick={() => setRecovery('')}>{copy.recoverySaved}</button>
              </div>
            )}
              </>
            )}
            {visible('security.accessLog') && (
            <section className={`settings-section access-log-section ${!settings.accessLogEnabled ? 'is-disabled' : ''}`} data-settings-search-unit="security.accessLog">
              <div className="settings-section-heading">
                <div>
                  <h3>{copy.accessLog}</h3>
                  <p className="hint">{copy.accessLogHelp}</p>
                </div>
                <KeyRound size={18} aria-hidden="true" />
              </div>
              <label className="check">
                <input type="checkbox" checked={settings.accessLogEnabled} onChange={(e) => void patch({ accessLogEnabled: e.target.checked })} />
                {copy.accessLogEnabled}
              </label>
              <p className="hint">{settings.accessLogEnabled ? copy.accessLogRetention : copy.accessLogDisabled}</p>
              <div className="access-log-panel" aria-disabled={!settings.accessLogEnabled}>
                {accessLog.length === 0 ? (
                  <p className="access-log-empty">{copy.accessLogEmpty}</p>
                ) : (
                  <div className="access-log" role="list" aria-label={copy.accessLog}>
                    {accessLog.map((entry) => (
                      <div className={`access-log-entry access-log-${entry.event}`} key={entry.id} role="listitem">
                        <span className="access-log-icon" aria-hidden="true">{accessEventIcon(entry.event)}</span>
                        <span className="access-log-copy">
                          <strong>{accessEventLabel(copy, entry.event)}</strong>
                          <span>{accessMethodLabel(copy, entry.method)} · {formatAccessTime(entry.occurredAt, settings.language)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="row-actions row-actions--start">
                  <button className="btn btn-danger" disabled={!settings.accessLogEnabled || accessLog.length === 0} onClick={() => setClearAccessConfirm(true)}>
                    <Trash2 size={14} />{copy.clearAccessLog}
                  </button>
                </div>
                {clearAccessConfirm && (
                  <div className="access-log-confirm">
                    <strong>{copy.confirmClearAccessLog}</strong>
                    <p className="hint">{copy.confirmClearAccessLogBody}</p>
                    <div className="row-actions row-actions--start">
                      <button className="btn" onClick={() => setClearAccessConfirm(false)}>{copy.cancel}<EscHint /></button>
                      <button
                        className="btn btn-danger"
                        onClick={() => void api.clearAccessLog().then(() => {
                          setAccessLog([]);
                          setClearAccessConfirm(false);
                          showSaved(copy.accessLogCleared);
                        })}
                      >
                        {copy.clearAccessLog}<EnterGlyph />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
            )}
          </div>
        ))}

        {renderTabSection('data', copy.data, (
          <div className="settings-tab-content data-tab">
            {!searchActive && (
              <div className="settings-tab-heading">
                <span className="settings-tab-heading-icon"><HardDrive size={18} /></span>
                <div>
                  <h2>{copy.dataTitle}</h2>
                  <p>{copy.dataIntro}</p>
                </div>
              </div>
            )}

            {dataNotice && (
              <div className={`data-notice ${dataNotice.tone}`} role={dataNotice.tone === 'error' ? 'alert' : 'status'} aria-live="polite">
                <span className="data-notice-icon">
                  {dataNotice.tone === 'success' ? <CheckCircle2 size={18} /> : dataNotice.tone === 'error' ? <CircleAlert size={18} /> : <Info size={18} />}
                </span>
                <div>
                  <strong>{dataNotice.title}</strong>
                  {dataNotice.body && <p>{dataNotice.body}</p>}
                  {dataNotice.details && dataNotice.details.length > 0 && (
                    <ul>{dataNotice.details.map((detail, index) => <li key={`${detail}-${index}`}>{detail}</li>)}</ul>
                  )}
                </div>
              </div>
            )}

            {visible('data.autobackup') && (
            <section className="data-card" data-settings-search-unit="data.autobackup">
              <div className="data-card-heading">
                <div className="data-card-icon"><Archive size={17} /></div>
                <div>
                  <h3>{copy.automaticBackupTitle}</h3>
                  <p>{copy.automaticBackupHelp}</p>
                </div>
              </div>
              <label className="check data-check">
                <input type="checkbox" checked={settings.autobackup} onChange={(e) => { setDataNotice(null); void patch({ autobackup: e.target.checked }); }} />
                <span>{copy.autobackup}</span>
              </label>
              <label className="field data-retention">
                <span>{copy.keepLast}</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={keepText}
                  disabled={!settings.autobackup}
                  onChange={(e) => setKeepText(e.target.value)}
                  onBlur={() => {
                    setKeepText(String(keepValue));
                    void patch({ autobackupKeep: keepValue });
                  }}
                />
              </label>
            </section>
            )}

            {visible('data.actions') && (
            <section className="data-card" data-settings-search-unit="data.actions">
              <div className="data-card-heading">
                <div className="data-card-icon"><ShieldCheck size={17} /></div>
                <div>
                  <h3>{copy.dataActionsTitle}</h3>
                  <p>{copy.dataActionsHelp}</p>
                </div>
              </div>
              <div className="data-action-grid">
                <button className="data-action data-action-primary" disabled={dataBusy !== null} onClick={() => void createBackup()}>
                  {dataBusy === 'backup' ? <LoaderCircle className="spin" size={18} /> : <Archive size={18} />}
                  <span><strong>{copy.backupNow}</strong><small>{copy.backupNowHelp}</small></span>
                </button>
                <button
                  className="data-action"
                  disabled={dataBusy !== null}
                  onClick={() => void api.openDataFolder().then(() => setDataNotice({ tone: 'info', title: copy.folderOpened })).catch(() => setDataNotice({ tone: 'error', title: copy.folderError }))}
                >
                  <FolderOpen size={18} />
                  <span><strong>{copy.openFolder}</strong><small>{copy.openFolderHelp}</small></span>
                </button>
              </div>
            </section>
            )}

            {visible('data.transfer') && (
            <section className="data-card" data-settings-search-unit="data.transfer">
              <div className="data-card-heading">
                <div className="data-card-icon"><FileSpreadsheet size={17} /></div>
                <div>
                  <h3>{copy.transferTitle}</h3>
                  <p>{copy.transferHelp}</p>
                </div>
              </div>
              <div className="data-transfer-grid">
                <div className="data-transfer">
                  <Download size={16} />
                  <div><strong>{copy.exportTitle}</strong><p>{copy.exportHelp}</p></div>
                  <button className="btn" disabled={dataBusy !== null} onClick={() => void exportCsv()}>
                    {dataBusy === 'export' ? <LoaderCircle className="spin" size={14} /> : <Download size={14} />}{copy.exportCsv}
                  </button>
                </div>
                <div className="data-transfer">
                  <Upload size={16} />
                  <div><strong>{copy.importTitle}</strong><p>{copy.importHelp}</p></div>
                  <div className="data-transfer-actions">
                    <button className="btn" disabled={dataBusy !== null} onClick={() => void importData('csv')}>
                      {dataBusy === 'csv' ? <LoaderCircle className="spin" size={14} /> : <FileSpreadsheet size={14} />}{copy.importCsv}
                    </button>
                    <button className="btn" disabled={dataBusy !== null} onClick={() => void importData('ics')}>
                      {dataBusy === 'ics' ? <LoaderCircle className="spin" size={14} /> : <Upload size={14} />}{copy.importIcs}
                    </button>
                  </div>
                </div>
              </div>
              <p className="data-format-note"><Info size={14} />{copy.csvHelp}</p>
              <p className="data-format-note"><Info size={14} />{copy.icsHelp}</p>
            </section>
            )}

            {restoreName && visible('data.backupList') && (
              <div className="field settings-restore-confirm">
                <span>{copy.confirmRestore}</span>
                <p className="hint">{copy.confirmRestoreBody}</p>
                <div className="row-actions row-actions--start">
                  <button className="btn" onClick={() => setRestoreName(null)}>{copy.cancel}<EscHint /></button>
                  <button className="btn btn-primary" onClick={() => { void restoreBackup(); setRestoreName(null); }}>{copy.restoreBackup}<EnterGlyph /></button>
                </div>
              </div>
            )}

            {visible('data.backupList') && (
            <section className="data-card backup-list-card" data-settings-search-unit="data.backupList">
              <div className="data-card-heading backup-list-heading">
                <div className="data-card-icon"><Archive size={17} /></div>
                <div>
                  <h3>{copy.backupListTitle}</h3>
                  <p>{!backupsLoaded ? copy.loading : backups.length ? `${backups.length} ${copy.backupCount}` : copy.noBackups}</p>
                </div>
              </div>
              <p className="data-format-note"><ShieldCheck size={14} />{copy.preRestore}</p>
              {!backupsLoaded ? (
                <p className="backup-empty">{copy.loading}</p>
              ) : backups.length === 0 ? (
                <div className="backup-empty"><Archive size={22} /><span>{copy.noBackupsBody}</span></div>
              ) : (
                <div className="backup-list">
                  {backups.map((backup) => (
                    <div className="backup-row" key={backup.name}>
                      <div className="backup-row-icon"><Archive size={16} /></div>
                      <div className="backup-row-copy">
                        <strong>{backup.name}</strong>
                        <span>{formatBackupDate(backup.createdAt, settings.language)} · {formatBytes(backup.bytes)}</span>
                      </div>
                      <button className="btn" onClick={() => setRestoreName(backup.name)}>{copy.restoreBackup}</button>
                    </div>
                  ))}
                </div>
              )}
            </section>
            )}
          </div>
        ))}

          </div>
        </div>
        <Tooltip label={copy.about.title} placement="top">
          <button
            type="button"
            className="config-brand-footer"
            onClick={() => { onClose(); onOpenAbout(); }}
            aria-label={copy.about.title}
          >
            <span className="config-brand-line">
              <BrandIcon className="config-brand-icon" />
              <span className="config-brand-title"><BrandWordmark /> <span className="config-brand-version">v{appInfo?.version || '…'}</span></span>
            </span>
            <span className="config-brand-copyright">{copy.about.footer}</span>
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
