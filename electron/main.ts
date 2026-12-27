import { createGitHubStarAction } from './github-star';
import crypto from 'crypto';

import { app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, Menu, nativeImage, net, Notification, screen, session, shell, Tray } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { detectCsvFormat, itemToCsvRow, parseCsv, rowToDraft, toCsv } from '../shared/csv';
import { parseIcs } from '../shared/ics';
import { fireKey, isDue, MAX_SNOOZE_MINUTES, parseLocal, tomorrowAtNine, validSnoozeUntil } from '../shared/schedule';
import { hashSecret, normalizeAuthSecret, verifySecret as verifyStoredSecret } from '../shared/auth';
import type { AuthMethod, DisplayBounds, DisplayInfo, Item, ItemDraft, PublicSettings, ReminderPosition, UpdateCheck, UpdateDownloadResult } from '../shared/types';
import * as db from './db';
import { asDraft, asId, asIsoDate, asNumber, asSettingsPatch, asText, methodOf, presented } from './validate';
import { brandPaletteForSurface, TINT_IDS, tintVars, trayAccentForSurface } from '../src/lib/tints';
import { MAIN_MIN_HEIGHT, MAIN_MIN_WIDTH, resolveReminderWindowSize, resolveWindowBounds, type SavedWindowBounds } from './window-bounds';
import { formatTrayTooltip } from './tray-tooltip';
import { createTrayAttention, type TrayAttention } from './tray-attention';
import { LOGIN_ITEM_NAME, loginItemArgs, reconcileOpenAtLogin, startsHidden } from './startup';
import { findReleaseInstaller, UpdateInstaller, type ReleaseInstaller } from './updater';
import { copyOf } from '../src/i18n';
import { htmlLang, intlLocale, resolveLanguage } from '../shared/languages';
import type { Lang } from '../shared/types';
import { isPortableBuild, portableExecutableFile, portableUserDataPath } from './portable';
import { userDataOverride } from './test-profile';
import { openTaskbarIconSettings } from './taskbar-settings';

const starRepository = createGitHubStarAction(() => shell.openExternal('https://github.com/CyberGems/CyberGo'));
ipcMain.handle('github:star', () => starRepository());

const here = path.dirname(fileURLToPath(import.meta.url));
const verify = process.env.CYBERGO_VERIFY === '1';

function bootLog(message: string) {
  if (!verify) return;
  fs.appendFileSync(path.join(os.tmpdir(), 'cybergo-boot.txt'), `${new Date().toISOString()} ${message}\n`);
}

if (verify) {
  app.setPath('userData', path.join(os.tmpdir(), 'cybergo-verify'));
} else if (userDataOverride()) {
  // The desktop end-to-end test drives this app over its own throwaway profile.
  // Applied before any getPath('userData'), like the portable path below.
  app.setPath('userData', userDataOverride()!);
} else {
  // Portable builds keep the database, backups and settings in a `data` folder
  // beside the executable. This must run before any getPath('userData'),
  // including the module-level constants further down this file.
  const portableData = portableUserDataPath();
  if (portableData) {
    try {
      fs.mkdirSync(portableData, { recursive: true });
    } catch (error) {
      console.error('[PORTABLE] Failed to create portable data directory:', error);
    }
    app.setPath('userData', portableData);
  }
}
const isPortable = isPortableBuild();
// Test and verification profiles must never read or write the machine's real
// login registration; they are isolated throwaway databases.
const skipLoginItemSync = verify || userDataOverride() !== null;

let mainWindow: BrowserWindow | null = null;
let reminderWindow: BrowserWindow | null = null;
let reminderPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let reminderTimer: ReturnType<typeof setInterval> | null = null;
let backupTimer: ReturnType<typeof setInterval> | null = null;
let tray: Tray | null = null;
let trayAttention: TrayAttention | null = null;
let trayNormalImage: Electron.NativeImage | null = null;
let trayAlertImage: Electron.NativeImage | null = null;
let sessionLocked = false;
let quitting = false;
// True while the Alt key is down. Windows turns Alt+F4 into a native close
// before the F4 keydown reaches the webContents listener, so the close handler
// needs it to tell an explicit quit from the X.
let altHeld = false;
let pendingNavigate: string | null = null;
const REMINDER_DEFAULT_WIDTH = 420;
const REMINDER_DEFAULT_HEIGHT = 560;
const REMINDER_MIN_WIDTH = 340;
const REMINDER_MIN_HEIGHT = 380;
const REMINDER_MAX_HEIGHT = 900;
const REMINDER_PREVIEW_DURATION = 3_000;
/**
 * The language the main process speaks: the stored setting when it is readable,
 * otherwise the OS locale. The database is opened after the first calls, so
 * `db.getSetting` is guarded instead of reading a half-initialized module.
 */
function locale(): Lang {
  let stored: string | null = null;
  try {
    stored = db.getSetting('language');
  } catch {
    stored = null;
  }
  return resolveLanguage(stored, app.getLocale());
}

/** The catalog the main process renders from, same one the renderer uses. */
function mainCopy() {
  return copyOf(locale());
}

function fromPublic(rel: string): string {
  const candidates = [
    path.join(here, '../public', rel),
    path.join(here, '../dist', rel),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
}

function wasmPath(): string {
  const dev = path.join(here, '../node_modules/sql.js/dist/sql-wasm.wasm');
  const prod = path.join(process.resourcesPath, 'sql-wasm.wasm');
  return fs.existsSync(dev) ? dev : prod;
}

function soundFile(): string {
  const custom = db.getSetting('sound_path') || '';
  if (custom && fs.existsSync(custom)) return custom;
  return fromPublic('sounds/chime.wav');
}

function broadcast(channel: string, payload?: unknown) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

/**
 * Whether the reminders can be read while the session is locked.
 *
 * The lock exists so the agenda is not on the screen when you step away.
 * Only the level that says so out loud lets the content through.
 */
function remindersReadableWhileLocked(): boolean {
  return db.readSettings(locale()).lockLevel === 'visible';
}

function snapshot() {
  const locked = sessionLocked;
  return {
    items: locked ? [] : db.listItems(),
    groups: locked ? [] : db.listGroups(),
    settings: db.readSettings(locale()),
    locked,
    hasPassword: db.hasPassword(),
    recovery: db.recoveryNote(),
  };
}

/**
 * Whether a request from the renderer has to be refused because the session
 * is locked.
 *
 * The lock belongs to the main window, which is the one that shows the lock
 * screen. The reminder window keeps working while the session is locked in
 * soft mode, so it is not refused. Every other channel is, so a locked app
 * cannot read, change or hand out the agenda.
 */
function refusedByLock(event: Electron.IpcMainInvokeEvent): boolean {
  if (!sessionLocked) return false;
  const sender = BrowserWindow.fromWebContents(event.sender);
  if (!sender) return true;
  if (reminderWindow && !reminderWindow.isDestroyed() && sender === reminderWindow) return false;
  return true;
}

/** Throws when the request comes from the locked main window. */
function refuseWhenLocked(event: Electron.IpcMainInvokeEvent) {
  if (refusedByLock(event)) throw new Error('locked');
}

function showMain() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** Global quick capture: bring the app up and land the cursor in the QuickAdd field. */
function quickCapture() {
  showMain();
  if (!mainWindow || sessionLocked) return;
  mainWindow.webContents.send('quick-add:focus');
}

let trayToggleAt = 0;
// Windows may emit a normal click around the same right-click that opens the
// tray popup. Defer the click and cancel it when the right-click wins.
let trayRightClickSeq = 0;
let lastTrayRightClickAt = 0;
let trayClickTimer: ReturnType<typeof setTimeout> | null = null;

function toggleMainFromTray() {
  const now = Date.now();
  if (now - trayToggleAt < 400) return;
  trayToggleAt = now;
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  if (win.isVisible() && !win.isMinimized()) {
    win.hide();
    return;
  }
  showMain();
}

function flushNavigate() {
  if (!pendingNavigate || !mainWindow || sessionLocked) return;
  const id = pendingNavigate;
  pendingNavigate = null;
  mainWindow.webContents.send('open-item', id);
}

function loginItemPath(): string {
  return portableExecutableFile() || process.execPath;
}

/**
 * Registers or removes the login item.
 *
 * The item carries `--hidden` when the user asked the app to start in the
 * tray, so a launch at login never pops the window open.
 */
function applyLogin() {
  if (skipLoginItemSync) return;
  const settings = db.readSettings(locale());
  app.setLoginItemSettings({
    openAtLogin: settings.openAtLogin,
    path: loginItemPath(),
    args: loginItemArgs(path.resolve(app.getAppPath()), app.isPackaged, settings.startMinimized),
    name: LOGIN_ITEM_NAME,
  });
}

/**
 * The OS registration is the source of truth: the installer can create it
 * before the database exists, and Task Manager or Windows Settings can disable
 * it later. Reconcile the stored setting before applyLogin writes it back.
 */
function reconcileLoginFromOs() {
  if (skipLoginItemSync || process.platform !== 'win32') return;
  const osState = app.getLoginItemSettings({ path: loginItemPath() });
  const settings = db.readSettings(locale());
  const reconciled = reconcileOpenAtLogin(settings.openAtLogin, osState.launchItems);
  if (!reconciled.changed) return;
  db.applySettingsPatch({ openAtLogin: reconciled.openAtLogin });
  db.flush();
}

function backupsDir() {
  const dir = path.join(app.getPath('userData'), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function readMainWindowState(): SavedWindowBounds {
  const raw = db.getSetting('main_window_state');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as SavedWindowBounds;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function persistMainWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible() || mainWindow.isMinimized()) return;
  try {
    const live = mainWindow.getBounds();
    const matching = screen.getDisplayMatching(live);
    const normal = mainWindow.isMaximized() ? mainWindow.getNormalBounds() : live;
    const resolved = resolveWindowBounds(
      { ...normal, displayId: matching.id, maximized: mainWindow.isMaximized() },
      screen.getAllDisplays(),
      screen.getPrimaryDisplay(),
    );
    db.setSetting('main_window_state', JSON.stringify({
      x: resolved.x,
      y: resolved.y,
      width: resolved.width,
      height: resolved.height,
      displayId: matching.id,
      maximized: mainWindow.isMaximized(),
    }));
  } catch (error) {
    console.error('CyberGo: could not save main window state.', error);
  }
}

function displayInfoList(): DisplayInfo[] {
  const primary = screen.getPrimaryDisplay();
  const displays = screen.getAllDisplays();
  const copy = mainCopy();
  return [
    ...displays.filter((display) => display.id === primary.id),
    ...displays.filter((display) => display.id !== primary.id),
  ].map((display, index) => ({
    id: display.id,
    label: `${copy.displayLabel.replace('{n}', String(index + 1))} · ${display.bounds.width}×${display.bounds.height}${display.id === primary.id ? ` (${copy.displayPrimary})` : ''}`,
    isPrimary: display.id === primary.id,
    ...display.bounds,
    workArea: display.workArea,
  }));
}

function sameDisplayBounds(a: DisplayBounds | null, b: DisplayBounds): boolean {
  return !!a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function resolveReminderDisplay(settings: PublicSettings) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  if (settings.reminderDisplayId === -1) {
    return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  }
  const byBounds = displays.find((display) => sameDisplayBounds(settings.reminderDisplayBounds, display.bounds));
  if (byBounds) return byBounds;
  return displays.find((display) => display.id === settings.reminderDisplayId) ?? primary;
}

function positionReminderWindow(win: BrowserWindow, settings: PublicSettings) {
  const display = resolveReminderDisplay(settings);
  const area = display.workArea || display.bounds;
  const bounds = win.getBounds();
  const marginX = 16;
  const marginY = 16;
  const positions: Record<ReminderPosition, { x: number; y: number }> = {
    'top-left': { x: area.x + marginX, y: area.y + marginY },
    'top-center': { x: area.x + Math.round((area.width - bounds.width) / 2), y: area.y + marginY },
    'top-right': { x: area.x + area.width - bounds.width - marginX, y: area.y + marginY },
    'bottom-left': { x: area.x + marginX, y: area.y + area.height - bounds.height - marginY },
    'bottom-center': { x: area.x + Math.round((area.width - bounds.width) / 2), y: area.y + area.height - bounds.height - marginY },
    'bottom-right': { x: area.x + area.width - bounds.width - marginX, y: area.y + area.height - bounds.height - marginY },
  };
  const target = positions[settings.reminderPosition] ?? positions['bottom-right'];
  const x = Math.min(area.x + Math.max(0, area.width - bounds.width), Math.max(area.x, target.x));
  const y = Math.min(area.y + Math.max(0, area.height - bounds.height), Math.max(area.y, target.y));
  win.setBounds({ ...bounds, x, y }, false);
  if (process.platform === 'win32') win.setPosition(x, y, false);
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function createBackup(kind: 'auto' | 'manual' | 'pre-restore'): string {
  const name = `cybergo-${kind}-${stamp()}.db`;
  // The write is deferred, so the file has to be flushed before it is copied.
  db.flush();
  fs.copyFileSync(db.databasePath(), path.join(backupsDir(), name));
  return name;
}

function pruneBackups(keep: number) {
  const dir = backupsDir();
  const files = fs.readdirSync(dir)
    .filter((name) => name.startsWith('cybergo-') && name.endsWith('.db'))
    .map((name) => ({ name, mtime: fs.statSync(path.join(dir, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const file of files.slice(Math.max(1, keep))) {
    fs.unlinkSync(path.join(dir, file.name));
  }
}

function maybeAutoBackup() {
  const settings = db.readSettings(locale());
  if (!settings.autobackup) return;
  const last = db.autobackupLast();
  if (last && Date.now() - new Date(last).getTime() < 24 * 60 * 60 * 1000) return;
  try {
    createBackup('auto');
    db.touchAutobackup(new Date().toISOString());
    pruneBackups(settings.autobackupKeep);
  } catch (error) {
    // A backup is worth having, but not worth refusing to start over.
    console.error('CyberGo: the automatic backup could not be made.', error);
  }
}

function listBackups() {
  const dir = backupsDir();
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.db'))
    .map((name) => {
      const stat = fs.statSync(path.join(dir, name));
      return { name, createdAt: stat.mtime.toISOString(), bytes: stat.size };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function previewReminderItems(): Item[] {
  const now = new Date();
  const make = (id: string, title: string, offsetMinutes: number, kind: Item['kind']): Item => {
    const at = new Date(now.getTime() + offsetMinutes * 60_000).toISOString();
    return {
      id,
      kind,
      title,
      notes: '',
      allDay: false,
      startAt: at,
      endAt: null,
      importance: 'normal',
      color: '',
      groupId: null,
      recurrence: null,
      remindMinutes: 0,
      occurrenceAt: at,
      nextFireAt: at,
      snoozeUntil: null,
      alertKey: null,
      completedAt: null,
      deletedAt: null,
      remoteId: null,
      syncRev: 0,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  };
  const copy = mainCopy();
  return [
    make('preview-reminder-1', copy.previewReminderTask, 20, 'task'),
    make('preview-reminder-2', copy.previewReminderEvent, 90, 'event'),
  ];
}

/**
 * The size the user chose, so the window opens the same way every time.
 *
 * The position does not belong here: the reminder window follows the monitor
 * and the corner that are chosen in the settings.
 */
/**
 * The size of the reminder window.
 *
 * The window fits the reminders it shows, but only until the user gives it
 * a size of their own. After that the size they chose is the one that is
 * used, and it is kept for good.
 */
function readReminderWindowSize(): { width: number; height: number; manual: boolean } {
  return resolveReminderWindowSize(db.getSetting('reminder_window_size'), {
    defaultWidth: REMINDER_DEFAULT_WIDTH,
    defaultHeight: REMINDER_DEFAULT_HEIGHT,
    minWidth: REMINDER_MIN_WIDTH,
    minHeight: REMINDER_MIN_HEIGHT,
  });
}

/** Saves the size the user chose with the drag of the border. */
function persistReminderWindowSize() {
  if (!reminderWindow || reminderWindow.isDestroyed()) return;
  try {
    const bounds = reminderWindow.getBounds();
    db.setSetting('reminder_window_size', JSON.stringify({
      width: bounds.width,
      height: bounds.height,
      manual: true,
    }));
  } catch (error) {
    console.error('CyberGo: could not save the reminder window size.', error);
  }
}

let reminderSizeTimer: ReturnType<typeof setTimeout> | null = null;
/** True once the user has given the window a size of their own. */
let reminderSizeIsManual = false;
/** The last size the process gave to the window, to tell it from a drag. */
let lastProgrammaticSize: { width: number; height: number } | null = null;
let creatingReminderWindow: Promise<void> | null = null;

async function createReminderWindow(alwaysOnTop: boolean) {
  const size = readReminderWindowSize();
  reminderSizeIsManual = size.manual;
  const win = new BrowserWindow({
    width: size.width,
    height: size.height,
    minWidth: REMINDER_MIN_WIDTH,
    minHeight: REMINDER_MIN_HEIGHT,
    show: false,
    frame: false,
    alwaysOnTop,
    backgroundColor: '#0c0c12',
    icon: fromPublic('icon.png'),
    webPreferences: {
      preload: path.join(here, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  reminderWindow = win;
  // The renderer loads the main bundle, so its document title would otherwise
  // replace the window title with the plain app name after navigation.
  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed()) win.setTitle(mainCopy().reminderWindowTitle);
  });
  // The window opens with this size, so the first resize that the system
  // may report is not taken for a size of the user.
  lastProgrammaticSize = { width: size.width, height: size.height };
  lockNavigation(win);
  // A renderer that dies would leave a dead window in front of the user.
  // The list rebuilds itself from the database on reload: the items stay
  // due until they are handled, so nothing is lost.
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('CyberGo: the reminder renderer died.', details.reason);
    if (details.reason !== 'clean-exit') win.webContents.reload();
  });
  win.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
    broadcast('reminder:visibility', { visible: false });
  });
  // The size is remembered once the drag of the border is over.
  win.on('resize', () => {
    // Only a drag of the border is a size of the user's own. The rest is
    // the window fitting the reminders, and it must not be remembered.
    const bounds = win.getBounds();
    if (lastProgrammaticSize
      && bounds.width === lastProgrammaticSize.width
      && bounds.height === lastProgrammaticSize.height) return;
    reminderSizeIsManual = true;
    if (reminderSizeTimer) clearTimeout(reminderSizeTimer);
    reminderSizeTimer = setTimeout(() => {
      reminderSizeTimer = null;
      persistReminderWindowSize();
    }, 400);
  });
  const dev = process.env.VITE_DEV_SERVER_URL;
  try {
    if (dev) await win.loadURL(dev + '#/reminders');
    else await win.loadFile(path.join(here, '../dist/index.html'), { hash: '/reminders' });
  } catch (error) {
    // The window could not be loaded, so it must not be kept. A broken
    // window would swallow the next reminder without a word, and the alert
    // would be lost for good.
    reminderWindow = null;
    if (!win.isDestroyed()) win.destroy();
    throw error;
  }
}

async function showReminderWindow(
  opts: { sound: boolean; pulseIds: string[]; focus?: boolean },
  preview?: { items: Item[]; settings: PublicSettings },
) {
  const activeSettings = preview?.settings ?? db.readSettings(locale());
  const always = activeSettings.reminderAlwaysOnTop;
  if (!reminderWindow || reminderWindow.isDestroyed()) {
    // Two ticks that overlap must not build the window twice.
    if (!creatingReminderWindow) creatingReminderWindow = createReminderWindow(always);
    try {
      await creatingReminderWindow;
    } finally {
      creatingReminderWindow = null;
    }
  }
  if (!reminderWindow || reminderWindow.isDestroyed()) return;
  reminderWindow.setAlwaysOnTop(always, 'floating');
  positionReminderWindow(reminderWindow, activeSettings);
  if (reminderPreviewTimer) {
    clearTimeout(reminderPreviewTimer);
    reminderPreviewTimer = null;
  }
  if (preview) {
    reminderPreviewTimer = setTimeout(() => {
      reminderPreviewTimer = null;
      if (reminderWindow && !reminderWindow.isDestroyed()) {
        reminderWindow.hide();
        broadcast('reminder:visibility', { visible: false });
      }
    }, REMINDER_PREVIEW_DURATION);
  }
  const send = () => {
    if (!reminderWindow || reminderWindow.isDestroyed()) return;
    if (preview) reminderWindow.webContents.send('reminder:preview', preview);
    else reminderWindow.webContents.send('reminder:update', opts);
  };
  if (reminderWindow.webContents.isLoading()) {
    reminderWindow.webContents.once('did-finish-load', () => setTimeout(send, 80));
  }
  else send();
  if (opts.focus) reminderWindow.show();
  else reminderWindow.showInactive();
  positionReminderWindow(reminderWindow, activeSettings);
  // The toolbar toggle mirrors this state, so every show and every hide is
  // announced to the windows.
  broadcast('reminder:visibility', { visible: true });
}

function hideReminders() {
  if (reminderPreviewTimer) {
    clearTimeout(reminderPreviewTimer);
    reminderPreviewTimer = null;
  }
  if (reminderWindow && !reminderWindow.isDestroyed() && reminderWindow.isVisible()) {
    reminderWindow.hide();
    broadcast('reminder:visibility', { visible: false });
  }
}

/** Native Windows toast as a fallback for the floating window. Click opens reminders, buttons act directly. */
function toastFor(fresh: Item[]) {
  if (!fresh.length || !Notification.isSupported()) return;
  const settings = db.readSettings(locale());
  const copy = mainCopy();
  // The title of a reminder is part of the agenda, so it is not written
  // where anyone can read it while the session is locked.
  const title = fresh.length === 1 && !(sessionLocked && !remindersReadableWhileLocked())
    ? fresh[0].title
    : pluralPending(copy, fresh.length);
  const note = new Notification({
    title: `CyberGo: ${title}`,
    body: copy.toastClick,
    silent: !settings.soundEnabled,
    icon: fromPublic('icon.png'),
    // No actions here: Electron only delivers toast buttons on macOS, and
    // Windows ignored them, so the dismiss button never existed for the
    // user. The click opens the reminder window, where the reminder can be
    // handled.
  });
  note.on('click', () => void evaluateReminders('show'));
  note.show();
}

async function evaluateReminders(reason: 'tick' | 'unlock' | 'show') {
  const settings = db.readSettings(locale());
  if (sessionLocked && settings.lockLevel === 'hard') {
    hideReminders();
    // The hard lock keeps the app silent, and the tray with it.
    refreshTrayAttention();
    if (reason === 'show') showMain();
    return;
  }
  const due = db.listItems().filter((item) => isDue(item, Date.now()));
  const fresh = due.filter((item) => item.alertKey !== fireKey(item));
  // The reminder that just fired is still waiting for an answer, so the tray
  // starts asking for attention right away.
  refreshTrayAttention();
  const shouldShow = reason === 'show'
    || (reason === 'tick' && fresh.length > 0)
    || (reason === 'unlock' && settings.lockLevel === 'hard' && due.length > 0)
    || (reason === 'unlock' && fresh.length > 0);
  if (!shouldShow) return;
  // The alert key is stored before the window opens. Marking it afterwards
  // left a window where a second tick saw the same items as fresh and fired
  // the sound and the toast a second time.
  const previous = fresh.map((item) => ({ id: item.id, alertKey: item.alertKey }));
  if (fresh.length) db.markAlerted(fresh.map((item) => item.id));
  try {
    await showReminderWindow({
      sound: settings.soundEnabled && fresh.length > 0,
      pulseIds: fresh.map((item) => item.id),
      focus: reason === 'show',
    });
  } catch (error) {
    // The reminder could not be shown, so it has to be allowed to fire again.
    console.error('CyberGo: the reminder window could not be opened.', error);
    db.restoreAlertKeys(previous);
    return;
  }
  // The user may have locked the app while the window was loading.
  if (sessionLocked && db.readSettings(locale()).lockLevel === 'hard') {
    hideReminders();
    db.restoreAlertKeys(previous);
    return;
  }
  if (reason === 'tick' && fresh.length) toastFor(fresh);
}

/**
 * The reminders that are waiting for an answer.
 *
 * A reminder that was snoozed, dismissed, completed or deleted is not
 * waiting any more, and `isDue` already refuses all of them. The hard lock is
 * the one case the list cannot decide: the app has to stay silent and show
 * nothing while the session is locked, so the tray keeps the calm icon too.
 */
function pendingReminders(): Item[] {
  try {
    const settings = db.readSettings(locale());
    if (sessionLocked && settings.lockLevel === 'hard') return [];
    return db.listItems().filter((item) => isDue(item, Date.now()));
  } catch {
    // The database is opened after the first calls, so the tray keeps its
    // calm icon until the reminders can be read.
    return [];
  }
}

/**
 * Tells the tray whether it has to ask for attention, and why.
 *
 * While something is waiting the hover text says so instead of naming the
 * shortcut, so the icon explains itself without opening the app. The shortcut
 * comes back as soon as the last reminder is answered.
 */
function refreshTrayAttention(): void {
  if (!trayAttention) return;
  const waiting = pendingReminders().length > 0;
  trayAttention.update(waiting);
  if (tray && !tray.isDestroyed()) {
    tray.setToolTip(formatTrayTooltip(
      CYBERGO_TOGGLE_SHORTCUT,
      waiting ? mainCopy().trayAttentionLine : null,
    ));
  }
}

function changed() {
  broadcast('data:changed');
  refreshTrayAttention();
}

function afterReminderChange() {
  const due = db.listItems().filter((item) => isDue(item, Date.now()));
  if (!due.length) hideReminders();
  changed();
  if (due.length) broadcast('reminder:update', { sound: false, pulseIds: [] });
}

function recoveryCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (const b of bytes) raw += alphabet[b % alphabet.length];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** Accepts both the scrypt hashes written today and the bcrypt hashes of the alpha builds. */
async function verifySecret(secret: string, stored: string | null): Promise<boolean> {
  return verifyStoredSecret(secret, stored, (value, hash) => bcrypt.compare(value, hash));
}

const AUTH_FAIL_LIMIT = 5;
const AUTH_BLOCK_MS = 30_000;

/** The lockout lives in the database, so restarting the app does not clear it. */
function failState(): { count: number; until: number } {
  return {
    count: Number(db.getSetting('auth_fail_count') || '0') || 0,
    until: Number(db.getSetting('auth_fail_until') || '0') || 0,
  };
}

function tooManyAttempts(): boolean {
  return Date.now() < failState().until;
}

function noteFailure() {
  const state = failState();
  const count = state.count + 1;
  if (count >= AUTH_FAIL_LIMIT) {
    db.setSetting('auth_fail_count', '0');
    db.setSetting('auth_fail_until', String(Date.now() + AUTH_BLOCK_MS));
    return;
  }
  db.setSetting('auth_fail_count', String(count));
}

function noteSuccess() {
  db.setSetting('auth_fail_count', '0');
  db.setSetting('auth_fail_until', '0');
}

/**
 * The renderer never navigates and never opens a window. Both are blocked
 * here so that a remote page can never end up running with the preload
 * bridge attached, which would hand it the whole database API.
 */
function lockNavigation(win: BrowserWindow) {
  win.webContents.on('will-navigate', (event, url) => {
    const target = new URL(url);
    const allowed = process.env.VITE_DEV_SERVER_URL
      && target.origin === new URL(process.env.VITE_DEV_SERVER_URL).origin;
    if (allowed) return;
    event.preventDefault();
    if (target.protocol === 'https:' || target.protocol === 'http:') {
      void shell.openExternal(target.toString());
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' || target.protocol === 'http:') {
        void shell.openExternal(target.toString());
      }
    } catch {
      // Ignore anything that is not a URL we can hand to the system browser.
    }
    return { action: 'deny' };
  });
}

/**
 * The packaged app is served from a file, where response headers do not
 * apply, so index.html also carries a matching meta policy. This header
 * covers the development server.
 */
function applyContentSecurityPolicy() {
  const dev = process.env.VITE_DEV_SERVER_URL;
  // The dev server needs inline scripts for the refresh preamble, an eval
  // for the transforms and a websocket for the HMR client. The packaged
  // page has none of that: it carries a single external script and only
  // ever talks to its own files.
  const scriptSrc = dev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self'";
  const connectSrc = dev ? "'self' ws: data: http: https:" : "'self' data:";
  const policy = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' file: blob: data:",
    `connect-src ${connectSrc}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [policy],
      },
    });
  });
}

function createMain() {
  const startup = resolveWindowBounds(
    readMainWindowState(),
    screen.getAllDisplays(),
    screen.getPrimaryDisplay(),
  );
  // A launch from the login item stays in the tray when the user asked for
  // it: the window is opened from the tray icon, the same way it is after a
  // close.
  const startHidden = startsHidden(process.argv) && db.getSetting('start_minimized') !== 'false';
  mainWindow = new BrowserWindow({
    x: startup.x,
    y: startup.y,
    width: startup.width,
    height: startup.height,
    minWidth: MAIN_MIN_WIDTH,
    minHeight: MAIN_MIN_HEIGHT,
    show: false,
    frame: false,
    backgroundColor: '#0c0c12',
    icon: fromPublic('icon.png'),
    webPreferences: {
      preload: path.join(here, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  lockNavigation(mainWindow);
  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  const schedulePersist = () => {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistMainWindowState();
    }, 350);
  };
  mainWindow.on('close', (event) => {
    if (persistTimer) clearTimeout(persistTimer);
    persistMainWindowState();
    // Alt+F4 arrives as a native close before its keydown: while Alt is held
    // the close is an explicit quit, so the first-close dialog and the tray
    // choice are skipped and the quit path below runs instead.
    if (altHeld) quitting = true;
    if (quitting) return;
    // The first time, the user is asked what to do when the window is
    // closed, the same way the rest of the suite does it. From then on the
    // answer is remembered and the window closes without asking again.
    if (db.getSetting('close_choice_remembered') === 'true') {
      if (db.getSetting('close_to_tray') !== 'false') {
        event.preventDefault();
        mainWindow?.hide();
        return;
      }
      // The user chose to quit, so the app goes away for good.
      quitting = true;
      setImmediate(() => app.quit());
      return;
    }
    event.preventDefault();
    // With the session locked there is nobody to answer the question, so the
    // window just goes to the tray.
    if (sessionLocked) {
      mainWindow?.hide();
      return;
    }
    showMain();
    mainWindow?.webContents.send('confirm-first-close');
  });
  mainWindow.on('move', schedulePersist);
  mainWindow.on('resize', schedulePersist);
  mainWindow.on('maximize', () => {
    persistMainWindowState();
    mainWindow?.webContents.send('window:maximized', true);
  });
  mainWindow.on('unmaximize', () => {
    persistMainWindowState();
    mainWindow?.webContents.send('window:maximized', false);
  });
  mainWindow.once('ready-to-show', () => {
    if (startup.maximized && !mainWindow?.isMaximized()) mainWindow?.maximize();
    if (!startHidden) mainWindow?.show();
  });
  // The window comes back to the screen with the tips that were open, so the
  // application is told to close them.
  const tellVisibility = (visible: boolean) => {
    mainWindow?.webContents.send('window:visibility', visible);
  };
  mainWindow.on('show', () => tellVisibility(true));
  mainWindow.on('restore', () => tellVisibility(true));
  mainWindow.on('hide', () => tellVisibility(false));
  const dev = process.env.VITE_DEV_SERVER_URL;
  // A renderer that dies must not leave a dead window behind: a reload
  // rebuilds it from the database, and the lock state lives here in the
  // main process, so it survives the renderer.
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('CyberGo: the main renderer died.', details.reason);
    if (details.reason !== 'clean-exit') mainWindow?.webContents.reload();
  });
  const load = dev
    ? mainWindow.loadURL(dev)
    : mainWindow.loadFile(path.join(here, '../dist/index.html'));
  load.then(() => {
    // The window waits hidden for its first paint, and ready-to-show only
    // fires when that paint lands. When the paint never lands, the app
    // would run forever without a window, which is exactly what the user
    // sees the moment the installer closes: a stale GPU cache left behind
    // by the previous build is enough to stall it. Three seconds after the
    // load settles the window is shown anyway, and a late paint fills it
    // in.
    setTimeout(() => {
      // A hidden login launch is meant to stay hidden.
      if (startHidden) return;
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
        console.warn('CyberGo: the main window never reported its first paint; showing it anyway.');
        mainWindow.show();
      }
    }, 3000);
  }).catch((error) => {
    // An unhandled rejection would leave an invisible window, so the
    // failure is told to the user. While developing the server may just be
    // restarting, and there the log is enough.
    console.error('CyberGo: the main window could not be loaded.', error);
    if (!dev) {
      dialog.showErrorBox('CyberGo', mainCopy().mainWindowLoadFailed);
      app.exit(1);
    }
  });
}

// =====================================
// CUSTOM TRAY MENU WINDOW (SUITE STANDARD)
// =====================================
// The tray icon itself only toggles the main window on left click. Right click
// opens a frameless HTML popup anchored to the icon bounds, following the
// CyberViewer / CyberLauncher pattern used across the suite. Menu state is
// pushed over 'tray-menu-state' and items report back through
// 'tray-menu-action'.

/**
 * Fallback suite catalog when `suite/suite.json` is unavailable: the
 * canonical ten apps, in manifest order, with their display names.
 */
const SUITE_APPS_FALLBACK = [
  { slug: 'cyberclock', name: 'CyberClock' },
  { slug: 'cyberfeeds', name: 'CyberFeeds' },
  { slug: 'cyberlauncher', name: 'CyberLauncher' },
  { slug: 'cybermanager', name: 'CyberManager' },
  { slug: 'cybernotes', name: 'CyberNotes' },
  { slug: 'cyberpaste', name: 'CyberPaste' },
  { slug: 'cybersnap', name: 'CyberSnap' },
  { slug: 'cybertray', name: 'CyberTray' },
  { slug: 'cyberviewer', name: 'CyberViewer' },
  { slug: 'cyberwall', name: 'CyberWall' },
] as const;

/**
 * Short description of a suite app, read from the same catalog as the UI.
 *
 * This used to be a second `{ es, en }` table here, which meant a new language
 * could reach the window and never the tray flyout.
 */
function suiteDesc(copy: ReturnType<typeof mainCopy>, slug: string): string {
  const pitches = copy.about.suitePitches as Record<string, string | undefined>;
  return pitches[slug] ?? pitches.cyberclock ?? slug;
}

/**
 * A counted reminder title.
 *
 * Spanish, French, Italian and Portuguese select a `many` category at a
 * million, and a two-way singular/plural branch would drop it. The category
 * comes from `Intl.PluralRules`, and the fallback keeps a language whose
 * catalog has no family readable instead of blank.
 */
function pluralPending(copy: ReturnType<typeof mainCopy>, count: number): string {
  const family = copy.toastPending as Record<string, string | undefined>;
  const category = new Intl.PluralRules(intlLocale(locale())).select(count);
  return (family[category] ?? family.other ?? '').replace('{count}', String(count));
}

// Help destinations for the tray menu; every URL points at a page that exists.
const TRAY_HELP_URLS = {
  docs: 'https://github.com/CyberGems/CyberGo/wiki',
  faq: 'https://github.com/CyberGems/CyberGo/wiki/FAQ',
  changelog: 'https://github.com/CyberGems/CyberGo/blob/main/CHANGELOG.md',
  issues: 'https://github.com/CyberGems/CyberGo/issues',
  website: 'https://cybergems.org',
  donate: 'https://github.com/CyberGems/CyberGo#%EF%B8%8F-donate',
} as const;

function diagnosticsPlatform(platform: string): string {
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform;
}

/** The same block the About dialog and the More menu copy to the clipboard. */
function diagnosticsText(): string {
  return [
    `CyberGo ${app.getVersion()}`,
    `Electron: ${process.versions.electron || ''}`,
    `Chrome: ${process.versions.chrome || ''}`,
    `Node: ${process.versions.node || ''}`,
    `OS: ${diagnosticsPlatform(process.platform)} ${os.release()} (${process.arch})`,
  ].join('\n');
}

// The newest published release, drafts excluded. The list is used instead of
// the /latest endpoint so pre-release builds of this app are still seen.
const RELEASES_API = 'https://api.github.com/repos/CyberGems/CyberGo/releases?per_page=5';
// The suite checks on startup and then every six hours; the result is kept
// so the About dialog opens with an answer instead of a spinner.
const UPDATE_CHECK_INTERVAL = 6 * 60 * 60 * 1000;
let lastUpdateCheck: { result: UpdateCheck; at: number } | null = null;
let availableInstaller: ReleaseInstaller | undefined;
const supportsInAppUpdates = app.isPackaged && process.platform === 'win32' && !isPortable;
const updateInstaller = new UpdateInstaller(path.join(app.getPath('userData'), 'updates'), net.fetch.bind(net));

function withInstallerStatus(result: UpdateCheck): UpdateCheck {
  const installer = availableInstaller;
  if (!supportsInAppUpdates || !result.available || !installer || installer.tag !== result.latest) return result;
  return { ...result, canInstall: true, downloaded: updateInstaller.isDownloaded(installer.tag) };
}

let updateCheckInFlight: Promise<UpdateCheck> | null = null;

function runUpdateCheck(): Promise<UpdateCheck> {
  updateCheckInFlight ??= refreshUpdateCheck().finally(() => { updateCheckInFlight = null; });
  return updateCheckInFlight;
}

async function refreshUpdateCheck(): Promise<UpdateCheck> {
  const { installer, ...result } = await checkForUpdates();
  if (!result.error) availableInstaller = installer;
  lastUpdateCheck = { result, at: Date.now() };
  // The title bar badge follows every completed check, so it appears and
  // clears without waiting for the About dialog.
  const status = withInstallerStatus(result);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('updates:status', status);
  return status;
}

/**
 * Orders CyberGo versions, tags included. Numeric parts compare as numbers,
 * the pre-release words rank in their usual order, and a version without a
 * pre-release part is newer than one that carries it.
 */
export function compareVersions(a: string, b: string): number {
  const parse = (value: string) => {
    const match = value.toLowerCase().replace(/^v/, '').match(/^([^-]+)(?:-(.*))?$/);
    return {
      nums: (match?.[1] ?? '').split('.').map((part) => Number(part) || 0),
      pres: match?.[2] ? match[2].split('.') : [],
    };
  };
  const rank = (word: string) => ({ alpha: 0, beta: 1, rc: 2 }[word] ?? 3);
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < 3; i += 1) {
    if ((left.nums[i] ?? 0) !== (right.nums[i] ?? 0)) return (left.nums[i] ?? 0) > (right.nums[i] ?? 0) ? 1 : -1;
  }
  if (left.pres.length === 0 && right.pres.length === 0) return 0;
  if (left.pres.length === 0) return 1;
  if (right.pres.length === 0) return -1;
  for (let i = 0; i < Math.max(left.pres.length, right.pres.length); i += 1) {
    const wordA = left.pres[i];
    const wordB = right.pres[i];
    if (wordA === undefined) return -1;
    if (wordB === undefined) return 1;
    const numA = Number(wordA);
    const numB = Number(wordB);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      if (numA !== numB) return numA > numB ? 1 : -1;
      continue;
    }
    if (Number.isNaN(numA) !== Number.isNaN(numB)) return Number.isNaN(numA) ? -1 : 1;
    if (rank(wordA) !== rank(wordB)) return rank(wordA) > rank(wordB) ? 1 : -1;
  }
  return 0;
}

/**
 * Asks GitHub for the newest release and compares it with this build. The
 * network is only touched here, never by the renderer behind its CSP.
 */
async function checkForUpdates(): Promise<UpdateCheck & { installer?: ReleaseInstaller }> {
  try {
    const response = await net.fetch(RELEASES_API, {
      headers: { 'User-Agent': 'CyberGo-Update-Check', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { available: false, latest: null, url: null, error: `GitHub responded ${response.status}` };
    const releases = await response.json() as Array<{
      tag_name?: unknown; html_url?: unknown; draft?: unknown; assets?: unknown;
      body?: unknown; published_at?: unknown;
    } | null>;
    const release = Array.isArray(releases) ? releases.find((row) => row && typeof row.tag_name === 'string' && row.draft !== true) : null;
    if (!release || typeof release.tag_name !== 'string') return { available: false, latest: null, url: null, error: 'no-release' };
    const latest = release.tag_name;
    const available = compareVersions(latest, app.getVersion()) > 0;
    return {
      available,
      latest,
      url: typeof release.html_url === 'string' ? release.html_url : null,
      error: null,
      releaseNotes: typeof release.body === 'string' ? release.body : undefined,
      publishedAt: typeof release.published_at === 'string' ? release.published_at : undefined,
      installer: available ? findReleaseInstaller(latest, release.assets) : undefined,
    };
  } catch (error) {
    return { available: false, latest: null, url: null, error: error instanceof Error ? error.message : String(error) };
  }
}

function getSuiteAppsList(lang: Lang) {
  const copy = copyOf(lang);
  try {
    const dataPath = fromPublic('suite/suite.json');
    if (fs.existsSync(dataPath)) {
      const raw = JSON.parse(fs.readFileSync(dataPath, 'utf8')) as {
        apps?: Array<{ slug: string; name: string; site?: string }>;
      };
      if (raw && Array.isArray(raw.apps) && raw.apps.length > 0) {
        return raw.apps.map((a) => ({
          slug: a.slug,
          name: a.name,
          desc: suiteDesc(copy, a.slug),
          site: a.site || `https://cybergems.org/apps/${a.slug}/`,
        }));
      }
    }
  } catch { /* fall back to the built-in list */ }
  return SUITE_APPS_FALLBACK.map((app) => ({
    slug: app.slug,
    name: app.name,
    desc: suiteDesc(copy, app.slug),
    site: `https://cybergems.org/apps/${app.slug}/`,
  }));
}

let trayMenuWin: BrowserWindow | null = null;
let trayMenuLoaded = false;
let trayMenuPrewarmTimer: ReturnType<typeof setTimeout> | null = null;
let trayMenuAnchor: Electron.Rectangle | null = null;
let trayMenuHideTimer: ReturnType<typeof setTimeout> | null = null;
let trayMenuShowPending = false;
let trayMenuShowFallback: ReturnType<typeof setTimeout> | null = null;
let trayMenuPendingGeo: Electron.Rectangle | null = null;
let trayMenuLastShown = 0;
let trayMenuOpen = false;
const TRAY_MENU_CARD_WIDTH = 292;
// The Help flyout grows with its longest translation, so the window reserves
// a fixed slot wide enough for all six catalogs, like CyberFiles does.
const TRAY_MENU_FLYOUT_WIDTH = 360;
const TRAY_MENU_FLYOUT_GAP = 4;
const TRAY_MENU_FLYOUT_SPAN = TRAY_MENU_FLYOUT_GAP + TRAY_MENU_FLYOUT_WIDTH;
const TRAY_MENU_SHADOW_PAD = 24;
const TRAY_MENU_WINDOW_WIDTH = TRAY_MENU_CARD_WIDTH + TRAY_MENU_FLYOUT_SPAN + 2 * TRAY_MENU_SHADOW_PAD;
const TRAY_MENU_EST_HEIGHT = 550;
let lastTrayMenuHeight = 550;
let mainViewHeight = 550;
let trayMenuFlyoutSide: 'left' | 'right' = 'left';
let trayMenuVerticalAlign: 'bottom' | 'top' = 'bottom';

function buildTrayMenuState(resetView: boolean) {
  const lang = locale();
  const settings = db.readSettings(lang);
  return {
    version: app.getVersion(),
    lang,
    htmlLang: htmlLang(lang),
    theme: settings.theme,
    tint: settings.tint,
    accentPalette: trayAccentForSurface(settings.tint, settings.theme),
    brandPalette: brandPaletteForSurface(settings.tint, settings.theme),
    isVisible: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()),
    shortcut: 'Alt+G',
    hasPassword: db.hasPassword(),
    text: copyOf(lang).tray,
    showSuiteRecommendations: settings.showSuiteRecommendations,
    suiteApps: getSuiteAppsList(lang),
    flyoutSide: trayMenuFlyoutSide,
    verticalAlign: trayMenuVerticalAlign,
    resetView: Boolean(resetView),
  };
}

function trayMenuGeometry(iconBounds: Electron.Rectangle | null, _windowW: number, windowH: number) {
  const b: { x: number; y: number; width: number; height: number } = (iconBounds && typeof iconBounds.x === 'number')
    ? { x: iconBounds.x, y: iconBounds.y, width: iconBounds.width || 0, height: iconBounds.height || 0 }
    : (() => {
      try {
        const p = screen.getCursorScreenPoint();
        return { x: p.x, y: p.y, width: 0, height: 0 };
      } catch {
        return { x: 0, y: 0, width: 0, height: 0 };
      }
    })();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  let display: Electron.Display;
  try {
    display = screen.getDisplayNearestPoint({ x: cx, y: cy });
  } catch {
    display = screen.getPrimaryDisplay();
  }
  const work = (display && display.workArea) || { x: 0, y: 0, width: TRAY_MENU_WINDOW_WIDTH, height: windowH };

  const gap = 4;
  const pad = TRAY_MENU_SHADOW_PAD;
  const cardW = TRAY_MENU_CARD_WIDTH;
  const cardH = windowH - 2 * pad;

  let cardX: number;
  let cardY: number;
  let verticalAlign: 'bottom' | 'top' = 'bottom';
  const dLeft = cx - work.x;
  const dRight = (work.x + work.width) - cx;
  const dTop = cy - work.y;
  const dBottom = (work.y + work.height) - cy;

  if (dBottom <= dLeft && dBottom <= dRight && dBottom <= dTop) {
    cardX = cx - cardW / 2;
    cardY = b.y - gap - cardH;
    verticalAlign = 'bottom';
  } else if (dTop <= dLeft && dTop <= dRight) {
    cardX = cx - cardW / 2;
    cardY = b.y + b.height + gap;
    verticalAlign = 'top';
  } else if (dLeft <= dRight) {
    cardX = b.x + b.width + gap;
    cardY = cy - cardH / 2;
    verticalAlign = 'bottom';
  } else {
    cardX = b.x - gap - cardW;
    cardY = cy - cardH / 2;
    verticalAlign = 'bottom';
  }

  cardX = Math.min(Math.max(cardX, work.x + 4), work.x + work.width - cardW - 4);
  cardY = Math.min(Math.max(cardY, work.y + 4), work.y + work.height - cardH - 4);

  const spaceLeft = cardX - work.x;
  const spaceRight = (work.x + work.width) - (cardX + cardW);
  const preferLeft = cx >= work.x + work.width / 2;
  const flyoutSide: 'left' | 'right' = preferLeft
    ? ((spaceLeft >= TRAY_MENU_FLYOUT_SPAN || spaceLeft >= spaceRight) ? 'left' : 'right')
    : ((spaceRight >= TRAY_MENU_FLYOUT_SPAN || spaceRight >= spaceLeft) ? 'right' : 'left');

  const mainWindowX = cardX - pad;
  const rawWindowX = flyoutSide === 'left' ? mainWindowX - TRAY_MENU_FLYOUT_SPAN : mainWindowX;
  const minWindowX = work.x - pad;
  const maxWindowX = Math.max(minWindowX, work.x + work.width + pad - TRAY_MENU_WINDOW_WIDTH);
  const windowX = Math.min(Math.max(rawWindowX, minWindowX), maxWindowX);
  const minWindowY = work.y - pad;
  const maxWindowY = Math.max(minWindowY, work.y + work.height + pad - windowH);
  const windowY = Math.min(Math.max(cardY - pad, minWindowY), maxWindowY);

  trayMenuFlyoutSide = flyoutSide;
  trayMenuVerticalAlign = verticalAlign;

  return { x: Math.round(windowX), y: Math.round(windowY), width: Math.round(TRAY_MENU_WINDOW_WIDTH), height: Math.round(windowH) };
}

function ensureTrayMenuWin(): BrowserWindow {
  if (trayMenuWin && !trayMenuWin.isDestroyed()) return trayMenuWin;

  trayMenuLoaded = false;
  const windowW = TRAY_MENU_WINDOW_WIDTH;
  const win = new BrowserWindow({
    width: windowW,
    height: TRAY_MENU_EST_HEIGHT,
    show: false,
    frame: false,
    thickFrame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: fromPublic('tray/tray-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  trayMenuWin = win;
  // The tray menu is as locked down as the other windows: it never
  // navigates and never opens windows, and its preload only bridges IPC,
  // so it runs sandboxed like the rest.
  lockNavigation(win);

  win.setAlwaysOnTop(true, 'pop-up-menu');
  win.loadFile(fromPublic('tray/tray-menu.html')).catch((error) => {
    // A menu that did not load would stay dead for every later click, so
    // the window is dropped and the next one that opens is built again.
    console.error('CyberGo: the tray menu could not be loaded.', error);
    if (!win.isDestroyed()) win.destroy();
  });

  win.on('blur', () => {
    if (trayMenuHideTimer) return;
    if (Date.now() - trayMenuLastShown < 250) return;
    trayMenuHideTimer = setTimeout(() => {
      trayMenuHideTimer = null;
      hideCustomTrayMenu();
    }, 120);
  });

  win.on('closed', () => {
    if (trayMenuWin === win) {
      trayMenuWin = null;
      trayMenuLoaded = false;
      trayMenuOpen = false;
    }
  });

  win.webContents.on('preload-error', (_e, pPath, error) => {
    console.error('[TRAY-PRELOAD-ERROR]', pPath, error);
  });

  win.webContents.once('did-finish-load', () => {
    if (trayMenuWin !== win || win.isDestroyed()) return;
    trayMenuLoaded = true;
    win.webContents.send('tray-menu-state', { ...buildTrayMenuState(true), prepareReveal: trayMenuShowPending });
  });

  return win;
}

function schedulePrewarmTrayMenuWin(): void {
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  if (quitting || !tray || tray.isDestroyed()) return;
  trayMenuPrewarmTimer = setTimeout(() => {
    trayMenuPrewarmTimer = null;
    if (quitting || !tray || tray.isDestroyed() || trayMenuWin) return;
    try { ensureTrayMenuWin(); } catch { /* ignore */ }
  }, 80);
}

function resolveTrayAnchor(eventBounds?: Electron.Rectangle): Electron.Rectangle {
  let cursor: { x: number; y: number } | null = null;
  try { cursor = screen.getCursorScreenPoint(); } catch { cursor = null; }
  const nearCursor = (r: Electron.Rectangle): boolean => {
    if (!cursor) return true;
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    return Math.abs(cx - cursor.x) <= 80 && Math.abs(cy - cursor.y) <= 80;
  };
  if (eventBounds && (eventBounds.width || eventBounds.height) && nearCursor(eventBounds)) {
    return eventBounds;
  }
  try {
    const tb = tray?.getBounds();
    if (tb && (tb.width > 0 || tb.height > 0) && nearCursor(tb)) return tb;
  } catch { /* ignore */ }
  return cursor ? { x: cursor.x, y: cursor.y, width: 0, height: 0 } : { x: 0, y: 0, width: 0, height: 0 };
}

function boundsClose(a: Electron.Rectangle, b: Electron.Rectangle, tol = 2): boolean {
  return (
    Math.abs(a.x - b.x) <= tol &&
    Math.abs(a.y - b.y) <= tol &&
    Math.abs(a.width - b.width) <= tol &&
    Math.abs(a.height - b.height) <= tol
  );
}

function applyTrayBounds(win: BrowserWindow, geo: Electron.Rectangle): void {
  try {
    const before = win.getBounds();
    if (boundsClose(before, geo)) return;
    win.setBounds(geo, false);
    const after = win.getBounds();
    if (!boundsClose(after, geo)) {
      win.setBounds(geo, false);
    }
  } catch { /* ignore */ }
}

function revealTrayMenuWin() {
  if (!trayMenuWin || trayMenuWin.isDestroyed()) return;
  if (trayMenuShowFallback) { clearTimeout(trayMenuShowFallback); trayMenuShowFallback = null; }
  trayMenuShowPending = false;
  if (trayMenuPendingGeo) {
    applyTrayBounds(trayMenuWin, trayMenuPendingGeo);
  }
  trayMenuLastShown = Date.now();
  if (!trayMenuWin.isVisible()) {
    trayMenuWin.show();
  }
  trayMenuWin.focus();
  try {
    trayMenuWin.webContents.send('tray-menu-show');
  } catch { /* ignore */ }
}

function showCustomTrayMenu(eventBounds?: Electron.Rectangle) {
  if (!tray || tray.isDestroyed()) return;
  if (trayMenuHideTimer) { clearTimeout(trayMenuHideTimer); trayMenuHideTimer = null; }
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  if (trayMenuShowFallback) { clearTimeout(trayMenuShowFallback); trayMenuShowFallback = null; }

  // Never reuse a previously shown/hidden BrowserWindow: Chromium on Windows
  // suspends Viz while hidden and retains/evicts stale DirectComposition frames
  // across hide->show, causing 2nd-click flicker and cross-monitor side jumps.
  if (trayMenuWin && !trayMenuWin.isDestroyed() && trayMenuWin.isVisible()) {
    const stale = trayMenuWin;
    trayMenuWin = null;
    trayMenuLoaded = false;
    try { stale.destroy(); } catch { /* ignore */ }
  }

  trayMenuAnchor = resolveTrayAnchor(eventBounds);
  const windowW = TRAY_MENU_WINDOW_WIDTH;
  const initialH = mainViewHeight || lastTrayMenuHeight || TRAY_MENU_EST_HEIGHT;
  const geo = trayMenuGeometry(trayMenuAnchor, windowW, initialH);

  const w = ensureTrayMenuWin();
  if (!w || w.isDestroyed()) return;

  trayMenuOpen = true;
  applyTrayBounds(w, geo);
  trayMenuPendingGeo = geo;

  trayMenuShowPending = true;
  trayMenuShowFallback = setTimeout(() => {
    trayMenuShowFallback = null;
    if (trayMenuShowPending) revealTrayMenuWin();
  }, 450);

  if (trayMenuLoaded) {
    w.webContents.send('tray-menu-state', { ...buildTrayMenuState(true), prepareReveal: true });
  }
}

function hideCustomTrayMenu() {
  if (trayMenuHideTimer) { clearTimeout(trayMenuHideTimer); trayMenuHideTimer = null; }
  if (trayMenuShowFallback) { clearTimeout(trayMenuShowFallback); trayMenuShowFallback = null; }
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  trayMenuShowPending = false;
  trayMenuPendingGeo = null;
  trayMenuOpen = false;
  const win = trayMenuWin;
  trayMenuWin = null;
  trayMenuLoaded = false;
  if (win && !win.isDestroyed()) {
    try { win.destroy(); } catch { /* ignore */ }
  }
  schedulePrewarmTrayMenuWin();
}

function updateCustomTrayMenuState() {
  if (trayMenuWin && !trayMenuWin.isDestroyed()) {
    trayMenuWin.webContents.send('tray-menu-state', buildTrayMenuState(false));
  }
}

const CYBERGO_TOGGLE_SHORTCUT = 'Alt+G';

function createTray() {
  const image = nativeImage.createFromPath(fromPublic('tray.png'));
  const alert = nativeImage.createFromPath(fromPublic('tray-alert.png'));
  trayNormalImage = image.isEmpty() ? nativeImage.createEmpty() : image;
  trayAlertImage = alert.isEmpty() ? trayNormalImage : alert;
  tray = new Tray(trayNormalImage);
  tray.setToolTip(formatTrayTooltip(CYBERGO_TOGGLE_SHORTCUT));
  trayAttention = createTrayAttention(
    { normal: trayNormalImage, alert: trayAlertImage },
    { setImage: (picture: Electron.NativeImage) => { if (tray && !tray.isDestroyed()) tray.setImage(picture); } },
    { setInterval: (callback, ms) => setInterval(callback, ms), clearInterval: (handle) => clearInterval(handle as NodeJS.Timeout) },
  );
  try {
    ensureTrayMenuWin();
  } catch (err) {
    console.warn('[TRAY] Failed to prewarm tray menu window:', err instanceof Error ? err.message : err);
  }

  if (process.platform === 'win32') {
    tray.on('right-click', (_event, bounds) => {
      trayRightClickSeq += 1;
      lastTrayRightClickAt = Date.now();
      if (trayMenuOpen && trayMenuWin && !trayMenuWin.isDestroyed() && trayMenuWin.isVisible()) {
        hideCustomTrayMenu();
      } else {
        showCustomTrayMenu(bounds);
      }
    });
  }

  tray.on('click', () => {
    // If the popup is open, closing it is the whole action; do not also toggle
    // the main window underneath.
    const menuWasOpen = trayMenuOpen;
    hideCustomTrayMenu();
    if (process.platform === 'win32') {
      const clickSeq = trayRightClickSeq;
      if (trayClickTimer) clearTimeout(trayClickTimer);
      trayClickTimer = setTimeout(() => {
        trayClickTimer = null;
        if (menuWasOpen) return;
        if (trayRightClickSeq !== clickSeq || Date.now() - lastTrayRightClickAt < 400) return;
        if (trayMenuOpen) return;
        toggleMainFromTray();
      }, 120);
      return;
    }
    if (menuWasOpen) return;
    toggleMainFromTray();
  });

  tray.on('double-click', () => {
    hideCustomTrayMenu();
    showMain();
  });
}

// IPC for the custom tray menu window.
ipcMain.on('tray-menu-action', (_event, action: string, payload?: { site?: string }) => {
  hideCustomTrayMenu();

  if (action === 'quit') {
    quitting = true;
    app.quit();
    return;
  }
  if (action === 'show') {
    showMain();
    return;
  }
  if (action === 'hide') {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
    return;
  }
  if (action === 'quick-capture') {
    quickCapture();
    return;
  }
  if (action === 'about') {
    showMain();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-about');
    return;
  }
  if (action === 'shortcuts') {
    showMain();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-shortcuts');
    return;
  }
  if (action === 'reminders') {
    void evaluateReminders('show');
    return;
  }
  if (action === 'lock') {
    if (db.hasPassword()) {
      sessionLocked = true;
      hideReminders();
      changed();
      showMain();
    }
    return;
  }
  if (action === 'suite-app' && payload && payload.site) {
    // The payload crosses the sandbox, so it is not trusted: only web URLs
    // reach the system browser, the same rule the shell channel applies.
    try {
      const site = new URL(String(payload.site));
      if (site.protocol === 'https:' || site.protocol === 'http:') {
        void shell.openExternal(site.toString());
      }
    } catch {
      // Anything that is not a URL is dropped.
    }
    return;
  }
  if (action === 'suite-view-all') {
    void shell.openExternal('https://cybergems.org/#apps');
    return;
  }
  if (action === 'suite-home') {
    void shell.openExternal('https://cybergems.org');
    return;
  }
  if (action === 'help-star') {
    void starRepository().catch(console.error);
    return;
  }
  if (action === 'help-docs') {
    void shell.openExternal(TRAY_HELP_URLS.docs);
    return;
  }
  if (action === 'help-faq') {
    void shell.openExternal(TRAY_HELP_URLS.faq);
    return;
  }
  if (action === 'help-changelog') {
    void shell.openExternal(TRAY_HELP_URLS.changelog);
    return;
  }
  if (action === 'help-issues') {
    void shell.openExternal(TRAY_HELP_URLS.issues);
    return;
  }
  if (action === 'help-website') {
    void shell.openExternal(TRAY_HELP_URLS.website);
    return;
  }
  if (action === 'help-donate') {
    void shell.openExternal(TRAY_HELP_URLS.donate);
    return;
  }
  if (action === 'help-check-updates') {
    showMain();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('open-check-updates');
    return;
  }
  if (action === 'copy-diagnostics') {
    try {
      clipboard.writeText(diagnosticsText());
    } catch {
      /* Clipboard access is optional. */
    }
    return;
  }
  if (action === 'show-tray-pin-tip') {
    showTrayPinTip(false);
    return;
  }
});

ipcMain.on('tray-menu-hide', () => {
  hideCustomTrayMenu();
});

ipcMain.on('tray-menu-ready', (event, rect: { height: number; view?: string; prepared?: boolean }) => {
  if (!trayMenuWin || trayMenuWin.isDestroyed() || event.sender !== trayMenuWin.webContents) return;
  if (rect && rect.height) {
    const windowW = TRAY_MENU_WINDOW_WIDTH;
    const isMain = rect.view === 'main' || !rect.view;
    const desiredH = isMain
      ? Math.min(Math.max(rect.height, 350), 750)
      : Math.min(Math.max(rect.height, mainViewHeight), 750);
    if (isMain) {
      mainViewHeight = desiredH;
      lastTrayMenuHeight = desiredH;
    }
    if (trayMenuAnchor) {
      const geo = trayMenuGeometry(trayMenuAnchor, windowW, desiredH);
      trayMenuPendingGeo = geo;
      if (trayMenuShowPending && rect.prepared) {
        revealTrayMenuWin();
        return;
      }
      if (trayMenuWin.isVisible()) {
        applyTrayBounds(trayMenuWin, geo);
      }
    }
  } else if (trayMenuShowPending && rect?.prepared) {
    revealTrayMenuWin();
  }
});

ipcMain.on('tray-menu-request-state', (event) => {
  event.reply('tray-menu-state', buildTrayMenuState(false));
});

let trayPinTipWin: BrowserWindow | null = null;
let trayPinTipTimer: ReturnType<typeof setTimeout> | null = null;
let trayPinTipAutomatic = true;

function hasSeenTrayPinTip(): boolean {
  return db.getSetting('has_seen_tray_pin_tip') === 'true';
}

function isOnboardingDone(): boolean {
  return db.readSettings(locale()).onboardingDone;
}

function markTrayPinTipSeen(): void {
  db.setSetting('has_seen_tray_pin_tip', 'true');
  db.flush();
}

function buildTrayPinTipState(automatic: boolean) {
  const settings = db.readSettings(locale());
  return {
    lang: settings.language,
    theme: settings.theme,
    tint: settings.tint,
    brandPalette: brandPaletteForSurface(settings.tint, settings.theme),
    automatic,
    text: copyOf(settings.language).pinTip,
  };
}

// The display that owns the tray icon, falling back to the cursor and then to
// the primary display.
function trayAnchorDisplay(): Electron.Display {
  let anchor: { x: number; y: number } | null = null;
  try {
    const b = tray && !tray.isDestroyed() ? tray.getBounds() : null;
    if (b && (b.width > 0 || b.height > 0)) anchor = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  } catch { anchor = null; }
  if (!anchor) {
    try {
      const p = screen.getCursorScreenPoint();
      anchor = { x: p.x, y: p.y };
    } catch { anchor = null; }
  }
  try {
    return anchor ? screen.getDisplayNearestPoint(anchor) : screen.getPrimaryDisplay();
  } catch {
    return screen.getPrimaryDisplay();
  }
}

function positionTrayPinTip(win: BrowserWindow, height: number): void {
  const area = trayAnchorDisplay().workArea;
  const width = 380;
  const clampedH = Math.max(240, Math.min(440, Math.round(height)));
  const x = area.x + area.width - width - 12;
  const y = area.y + area.height - clampedH - 8;
  win.setBounds({ x, y, width, height: clampedH });
}

function closeTrayPinTip(): void {
  if (trayPinTipWin && !trayPinTipWin.isDestroyed()) {
    trayPinTipWin.close();
  }
}

function showTrayPinTip(automatic: boolean): void {
  if (quitting) return;
  if (trayPinTipTimer) {
    clearTimeout(trayPinTipTimer);
    trayPinTipTimer = null;
  }
  trayPinTipAutomatic = automatic;
  if (trayPinTipWin && !trayPinTipWin.isDestroyed()) {
    trayPinTipWin.webContents.send('tray-pin-tip-state', buildTrayPinTipState(automatic));
    if (!trayPinTipWin.isVisible()) {
      trayPinTipWin.showInactive();
    }
    return;
  }

  const win = new BrowserWindow({
    width: 380,
    height: 360,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: fromPublic('tray/tray-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  trayPinTipWin = win;
  lockNavigation(win);
  win.setAlwaysOnTop(true, 'pop-up-menu');
  positionTrayPinTip(win, 360);

  win.loadFile(fromPublic('tray/tray-pin-tip.html')).catch((error) => {
    console.error('CyberGo: the tray pin tip could not be loaded.', error);
    if (!win.isDestroyed()) win.destroy();
  });

  win.on('closed', () => {
    if (trayPinTipWin === win) trayPinTipWin = null;
  });
}

function scheduleTrayPinTip(delayMs = 2000): void {
  if (quitting || process.platform !== 'win32' || !isOnboardingDone() || hasSeenTrayPinTip()) return;
  if (trayPinTipTimer) {
    clearTimeout(trayPinTipTimer);
    trayPinTipTimer = null;
  }
  trayPinTipTimer = setTimeout(() => {
    trayPinTipTimer = null;
    if (!quitting && isOnboardingDone() && !hasSeenTrayPinTip()) {
      showTrayPinTip(true);
    }
  }, delayMs);
}

ipcMain.on('tray-pin-tip-request-state', (event) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return;
  event.reply('tray-pin-tip-state', buildTrayPinTipState(trayPinTipAutomatic));
});

ipcMain.on('tray-pin-tip-ready', (event, payload: { height?: number }) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return;
  const h = typeof payload?.height === 'number' && Number.isFinite(payload.height) ? payload.height : 360;
  positionTrayPinTip(trayPinTipWin, h);
  if (!trayPinTipWin.isVisible()) {
    trayPinTipWin.showInactive();
  }
});

ipcMain.on('tray-pin-tip-dismiss', (event, dontShow: boolean) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return;
  if (dontShow) markTrayPinTipSeen();
  closeTrayPinTip();
});

ipcMain.on('tray-pin-tip-open-settings', (event, dontShow: boolean) => {
  if (!trayPinTipWin || trayPinTipWin.isDestroyed() || event.sender !== trayPinTipWin.webContents) return;
  if (dontShow) markTrayPinTipSeen();
  void openTaskbarIconSettings({
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath || '',
    appPath: app.getAppPath(),
    mainDirectory: here,
    openExternal: (uri) => shell.openExternal(uri),
  });
  closeTrayPinTip();
});

function registerIpc() {
  ipcMain.handle('bootstrap:get', () => {
    // Settings reads its snapshot from here, so mirror changes made in Task
    // Manager or Windows Settings before handing the state to the renderer.
    reconcileLoginFromOs();
    return snapshot();
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron || '',
    chrome: process.versions.chrome || '',
    node: process.versions.node || '',
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
  }));
  ipcMain.handle('updates:check', (_event, force?: unknown) => {
    if (force === true) return runUpdateCheck();
    if (lastUpdateCheck && Date.now() - lastUpdateCheck.at < UPDATE_CHECK_INTERVAL) {
      return withInstallerStatus(lastUpdateCheck.result);
    }
    return runUpdateCheck();
  });
  ipcMain.handle('updates:download', async (event, tag: unknown): Promise<UpdateDownloadResult> => {
    const installer = availableInstaller;
    if (!supportsInAppUpdates || event.sender !== mainWindow?.webContents || !installer || installer.tag !== tag) {
      return 'failed';
    }
    try {
      await updateInstaller.download(installer, (percent) => {
        if (!event.sender.isDestroyed()) event.sender.send('updates:progress', installer.tag, percent);
      });
      return 'ready';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
      console.error('CyberGo update download failed:', error);
      return 'failed';
    }
  });
  ipcMain.handle('updates:cancel', (event, tag: unknown) =>
    event.sender === mainWindow?.webContents && typeof tag === 'string' && updateInstaller.cancelDownload(tag));
  ipcMain.handle('updates:install', async (event, tag: unknown) => {
    if (!supportsInAppUpdates || event.sender !== mainWindow?.webContents || typeof tag !== 'string') {
      return { ok: false, downloaded: false };
    }
    try {
      await updateInstaller.install(tag);
      setImmediate(() => app.quit());
      return { ok: true, downloaded: true };
    } catch (error) {
      console.error('CyberGo update installer failed:', error);
      return { ok: false, downloaded: updateInstaller.isDownloaded(tag) };
    }
  });
  ipcMain.handle('shell:open-external', async (_event, value: unknown) => {
    if (typeof value !== 'string') return false;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
      await shell.openExternal(url.toString());
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('clipboard:read-text', () => {
    try {
      return clipboard.readText();
    } catch {
      return '';
    }
  });
  ipcMain.handle('tray:show-pin-tip', () => {
    showTrayPinTip(false);
    return true;
  });
  ipcMain.handle('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
  ipcMain.handle('window:toggle-maximize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return false;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
    return win.isMaximized();
  });
  ipcMain.handle('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.handle('window:is-maximized', (e) => BrowserWindow.fromWebContents(e.sender)?.isMaximized() ?? false);

  ipcMain.handle('items:save', (e, draft: unknown) => {
    refuseWhenLocked(e);
    const clean = asDraft(draft);
    if (!clean) throw new Error('invalid draft');
    const item = db.saveItem(clean);
    changed();
    void evaluateReminders('tick');
    return item;
  });
  ipcMain.handle('items:delete', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.softDelete(clean);
    changed();
  });
  ipcMain.handle('items:restore', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.restoreItem(clean);
    changed();
  });
  ipcMain.handle('items:purge', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.purgeItem(clean);
    changed();
  });
  ipcMain.handle('items:empty-trash', (e) => { refuseWhenLocked(e); db.emptyTrash(); changed(); });
  /**
   * What the user chose when the window was closed.
   *
   * The window can go to the tray and stay in the background, or the app can
   * quit for good. The choice is only remembered when the user asks for it.
   */
  ipcMain.handle('first-close-choice', (e, action: unknown, remember: unknown) => {
    refuseWhenLocked(e);
    const choice = action === 'tray' ? 'tray' : action === 'quit' ? 'quit' : null;
    if (!choice) return false;
    if (remember === true) {
      db.setSetting('close_choice_remembered', 'true');
      db.setSetting('close_to_tray', choice === 'tray' ? 'true' : 'false');
    }
    if (choice === 'tray') {
      mainWindow?.hide();
      return true;
    }
    quitting = true;
    app.quit();
    return true;
  });
  ipcMain.handle('items:complete', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.completeItem(clean);
    changed();
  });
  ipcMain.handle('groups:save', (e, input: unknown) => {
    refuseWhenLocked(e);
    if (!input || typeof input !== 'object') throw new Error('invalid group');
    const raw = input as Record<string, unknown>;
    const name = asText(raw.name, 120);
    if (name == null) throw new Error('invalid group');
    let groupId: string | undefined;
    if (raw.id != null) {
      const parsed = asId(raw.id);
      if (!parsed) throw new Error('invalid group');
      groupId = parsed;
    }
    const group = db.saveGroup({
      id: groupId,
      name,
      color: asText(raw.color, 32) ?? '',
    });
    changed();
    return group;
  });
  ipcMain.handle('groups:delete', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.deleteGroup(clean);
    changed();
  });

  ipcMain.handle('settings:patch', (e, patch: unknown) => {
    refuseWhenLocked(e);
    // The patch crosses the sandbox, so it is checked like every other
    // payload: invalid fields are dropped instead of persisted.
    const clean = asSettingsPatch(patch);
    if (!clean || Object.keys(clean).length === 0) return db.readSettings(locale());
    const wasOnboardingDone = isOnboardingDone();
    db.applySettingsPatch(clean);
    if (clean.openAtLogin != null || clean.startMinimized != null) applyLogin();
    if (clean.reminderAlwaysOnTop != null && reminderWindow && !reminderWindow.isDestroyed()) {
      reminderWindow.setAlwaysOnTop(clean.reminderAlwaysOnTop, 'floating');
    }
    if (
      (clean.reminderDisplayId != null || clean.reminderDisplayBounds !== undefined || clean.reminderPosition != null)
      && reminderWindow
      && !reminderWindow.isDestroyed()
    ) {
      positionReminderWindow(reminderWindow, db.readSettings(locale()));
    }
    if (clean.language != null && reminderWindow && !reminderWindow.isDestroyed()) {
      // The renderer replaces the window title after navigation, so the
      // localized title has to be re-applied when the language changes.
      reminderWindow.setTitle(mainCopy().reminderWindowTitle);
    }
    if (clean.lockLevel === 'hard' && sessionLocked) hideReminders();
    if (clean.lockLevel === 'soft' && sessionLocked) void evaluateReminders('tick');
    changed();
    if (!wasOnboardingDone && clean.onboardingDone === true && !hasSeenTrayPinTip()) {
      scheduleTrayPinTip(1500);
    }
    if (trayPinTipWin && !trayPinTipWin.isDestroyed()) {
      trayPinTipWin.webContents.send('tray-pin-tip-state', buildTrayPinTipState(trayPinTipAutomatic));
    }
    // The tray menu of the next right click is built from the new setting, and
    // a window that is already prewarmed is updated in place, so the language
    // change is visible without a restart.
    updateCustomTrayMenuState();
    return db.readSettings(locale());
  });

  ipcMain.handle('auth:set', async (e, password: unknown, hint: unknown, method: unknown) => {
    refuseWhenLocked(e);
    if (db.hasPassword()) return { ok: false as const, error: 'exists' };
    const mode = methodOf(method);
    const secret = normalizeAuthSecret(presented(password, mode), mode);
    if (!secret) return { ok: false as const, error: mode === 'pin' ? 'pin' : 'short' };
    const code = recoveryCode();
    db.setPasswordHash(await hashSecret(secret));
    db.setRecoveryHash(await hashSecret(code.replace('-', '')));
    db.setAuthMethod(mode);
    db.applySettingsPatch({ passwordHint: asText(hint, 200) ?? '', lockOnLaunch: true });
    changed();
    return { ok: true as const, recoveryCode: code };
  });
  ipcMain.handle('auth:change', async (e, current: unknown, next: unknown, hint: unknown, method: unknown) => {
    refuseWhenLocked(e);
    if (tooManyAttempts()) return { ok: false as const, error: 'wait' };
    const stored = db.authMethod();
    if (!(await verifySecret(presented(current, stored), db.passwordHash()))) {
      noteFailure();
      return { ok: false as const, error: 'wrong' };
    }
    const mode = methodOf(method);
    const secret = normalizeAuthSecret(presented(next, mode), mode);
    if (!secret) return { ok: false as const, error: mode === 'pin' ? 'pin' : 'short' };
    const code = recoveryCode();
    db.setPasswordHash(await hashSecret(secret));
    db.setRecoveryHash(await hashSecret(code.replace('-', '')));
    db.setAuthMethod(mode);
    db.applySettingsPatch({ passwordHint: asText(hint, 200) ?? '' });
    noteSuccess();
    changed();
    return { ok: true as const, recoveryCode: code };
  });
  ipcMain.handle('auth:remove', async (e, current: unknown) => {
    refuseWhenLocked(e);
    if (tooManyAttempts()) return false;
    const stored = db.authMethod();
    if (!(await verifySecret(presented(current, stored), db.passwordHash()))) {
      noteFailure();
      return false;
    }
    db.clearAuth();
    sessionLocked = false;
    noteSuccess();
    changed();
    return true;
  });
  ipcMain.handle('auth:unlock', async (_e, password: unknown) => {
    if (tooManyAttempts()) {
      db.recordAccessEvent('blocked', db.authMethod());
      return 'wait';
    }
    if (!db.passwordHash()) {
      sessionLocked = false;
      return 'ok';
    }
    const stored = db.authMethod();
    if (!(await verifySecret(presented(password, stored), db.passwordHash()))) {
      noteFailure();
      db.recordAccessEvent('failure', stored);
      return 'wrong';
    }
    noteSuccess();
    db.recordAccessEvent('success', stored);
    sessionLocked = false;
    changed();
    flushNavigate();
    void evaluateReminders('unlock');
    return 'ok';
  });
  ipcMain.handle('auth:recover', async (_e, code: unknown, next: unknown, method: unknown) => {
    if (tooManyAttempts()) {
      db.recordAccessEvent('blocked', 'recovery');
      return { ok: false as const, error: 'wait' };
    }
    const normalized = typeof code === 'string' ? code.trim().toUpperCase().replace(/-/g, '') : '';
    if (!(await verifySecret(normalized, db.recoveryHash()))) {
      noteFailure();
      db.recordAccessEvent('recovery-failure', 'recovery');
      return { ok: false as const, error: 'wrong' };
    }
    const mode = method === undefined ? db.authMethod() : methodOf(method);
    const secret = normalizeAuthSecret(presented(next, mode), mode);
    if (!secret) return { ok: false as const, error: mode === 'pin' ? 'pin' : 'short' };
    const fresh = recoveryCode();
    db.setPasswordHash(await hashSecret(secret));
    db.setRecoveryHash(await hashSecret(fresh.replace('-', '')));
    db.setAuthMethod(mode);
    noteSuccess();
    db.recordAccessEvent('recovery-success', 'recovery');
    sessionLocked = false;
    changed();
    flushNavigate();
    void evaluateReminders('unlock');
    return { ok: true as const, recoveryCode: fresh };
  });
  ipcMain.handle('auth:lock', () => {
    if (!db.hasPassword()) return false;
    sessionLocked = true;
    if (db.readSettings(locale()).lockLevel === 'hard') hideReminders();
    changed();
    showMain();
    return true;
  });

  ipcMain.handle('access-log:list', (e) => { refuseWhenLocked(e); return db.listAccessLog(); });
  ipcMain.handle('access-log:clear', (e) => {
    refuseWhenLocked(e);
    db.clearAccessLog();
    changed();
  });

  ipcMain.handle('displays:list', () => displayInfoList());
  ipcMain.handle(
    'reminders:preview',
    async (
      _e,
      placement: Partial<Pick<PublicSettings, 'reminderDisplayId' | 'reminderDisplayBounds' | 'reminderPosition'>> = {},
    ) => {
      const settings = db.readSettings(locale());
      const previewSettings: PublicSettings = {
        ...settings,
        reminderDisplayId: Number.isFinite(placement.reminderDisplayId) ? Math.trunc(placement.reminderDisplayId as number) : settings.reminderDisplayId,
        reminderDisplayBounds: placement.reminderDisplayBounds ?? settings.reminderDisplayBounds,
        reminderPosition: placement.reminderPosition ?? settings.reminderPosition,
      };
      await showReminderWindow(
        { sound: false, pulseIds: [], focus: true },
        { items: previewReminderItems(), settings: previewSettings },
      );
      return true;
    },
  );

  // While the session is locked the item list must not cross the bridge to
  // the main window. The reminder window keeps it in soft mode, which is
  // the whole point of the soft lock.
  ipcMain.handle('reminders:due', (e) => {
    if (sessionLocked) {
      // The content of the reminders does not cross the bridge while the
      // session is locked, unless the level says it may.
      if (!remindersReadableWhileLocked()) return [];
      if (refusedByLock(e)) return [];
    }
    return db.listItems().filter((item) => isDue(item, Date.now()));
  });
  ipcMain.handle('reminders:show', () => evaluateReminders('show'));
  ipcMain.handle('reminders:toggle', async () => {
    const isVisible = (): boolean => !!reminderWindow && !reminderWindow.isDestroyed() && reminderWindow.isVisible();
    if (isVisible()) {
      hideReminders();
      return { visible: false };
    }
    await evaluateReminders('show');
    return { visible: isVisible() };
  });
  ipcMain.handle('reminders:fit-window', (_e, height: unknown) => {
    if (!reminderWindow || reminderWindow.isDestroyed()) return false;
    // El tamaño que eligió el usuario no se toca nunca.
    if (reminderSizeIsManual) return false;
    const wanted = Math.round(Number(height));
    if (!Number.isFinite(wanted) || wanted <= 0) return false;
    const settings = db.readSettings(locale());
    const display = resolveReminderDisplay(settings);
    const area = display.workArea || display.bounds;
    // The window cannot be taller than the screen it lives on.
    const ceiling = Math.max(REMINDER_MIN_HEIGHT, Math.min(REMINDER_MAX_HEIGHT, area.height - 32));
    const next = Math.max(REMINDER_MIN_HEIGHT, Math.min(ceiling, wanted));
    const bounds = reminderWindow.getBounds();
    if (Math.abs(bounds.height - next) < 2) return false;
    reminderWindow.setSize(bounds.width, next);
    lastProgrammaticSize = { width: bounds.width, height: next };
    positionReminderWindow(reminderWindow, settings);
    return true;
  });
  ipcMain.handle('reminders:snooze', (e, id: unknown, minutes: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    const amount = asNumber(minutes);
    if (!clean || amount == null) return;
    // The clamp lives in the shared helper, so the renderer and this channel
    // agree on the same floor and ceiling instead of each inventing one.
    db.snoozeMinutes(clean, amount);
    afterReminderChange();
  });
  ipcMain.handle('reminders:snooze-until', (e, id: unknown, iso: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    const raw = asIsoDate(iso);
    // A past moment would bring the reminder straight back as due, so the
    // request is refused instead of stored. The caller keeps its reminder.
    const until = validSnoozeUntil(raw);
    if (!clean || !until) return;
    db.snoozeItem(clean, until);
    afterReminderChange();
  });
  ipcMain.handle('reminders:tomorrow', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.snoozeItem(clean, tomorrowAtNine());
    afterReminderChange();
  });
  ipcMain.handle('reminders:dismiss', (e, id: unknown) => {
    refuseWhenLocked(e);
    const clean = asId(id);
    if (!clean) return;
    db.dismissItem(clean);
    afterReminderChange();
  });
  ipcMain.handle('reminders:dismiss-all', (e) => {
    refuseWhenLocked(e);
    for (const item of db.listItems().filter((row) => isDue(row, Date.now()))) db.dismissItem(item.id);
    afterReminderChange();
  });
  ipcMain.handle('reminders:always-on-top', (e, value: unknown) => {
    refuseWhenLocked(e);
    db.applySettingsPatch({ reminderAlwaysOnTop: value === true });
    if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.setAlwaysOnTop(value === true, 'floating');
    changed();
  });
  ipcMain.handle('reminders:open-item', (_e, id: unknown) => {
    const clean = asId(id);
    if (!clean) return;
    pendingNavigate = clean;
    showMain();
    if (!sessionLocked) flushNavigate();
  });
  ipcMain.handle('sound:path', () => soundFile());
  ipcMain.handle('sound:pick', async (e) => {
    refuseWhenLocked(e);
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
        filters: [{ name: mainCopy().filterAudio, extensions: ['mp3', 'wav', 'ogg'] }],
        properties: ['openFile'],
      })
      : await dialog.showOpenDialog({
        filters: [{ name: mainCopy().filterAudio, extensions: ['mp3', 'wav', 'ogg'] }],
        properties: ['openFile'],
      });
    if (result.canceled || !result.filePaths[0]) return null;
    db.applySettingsPatch({ soundPath: result.filePaths[0] });
    changed();
    return result.filePaths[0];
  });
  ipcMain.handle('sound:clear', (e) => {
    refuseWhenLocked(e);
    db.applySettingsPatch({ soundPath: '' });
    changed();
  });

  ipcMain.handle('backup:now', (e) => {
    refuseWhenLocked(e);
    db.flush();
    const name = createBackup('manual');
    pruneBackups(db.readSettings(locale()).autobackupKeep);
    return name;
  });
  ipcMain.handle('backup:list', (e) => { refuseWhenLocked(e); return listBackups(); });
  ipcMain.handle('backup:restore', (e, name: unknown) => {
    refuseWhenLocked(e);
    if (typeof name !== 'string') return false;
    const safe = path.basename(name);
    if (!safe) return false;
    const source = path.join(backupsDir(), safe);
    if (!fs.existsSync(source)) return false;
    db.flush();
    createBackup('pre-restore');
    const target = db.databasePath();
    const staged = `${target}.restore`;
    // The copy is staged and renamed so a failure cannot leave a half written
    // database behind.
    try {
      fs.copyFileSync(source, staged);
    } catch (error) {
      console.error('CyberGo: could not stage the backup.', error);
      return false;
    }
    // The copy is opened before it replaces anything. A damaged backup used
    // to replace the live file, and the app was left without a database.
    if (!db.canOpenFile(staged)) {
      console.error('CyberGo: the backup could not be opened, the current database is kept.');
      try {
        fs.unlinkSync(staged);
      } catch {
        // Nothing else to clean up.
      }
      return false;
    }
    try {
      fs.renameSync(staged, target);
    } catch (error) {
      console.error('CyberGo: could not restore the backup.', error);
      try {
        if (fs.existsSync(staged)) fs.unlinkSync(staged);
      } catch {
        // Nothing else to clean up.
      }
      return false;
    }
    if (!db.reloadFromDisk()) {
      console.error('CyberGo: the restored database could not be opened, keeping the current one.');
      return false;
    }
    sessionLocked = db.hasPassword() && db.readSettings(locale()).lockOnLaunch;
    changed();
    return true;
  });
  ipcMain.handle('data:open-folder', (e) => { refuseWhenLocked(e); return shell.openPath(app.getPath('userData')); });
  ipcMain.handle('csv:export', async (e) => {
    refuseWhenLocked(e);
    const result = mainWindow
      ? await dialog.showSaveDialog(mainWindow, {
        defaultPath: 'cybergo.csv',
        filters: [{ name: mainCopy().filterCsv, extensions: ['csv'] }],
      })
      : await dialog.showSaveDialog({
        defaultPath: 'cybergo.csv',
        filters: [{ name: mainCopy().filterCsv, extensions: ['csv'] }],
      });
    if (result.canceled || !result.filePath) return false;
    const dumped = db.exportRows();
    const csv = toCsv(dumped.items.map((item) => itemToCsvRow(item, dumped.groups)));
    try {
      fs.writeFileSync(result.filePath, `\uFEFF${csv}`, 'utf8');
    } catch (error) {
      console.error('CyberGo: could not write the CSV file.', error);
      return false;
    }
    return true;
  });
  ipcMain.handle('csv:import', async (e) => {
    refuseWhenLocked(e);
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
        filters: [{ name: mainCopy().filterCsv, extensions: ['csv'] }],
        properties: ['openFile'],
      })
      : await dialog.showOpenDialog({
        filters: [{ name: mainCopy().filterCsv, extensions: ['csv'] }],
        properties: ['openFile'],
      });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const fileName = path.basename(filePath);
    let text: string;
    try {
      text = fs.readFileSync(filePath, 'utf8');
    } catch {
      return { added: 0, total: 0, fileName, format: 'unknown' as const, errors: ['read'] };
    }
    const rows = parseCsv(text);
    const format = detectCsvFormat(rows);
    if (format === 'unknown') {
      return { added: 0, total: rows.length, fileName, format, errors: ['unsupported headers'] };
    }
    const errors: string[] = [];
    let added = 0;
    // The group list is read once instead of once per row, and the groups
    // created along the way are added to it so two rows naming the same new
    // group do not create it twice.
    const groups = db.listGroups();
    rows.forEach((row, index) => {
      try {
        const { draft, newGroupName } = rowToDraft(row, groups);
        if (newGroupName) {
          const group = db.saveGroup({ name: newGroupName, color: '#6c63e6' });
          draft.groupId = group.id;
          groups.push(group);
        }
        if (draft.startLocal && draft.endLocal) {
          const start = parseLocal(draft.startLocal, draft.allDay);
          const end = parseLocal(draft.endLocal, draft.allDay);
          if (end.getTime() < start.getTime()) throw new Error('end');
        }
        db.saveItem(draft);
        added += 1;
      } catch (error) {
        errors.push(`${index + 2}: ${error instanceof Error ? error.message : 'invalid'}`);
      }
    });
    if (added) {
      db.flush();
      changed();
      void evaluateReminders('tick');
    }
    return { added, total: rows.length, fileName, format, errors };
  });
  ipcMain.handle('ics:import', async (e) => {
    refuseWhenLocked(e);
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
        filters: [{ name: mainCopy().filterCalendar, extensions: ['ics'] }],
        properties: ['openFile'],
      })
      : await dialog.showOpenDialog({
        filters: [{ name: mainCopy().filterCalendar, extensions: ['ics'] }],
        properties: ['openFile'],
      });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const fileName = path.basename(filePath);
    let text: string;
    try {
      text = fs.readFileSync(filePath, 'utf8');
    } catch {
      return { added: 0, total: 0, fileName, format: 'ics' as const, errors: ['read'] };
    }
    let parsed;
    try {
      parsed = parseIcs(text);
    } catch (error) {
      return { added: 0, total: 0, fileName, format: 'ics' as const, errors: [error instanceof Error ? error.message : 'invalid'] };
    }
    const errors: string[] = [...parsed.errors];
    let added = 0;
    parsed.events.forEach(({ draft, number }) => {
      try {
        db.saveItem(draft);
        added += 1;
      } catch (error) {
        // The number is the one of the event in the file, so the two series
        // of messages point at the same place.
        errors.push(`event ${number}: ${error instanceof Error ? error.message : 'invalid'}`);
      }
    });
    if (added) {
      changed();
      void evaluateReminders('tick');
      db.flush();
    }
    return { added, total: parsed.events.length, fileName, format: 'ics' as const, errors };
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());
  app.whenReady().then(async () => {
    bootLog('ready');
    app.setAppUserModelId('com.cybergo.app');
    Menu.setApplicationMenu(null);
    applyContentSecurityPolicy();
    await db.initDatabase(path.join(app.getPath('userData'), 'cybergo.db'), wasmPath(), locale());
    if (verify) {
      db.seedDemoIfEmpty();
      // A run that measures the lock screen ends with a password in the
      // profile, and a run that is killed can leave one behind. Both are
      // removed here, so the next run starts on the agenda it expects.
      db.clearAuth();
      db.applySettingsPatch({ lockOnLaunch: false });
      // The status pill only exists for a row with a date, and the demo rows
      // were dated when the profile was created, which may be days ago. A
      // fresh task is written on every run so the measurement reads a pill
      // instead of reporting "not rendered".
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const day = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
      db.purgeItem('verify-status-pill');
      db.saveItem({
        id: 'verify-status-pill',
        kind: 'task',
        title: 'Verify status pill',
        notes: '',
        allDay: false,
        startLocal: `${day}T11:00`,
        endLocal: null,
        importance: 'normal',
        color: '',
        groupId: null,
        recurrence: null,
        remindMinutes: 0,
      });
    }
    reconcileLoginFromOs();
    applyLogin();
    const settings = db.readSettings(locale());
    sessionLocked = db.hasPassword() && settings.lockOnLaunch;
    maybeAutoBackup();
    registerIpc();
    createMain();
    createTray();
    if (!verify && isOnboardingDone() && !hasSeenTrayPinTip()) {
      scheduleTrayPinTip(2000);
    }
    if (!globalShortcut.register('Alt+G', () => quickCapture())) {
      console.error('CyberGo: could not register the Alt+G quick-capture hotkey.');
    }
    setTimeout(() => void evaluateReminders('tick'), 800);
    reminderTimer = setInterval(() => void evaluateReminders('tick'), 15_000);
    // A reminder that was already waiting when the app started has to reach the
    // tray too, even before the first tick looks at it.
    refreshTrayAttention();
    backupTimer = setInterval(() => maybeAutoBackup(), 60 * 60 * 1000);
    // The silent update checks: one shortly after the start, then every six
    // hours. A failure just leaves the cache empty, never bothers the user.
    setTimeout(() => { void runUpdateCheck().catch(() => {}); }, 20_000);
    setInterval(() => { void runUpdateCheck().catch(() => {}); }, UPDATE_CHECK_INTERVAL);
    if (verify && mainWindow) {
      bootLog('verify hook');
      // The screenshots go to the temporary folder, never into whatever
      // directory the app happened to be started from. The name carries the
      // active language, so one run per locale keeps its own set instead of
      // overwriting the previous one.
      //
      // The labels of the tray menu and the weekday header are logged as text
      // next to each image: a capture proves how the window looked, and the
      // text proves which catalog the window read.
      const shots = path.join(os.tmpdir(), 'cybergo-verify');
      mainWindow.webContents.once('did-finish-load', () => {
        setTimeout(() => {
          // The block below is a long chain of awaits. A throw inside it would
          // reject a promise nobody waits for, and the app would stay open with
          // half the run done. Wrapping it in an async function that reports
          // its own failure means a broken step is visible in the log and the
          // process still exits.
          const runVerify = async () => {
            fs.mkdirSync(shots, { recursive: true });
            const lang = db.readSettings(locale()).language;
            // capturePage returns the last painted frame, and a window that is
            // not on screen (or was just reconfigured) hands back a frame from
            // before the change. Showing the window and waiting two animation
            // frames means the capture follows the state the script measured.
            const settle = async (target: Electron.BrowserWindow | null) => {
              if (!target || target.isDestroyed()) return null;
              if (!target.isVisible()) target.show();
              target.focus();
              await target.webContents.executeJavaScript(
                'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
              );
              await new Promise<void>((resolve) => setTimeout(resolve, 220));
              return target.capturePage();
            };
            const shot = await settle(mainWindow ?? null);
            if (shot) fs.writeFileSync(path.join(shots, `boot-main-${lang}.png`), shot.toPNG());
            bootLog(`lang attribute: ${await mainWindow?.webContents.executeJavaScript('document.documentElement.lang')}`);

            // The tray popup is its own window, and showing it is the same path a
            // right click takes, so the capture proves the pushed dictionary
            // reached it.
            showCustomTrayMenu();
            await new Promise<void>((resolve) => setTimeout(resolve, 700));
            revealTrayMenuWin();
            await new Promise<void>((resolve) => setTimeout(resolve, 700));
            const trayShot = trayMenuWin && !trayMenuWin.isDestroyed() ? await trayMenuWin.capturePage() : null;
            if (trayShot) fs.writeFileSync(path.join(shots, `boot-tray-${lang}.png`), trayShot.toPNG());
            const trayLabels = async () => (trayMenuWin && !trayMenuWin.isDestroyed())
              ? trayMenuWin.webContents.executeJavaScript(
                "JSON.stringify(Array.from(document.querySelectorAll('.item-label')).map((node) => node.textContent))",
              )
              : '[]';
            bootLog(`tray labels: ${await trayLabels()}`);
            // The language switch goes through the renderer's own settings
            // channel, not straight to the database, so this covers the path a
            // click in Settings takes. The popup is already open: its labels have
            // to change without a restart and without being rebuilt.
            await mainWindow?.webContents.executeJavaScript(
              `window.cyberGoAPI.patchSettings({ language: 'de' })`,
            );
            await new Promise<void>((resolve) => setTimeout(resolve, 700));
            bootLog(`tray labels after switch: ${await trayLabels()}`);
            await mainWindow?.webContents.executeJavaScript(
              `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(lang)} })`,
            );
            await new Promise<void>((resolve) => setTimeout(resolve, 400));
            bootLog(`tray labels restored: ${await trayLabels()}`);
            hideCustomTrayMenu();

            // The language picker, the theme buttons and the weekday header of
            // the calendar are the surfaces the migration touched.
            const domText = (selector: string) =>
              `Array.from(document.querySelectorAll(${JSON.stringify(selector)})).map((node) => node.textContent.trim())`;
            db.applySettingsPatch({ onboardingDone: false });
            changed();
            await new Promise<void>((resolve) => setTimeout(resolve, 900));
            bootLog(`onboarding languages: ${JSON.stringify(await mainWindow?.webContents.executeJavaScript(domText('.onboarding-modal .onboarding-lang-grid button')))}`);
            // The tint row is new in the wizard; it has to be present, stay
            // enabled on the gray face, and paint the current accent.
            const tintProbe = `(async () => {
              const card = (tint) => document.querySelector('.onboarding-tints [data-tint="' + tint + '"]');
              const row = document.querySelector('.onboarding-tints');
              if (!row) return { error: 'missing' };
              const read = () => {
                const cards = [...row.querySelectorAll('[role="radio"]')];
                const active = cards.find((c) => c.getAttribute('aria-checked') === 'true');
                const root = getComputedStyle(document.documentElement);
                return {
                  count: cards.length,
                  theme: localStorage.getItem('cybergo-theme'),
                  tint: localStorage.getItem('cybergo-tint'),
                  active: active ? active.querySelector('span')?.textContent ?? null : null,
                  disabled: cards.every((c) => c.disabled),
                  accent: root.getPropertyValue('--accent').trim(),
                };
              };
              // The wizard saves through IPC, so every step waits for the
              // round trip before reading: the click alone proves nothing.
              const wait = () => new Promise((resolve) => setTimeout(resolve, 350));
              const out = { gray: read() };
              document.querySelector('.onboarding-modal .themes .theme-card:nth-child(1)')?.click();
              await wait();
              out.cybergo = read();
              card('violet')?.click();
              await wait();
              out.picked = read();
              return out;
            })()`;
            bootLog(`onboarding tints: ${JSON.stringify(await mainWindow?.webContents.executeJavaScript(tintProbe))}`);       const win = mainWindow;
            if (!win) return;
            const wizardShot = await settle(win);
            if (wizardShot) fs.writeFileSync(path.join(shots, `boot-onboarding-${lang}.png`), wizardShot.toPNG());
            db.applySettingsPatch({ onboardingDone: true });
            changed();
            await win.webContents.executeJavaScript(
              "document.querySelector('.onboarding-modal .modal-close')?.click()",
            );
            await win.webContents.executeJavaScript(
              "document.querySelector('.seg button[aria-label]:last-child')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))",
            );
            await new Promise<void>((resolve) => setTimeout(resolve, 700));
            bootLog(`weekday header: ${JSON.stringify(await win.webContents.executeJavaScript(domText('.cal-dow > span')))}`);
            const calendarShot = await settle(win);
            if (calendarShot) fs.writeFileSync(path.join(shots, `boot-calendar-${lang}.png`), calendarShot.toPNG());

            // Quick Add reads the four new languages through the real input,
            // not only in the unit tests. The preview line is derived from the
            // parser, so it proves the title, the date and the repeat at once.
            for (const phrase of [
              'Zahnarzt morgen um 15 Uhr',
              'Dentiste demain à 15 h',
              'Dentista domani alle 15',
              'Dentista amanhã às 15h',
              // A monthly weekday rule and a written interval, which the
              // preview has to render as a sentence, not as raw fields.
              'Réunion le premier lundi du mois',
              'Miete alle zwei Wochen',
            ]) {
              await win.webContents.executeJavaScript(`(() => {
                const input = document.querySelector('.quick-field input');
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
                setter.call(input, ${JSON.stringify(phrase)});
                input.dispatchEvent(new Event('input', { bubbles: true }));
              })()`);
              await new Promise<void>((resolve) => setTimeout(resolve, 250));
              bootLog(`quick preview: ${await win.webContents.executeJavaScript(
                "document.querySelector('.quick-preview')?.textContent ?? ''",
              )}`);
            }
            // The phrase above is rendered in the active language, and the
            // summary is where the four new locales differ most: the ordinal
            // inflects in Spanish, Portuguese, French and Italian, and German
            // uses the accusative after "jeden". One pass per locale keeps the
            // six outputs side by side in the log.
            const nthPhrase = 'Board meeting the first Monday of the month';
            for (const code of ['en', 'es', 'de', 'fr', 'it', 'pt']) {
              await win.webContents.executeJavaScript(
                `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(code)} })`,
              );
              await new Promise<void>((resolve) => setTimeout(resolve, 350));
              await win.webContents.executeJavaScript(`(() => {
                const input = document.querySelector('.quick-field input');
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
                setter.call(input, ${JSON.stringify(nthPhrase)});
                input.dispatchEvent(new Event('input', { bubbles: true }));
              })()`);
              await new Promise<void>((resolve) => setTimeout(resolve, 250));
              bootLog(`nth summary [${code}]: ${await win.webContents.executeJavaScript(
                "document.querySelector('.quick-preview')?.textContent ?? ''",
              )}`);
            }
            await win.webContents.executeJavaScript(
              `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(lang)} })`,
            );
            await new Promise<void>((resolve) => setTimeout(resolve, 300));

            // The field menu is the other surface the guard checks, so its seven
            // labels are read from the rendered menu in each language. The menu
            // is React state, so reading it in the same tick would find an empty
            // list: the read waits for the paint.
            //
            // The selector and the surface name travel together, because the
            // menu has to be proven on every kind of editable field and not only
            // on Quick Add. Missing fields are reported, never skipped silently.
            const fieldMenuLabels = `(async (selector, index) => {
              const fields = Array.from(document.querySelectorAll(selector))
                .filter((node) => node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement);
              const field = fields[index ?? 0];
              if (!field) return 'missing field';
              field.focus();
              field.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 60, clientY: 60 }));
              await new Promise((resolve) => setTimeout(resolve, 180));
              const labels = Array.from(document.querySelectorAll('.text-context-menu .text-context-menu-item'))
                .map((node) => node.textContent.trim());
              document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
              return JSON.stringify(labels);
            })`;
            for (const code of ['en', 'es', 'de', 'fr', 'it', 'pt']) {
              await win.webContents.executeJavaScript(
                `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(code)} })`,
              );
              await new Promise<void>((resolve) => setTimeout(resolve, 320));
              bootLog(`quick menu [${code}]: ${await win.webContents.executeJavaScript(`${fieldMenuLabels}('.quick-field input')`)}`);
              bootLog(`search menu [${code}]: ${await win.webContents.executeJavaScript(`${fieldMenuLabels}('.search')`)}`);
              // The editor is opened once per language, because its labels come
              // from the same catalog and its dialog is rebuilt each time.
              await win.webContents.executeJavaScript(
                `document.querySelector('.toolbar .btn-primary')?.click() ?? null`,
              );
              await new Promise<void>((resolve) => setTimeout(resolve, 320));
              bootLog(`title menu [${code}]: ${await win.webContents.executeJavaScript(`${fieldMenuLabels}('.item-modal input[data-focus]')`)}`);
              bootLog(`notes menu [${code}]: ${await win.webContents.executeJavaScript(`${fieldMenuLabels}('.item-modal textarea')`)}`);
              await win.webContents.executeJavaScript(
                `document.querySelector('.modal-close')?.click() ?? null`,
              );
              await new Promise<void>((resolve) => setTimeout(resolve, 220));
            }
            await win.webContents.executeJavaScript(
              `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(lang)} })`,
            );
            await new Promise<void>((resolve) => setTimeout(resolve, 300));

            // A missing field has to be reported, not counted as a pass. The
            // selector below matches nothing, so this proves the guard itself:
            // if the helper ever returned an empty list instead of its own
            // message, this line would read "[]" and the check would be a lie.
            bootLog(`missing field probe: ${await win.webContents.executeJavaScript(`${fieldMenuLabels}('.no-such-field-in-this-app')`)}`);

            await evaluateReminders('show');
            await new Promise<void>((resolve) => setTimeout(resolve, 900));
            // The reminders window is its own BrowserWindow with its own mount of
            // the shared menu, and it reloads its settings from the same data
            // broadcast a real change uses. Its only text field lives in the
            // snooze popup, so the popup is opened through the same control a
            // click uses before the labels are read.
            if (reminderWindow && !reminderWindow.isDestroyed()) {
              for (const code of ['en', 'es', 'de', 'fr', 'it', 'pt']) {
                await win.webContents.executeJavaScript(
                  `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(code)} })`,
                );
                await new Promise<void>((resolve) => setTimeout(resolve, 450));
                await reminderWindow.webContents.executeJavaScript(`(() => {
                  const target = document.querySelector('.reminder-summary-actions .btn')
                    ?? document.querySelector('.inspector-action[aria-expanded]');
                  target?.click();
                })()`);
                await new Promise<void>((resolve) => setTimeout(resolve, 320));
                bootLog(`snooze menu [${code}]: ${await reminderWindow.webContents.executeJavaScript(`${fieldMenuLabels}('.snooze-menu input[type=number]')`)}`);
                // The menu helper closes the popup when it finishes, so it is
                // opened again before the edges of the amount are exercised:
                // empty, zero, negative and absurd. Each value goes into the real
                // input and is read back, which proves the clamp the user hits.
                await reminderWindow.webContents.executeJavaScript(`(() => {
                  const target = document.querySelector('.reminder-summary-actions .btn')
                    ?? document.querySelector('.inspector-action[aria-expanded]');
                  target?.click();
                })()`);
                await new Promise<void>((resolve) => setTimeout(resolve, 300));
                for (const probe of ['', '0', '-5', '999999999']) {
                  bootLog(`snooze amount [${code}] "${probe}" -> ${await reminderWindow.webContents.executeJavaScript(`(async () => {
                    const input = document.querySelector('.snooze-menu input[type=number]');
                    if (!input) return 'missing field';
                    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
                    const before = input.value;
                    setter.call(input, ${JSON.stringify(probe)});
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    const immediate = input.value;
                    // A second read after a render tick tells whether React took
                    // the change or put the controlled value back.
                    await new Promise((resolve) => setTimeout(resolve, 400));
                    return JSON.stringify({ before, immediate, settled: input.value });
                  })()`)}`);
                }
                // The popup is a portal, and its placement is the part a value
                // read cannot prove: a wrong containing block put it outside the
                // window once. The rect is compared with the viewport here, and
                // one capture per theme is taken so the popup is checked against
                // the tokens of all three, not only the dark one.
                if (code === 'en') {
                  for (const theme of ['cybergo', 'gray', 'light']) {
                    await win.webContents.executeJavaScript(
                      `window.cyberGoAPI.patchSettings({ theme: ${JSON.stringify(theme)} })`,
                    );
                    // The popup is a portal and its frame lagged behind the
                    // window once, so the capture waits longer than the style
                    // check needs and both are read from the same settled state.
                    await new Promise<void>((resolve) => setTimeout(resolve, 900));
                    bootLog(`snooze placement [${theme}]: ${await reminderWindow.webContents.executeJavaScript(`(() => {
                      const menu = document.querySelector('.snooze-menu');
                      if (!menu) return 'missing field';
                      const rect = menu.getBoundingClientRect();
                      const inside = rect.top >= 0 && rect.left >= 0
                        && rect.bottom <= window.innerHeight && rect.right <= window.innerWidth;
                      const style = getComputedStyle(menu);
                      const root = getComputedStyle(document.documentElement);
                      return JSON.stringify({
                        inside,
                        background: style.backgroundColor,
                        color: style.color,
                        border: style.borderTopColor,
                        tokenBgModal: root.getPropertyValue('--bg-modal').trim(),
                        // The theme is applied as custom properties, not as an
                        // attribute, so the applied background is what proves
                        // which palette the window painted.
                        themeBg: document.documentElement.style.getPropertyValue('--bg-app').trim(),
                      });
                    })()`)}`);
                    // The capture is kept so the palette can be checked against
                    // real pixels, not only against the computed style. The
                    // shared helper shows the window and waits for the repaint,
                    // which is what a stale frame needed.
                    const themeShot = await settle(reminderWindow);
                    if (themeShot) fs.writeFileSync(path.join(shots, `boot-snooze-${theme}.png`), themeShot.toPNG());
                  }
                  await win.webContents.executeJavaScript(
                    `window.cyberGoAPI.patchSettings({ theme: ${JSON.stringify(db.readSettings(locale()).theme)} })`,
                  );
                  await new Promise<void>((resolve) => setTimeout(resolve, 350));
                }
                await reminderWindow.webContents.executeJavaScript(
                  `document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`,
                );
                await new Promise<void>((resolve) => setTimeout(resolve, 180));
              }
              await win.webContents.executeJavaScript(
                `window.cyberGoAPI.patchSettings({ language: ${JSON.stringify(lang)} })`,
              );
              await new Promise<void>((resolve) => setTimeout(resolve, 350));
            }
            // The CSS cleanup removed unused selectors, and a screenshot is not a
            // reliable way to prove nothing broke: capturePage mixed frames of
            // different surfaces in this window. The layout is measured instead,
            // on the surfaces the removed rules could have touched.
            for (const [surface, selector] of [
              ['calendar day number', '.cal-daynum'],
              ['table time cell', '.time-cell'],
              ['status pill', '.status-pill'],
              ['quick card', '.quick'],
              ['workspace head', '.workspace-head'],
              ['about suite', '.about-suite'],
            ] as [string, string][]) {
              bootLog(`layout [${surface}]: ${await win.webContents.executeJavaScript(`(() => {
                const node = document.querySelector(${JSON.stringify(selector)});
                if (!node) return 'not rendered';
                const rect = node.getBoundingClientRect();
                const style = getComputedStyle(node);
                return JSON.stringify({ w: Math.round(rect.width), h: Math.round(rect.height), display: style.display });
              })()`)}`);
            }

            // The brand mark grew, and the bar is a fixed height: the mark has
            // to stay inside it, keep its square shape and leave the label at
            // its own font size.
            bootLog(`titlebar brand: ${await win.webContents.executeJavaScript(`(() => {
              const icon = document.querySelector('.brand-icon');
              const label = document.querySelector('.brand');
              const bar = document.querySelector('.titlebar');
              if (!icon || !bar) return 'not rendered';
              const iconRect = icon.getBoundingClientRect();
              const barRect = bar.getBoundingClientRect();
              const buttonRect = icon.closest('.brand-btn')?.getBoundingClientRect();
              return JSON.stringify({
                icon: Math.round(iconRect.width) + 'x' + Math.round(iconRect.height),
                square: Math.abs(iconRect.width - iconRect.height) < 1,
                insideBar: buttonRect ? buttonRect.height <= barRect.height : null,
                bar: Math.round(barRect.height),
                labelSize: label ? getComputedStyle(label).fontSize : null,
              });
            })()`)}`);

            // The list view is opened first, because the table, the status pill
            // and the About dialog only exist in that surface. A missing node is
            // reported, never skipped, so the check cannot pass by doing nothing.
            await win.webContents.executeJavaScript(
              `document.querySelector('.seg button')?.click() ?? null`,
            );
            await new Promise<void>((resolve) => setTimeout(resolve, 400));
            for (const [surface, selector] of [
              ['table time cell', '.time-cell'],
              ['status pill', '.status-pill'],
              ['kind tag', '.kind-tag'],
            ] as [string, string][]) {
              bootLog(`layout [${surface}]: ${await win.webContents.executeJavaScript(`(() => {
                const node = document.querySelector(${JSON.stringify(selector)});
                if (!node) return 'not rendered';
                const rect = node.getBoundingClientRect();
                const style = getComputedStyle(node);
                return JSON.stringify({ w: Math.round(rect.width), h: Math.round(rect.height), display: style.display });
              })()`)}`);
            }

            // The lock screen is the one surface the app mounts outside the
            // workspace, and a horizontal scrollbar appeared under the card. The
            // card clips its own overflow, so a child wider than its content box
            // is what draws that bar: both the card and the document are read,
            // and the theme loop proves the softened backdrop in all three.
            const initialTheme = db.readSettings(locale()).theme;
            const created = await win.webContents.executeJavaScript(
              `(async () => {
                try {
                  return JSON.stringify(await window.cyberGoAPI.setPassword('verifypass', '', 'password'));
                } catch (error) {
                  return JSON.stringify({ threw: String(error && error.message || error) });
                }
              })()`,
            ).then((raw: string) => JSON.parse(raw));
            if (created?.ok) {
              await win.webContents.executeJavaScript('window.cyberGoAPI.lock()');
              await new Promise<void>((resolve) => setTimeout(resolve, 900));
            // The probe is shared by the theme pass and the narrow pass: the
            // same question has to be asked in both, otherwise the second
            // measurement proves a different thing than the first.
            const loginProbe = `(() => {
              const card = document.querySelector('.login-card');
              const screen = document.querySelector('.login-screen');
              if (!card || !screen) return 'missing card';
              const root = document.documentElement;
              // Every descendant is measured against the card's content box,
              // not against its own parent, because a child wider than its
              // container is the one that pushes the scrollWidth. The name and
              // the overhang are both logged, so the offender is named instead
              // of guessed.
              const cardRect = card.getBoundingClientRect();
              const contentRight = cardRect.right - parseFloat(getComputedStyle(card).paddingRight);
              const wide = [];
              for (const node of Array.from(card.querySelectorAll('*'))) {
                const rect = node.getBoundingClientRect();
                const over = Math.round(rect.right - contentRight);
                if (over > 0) wide.push((typeof node.className === 'string' ? node.className : node.tagName) + ' +' + over);
              }
              // A line that fits by ellipsis is not the same as a line that
              // fits: the greeting is the only text here that can lose its
              // tail, so its painted width is compared with the box.
              const greeting = document.querySelector('.login-greeting');
              const clipped = greeting ? Math.round(greeting.scrollWidth - greeting.clientWidth) : 0;
              return JSON.stringify({
                card: {
                  client: card.clientWidth,
                  scroll: card.scrollWidth,
                  clientH: card.clientHeight,
                  scrollH: card.scrollHeight,
                },
                root: { client: root.clientWidth, scroll: root.scrollWidth },
                body: { client: document.body.clientWidth, scroll: document.body.scrollWidth },
                wide,
                clipped,
                // The logo carries the new halo and the orbiting arc. The
                // animation name and the painted mask prove the effect is the
                // replacement and not a leftover of the old rings.
                logo: (() => {
                  const halo = document.querySelector('.login-logo-halo');
                  const orbit = document.querySelector('.login-logo-orbit');
                  const image = document.querySelector('.login-logo-image');
                  const wave = document.querySelector('.login-logo-wave');
                  if (!halo || !orbit || !image) return 'missing effect';
                  // The halo is wider than the logo box, so its bounds are
                  // measured too: a glow that leaves the card would be a
                  // clipped shape against the border.
                  const cardRect = card.getBoundingClientRect();
                  const haloRect = halo.getBoundingClientRect();
                  return JSON.stringify({
                    halo: getComputedStyle(halo).animationName,
                    orbit: getComputedStyle(orbit).animationName,
                    // The bell holds still: a transform or an animation here
                    // is the pulse that was removed.
                    image: getComputedStyle(image).animationName,
                    imageTransform: getComputedStyle(image).transform,
                    mask: getComputedStyle(orbit).maskImage !== 'none'
                      || getComputedStyle(orbit).webkitMaskImage !== 'none',
                    oldRings: Boolean(wave),
                    haloInside: haloRect.left >= cardRect.left && haloRect.right <= cardRect.right,
                    // The speed and opacity the eye reads, per theme. The
                    // values are read here because a theme that overrides them
                    // would otherwise pass without anybody noticing.
                    orbitOpacity: getComputedStyle(orbit).opacity,
                    orbitDuration: getComputedStyle(orbit).animationDuration,
                    haloDuration: getComputedStyle(halo).animationDuration,
                    logoGlow: getComputedStyle(document.documentElement).getPropertyValue('--logo-glow').trim(),
                  });
                })(),
                glow: getComputedStyle(screen, '::after').opacity,
                theme: document.documentElement.style.getPropertyValue('--bg-app').trim(),
                // The accent is what the eye reads as the identity of the
                // theme, so it is logged with the background: a palette that
                // silently kept the old family would pass everything else.
                accent: document.documentElement.style.getPropertyValue('--accent').trim(),
                accentLight: document.documentElement.style.getPropertyValue('--accent-light').trim(),
              });
            })()`;
            for (const theme of ['cybergo', 'gray', 'light'] as const) {
              db.applySettingsPatch({ theme });
              changed();
              await new Promise<void>((resolve) => setTimeout(resolve, 500));
              bootLog(`login [${theme}]: ${await win.webContents.executeJavaScript(loginProbe)}`);
              const loginShot = await settle(win);
              if (loginShot) fs.writeFileSync(path.join(shots, `boot-login-${theme}.png`), loginShot.toPNG());
              // The bell used to scale and flare every six seconds, and a
              // computed style is exactly what that animation changed. Two
              // captures two seconds apart cover a third of the old cycle:
              // the centre of the bell has to stay the same pixel both times.
              const logoBox = await win.webContents.executeJavaScript(`(() => {
                const image = document.querySelector('.login-logo-image');
                const orbit = document.querySelector('.login-logo-orbit');
                if (!image || !orbit) return null;
                const rect = image.getBoundingClientRect();
                const ring = orbit.getBoundingClientRect();
                return {
                  x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height),
                  // The ring is the control: it turns, so the same comparison
                  // over it has to report movement. A run where both crops
                  // read zero means the capture is stale, not that the bell
                  // holds still.
                  rx: Math.round(ring.x), ry: Math.round(ring.y), rw: Math.round(ring.width), rh: Math.round(ring.height),
                };
              })()`);
              if (logoBox && logoBox.w > 0) {
                const first = await settle(win);
                await new Promise<void>((resolve) => setTimeout(resolve, 2000));
                const second = await settle(win);
                if (first && second) {
                  const size = first.getSize();
                  const scale = size.width / win.getContentBounds().width;
                  const crop = (image: Electron.NativeImage, box: { x: number; y: number; w: number; h: number }) => {
                    const x = Math.max(0, Math.round(box.x * scale));
                    const y = Math.max(0, Math.round(box.y * scale));
                    const w = Math.min(size.width - x, Math.round(box.w * scale));
                    const h = Math.min(size.height - y, Math.round(box.h * scale));
                    return { bitmap: image.crop({ x, y, width: w, height: h }).toBitmap(), w, h };
                  };
                  const diff = (a: { bitmap: Buffer; w: number; h: number }, b: { bitmap: Buffer; w: number; h: number }) => {
                    // A pixel that moved by more than this is the pulse or the
                    // glow flare, not the antialiasing of a still shape.
                    let changed = 0;
                    for (let i = 0; i < Math.min(a.bitmap.length, b.bitmap.length); i += 4) {
                      if (Math.abs(a.bitmap[i] - b.bitmap[i]) > 6
                        || Math.abs(a.bitmap[i + 1] - b.bitmap[i + 1]) > 6
                        || Math.abs(a.bitmap[i + 2] - b.bitmap[i + 2]) > 6) changed += 1;
                    }
                    return changed;
                  };
                  const bell = diff(crop(first, logoBox), crop(second, logoBox));
                  const ring = diff(
                    crop(first, { x: logoBox.rx, y: logoBox.ry, w: logoBox.rw, h: logoBox.rh }),
                    crop(second, { x: logoBox.rx, y: logoBox.ry, w: logoBox.rw, h: logoBox.rh }),
                  );
                  bootLog(`logo still [${theme}]: bell ${bell} of ${logoBox.w * logoBox.h}, ring ${ring} of ${logoBox.rw * logoBox.rh}`);
                  // The halo is measured against itself: the same area is
                  // read with the halo painted and hidden, so the difference
                  // is exactly what the halo adds or removes. A single pixel
                  // is too sensitive to where it lands on the ring, so the
                  // whole logo area is averaged instead.
                  const size2 = second.getSize();
                  const scale2 = size2.width / win.getContentBounds().width;
                  const center = {
                    x: Math.round((logoBox.x + logoBox.w / 2) * scale2),
                    y: Math.round((logoBox.y + logoBox.h / 2) * scale2),
                  };
                  const radius = Math.round((logoBox.w / 2 + 22) * scale2);
                  const sample = (image: Electron.NativeImage) => {
                    const bitmap = image.toBitmap();
                    let sum = 0;
                    let count = 0;
                    for (let y = Math.max(0, center.y - radius); y < Math.min(size2.height, center.y + radius); y += 2) {
                      for (let x = Math.max(0, center.x - radius); x < Math.min(size2.width, center.x + radius); x += 2) {
                        const i = (y * size2.width + x) * 4;
                        sum += (bitmap[i] + bitmap[i + 1] + bitmap[i + 2]) / 3;
                        count += 1;
                      }
                    }
                    return Math.round(sum / Math.max(1, count));
                  };
                  const withHalo = sample(second);
                  // The arc travels over the same area and would be read as
                  // the halo, so both are hidden for the bare frame.
                  await win.webContents.executeJavaScript(`(() => {
                    document.querySelector('.login-logo-halo').style.visibility = 'hidden';
                    document.querySelector('.login-logo-orbit').style.visibility = 'hidden';
                  })()`);
                  const bare = await settle(win);
                  if (!bare) return;
                  const withoutHalo = sample(bare);
                  await win.webContents.executeJavaScript(`(() => {
                    document.querySelector('.login-logo-halo').style.visibility = '';
                    document.querySelector('.login-logo-orbit').style.visibility = '';
                  })()`);
                  const delta = withHalo - withoutHalo;
                  bootLog(`logo glow [${theme}]: area ${withHalo} vs none ${withoutHalo} (${delta >= 0 ? '+' : ''}${delta}), token ${await win.webContents.executeJavaScript(
                    "getComputedStyle(document.documentElement).getPropertyValue('--logo-glow').trim()",
                  )}`);
                  // A radial-gradient in a square box is sized to the farthest
                  // corner by default, so its fade can still be tinted where
                  // the border-radius clip cuts it, which is the hard rim the
                  // halo showed when it grew. A large step between two
                  // neighbours of this walk is that cut.
                  const edgeTo = Math.round((logoBox.w / 2 + 34) * scale2);
                  // The walk starts well outside the bell (28 CSS px radius)
                  // and the arc (35), so only the halo is left.
                  const edgeFrom = Math.round((logoBox.w / 2 + 12) * scale2);
                  // The walk is taken along the diagonal, not along the
                  // horizontal: a border-radius:50% clip ends at 52px on every
                  // axis, but the square box reaches 73.5px at its corner, so
                  // the corner is where the gradient used to be cut. Walking
                  // the row through the centre would never cross that edge.
                  const walk = (image: Electron.NativeImage) => {
                    const bitmap = image.toBitmap();
                    const steps: number[] = [];
                    const diag = Math.SQRT1_2;
                    for (let d = edgeFrom; d <= edgeTo; d += 2) {
                      const x = Math.min(size2.width - 1, Math.round(center.x + d * diag));
                      const y = Math.min(size2.height - 1, Math.round(center.y + d * diag));
                      const i = (y * size2.width + x) * 4;
                      steps.push(Math.round((bitmap[i] + bitmap[i + 1] + bitmap[i + 2]) / 3));
                    }
                    let worst = 0;
                    let at = 0;
                    for (let i = 1; i < steps.length; i += 1) {
                      const jump = Math.abs(steps[i] - steps[i - 1]);
                      if (jump > worst) {
                        worst = jump;
                        at = edgeFrom + i * 2;
                      }
                    }
                    return { first: steps[0], last: steps[steps.length - 1], worst, at };
                  };
                  // The arc sits on the same radius, so it is hidden for the
                  // walk: the halo is the only thing that should paint there.
                  await win.webContents.executeJavaScript(
                    "document.querySelector('.login-logo-orbit').style.visibility = 'hidden'",
                  );
                  const haloOnly = await settle(win);
                  if (haloOnly) {
                    const profile = walk(haloOnly);
                    bootLog(`logo edge [${theme}]: ${profile.first} -> ${profile.last}, largest step ${profile.worst} at ${profile.at}px of ${edgeTo}`);
                  }
                  await win.webContents.executeJavaScript(
                    "document.querySelector('.login-logo-orbit').style.visibility = ''",
                  );
                  // The shared glow is used by toggles, buttons and the
                  // update notice, so its presence in every theme is read
                  // here: a value that paints nothing on a pale surface is a
                  // token that only works on two of the three faces.
                  bootLog(`accent glow [${theme}]: ${await win.webContents.executeJavaScript(`(() => {
                    const probe = document.createElement('div');
                    probe.style.cssText = 'position:fixed;left:-300px;top:0;width:60px;height:60px;background:var(--bg-surface)';
                    document.body.appendChild(probe);
                    const bg = getComputedStyle(probe).backgroundColor;
                    probe.style.background = 'var(--accent-glow)';
                    const glow = getComputedStyle(probe).backgroundColor;
                    probe.remove();
                    const parse = (value) => (value.match(/[\\d.]+/g) ?? []).map(Number);
                    // Both are painted over the surface: the glow is
                    // translucent, so the visible result is its mix with what
                    // is behind it, not the raw token.
                    const over = (fg, base) => {
                      const [r, g, b, a = 1] = parse(fg);
                      const [br, bg2, bb] = parse(base);
                      return [r * a + br * (1 - a), g * a + bg2 * (1 - a), b * a + bb * (1 - a)];
                    };
                    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
                    const mixed = over(glow, bg);
                    return JSON.stringify({
                      glow,
                      surface: bg,
                      delta: Math.round(Math.abs(lum(mixed) - lum(parse(bg)))),
                    });
                  })()`)}`);
                  // The submit button paints the shared glow as a shadow. The
                  // same pixel is read with the shadow on and off, so the
                  // difference is the glow and not the surface behind it.
                  const buttonBox = await win.webContents.executeJavaScript(`(() => {
                    const button = document.querySelector('.login-submit');
                    if (!button) return null;
                    const rect = button.getBoundingClientRect();
                    return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };
                  })()`);
                  const buttonShot = await settle(win);
                  if (buttonBox && buttonShot) {
                    const shotSize = buttonShot.getSize();
                    const shotScale = shotSize.width / win.getContentBounds().width;
                    const row = Math.round((buttonBox.y + buttonBox.h / 2) * shotScale);
                    const sampleX = Math.round((buttonBox.x - 8) * shotScale);
                    const lumAt = (image: Electron.NativeImage) => {
                      const bitmap = image.toBitmap();
                      if (sampleX < 0 || row < 0 || sampleX >= shotSize.width || row >= shotSize.height) return -1;
                      const i = (row * shotSize.width + sampleX) * 4;
                      return Math.round((bitmap[i] + bitmap[i + 1] + bitmap[i + 2]) / 3);
                    };
                    const withShadow = lumAt(buttonShot);
                    await win.webContents.executeJavaScript(
                      "document.querySelector('.login-submit').style.boxShadow = 'none'",
                    );
                    const noShadowShot = await settle(win);
                    await win.webContents.executeJavaScript(
                      "document.querySelector('.login-submit').style.boxShadow = ''",
                    );
                    if (noShadowShot) {
                      const withoutShadow = lumAt(noShadowShot);
                      const reach = withShadow - withoutShadow;
                      bootLog(`submit glow [${theme}]: ${withShadow} with shadow vs ${withoutShadow} without (${reach >= 0 ? '+' : ''}${reach})`);
                    }
                  }
                }
              }
            }
            db.applySettingsPatch({ theme: initialTheme });
            // With reduced motion the halo stops and the arc holds its place
            // instead of vanishing. The preference is emulated through the
            // debugger, because a stopped animation cannot be inferred from
            // the animated state.
            {
              const debug = win.webContents.debugger;
              const wasAttached = debug.isAttached();
              try {
                if (!wasAttached) debug.attach('1.3');
                await debug.sendCommand('Emulation.setEmulatedMedia', {
                  features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
                });
                await new Promise<void>((resolve) => setTimeout(resolve, 400));
                bootLog(`login reduced motion: ${await win.webContents.executeJavaScript(`(() => {
                  const halo = document.querySelector('.login-logo-halo');
                  const orbit = document.querySelector('.login-logo-orbit');
                  const image = document.querySelector('.login-logo-image');
                  if (!halo || !orbit || !image) return 'missing effect';
                  return JSON.stringify({
                    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
                    haloAnimation: getComputedStyle(halo).animationName,
                    orbitAnimation: getComputedStyle(orbit).animationName,
                    orbitOpacity: getComputedStyle(orbit).opacity,
                    imageAnimation: getComputedStyle(image).animationName,
                  });
                })()`)}`);
              } catch (error) {
                bootLog(`login reduced motion: not measured (${error instanceof Error ? error.message : String(error)})`);
              } finally {
                if (debug.isAttached()) {
                  await debug.sendCommand('Emulation.setEmulatedMedia', { features: [] }).catch(() => null);
                  // The debugger is this run's own tool, never something to
                  // leave behind: a detach that stays attached would hold the
                  // window after the run exits.
                  if (!wasAttached) debug.detach();
                }
              }
            }
            // The card is 380px wide, so the window has room to spare at its
            // normal size. The minimum size is where a widen line would show:
            // the greeting is the longest text of the screen, and a short
            // window also brings the vertical scrollbar back, which takes
            // width away from the card. The pass runs in the two locales that
            // print the most of it.
            const [width, height] = win.getSize();
            win.setSize(840, 560);
            for (const code of ['es', 'de'] as const) {
              db.applySettingsPatch({ language: code });
              changed();
              await new Promise<void>((resolve) => setTimeout(resolve, 500));
              bootLog(`login narrow [${code}]: ${await win.webContents.executeJavaScript(loginProbe)}`);
            }
            db.applySettingsPatch({ language: lang, theme: initialTheme });
            changed();
            win.setSize(width, height);
            await win.webContents.executeJavaScript(`window.cyberGoAPI.unlock('verifypass')`);
            await new Promise<void>((resolve) => setTimeout(resolve, 600));
            } else {
              bootLog(`login: not measured, the fixture password was not accepted: ${JSON.stringify(created)}`);
            }
            // The password is a fixture of the run, never something the next run
            // or a real profile should inherit.
            db.clearAuth();
            db.applySettingsPatch({ lockOnLaunch: false });
            changed();

            // The tray pin tip is a separate window with its own copy of the
            // palette, so it is the surface a theme change is most likely to
            // miss. It is opened the way the scheduler opens it and read in
            // every theme: the accent and the card surface are what prove the
            // popup follows the app instead of keeping an old palette.
            for (const theme of ['cybergo', 'gray', 'light'] as const) {
              db.applySettingsPatch({ theme });
              changed();
              // Opened as the scheduler opens it, so the row that asks
              // "do not show again" is present and can be read.
              showTrayPinTip(true);
              await new Promise<void>((resolve) => setTimeout(resolve, 900));
              if (trayPinTipWin && !trayPinTipWin.isDestroyed()) {
                bootLog(`pin tip [${theme}]: ${await trayPinTipWin.webContents.executeJavaScript(`(() => {
                  const card = document.querySelector('.pin-card');
                  const icon = document.querySelector('.pin-app-icon');
                  const badge = document.querySelector('.pin-app-badge');
                  if (!card) return 'missing card';
                  const root = getComputedStyle(document.documentElement);
                  const style = getComputedStyle(card);
                  const iconRect = icon ? icon.getBoundingClientRect() : null;
                  return JSON.stringify({
                    theme: document.documentElement.getAttribute('data-theme'),
                    accent: root.getPropertyValue('--pin-accent').trim(),
                    cardBg: style.backgroundColor,
                    // The mark stands on its own now, and its box is the size
                    // the badge had, so the header keeps its height.
                    icon: iconRect ? Math.round(iconRect.width) + 'x' + Math.round(iconRect.height) : null,
                    badge: Boolean(badge),
                    // "Do not show again" is on by default: a tip that comes
                    // back unless the user opts out is the thing this row
                    // exists to prevent.
                    dontShow: (() => {
                      const check = document.querySelector('#dontShowCheck');
                      const row = document.querySelector('#dontShowRow');
                      if (!check || !row) return 'missing row';
                      return JSON.stringify({ checked: check.checked, visible: !row.hidden });
                    })(),
                  });
                })()`)}`);
                if (theme === 'light') {
                  const tipShot = await settle(trayPinTipWin);
                  if (tipShot) fs.writeFileSync(path.join(shots, 'boot-pin-tip-light.png'), tipShot.toPNG());
                }
                closeTrayPinTip();
                await new Promise<void>((resolve) => setTimeout(resolve, 250));
              }
            }
            db.applySettingsPatch({ theme: initialTheme });
            changed();

            // The reminder window has its own lock, and its card is the
            // compact form: a different width, padding and logo size. The
            // fix for the greeting was measured on the full card, so the
            // compact one is measured here or that surface stays untested.
            const reminderLockProbe = `(() => {
              const card = document.querySelector('.login-card.is-compact');
              if (!card) return 'missing compact card';
              const greeting = card.querySelector('.login-greeting');
              const logo = card.querySelector('.login-logo');
              const rect = card.getBoundingClientRect();
              const halo = card.querySelector('.login-logo-halo');
              const haloRect = halo ? halo.getBoundingClientRect() : null;
              return JSON.stringify({
                compact: true,
                client: card.clientWidth,
                scroll: card.scrollWidth,
                clipped: greeting ? Math.round(greeting.scrollWidth - greeting.clientWidth) : 0,
                logo: logo ? Math.round(logo.getBoundingClientRect().width) : 0,
                inside: rect.left >= 0 && rect.right <= window.innerWidth,
                haloInside: rect.left <= (haloRect?.left ?? rect.left) && (haloRect?.right ?? rect.right) <= rect.right,
              });
            })()`;
            db.applySettingsPatch({ lockLevel: 'soft' });
            db.setPasswordHash(await hashSecret('verifypass'));
            sessionLocked = true;
            await evaluateReminders('show');
            await new Promise<void>((resolve) => setTimeout(resolve, 1200));
            if (reminderWindow && !reminderWindow.isDestroyed()) {
              bootLog(`reminder lock: ${await reminderWindow.webContents.executeJavaScript(reminderLockProbe)}`);
              const lockShot = await settle(reminderWindow);
              if (lockShot) fs.writeFileSync(path.join(shots, `boot-reminder-lock-${lang}.png`), lockShot.toPNG());
            } else {
              bootLog('reminder lock: the window did not open');
            }
            // Every tint has to land on the document, across CyberGo, Gray, and
            // Light. The values come from the shared module, so this reads what
            // the stylesheet ends up painting rather than what the module says it should.
            {
              const tintProbe = async (): Promise<string> => {
                const win = mainWindow;
                if (!win) return 'no window';
                const read = async () => win.webContents.executeJavaScript(`(() => {
                  const root = getComputedStyle(document.documentElement);
                  return JSON.stringify({
                    theme: localStorage.getItem('cybergo-theme'),
                    tint: localStorage.getItem('cybergo-tint'),
                    accent: root.getPropertyValue('--accent').trim(),
                    accentLight: root.getPropertyValue('--accent-light').trim(),
                    glow: root.getPropertyValue('--accent-glow').trim(),
                  });
                })()`);
                const failures: string[] = [];
                for (const theme of ['cybergo', 'gray', 'light'] as const) {
                  db.applySettingsPatch({ theme });
                  changed();
                  await new Promise<void>((resolve) => setTimeout(resolve, 180));
                  for (const tint of TINT_IDS) {
                    db.applySettingsPatch({ tint });
                    changed();
                    await new Promise<void>((resolve) => setTimeout(resolve, 140));
                    const state = JSON.parse(await read()) as Record<string, string>;
                    const want = tintVars(tint, theme)['--accent'];
                    if (state.accent !== want) failures.push(`${theme}/${tint}: ${state.accent} != ${want}`);
                    if (!state.accentLight) failures.push(`${theme}/${tint}: no accent-light`);
                    if (!state.glow.startsWith('rgba(')) failures.push(`${theme}/${tint}: glow ${state.glow}`);
                  }
                }
                return failures.length ? `FAIL ${failures.join('; ')}` : `${TINT_IDS.length} tints on 3 faces`;
              };
              bootLog(`tints: ${await tintProbe()}`);
            }

            db.clearAuth();
            sessionLocked = false;
            hideReminders();
            changed();

            setTimeout(async () => {
              const shot2 = await settle(reminderWindow ?? null);
              if (shot2) fs.writeFileSync(path.join(shots, `boot-reminders-${lang}.png`), shot2.toPNG());
              quitting = true;
              app.quit();
            }, 900);
          };
          runVerify().catch((error: unknown) => {
            const text = error instanceof Error ? error.stack || error.message : String(error);
            bootLog(`verify failed: ${text}`);
            quitting = true;
            app.quit();
          });
        }, 1200);
      });
    }
  }).catch((error: unknown) => {
    const text = error instanceof Error ? error.stack || error.message : String(error);
    try {
      fs.appendFileSync(path.join(os.tmpdir(), 'cybergo-boot.txt'), `${new Date().toISOString()} ${text}\n`);
    } catch {
      // The log is best effort, the dialog below is the real report.
    }
    // A silent exit looks like a double click that did nothing, so the
    // cause is told to the user in the active language. The stored setting may
    // not be readable at this point, so locale() falls back to the OS locale.
    dialog.showErrorBox('CyberGo', `${mainCopy().startFailed}\n\n${text.slice(0, 600)}`);
    app.exit(1);
  });
}

app.on('window-all-closed', () => {
  if (quitting) app.quit();
});

app.on('before-quit', () => {
  persistMainWindowState();
  db.flush();
  quitting = true;
  if (trayMenuPrewarmTimer) { clearTimeout(trayMenuPrewarmTimer); trayMenuPrewarmTimer = null; }
  if (trayPinTipTimer) { clearTimeout(trayPinTipTimer); trayPinTipTimer = null; }
  if (trayPinTipWin && !trayPinTipWin.isDestroyed()) { trayPinTipWin.destroy(); trayPinTipWin = null; }
});

app.on('will-quit', () => {
  // The timers would keep running against a closed database.
  if (reminderTimer) clearInterval(reminderTimer);
  // The blink timer would keep the icon changing after the tray is gone.
  if (trayAttention) trayAttention.stop();
  if (backupTimer) clearInterval(backupTimer);
  reminderTimer = null;
  backupTimer = null;
  globalShortcut.unregisterAll();
  db.close();
});

// The writes are deferred, so an unexpected failure has to reach the disk
// before the process goes away.
process.on('uncaughtException', (error) => {
  console.error('CyberGo: unexpected failure.', error);
  try {
    db.flush();
  } catch {
    // Nothing else can be done at this point.
  }
});

// A rejected promise that nobody waits for would otherwise disappear
// without a word, and the app would keep running in a half-done state.
process.on('unhandledRejection', (reason) => {
  console.error('CyberGo: a request that nobody waited for failed.', reason);
});

process.on('SIGINT', () => {
  db.flush();
  app.quit();
});

process.on('SIGTERM', () => {
  db.flush();
  app.quit();
});

// Win+Up / Win+Down are Windows gestures: the shell performs them and the key
// never reaches the app. A frameless window can be left out of them, so the
// same action runs here when the key does arrive, instead of doing nothing.
function applyWindowsSnapFallback(win: BrowserWindow, input: Electron.Input): boolean {
  if (input.type !== 'keyDown' || !input.meta) return false;
  if (input.alt || input.control || input.shift) return false;
  if (input.key !== 'Up' && input.key !== 'Down') return false;
  if (win.isDestroyed() || win.isFullScreen()) return false;
  if (!win.isMaximizable() && !win.isMinimizable()) return false;

  if (input.key === 'Up') {
    if (win.isMaximizable() && !win.isMaximized()) win.maximize();
  } else if (win.isMaximized()) {
    win.unmaximize();
  } else if (win.isMinimizable()) {
    win.minimize();
  }
  return true;
}

// Alt+F4 is the close shortcut even when the X leaves CyberGo in the tray.
app.on('browser-window-created', (_event, window) => {
  // Alt+Tab (or any other focus loss) swallows the Alt keyup, so a stale flag
  // would turn a later X click into an explicit quit.
  window.on('blur', () => {
    altHeld = false;
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Alt') altHeld = input.type !== 'keyUp';
    if (input.type === 'keyDown' && input.alt && input.key === 'F4') {
      event.preventDefault();
      // The quit is user-requested, so the close handler must not turn it into
      // a hide to the tray.
      quitting = true;
      db.flush();
      app.quit();
      return;
    }
    if (applyWindowsSnapFallback(window, input)) event.preventDefault();
  });
});
