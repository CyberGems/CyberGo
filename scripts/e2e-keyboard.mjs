// Keyboard-only end-to-end test for CyberGo (Electron + React).
//
// Drives the real built app over a throwaway profile with Playwright real key
// events and asserts final state: the welcome wizard walked by keyboard,
// three items created through the item form by keyboard and proven in
// cybergo.db, list arrow/Space/Ctrl+A selection, the Shift+F10 item and
// field context menus with arrow navigation and focus return, Delete confirm
// cancelled with Escape, Ctrl+K palette filtering with arrow highlight movement and
// Enter-to-open, Ctrl+F-free search filter/clear, the item modal cancelled
// with Escape without persisting, Settings Tab trap with Escape opener
// restore, and F1 About open/close. Mouse is used only to position focus
// (setup); every asserted action is a key event.
//
// Usage: node scripts/e2e-keyboard.mjs [--keep-profile]
// Requires a built app: npm run build
import { _electron as electron } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(import.meta.dirname, "..");
const PROFILE_PREFIX = "cybergo-keyboard-e2e-";
const DB_FILE = "cybergo.db";
const keepProfile = process.argv.includes("--keep-profile");
const TAG = crypto.randomUUID().slice(0, 6);
const TITLES = [`Keyboard Alpha ${TAG}`, `Keyboard Beta ${TAG}`, `Keyboard Gamma ${TAG}`];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(check, message, timeoutMs = 30000) {
  const started = Date.now();
  for (;;) {
    const value = await Promise.resolve()
      .then(() => check())
      .catch(() => null);
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

function createProfile() {
  return fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
}

function readItems(profile) {
  const file = path.join(profile, DB_FILE);
  if (!fs.existsSync(file)) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare("SELECT id, kind, title FROM items ORDER BY created_at ASC").all();
  } finally {
    db.close();
  }
}

function pinLanguage(profile, lang = "en") {
  const db = new DatabaseSync(path.join(profile, DB_FILE));
  try {
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run("language", lang);
  } finally {
    db.close();
  }
}

async function launchApp(profile) {
  assert(
    fs.existsSync(path.join(ROOT, "dist-electron", "main.js")),
    "dist-electron/main.js is missing. Build first: npm run build",
  );
  const env = { ...process.env, CYBERGO_USER_DATA_DIR: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: [ROOT], env });
  const page = await waitFor(() => {
    const found = app
      .windows()
      .find((w) => !w.isClosed() && w.url().includes("index.html") && !w.url().includes("tray"));
    return found ? { page: found } : null;
  }, "the main agenda window").then((result) => result.page);
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
}

async function waitForAgenda(page) {
  await page.locator('input[aria-label="Search"]').waitFor({ state: "visible", timeout: 40000 });
  await page.getByRole("button", { name: "New", exact: true }).waitFor({ state: "visible", timeout: 40000 });
}

/** Positions focus on an element (setup only) and proves it landed. */
async function focusElement(page, locator, label) {
  const handle = await locator.elementHandle();
  assert(handle, `element not found for focus: ${label}`);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.evaluate((el) => el.focus(), handle).catch(() => {});
    const ok = await page.evaluate((el) => document.activeElement === el, handle).catch(() => false);
    if (ok) return handle;
    await page.waitForTimeout(200);
  }
  throw new Error(`setup focus never landed: ${label}`);
}

const selectedRowTitles = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".row[aria-current='true']")].map((r) => r.textContent ?? ""),
  );

async function removeProfile(profile) {
  if (keepProfile) {
    console.log(`Profile kept at ${profile}`);
    return;
  }
  const started = Date.now();
  for (;;) {
    try {
      fs.rmSync(profile, { recursive: true, force: true });
      return;
    } catch (error) {
      if (Date.now() - started > 15000) {
        console.warn(`Could not remove the test profile at ${profile}: ${error.message}`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

async function screenshotOnFailure(page) {
  try {
    const dir = path.join(ROOT, "test-results");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `keyboard-failure-${Date.now()}.png`);
    await page.screenshot({ path: file });
    console.error(`Failure screenshot: ${file}`);
  } catch {
    /* the original error is the report */
  }
}

async function main() {
  const profile = createProfile();
  let app = null;
  try {
    let page;

    // First launch creates the schema; pin English and relaunch.
    ({ app, page } = await launchApp(profile));
    await waitFor(() => fs.existsSync(path.join(profile, DB_FILE)), "the database to be created");
    await app.close();
    app = null;
    pinLanguage(profile);
    ({ app, page } = await launchApp(profile));

    try {
      const appDataDir = await app.evaluate(({ app: electronApp }) => electronApp.getPath("userData"));
      assert(
        path.resolve(appDataDir).toLowerCase() === path.resolve(profile).toLowerCase(),
        `The app opened ${appDataDir} instead of the isolated profile ${profile}`,
      );

      // Welcome wizard by keyboard: Enter on Next twice, then Get started.
      const wizard = page.locator('[role="dialog"]').first();
      if (await wizard.isVisible().catch(() => false)) {
        for (const name of ["Next", "Next", "Get started"]) {
          const btn = wizard.getByRole("button", { name, exact: true });
          await focusElement(page, btn, `wizard ${name}`);
          await page.keyboard.press("Enter");
          await page.waitForTimeout(400);
        }
        await wizard.waitFor({ state: "hidden", timeout: 20000 }).catch(() => {});
      }
      await waitForAgenda(page);
      console.log("[keyboard-e2e] welcome wizard completed by keyboard");

      // Create three items through the form by keyboard alone.
      const newButton = page.getByRole("button", { name: "New", exact: true });
      for (const title of TITLES) {
        await focusElement(page, newButton, "New button");
        await page.keyboard.press("Enter");
        const modal = page.locator('[role="dialog"]').last();
        await modal.waitFor({ state: "visible", timeout: 20000 });
        const titleInput = modal.locator("input[data-focus]");
        await waitFor(async () => {
          const handle = await titleInput.elementHandle();
          return page.evaluate((el) => document.activeElement === el, handle);
        }, "the title field to take focus in the item form");
        await page.keyboard.type(title, { delay: 20 });
        await page.keyboard.press("Enter");
        await modal.waitFor({ state: "hidden", timeout: 20000 });
        const stored = await waitFor(
          () => readItems(profile).find((row) => row.title === title),
          `the item "${title}" to reach cybergo.db`,
        );
        assert(stored?.id, `stored item ${title} has no id`);
      }
      assert(readItems(profile).length === 3, "three items should be stored");
      console.log("[keyboard-e2e] three items created from the keyboard and persisted");

      // List selection: arrows move, Space marks, Ctrl+A selects all/clears.
      const rowFor = (title) => page.locator(".row[data-id]", { hasText: title }).first();
      await focusElement(page, rowFor(TITLES[0]), "first row");
      assert((await selectedRowTitles(page)).length === 0, "no row should be selected yet");
      // With an empty selection the first ArrowDown lands on the first row.
      await page.keyboard.press("ArrowDown");
      await waitFor(
        async () => (await selectedRowTitles(page)).some((t) => t.includes(TITLES[0])),
        "ArrowDown to select the first item",
      );
      await page.keyboard.press("ArrowDown");
      await waitFor(
        async () => (await selectedRowTitles(page)).some((t) => t.includes(TITLES[1])),
        "ArrowDown to select the second item",
      );
      await page.keyboard.press("ArrowDown");
      await waitFor(
        async () => (await selectedRowTitles(page)).some((t) => t.includes(TITLES[2])),
        "ArrowDown to select the third item",
      );
      await page.keyboard.press("ArrowUp");
      await waitFor(
        async () => (await selectedRowTitles(page)).some((t) => t.includes(TITLES[1])),
        "ArrowUp to select the second item again",
      );
      await page.keyboard.press("Control+a");
      await waitFor(
        async () => (await selectedRowTitles(page)).length === 3,
        "Ctrl+A to select all items",
      );
      await page.keyboard.press("Control+a");
      await waitFor(
        async () => (await selectedRowTitles(page)).length === 0,
        "Ctrl+A again to clear the selection",
      );
      console.log("[keyboard-e2e] list arrows and Ctrl+A selection verified");

      // Context menu by keyboard: Shift+F10 opens it on the focused row,
      // ArrowDown moves inside it, Escape closes and returns focus to the row.
      await focusElement(page, rowFor(TITLES[1]), "second row before context menu");
      await page.keyboard.press("Shift+F10");
      const itemMenu = page.locator(".item-context-menu");
      await itemMenu.waitFor({ state: "visible", timeout: 10000 });
      const focusedMenuText = () =>
        page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      const firstMenuText = await focusedMenuText();
      assert(firstMenuText.length > 0, "the item context menu should focus its first command");
      await page.keyboard.press("ArrowDown");
      await waitFor(
        async () => (await focusedMenuText()) !== firstMenuText,
        "ArrowDown to move focus in the item context menu",
      );
      await page.keyboard.press("Escape");
      await itemMenu.waitFor({ state: "hidden", timeout: 10000 });
      const menuRowHandle = await rowFor(TITLES[1]).elementHandle();
      await waitFor(
        () => page.evaluate((el) => document.activeElement === el, menuRowHandle),
        "focus to return to the row after closing the context menu",
      );
      console.log("[keyboard-e2e] Shift+F10 item context menu, arrow navigation and focus return verified");

      // Delete asks first: Delete opens the confirm, Escape cancels it.
      // Delete acts on the selection, so mark the focused row with Space.
      await focusElement(page, rowFor(TITLES[2]), "third row");
      await page.keyboard.press("Space");
      await waitFor(
        async () => (await selectedRowTitles(page)).some((t) => t.includes(TITLES[2])),
        "Space to select the focused row",
      );
      await page.keyboard.press("Delete");
      const confirmDialog = page.locator('[role="dialog"]').last();
      await confirmDialog.waitFor({ state: "visible", timeout: 15000 });
      await page.keyboard.press("Escape");
      await confirmDialog.waitFor({ state: "hidden", timeout: 15000 });
      assert(
        readItems(profile).some((row) => row.title === TITLES[2]),
        "Escape-cancelled delete must keep the item in the database",
      );
      console.log("[keyboard-e2e] Delete confirm cancelled with Escape, item kept");

      // Search: typing filters, clearing restores all rows.
      const search = page.locator('input[aria-label="Search"]');
      await focusElement(page, search, "search field");
      await page.keyboard.type("Alpha", { delay: 30 });
      await waitFor(
        async () => (await page.locator(".row[data-id]").count()) === 1,
        "search to filter to the Alpha item",
      );
      await page.keyboard.press("Control+a");
      await page.keyboard.press("Backspace");
      await waitFor(
        async () => (await page.locator(".row[data-id]").count()) === 3,
        "clearing the search to restore all rows",
      );
      console.log("[keyboard-e2e] search filtered and cleared back to all rows");

      // Editable field menu by keyboard: Shift+F10 opens it on the focused
      // search field, Escape closes it and returns focus to the field.
      await focusElement(page, search, "search field before context menu");
      await page.keyboard.press("Shift+F10");
      const fieldMenu = page.locator('.text-context-menu[aria-label="Context menu"]');
      await fieldMenu.waitFor({ state: "visible", timeout: 10000 });
      assert(
        (await page.evaluate(() => document.activeElement?.getAttribute("role") ?? null)) === "menuitem",
        "the field context menu should focus its first enabled command",
      );
      await page.keyboard.press("Escape");
      await fieldMenu.waitFor({ state: "hidden", timeout: 10000 });
      const searchHandle = await search.elementHandle();
      await waitFor(
        () => page.evaluate((el) => document.activeElement === el, searchHandle),
        "focus to return to the search field after closing its context menu",
      );
      console.log("[keyboard-e2e] Shift+F10 field context menu and focus return verified");

      // Command palette: Ctrl+K, filter by the common tag, arrows move the
      // highlight, Escape closes; then reopen and Enter opens an item.
      await focusElement(page, rowFor(TITLES[0]), "first row before palette");
      await page.keyboard.press("Control+k");
      const paletteInput = page.locator('.palette input[aria-label="Type a command or search"]');
      await paletteInput.waitFor({ state: "visible", timeout: 15000 });
      await waitFor(async () => {
        const handle = await paletteInput.elementHandle();
        return page.evaluate((el) => document.activeElement === el, handle);
      }, "the palette search to take focus");
      await page.keyboard.type("Keyboard", { delay: 30 });
      const paletteSelectedText = () =>
        page.evaluate(
          () => document.querySelector(".palette-row.selected")?.textContent?.trim() ?? null,
        );
      await waitFor(() => paletteSelectedText(), "a highlighted palette row");
      const highlightedBefore = await paletteSelectedText();
      await page.keyboard.press("ArrowDown");
      await waitFor(
        async () => (await paletteSelectedText()) !== highlightedBefore,
        "ArrowDown to move the palette highlight",
      );
      await page.keyboard.press("Escape");
      await page.locator(".palette").waitFor({ state: "hidden", timeout: 15000 });
      console.log("[keyboard-e2e] command palette filter, highlight movement and Escape verified");

      await page.keyboard.press("Control+k");
      await paletteInput.waitFor({ state: "visible", timeout: 15000 });
      await page.keyboard.type(TITLES[1], { delay: 20 });
      await page.keyboard.press("Enter");
      const itemModal = page.locator('[role="dialog"]').last();
      await itemModal.waitFor({ state: "visible", timeout: 15000 });
      const openedTitle = await itemModal.locator("input[data-focus]").inputValue();
      assert(openedTitle === TITLES[1], `palette Enter should open item 2, opened "${openedTitle}"`);
      await page.keyboard.press("Escape");
      await itemModal.waitFor({ state: "hidden", timeout: 15000 });
      console.log("[keyboard-e2e] palette Enter opened the item, Escape closed it");

      // Item form Escape cancel: typed title must not persist, focus returns.
      await focusElement(page, newButton, "New button");
      await page.keyboard.press("Enter");
      const cancelModal = page.locator('[role="dialog"]').last();
      await cancelModal.waitFor({ state: "visible", timeout: 20000 });
      const discardTitle = `Keyboard Discard ${TAG}`;
      await page.keyboard.type(discardTitle, { delay: 20 });
      await page.keyboard.press("Escape");
      await cancelModal.waitFor({ state: "hidden", timeout: 15000 });
      assert(
        !readItems(profile).some((row) => row.title === discardTitle),
        "Escape-cancelled item must not be persisted",
      );
      const newHandle = await newButton.elementHandle();
      await waitFor(
        () => page.evaluate((el) => document.activeElement === el, newHandle),
        "focus to return to the New button after Escape cancel",
      );
      console.log("[keyboard-e2e] item form Escape cancelled without persisting, focus restored");

      // Settings: open from its button, Tab trap wraps, Escape restores focus.
      const settingsBtn = page.getByRole("button", { name: "Settings", exact: true }).first();
      await focusElement(page, settingsBtn, "Settings button");
      await page.keyboard.press("Enter");
      const settings = page.locator('[role="dialog"]').last();
      await settings.waitFor({ state: "visible", timeout: 20000 });
      const settingsRoot = await settings.elementHandle();
      const focusInsideSettings = () =>
        page.evaluate(
          (el) => Boolean(el && document.activeElement && el.contains(document.activeElement)),
          settingsRoot,
        );
      await waitFor(focusInsideSettings, "focus to enter Settings");
      const settingsSearch = settings.locator('input[type="search"]');
      await settingsSearch.waitFor({ state: "visible", timeout: 10000 });
      const searchFocused = async () => {
        const handle = await settingsSearch.elementHandle();
        return page.evaluate((el) => document.activeElement === el, handle);
      };
      await waitFor(searchFocused, "the settings search field to take focus");
      // Trap: focus the last focusable control, Tab must wrap inside.
      const focusedLast = await settings.evaluate((root) => {
        const items = [...root.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex^="-"])',
        )].filter((el) => el.getClientRects().length > 0);
        if (!items.length) return false;
        items[items.length - 1].focus();
        return document.activeElement === items[items.length - 1];
      });
      assert(focusedLast, "Settings should contain focusable controls");
      await page.keyboard.press("Tab");
      await waitFor(focusInsideSettings, "Tab to stay inside Settings");
      // Ctrl+F from another control focuses the search; filtering spans tabs;
      // Escape clears before a second Escape closes and restores focus.
      await focusElement(page, settings.locator(".settings-header-close"), "Settings close button");
      await page.keyboard.press("Control+f");
      await waitFor(searchFocused, "Ctrl+F to focus the settings search field");
      await page.keyboard.type("file", { delay: 30 });
      await waitFor(
        async () => (await settings.locator('[data-settings-search-tab="notifications"]').count()) === 1
          && (await settings.locator('[data-settings-search-tab="data"]').count()) === 1
          && (await settings.locator('[data-settings-search-unit="general.language"]').count()) === 0,
        "settings search to filter matching tabs and hide non-matching controls",
      );
      const searchStatus = await settings.locator(".settings-search-status").textContent();
      assert(searchStatus === "3 settings found", `settings search count was "${searchStatus}"`);
      await page.keyboard.press("Escape");
      await waitFor(async () => (await settingsSearch.inputValue()) === "", "Escape to clear the settings search query");
      assert(await settings.isVisible(), "Settings should remain open after clearing the search");
      await page.keyboard.press("Escape");
      await settings.waitFor({ state: "hidden", timeout: 15000 });
      const settingsHandle = await settingsBtn.elementHandle();
      await waitFor(
        () => page.evaluate((el) => document.activeElement === el, settingsHandle),
        "focus to return to the Settings button after Escape",
      );
      console.log("[keyboard-e2e] Settings Tab trap, Ctrl+F search, cross-tab results, layered Escape and opener restore verified");

      // F1 opens About; Escape closes it.
      await page.keyboard.press("F1");
      const about = page.locator('[role="dialog"]').last();
      await about.waitFor({ state: "visible", timeout: 15000 });
      await page.keyboard.press("Escape");
      await about.waitFor({ state: "hidden", timeout: 15000 });
      console.log("[keyboard-e2e] F1 About opened and closed with Escape");

      console.log(
        "KEYBOARD PASS: wizard, keyboard item creation persisted, list selection, item and field context menus, Delete cancel, search filter, palette, item cancel, Settings trap/search/restore, F1 About",
      );
    } catch (error) {
      await screenshotOnFailure(page);
      throw error;
    }
  } finally {
    if (app) await app.close().catch(() => {});
    await removeProfile(profile);
  }
}

const keepAlive = setInterval(() => {}, 1000);
main()
  .catch((error) => {
    console.error("KEYBOARD FAIL:", error?.stack || error?.message || error);
    process.exitCode = 1;
  })
  .finally(() => clearInterval(keepAlive));
