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
const modalKeys = read("src/components/ModalKeys.tsx");
const dialog = read("src/components/Dialog.tsx");
const palette = read("src/components/CommandPalette.tsx");
const itemModal = read("src/components/ItemModal.tsx");
const settingsModal = read("src/components/SettingsModal.tsx");
const titleBar = read("src/components/TitleBar.tsx");
const main = read("electron/main.ts");

const INVENTORY = [
  { chord: "Ctrl+K", scope: "open command palette", source: app, anchors: ["event.key.toLowerCase() === 'k'", "setPaletteOpen(true)"] },
  { chord: "F1", scope: "open About (suite convention)", source: app, anchors: ["event.key === 'F1'", "openAbout()"] },
  { chord: "Arrows", scope: "list selection movement", source: listSelection, anchors: ["event.key === 'ArrowDown' || event.key === 'ArrowUp'", "node?.focus()"] },
  { chord: "Space", scope: "toggle focused row in selection", source: listSelection, anchors: ["event.key === ' '", "select(focused, true, false)"] },
  { chord: "Ctrl+A", scope: "select all / clear selection", source: listSelection, anchors: ["event.key.toLowerCase() === 'a'", "current.length === ids.length ? [] : ids"] },
  { chord: "Delete", scope: "delete selection (confirm owned by App)", source: listSelection, anchors: ["event.key === 'Delete' || event.key === 'Backspace'", "onDelete()"] },
  { chord: "Escape/Enter", scope: "modal stack resolves topmost handler", source: modalKeys, anchors: ["resolveModalHandler(entries, 'esc')", "enterTargetHandlesItself"] },
  { chord: "Tab trap", scope: "dialog focus trap and opener restore", source: dialog, anchors: ["focusSafely(opener)", "active === last"] },
  { chord: "Arrows/Escape", scope: "command palette highlight and close", source: palette, anchors: ["moveActive(active + 1, onRow)", "esc: onClose"] },
  { chord: "Enter", scope: "item form save", source: itemModal, anchors: ["enter: canSave ? () => void save() : undefined"] },
  { chord: "Ctrl+F (settings search)", scope: "focus the settings search field", source: settingsModal, anchors: ["event.key.toLowerCase() === 'f'", "searchInputRef.current?.select()"] },
  { chord: "Escape (settings search)", scope: "clear the query before closing", source: settingsModal, anchors: ["if (searchActive)", "setQuery('');"] },
  { chord: "Alt+M", scope: "titlebar menu toggle", source: titleBar, anchors: ["event.key.toLowerCase() !== 'm'", "setMenuOpen((prev) => {"] },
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
