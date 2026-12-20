// Static keyboard inventory guard (suite Keyboard Everywhere, layer 1).
// Pins the documented local shortcuts to their dispatch sites, scans for
// same-line two-positive-modifier chords (reserved for system-wide hotkeys;
// negated guards are the compliant shape and are stripped), and enumerates
// the global shortcut registration wiring. Runtime behaviour is covered by
// scripts/e2e-keyboard.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const app = read("src/App.tsx");
const listSelection = read("src/hooks/useListSelection.ts");
const contextMenu = read("src/lib/contextMenu.ts");
const textContextMenu = read("src/components/TextContextMenu.tsx");
const modalKeys = read("src/components/ModalKeys.tsx");
const dialog = read("src/components/Dialog.tsx");
const palette = read("src/components/CommandPalette.tsx");
const itemModal = read("src/components/ItemModal.tsx");
const itemTable = read("src/components/ItemTable.tsx");
const calendarView = read("src/components/CalendarView.tsx");
const quickAdd = read("src/components/QuickAdd.tsx");
const settingsModal = read("src/components/SettingsModal.tsx");
const titleBar = read("src/components/TitleBar.tsx");
const shortcutsModal = read("src/components/ShortcutsModal.tsx");
const shortcutsSheet = read("src/lib/shortcutsSheet.ts");
const preload = read("electron/preload.ts");
const trayMenu = read("public/tray/tray-menu.js");
const main = read("electron/main.ts");

const INVENTORY = [
  { chord: "Ctrl+/", scope: "open the keyboard shortcuts sheet", source: app, anchors: ["event.key === '/'", "setShortcutsOpen(true)"] },
  { chord: "Ctrl+K", scope: "open command palette", source: app, anchors: ["event.key.toLowerCase() === 'k'", "setPaletteOpen(true)"] },
  { chord: "F1", scope: "open About (suite convention)", source: app, anchors: ["event.key === 'F1'", "openAbout()"] },
  { chord: "Arrows", scope: "list selection movement", source: listSelection, anchors: ["event.key === 'ArrowDown' || event.key === 'ArrowUp'", "node?.focus()"] },
  { chord: "Space", scope: "toggle focused row in selection", source: listSelection, anchors: ["event.key === ' '", "select(focused, true, false)"] },
  { chord: "Ctrl+A", scope: "select all / clear selection", source: listSelection, anchors: ["event.key.toLowerCase() === 'a'", "current.length === ids.length ? [] : ids"] },
  { chord: "Delete", scope: "delete selection (confirm owned by App)", source: listSelection, anchors: ["event.key === 'Delete' || event.key === 'Backspace'", "onDelete()"] },
  { chord: "Shift+F10 / Menu", scope: "open the item or reminder context menu on the focused row", source: listSelection, anchors: ["contextMenu && row", "openContextMenuFromKey(event, row)"] },
  { chord: "Shift+F10 / Menu", scope: "open the calendar item context menu", source: calendarView, anchors: ["onKeyDown={handleContextMenuKey}", "openContextMenuFromKey(event, event.currentTarget)"] },
  { chord: "Shift+F10 / Menu", scope: "open the editable field context menu", source: textContextMenu, anchors: ["isContextMenuKey(event)", "openAt(target, rect.left"] },
  { chord: "Shift+F10 / Menu", scope: "context menu key recognition", source: contextMenu, anchors: ["event.key === 'ContextMenu'", "event.shiftKey && event.key === 'F10'"] },
  { chord: "←/→", scope: "resize the focused table column", source: itemTable, anchors: ["event.key !== 'ArrowLeft' && event.key !== 'ArrowRight'", "setColumnWidth(index, widthsRef.current[index] + delta)"] },
  { chord: "Escape/Enter", scope: "modal stack resolves topmost handler", source: modalKeys, anchors: ["resolveModalHandler(entries, 'esc')", "enterTargetHandlesItself"] },
  { chord: "Tab trap", scope: "dialog focus trap and opener restore", source: dialog, anchors: ["focusSafely(opener)", "active === last"] },
  { chord: "Arrows/Escape", scope: "command palette highlight and close", source: palette, anchors: ["moveActive(active + 1, onRow)", "esc: onClose"] },
  { chord: "Enter", scope: "item form save", source: itemModal, anchors: ["enter: canSave ? () => void save() : undefined"] },
  { chord: "Arrows", scope: "calendar day navigation", source: calendarView, anchors: ["event.key === 'ArrowLeft' ? -1", "focusCell(next)"] },
  { chord: "Enter/Space", scope: "create an item on the focused calendar day", source: calendarView, anchors: ["event.key === 'Enter' || event.key === ' '", "onNewDay(day)"] },
  { chord: "Enter", scope: "quick capture creates the item", source: quickAdd, anchors: ["event.key === 'Enter' && !event.shiftKey", "void commit(null)"] },
  { chord: "Ctrl+F (settings search)", scope: "focus the settings search field", source: settingsModal, anchors: ["event.key.toLowerCase() === 'f'", "searchInputRef.current?.select()"] },
  { chord: "Escape (settings search)", scope: "clear the query before closing", source: settingsModal, anchors: ["if (searchActive)", "setQuery('');"] },
  { chord: "Arrows (tint)", scope: "choose a tint radio option", source: settingsModal, anchors: ["onKeyDown={tintRadioKeys}"] },
  { chord: "Alt+M", scope: "titlebar menu toggle", source: titleBar, anchors: ["event.key.toLowerCase() !== 'm'", "setMenuOpen((prev) => {"] },
  { chord: "Arrows/Escape (tray menu)", scope: "tray menu navigation and close", source: trayMenu, anchors: ["e.key === 'ArrowDown' || e.key === 'ArrowUp'", "closeFlyoutAndReturnFocus()"] },
];

test("every documented local shortcut still exists at its dispatch site", () => {
  const missing = [];
  for (const entry of INVENTORY) {
    for (const anchor of entry.anchors) {
      if (!entry.source.includes(anchor)) {
        missing.push(`${entry.chord} (${entry.scope}): missing anchor "${anchor}"`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test("no local handler requires two positive modifiers on one line", () => {
  const violations = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
        fs.readFileSync(full, "utf8")
          .split(/\r?\n/)
          .forEach((line, index) => {
            const positives = line.replace(/!(?:event|e)\.(?:ctrlKey|altKey|shiftKey|metaKey)/g, "");
            if (/(?:ctrlKey|altKey|metaKey|shiftKey)\s*&&\s*(?:ctrlKey|altKey|metaKey|shiftKey)/.test(positives)) {
              violations.push(`${path.relative(root, full)}:${index + 1}: ${line.trim()}`);
            }
          });
      }
    }
  };
  walk(path.join(root, "src"));
  walk(path.join(root, "electron"));
  assert.deepEqual(violations, []);
});

test("global shortcut registration wiring stays enumerated", () => {
  for (const anchor of [
    "globalShortcut.register('Alt+G'",
    "globalShortcut.unregisterAll()",
  ]) {
    assert.ok(main.includes(anchor), `main.ts missing global shortcut anchor "${anchor}"`);
  }
});

test("keyboard shortcuts sheet wiring stays pinned", () => {
  const pinned = [
    ["title bar Help entry", titleBar, [
      "onOpenShortcuts",
      "labels.keyboardShortcuts",
      "shortcut: 'Ctrl+/'",
      "document.getElementById('more-menu-button')?.focus()",
      "aria-keyshortcuts={row.keyShortcuts}",
    ]],
    ["main window state and shortcut", app, [
      "const [shortcutsOpen, setShortcutsOpen] = useState(false)",
      "api.onOpenShortcuts(openShortcuts)",
      "<ShortcutsModal copy={copy}",
    ]],
    ["modal dialog semantics and shared trap", shortcutsModal, [
      "DialogPanel",
      "onBackdropMouseDown={onClose}",
      "useModalKeys(true",
      "data-focus",
      "aria-label={copy.close}",
      "searchLabel",
    ]],
    ["tray action and IPC", main, [
      "action === 'shortcuts'",
      "webContents.send('open-shortcuts')",
    ]],
    ["preload bridge", preload, [
      "onOpenShortcuts:",
      "ipcRenderer.on('open-shortcuts'",
    ]],
    ["tray menu entry", trayMenu, [
      "action: 'shortcuts'",
      "label: t('keyboardShortcuts')",
    ]],
  ];
  for (const [label, source, anchors] of pinned) {
    for (const anchor of anchors) {
      assert.ok(source.includes(anchor), `${label} missing anchor "${anchor}"`);
    }
  }
});

test("shortcuts sheet entries have labels in every shipped catalog", () => {
  const registry = JSON.parse(read("shared/languages.json"));
  const codes = Object.keys(registry.languages);
  const entryIds = [...shortcutsSheet.matchAll(/\{ id: '([^']+)', chords:/g)].map((match) => match[1]);
  const groupIds = [...shortcutsSheet.matchAll(/^ {4}id: '([^']+)',$/gm)].map((match) => match[1]);
  assert.ok(entryIds.length > 20, `expected the sheet to declare entries, found ${entryIds.length}`);
  assert.ok(groupIds.length >= 8, `expected the sheet to declare groups, found ${groupIds.length}`);
  assert.deepEqual(new Set(entryIds).size, entryIds.length, "shortcut sheet has duplicate entry ids");
  assert.deepEqual(new Set(groupIds).size, groupIds.length, "shortcut sheet has duplicate group ids");
  const catalogs = Object.fromEntries(codes.map((code) => [code, JSON.parse(read(`src/i18n/locales/${code}.json`))]));
  const reference = catalogs[registry.defaultLanguage];
  for (const code of codes) {
    const catalog = catalogs[code];
    assert.ok(typeof catalog.keyboardShortcuts === "string" && catalog.keyboardShortcuts.trim(), `${code}.json missing keyboardShortcuts`);
    assert.ok(typeof catalog.tray?.keyboardShortcuts === "string" && catalog.tray.keyboardShortcuts.trim(), `${code}.json missing tray.keyboardShortcuts`);
    const sheet = catalog.shortcutsSheet;
    assert.ok(sheet, `${code}.json missing shortcutsSheet`);
    for (const field of ["title", "subtitle", "searchPlaceholder", "searchLabel", "noResults"]) {
      assert.ok(typeof sheet[field] === "string" && sheet[field].trim(), `${code}.json missing shortcutsSheet.${field}`);
    }
    for (const id of entryIds) {
      assert.ok(typeof sheet.items?.[id] === "string" && sheet.items[id].trim(), `${code}.json missing shortcutsSheet.items.${id}`);
    }
    for (const id of groupIds) {
      assert.ok(typeof sheet.groups?.[id] === "string" && sheet.groups[id].trim(), `${code}.json missing shortcutsSheet.groups.${id}`);
    }
    if (code !== registry.defaultLanguage) {
      for (const field of ["title", "subtitle", "searchPlaceholder", "searchLabel", "noResults"]) {
        assert.notEqual(sheet[field], reference.shortcutsSheet[field], `${code}.json leaves shortcutsSheet.${field} in English`);
      }
    }
  }
});
