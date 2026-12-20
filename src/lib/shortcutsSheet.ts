import type { Copy } from '../i18n';

/**
 * Single source for the in-app keyboard shortcuts sheet.
 *
 * Every row points at a label under `shortcutsSheet.items` and every group at
 * a heading under `shortcutsSheet.groups` in the six shipped catalogs. The
 * chords mirror the handlers that actually run them: `src/App.tsx`,
 * `src/components/TitleBar.tsx`, `src/components/CommandPalette.tsx`,
 * `src/components/CalendarView.tsx`, `src/components/QuickAdd.tsx`,
 * `src/components/SettingsModal.tsx`, `src/hooks/useListSelection.ts`,
 * `src/components/ItemTable.tsx`, `src/components/Dialog.tsx`,
 * `src/components/ModalKeys.tsx`, `electron/main.ts` and
 * `public/tray/tray-menu.js`, pinned by `tests/keyboard-inventory.checks.mjs`.
 */
export type ShortcutGroupId = keyof Copy['shortcutsSheet']['groups'];
export type ShortcutItemId = keyof Copy['shortcutsSheet']['items'];

export interface ShortcutSheetEntry {
  id: ShortcutItemId;
  /** One or more equivalent chords for the action, rendered as key chips. */
  chords: string[];
}

export interface ShortcutSheetGroup {
  id: ShortcutGroupId;
  entries: ShortcutSheetEntry[];
}

export const SHORTCUTS_SHEET: ShortcutSheetGroup[] = [
  {
    id: 'general',
    entries: [
      { id: 'openSheet', chords: ['Ctrl+/'] },
      { id: 'commandPalette', chords: ['Ctrl+K'] },
      { id: 'moreMenu', chords: ['Alt+M'] },
      { id: 'about', chords: ['F1'] },
    ],
  },
  {
    id: 'global',
    entries: [
      { id: 'quickCapture', chords: ['Alt+G'] },
    ],
  },
  {
    id: 'list',
    entries: [
      { id: 'listMove', chords: ['↑', '↓'] },
      { id: 'listExtend', chords: ['Shift+↑', 'Shift+↓'] },
      { id: 'listToggle', chords: ['Space'] },
      { id: 'listOpen', chords: ['Enter'] },
      { id: 'listSelectAll', chords: ['Ctrl+A'] },
      { id: 'listDelete', chords: ['Delete', 'Backspace'] },
      { id: 'listResizeColumn', chords: ['←', '→'] },
      { id: 'listContextMenu', chords: ['Shift+F10', 'Menu'] },
    ],
  },
  {
    id: 'palette',
    entries: [
      { id: 'paletteMove', chords: ['↑', '↓'] },
      { id: 'paletteFirstLast', chords: ['Home', 'End'] },
      { id: 'paletteRun', chords: ['Enter'] },
      { id: 'paletteClose', chords: ['Esc'] },
    ],
  },
  {
    id: 'calendar',
    entries: [
      { id: 'calendarMove', chords: ['←', '→', '↑', '↓'] },
      { id: 'calendarCreate', chords: ['Enter', 'Space'] },
    ],
  },
  {
    id: 'quickAdd',
    entries: [
      { id: 'quickAddCreate', chords: ['Enter'] },
    ],
  },
  {
    id: 'reminders',
    entries: [
      { id: 'remindersMove', chords: ['↑', '↓'] },
      { id: 'remindersExtend', chords: ['Shift+↑', 'Shift+↓'] },
      { id: 'remindersToggle', chords: ['Space'] },
      { id: 'remindersOpen', chords: ['Enter'] },
      { id: 'remindersDismiss', chords: ['Delete', 'Backspace'] },
      { id: 'remindersSelectAll', chords: ['Ctrl+A'] },
      { id: 'remindersCloseMenu', chords: ['Esc'] },
      { id: 'remindersContextMenu', chords: ['Shift+F10', 'Menu'] },
    ],
  },
  {
    id: 'settings',
    entries: [
      { id: 'settingsSearch', chords: ['Ctrl+F'] },
      { id: 'settingsEscape', chords: ['Esc'] },
      { id: 'settingsTint', chords: ['←', '→', '↑', '↓'] },
    ],
  },
  {
    id: 'dialogs',
    entries: [
      { id: 'dialogConfirm', chords: ['Enter'] },
      { id: 'dialogCancel', chords: ['Esc'] },
      { id: 'dialogFocus', chords: ['Tab', 'Shift+Tab'] },
    ],
  },
  {
    id: 'tray',
    entries: [
      { id: 'trayMove', chords: ['↑', '↓'] },
      { id: 'trayFlyout', chords: ['←', '→'] },
      { id: 'trayClose', chords: ['Esc'] },
    ],
  },
];
