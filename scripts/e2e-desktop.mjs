// Desktop end-to-end test for CyberGo (Electron).
//
// It launches the real built app over a throwaway profile, creates an item
// through the app's own form with real clicks and typing, and proves the row
// reached the SQLite database on disk. Then it restarts the app over the same
// profile and proves the item came back from the database rather than from
// memory.
//
// Why the database is the assertion: CyberGo keeps items in
// `userData/cybergo.db`, and that file is what the user's data actually is.
// Checking only the DOM would pass even if the write silently failed.
//
// Usage: node scripts/e2e-desktop.mjs [--keep-profile]
// Requires a built app: npm run build
import { _electron as electron } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(import.meta.dirname, "..");
const PROFILE_PREFIX = "cybergo-desktop-e2e-";
const DB_FILE = "cybergo.db";
const keepProfile = process.argv.includes("--keep-profile");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(check, message, timeoutMs = 30000) {
  const started = Date.now();
  for (;;) {
    // The check may be sync or async; wrap it so both shapes behave the same.
    const value = await Promise.resolve()
      .then(() => check())
      .catch(() => null);
    if (value) return value;
    if (Date.now() - started > timeoutMs)
      throw new Error(`Timed out: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

function createProfile() {
  return fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
}

/** Reads items from the app's database, tolerating the write still in flight. */
function readItems(profile) {
  const file = path.join(profile, DB_FILE);
  if (!fs.existsSync(file)) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db
      .prepare("SELECT id, kind, title FROM items ORDER BY created_at ASC")
      .all();
  } finally {
    db.close();
  }
}

function readSetting(profile, key) {
  const file = path.join(profile, DB_FILE);
  if (!fs.existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
    return row ? row.value : null;
  } finally {
    db.close();
  }
}

/**
 * Forces the profile to English before the assertions run.
 *
 * The app resolves its language from the stored setting and falls back to the
 * Windows UI locale, which on a maintainer machine or a runner may be Spanish.
 * Every selector below is an English label, so the test pins the language
 * instead of guessing it.
 */
function pinLanguage(profile, lang = "en") {
  const db = new DatabaseSync(path.join(profile, DB_FILE));
  try {
    db.prepare(
      "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
    ).run("language", lang);
  } finally {
    db.close();
  }
}

/** Launches the real app over `profile`, isolated from the user's data. */
async function launchApp(profile) {
  assert(
    fs.existsSync(path.join(ROOT, "dist-electron", "main.js")),
    "dist-electron/main.js is missing. Build first: npm run build",
  );
  const env = { ...process.env, CYBERGO_USER_DATA_DIR: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: [ROOT], env });
  // The tray menu is a separate window; the agenda is the one with the title
  // bar and the search field.
  const page = await waitFor(() => {
    const found = app
      .windows()
      .find(
        (w) =>
          !w.isClosed() &&
          w.url().includes("index.html") &&
          !w.url().includes("tray"),
      );
    return found ? { page: found } : null;
  }, "the main agenda window").then((result) => result.page);
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
}

/** The agenda is ready once the search field and the New control are up. */
async function waitForAgenda(page) {
  await page
    .locator('input[aria-label="Search"]')
    .waitFor({ state: "visible", timeout: 40000 });
  await page
    .getByRole("button", { name: "New", exact: true })
    .waitFor({ state: "visible", timeout: 40000 });
}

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
        console.warn(
          `Could not remove the test profile at ${profile}: ${error.message}`,
        );
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

const ITEM_TITLE = `E2E ${crypto.randomUUID().slice(0, 8)}`;

async function main() {
  const profile = createProfile();
  let app = null;
  try {
    let page;

    // First launch creates the schema on disk. Close it, pin the language and
    // relaunch, so the wizard and the agenda below speak English regardless of
    // the machine's Windows locale.
    ({ app, page } = await launchApp(profile));
    await page.waitForLoadState("domcontentloaded");
    await waitFor(
      () => fs.existsSync(path.join(profile, DB_FILE)),
      "the database to be created",
    );
    await app.close();
    app = null;
    pinLanguage(profile);

    ({ app, page } = await launchApp(profile));

    // The very first launch shows the welcome wizard. Walk it through with
    // real clicks, exactly as a user does: Next twice, then Get started.
    const wizard = page.locator('[role="dialog"]').first();
    if (await wizard.isVisible().catch(() => false)) {
      await wizard.getByRole("button", { name: "Next", exact: true }).click();
      await page.waitForTimeout(400);
      await wizard.getByRole("button", { name: "Next", exact: true }).click();
      await page.waitForTimeout(400);
      await wizard
        .getByRole("button", { name: "Get started", exact: true })
        .click();
      await wizard.waitFor({ state: "hidden", timeout: 20000 }).catch(() => {});
    }
    await waitForAgenda(page);

    // Isolation proof: the app itself reports the profile it opened.
    const appDataDir = await app.evaluate(({ app: electronApp }) =>
      electronApp.getPath("userData"),
    );
    assert(
      path.resolve(appDataDir).toLowerCase() ===
        path.resolve(profile).toLowerCase(),
      `The app opened ${appDataDir} instead of the isolated profile ${profile}`,
    );

    // The narrow layout hides the toolbar labels with CSS, which leaves a
    // button named only by its icon. A 1024x768 desktop (the CI runner) opens
    // the window at 870 px, so the regression only shows below the 940 px
    // breakpoint: shrink the window and prove the labels are gone while the
    // buttons still answer to their name.
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((candidate) =>
        candidate.webContents.getURL().includes("index.html"),
      );
      win.setSize(870, 700);
    });
    await waitFor(
      () =>
        page
          .locator(".toolbar-label")
          .first()
          .evaluate((node) => getComputedStyle(node).display === "none")
          .catch(() => false),
      "the narrow layout to hide the toolbar labels",
    );
    const newButton = page.getByRole("button", { name: "New", exact: true });
    await newButton.waitFor({ state: "visible", timeout: 20000 });

    // Real interaction: open the form, type a subject, save.
    await newButton.click();
    const modal = page.locator('[role="dialog"]').last();
    await modal.waitFor({ state: "visible", timeout: 20000 });
    await modal.locator("input[data-focus]").fill(ITEM_TITLE);
    await modal.getByRole("button", { name: "Save", exact: true }).click();
    await modal.waitFor({ state: "hidden", timeout: 20000 }).catch(() => {});

    // The effect on disk, not only in the DOM.
    const stored = await waitFor(
      () => readItems(profile).find((row) => row.title === ITEM_TITLE),
      "the item to reach cybergo.db",
    );
    assert(stored.id, "The stored item has no id");
    assert(
      readSetting(profile, "onboarding_done") === "1",
      "Finishing the wizard should have stored onboarding_done",
    );

    // The UI reflects the same row.
    await waitFor(
      () => page.getByText(ITEM_TITLE, { exact: true }).first().isVisible(),
      "the new item to render in the agenda",
    );

    // Restart over the same profile: the row can only come from the database.
    await app.close();
    app = null;
    ({ app, page } = await launchApp(profile));
    await waitForAgenda(page);
    const restored = await waitFor(
      () => page.getByText(ITEM_TITLE, { exact: true }).first().isVisible(),
      "the stored item to render again after a restart",
    );
    assert(
      restored,
      "The item should be restored from the database after a restart",
    );

    const after = readItems(profile).find((row) => row.title === ITEM_TITLE);
    assert(after, "The item row must still exist after the restart");

    console.log(
      "E2E PASS: isolated profile, real form input, SQLite row, item restored after restart",
    );
  } finally {
    if (app) await app.close().catch(() => {});
    await removeProfile(profile);
  }
}

const keepAlive = setInterval(() => {}, 1000);
main()
  .catch((error) => {
    console.error("E2E FAIL:", error?.stack || error?.message || error);
    process.exitCode = 1;
  })
  .finally(() => clearInterval(keepAlive));
