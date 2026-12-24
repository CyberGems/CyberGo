import { contextBridge, ipcRenderer } from 'electron';
import type { AccessLogEntry, AppInfo, AuthMethod, Bootstrap, CsvResult, DisplayInfo, Group, Item, ItemDraft, PublicSettings, UpdateCheck, UpdateDownloadResult } from '../shared/types';

export interface CyberGoAPI {
  getBootstrap: () => Promise<Bootstrap>;
  getAppInfo: () => Promise<AppInfo>;
  checkUpdates: (force?: boolean) => Promise<UpdateCheck>;
  downloadUpdate: (tag: string) => Promise<UpdateDownloadResult>;
  cancelUpdateDownload: (tag: string) => Promise<boolean>;
  installUpdate: (tag: string) => Promise<{ ok: boolean; downloaded: boolean }>;
  onUpdateProgress: (cb: (tag: string, percent: number) => void) => () => void;
  openExternal: (url: string) => Promise<boolean>;
  starRepository: () => Promise<'starred' | 'opened'>;
  showTrayPinTip: () => Promise<boolean>;
  readClipboardText: () => Promise<string>;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  saveItem: (draft: ItemDraft) => Promise<Item>;
  deleteItem: (id: string) => Promise<void>;
  restoreItem: (id: string) => Promise<void>;
  purgeItem: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  completeItem: (id: string) => Promise<void>;
  saveGroup: (input: { id?: string; name: string; color: string }) => Promise<Group>;
  deleteGroup: (id: string) => Promise<void>;
  patchSettings: (patch: Partial<PublicSettings>) => Promise<PublicSettings>;
  listAccessLog: () => Promise<AccessLogEntry[]>;
  clearAccessLog: () => Promise<void>;
  setPassword: (password: string, hint: string, method: AuthMethod) => Promise<{ ok: true; recoveryCode: string } | { ok: false; error: string }>;
  changePassword: (current: string, next: string, hint: string, method: AuthMethod) => Promise<{ ok: true; recoveryCode: string } | { ok: false; error: string }>;
  removePassword: (current: string) => Promise<boolean>;
  unlock: (password: string) => Promise<'ok' | 'wrong' | 'wait'>;
  recover: (code: string, next: string, method: AuthMethod) => Promise<{ ok: true; recoveryCode: string } | { ok: false; error: string }>;
  lock: () => Promise<boolean>;
  dueReminders: () => Promise<Item[]>;
  showReminders: () => Promise<void>;
  toggleReminders: () => Promise<{ visible: boolean }>;
  onReminderVisibility: (cb: (visible: boolean) => void) => () => void;
  fitReminderWindow: (height: number) => Promise<boolean>;
  snooze: (id: string, minutes: number) => Promise<void>;
  snoozeTomorrow: (id: string) => Promise<void>;
  dismiss: (id: string) => Promise<void>;
  dismissAll: () => Promise<void>;
  setAlwaysOnTop: (value: boolean) => Promise<void>;
  openItem: (id: string) => Promise<void>;
  soundPath: () => Promise<string>;
  pickSound: () => Promise<string | null>;
  clearSound: () => Promise<void>;
  backupNow: () => Promise<string>;
  listBackups: () => Promise<{ name: string; createdAt: string; bytes: number }[]>;
  restoreBackup: (name: string) => Promise<boolean>;
  openDataFolder: () => Promise<string>;
  exportCsv: () => Promise<boolean>;
  importCsv: () => Promise<CsvResult | null>;
  importIcs: () => Promise<CsvResult | null>;
  listDisplays: () => Promise<DisplayInfo[]>;
  previewReminders: (placement?: Partial<Pick<PublicSettings, 'reminderDisplayId' | 'reminderDisplayBounds' | 'reminderPosition'>>) => Promise<boolean>;
  onDataChanged: (cb: () => void) => () => void;
  onQuickAddFocus: (cb: () => void) => () => void;
  onReminderUpdate: (cb: (payload: { sound: boolean; pulseIds: string[] }) => void) => () => void;
  onReminderPreview: (cb: (payload: { items: Item[]; settings: PublicSettings }) => void) => () => void;
  onOpenItem: (cb: (id: string) => void) => () => void;
  onMaximized: (cb: (value: boolean) => void) => () => void;
  onUpdatesStatus: (cb: (result: UpdateCheck) => void) => () => void;
  onWindowVisibility: (cb: (visible: boolean) => void) => () => void;
  onConfirmFirstClose: (cb: () => void) => () => void;
  onOpenAbout: (cb: () => void) => () => void;
  onOpenShortcuts: (cb: () => void) => () => void;
  onCheckUpdates: (cb: () => void) => () => void;
  respondFirstClose: (action: 'tray' | 'quit', remember: boolean) => Promise<boolean>;
}

const api: CyberGoAPI = {
  getBootstrap: () => ipcRenderer.invoke('bootstrap:get'),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  checkUpdates: (force?: boolean) => ipcRenderer.invoke('updates:check', force),
  downloadUpdate: (tag) => ipcRenderer.invoke('updates:download', tag),
  cancelUpdateDownload: (tag) => ipcRenderer.invoke('updates:cancel', tag),
  installUpdate: (tag) => ipcRenderer.invoke('updates:install', tag),
  onUpdateProgress: (cb) => {
    const listener = (_event: unknown, tag: string, percent: number) => cb(tag, percent);
    ipcRenderer.on('updates:progress', listener);
    return () => ipcRenderer.removeListener('updates:progress', listener);
  },
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  starRepository: () => ipcRenderer.invoke('github:star'),
  showTrayPinTip: () => ipcRenderer.invoke('tray:show-pin-tip'),
  readClipboardText: () => ipcRenderer.invoke('clipboard:read-text'),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  saveItem: (draft) => ipcRenderer.invoke('items:save', draft),
  deleteItem: (id) => ipcRenderer.invoke('items:delete', id),
  restoreItem: (id) => ipcRenderer.invoke('items:restore', id),
  purgeItem: (id) => ipcRenderer.invoke('items:purge', id),
  emptyTrash: () => ipcRenderer.invoke('items:empty-trash'),
  completeItem: (id) => ipcRenderer.invoke('items:complete', id),
  saveGroup: (input) => ipcRenderer.invoke('groups:save', input),
  deleteGroup: (id) => ipcRenderer.invoke('groups:delete', id),
  patchSettings: (patch) => ipcRenderer.invoke('settings:patch', patch),
  listAccessLog: () => ipcRenderer.invoke('access-log:list'),
  clearAccessLog: () => ipcRenderer.invoke('access-log:clear'),
  setPassword: (password, hint, method) => ipcRenderer.invoke('auth:set', password, hint, method),
  changePassword: (current, next, hint, method) => ipcRenderer.invoke('auth:change', current, next, hint, method),
  removePassword: (current) => ipcRenderer.invoke('auth:remove', current),
  unlock: (password) => ipcRenderer.invoke('auth:unlock', password),
  recover: (code, next, method) => ipcRenderer.invoke('auth:recover', code, next, method),
  lock: () => ipcRenderer.invoke('auth:lock'),
  dueReminders: () => ipcRenderer.invoke('reminders:due'),
  showReminders: () => ipcRenderer.invoke('reminders:show'),
  toggleReminders: () => ipcRenderer.invoke('reminders:toggle'),
  onReminderVisibility: (cb) => {
    const listener = (_e: unknown, payload: { visible: boolean }) => cb(payload.visible);
    ipcRenderer.on('reminder:visibility', listener);
    return () => ipcRenderer.removeListener('reminder:visibility', listener);
  },
  fitReminderWindow: (height: number) => ipcRenderer.invoke('reminders:fit-window', height),
  snooze: (id, minutes) => ipcRenderer.invoke('reminders:snooze', id, minutes),
  snoozeTomorrow: (id) => ipcRenderer.invoke('reminders:tomorrow', id),
  dismiss: (id) => ipcRenderer.invoke('reminders:dismiss', id),
  dismissAll: () => ipcRenderer.invoke('reminders:dismiss-all'),
  setAlwaysOnTop: (value) => ipcRenderer.invoke('reminders:always-on-top', value),
  openItem: (id) => ipcRenderer.invoke('reminders:open-item', id),
  soundPath: () => ipcRenderer.invoke('sound:path'),
  pickSound: () => ipcRenderer.invoke('sound:pick'),
  clearSound: () => ipcRenderer.invoke('sound:clear'),
  backupNow: () => ipcRenderer.invoke('backup:now'),
  listBackups: () => ipcRenderer.invoke('backup:list'),
  restoreBackup: (name) => ipcRenderer.invoke('backup:restore', name),
  openDataFolder: () => ipcRenderer.invoke('data:open-folder'),
  exportCsv: () => ipcRenderer.invoke('csv:export'),
  importCsv: () => ipcRenderer.invoke('csv:import'),
  importIcs: () => ipcRenderer.invoke('ics:import'),
  listDisplays: () => ipcRenderer.invoke('displays:list'),
  previewReminders: (placement) => ipcRenderer.invoke('reminders:preview', placement),
  onDataChanged: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('data:changed', listener);
    return () => ipcRenderer.removeListener('data:changed', listener);
  },
  onReminderUpdate: (cb) => {
    const listener = (_e: unknown, payload: { sound: boolean; pulseIds: string[] }) => cb(payload);
    ipcRenderer.on('reminder:update', listener);
    return () => ipcRenderer.removeListener('reminder:update', listener);
  },
  onReminderPreview: (cb) => {
    const listener = (_e: unknown, payload: { items: Item[]; settings: PublicSettings }) => cb(payload);
    ipcRenderer.on('reminder:preview', listener);
    return () => ipcRenderer.removeListener('reminder:preview', listener);
  },
  onOpenItem: (cb) => {
    const listener = (_e: unknown, id: string) => cb(id);
    ipcRenderer.on('open-item', listener);
    return () => ipcRenderer.removeListener('open-item', listener);
  },
  onQuickAddFocus: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('quick-add:focus', listener);
    return () => ipcRenderer.removeListener('quick-add:focus', listener);
  },
  onMaximized: (cb) => {
    const listener = (_e: unknown, value: boolean) => cb(value);
    ipcRenderer.on('window:maximized', listener);
    return () => ipcRenderer.removeListener('window:maximized', listener);
  },
  onUpdatesStatus: (cb) => {
    const listener = (_e: unknown, result: UpdateCheck) => cb(result);
    ipcRenderer.on('updates:status', listener);
    return () => ipcRenderer.removeListener('updates:status', listener);
  },
  onWindowVisibility: (cb) => {
    const listener = (_e: unknown, visible: boolean) => cb(visible);
    ipcRenderer.on('window:visibility', listener);
    return () => ipcRenderer.removeListener('window:visibility', listener);
  },
  onConfirmFirstClose: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('confirm-first-close', listener);
    return () => ipcRenderer.removeListener('confirm-first-close', listener);
  },
  onOpenAbout: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-about', listener);
    return () => ipcRenderer.removeListener('open-about', listener);
  },
  onOpenShortcuts: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-shortcuts', listener);
    return () => ipcRenderer.removeListener('open-shortcuts', listener);
  },
  onCheckUpdates: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-check-updates', listener);
    return () => ipcRenderer.removeListener('open-check-updates', listener);
  },
  respondFirstClose: (action, remember) => ipcRenderer.invoke('first-close-choice', action, remember),
};

contextBridge.exposeInMainWorld('cyberGoAPI', api);
