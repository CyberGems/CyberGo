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

const HELP_LANGUAGES = ["en", "es", "de", "fr", "it", "pt"];
const LANGUAGE_REGISTRY = JSON.parse(
  fs.readFileSync(path.join(ROOT, "shared", "languages.json"), "utf8"),
);
const HELP_COPY = Object.fromEntries(
  HELP_LANGUAGES.map((lang) => [
    lang,
    JSON.parse(
      fs.readFileSync(
        path.join(ROOT, "src", "i18n", "locales", `${lang}.json`),
        "utf8",
      ),
    ),
  ]),
);

function moreHelpRows(copy) {
  return [
    { kind: "item", label: copy.about.copyDiagnostics },
    { kind: "separator" },
    { kind: "item", label: copy.keyboardShortcuts },
    { kind: "item", label: copy.helpDocs },
    { kind: "item", label: copy.helpFaq },
    { kind: "item", label: copy.helpChangelog },
    { kind: "item", label: copy.helpReportIssue },
    { kind: "separator" },
    { kind: "item", label: copy.githubStar },
    { kind: "item", label: copy.helpWebsite },
    { kind: "separator" },
    { kind: "item", label: copy.helpPinTray },
    { kind: "separator" },
    { kind: "item", label: copy.helpCheckUpdates },
    { kind: "item", label: copy.helpAbout },
  ];
}

function trayHelpRows(tray) {
  return [
    { kind: "item", label: tray.copyDiagnostics },
    { kind: "separator" },
    { kind: "item", label: tray.keyboardShortcuts },
    { kind: "item", label: tray.docs },
    { kind: "item", label: tray.faq },
    { kind: "item", label: tray.changelog },
    { kind: "item", label: tray.reportIssue },
    { kind: "separator" },
    { kind: "item", label: tray.star },
    { kind: "item", label: tray.website },
    { kind: "item", label: tray.donate },
    { kind: "separator" },
    { kind: "item", label: tray.pinTray },
    { kind: "separator" },
    { kind: "item", label: tray.checkUpdates },
    { kind: "item", label: tray.about },
  ];
}

async function setAppLanguage(page, lang) {
  await page.evaluate((code) => window.cyberGoAPI.patchSettings({ language: code }), lang);
  const expectedLabel = HELP_COPY[lang].moreMenuLabel;
  const expectedHtmlLang = LANGUAGE_REGISTRY.languages[lang].htmlLang;
  await waitFor(
    () =>
      page.evaluate(
        ({ label, htmlLang }) =>
          document.getElementById("more-menu-button")?.getAttribute("aria-label") === label &&
          document.documentElement.lang === htmlLang,
        { label: expectedLabel, htmlLang: expectedHtmlLang },
      ),
    `the ${lang} interface to render`,
  );
}

async function measureMoreHelp(page, lang) {
  const copy = HELP_COPY[lang];
  const expected = moreHelpRows(copy);
  await setAppLanguage(page, lang);

  await page.locator("#more-menu-button").click();
  await waitFor(
    () => page.locator(".more-menu").count().then((count) => count === 1),
    `the ${lang} More menu to open`,
  );
  const firstTopRow = await page
    .locator(".more-menu")
    .first()
    .locator("button.menu-item")
    .first()
    .textContent();
  assert(
    firstTopRow?.trim() === copy.donate,
    `the ${lang} More menu should keep Donate first, got ${JSON.stringify(firstTopRow)}`,
  );

  await page.locator('button[data-section="help"]').click();
  await waitFor(
    () => page.locator(".more-menu").count().then((count) => count === 2),
    `the ${lang} More Help flyout to open`,
  );

  const report = await page.evaluate(() => {
    const menus = [...document.querySelectorAll(".more-menu")];
    const flyout = menus.find((menu) => !menu.querySelector("[data-section]"));
    if (!flyout) return { error: "missing More Help flyout" };
    const flyoutRect = flyout.getBoundingClientRect();
    const rows = [...flyout.children].map((child) => {
      if (child.classList.contains("more-menu-divider")) {
        return { kind: "separator" };
      }
      const label = child.querySelector(".more-menu-label");
      const icon = child.querySelector("svg");
      const rowRect = child.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      return {
        kind: "item",
        label: label.textContent,
        icon: icon?.getAttribute("class") ?? "",
        labelScroll: label.scrollWidth,
        labelClient: label.clientWidth,
        rowLeft: rowRect.left,
        rowRight: rowRect.right,
        labelRight: labelRect.right,
      };
    });
    return {
      rows,
      flyout: {
        left: flyoutRect.left,
        right: flyoutRect.right,
        top: flyoutRect.top,
        bottom: flyoutRect.bottom,
        width: flyoutRect.width,
        scrollWidth: flyout.scrollWidth,
        clientWidth: flyout.clientWidth,
      },
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    };
  });
  assert(!report.error, report.error);

  const actual = report.rows.map((row) =>
    row.kind === "separator"
      ? { kind: "separator" }
      : { kind: "item", label: row.label },
  );
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `the ${lang} More Help rows differ from the standard: ${JSON.stringify(actual)}`,
  );
  for (const row of report.rows.filter((entry) => entry.kind === "item")) {
    assert(
      row.labelScroll <= row.labelClient + 1,
      `the ${lang} More Help label is clipped: ${row.label} (${row.labelScroll} > ${row.labelClient})`,
    );
    assert(
      row.rowLeft >= report.flyout.left - 1 &&
        row.rowRight <= report.flyout.right + 1 &&
        row.labelRight <= report.flyout.right + 1,
      `the ${lang} More Help row leaves the flyout: ${row.label}`,
    );
  }
  assert(
    report.flyout.left >= 0 && report.flyout.right <= report.viewportW + 1,
    `the ${lang} More Help flyout leaves the window: ${report.flyout.left}..${report.flyout.right} in ${report.viewportW}`,
  );
  assert(
    report.flyout.top >= 0 &&
      report.flyout.bottom <= report.viewportH + 1 &&
      report.flyout.scrollWidth <= report.flyout.clientWidth + 1,
    `the ${lang} More Help flyout overflows its container`,
  );
  const website = report.rows.find(
    (row) => row.kind === "item" && row.label === copy.helpWebsite,
  );
  assert(
    website && website.icon.includes("lucide-gem") && !website.icon.includes("globe"),
    `the ${lang} More Help website row must use the suite gem icon`,
  );

  await page.keyboard.press("Escape");
  await waitFor(
    () => page.locator(".more-menu").count().then((count) => count === 1),
    `the ${lang} More Help flyout to close`,
  );
  await page.keyboard.press("Escape");
  await waitFor(
    () => page.locator(".more-menu").count().then((count) => count === 0),
    `the ${lang} More menu to close`,
  );
  return report;
}

async function ensureTrayPage(app) {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((candidate) =>
      candidate.webContents.getURL().includes("tray-menu.html"),
    );
    if (win) {
      win.showInactive();
      win.webContents.send("tray-menu-show");
    }
  });
  const tray = await waitFor(
    () =>
      app
        .windows()
        .find(
          (candidate) =>
            !candidate.isClosed() && candidate.url().includes("tray-menu.html"),
        ),
    "the tray menu window",
  );
  await tray.waitForLoadState("domcontentloaded");
  await waitFor(
    () =>
      tray.evaluate(() => {
        const stage = document.getElementById("stage");
        return Boolean(stage && !stage.classList.contains("is-offscreen"));
      }),
    "the tray menu to reveal",
  );
  await waitFor(
    () =>
      tray.evaluate(
        () => document.querySelectorAll("#flyoutHelp .item-label").length > 0,
      ),
    "the tray Help rows",
  );
  return tray;
}

async function measureTrayHelp(tray, page, lang) {
  const copy = HELP_COPY[lang].tray;
  const expected = trayHelpRows(copy);
  await page.evaluate(
    (code) => window.cyberGoAPI.patchSettings({ language: code }),
    lang,
  );
  await waitFor(
    () =>
      tray.evaluate(
        (firstLabel) =>
          document.querySelector("#flyoutHelp .item-label")?.textContent ===
          firstLabel,
        expected[0].label,
      ),
    `the ${lang} tray menu labels`,
  );

  await tray.evaluate(() => {
    const flyout = document.getElementById("flyoutHelp");
    if (flyout?.classList.contains("is-open")) {
      document.querySelector('[data-flyout-trigger="help"]')?.click();
    }
  });
  await waitFor(
    () =>
      tray.evaluate(
        () => !document.getElementById("flyoutHelp")?.classList.contains("is-open"),
      ),
    `the ${lang} tray Help flyout to start closed`,
  );
  await tray.evaluate(() => {
    document.querySelector('[data-flyout-trigger="help"]')?.click();
  });
  await waitFor(
    () =>
      tray.evaluate(() =>
        document.getElementById("flyoutHelp")?.classList.contains("is-open"),
      ),
    `the ${lang} tray Help flyout to open`,
  );
  await waitFor(
    () =>
      tray.evaluate(() => {
        const transform = getComputedStyle(
          document.getElementById("flyoutHelp"),
        ).transform;
        return transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)";
      }),
    `the ${lang} tray Help flyout transition to settle`,
  );

  const report = await tray.evaluate(() => {
    const card = document.getElementById("card");
    const slot = document.getElementById("flyoutSlot");
    const flyout = document.getElementById("flyoutHelp");
    const group = flyout?.querySelector(".group");
    if (!card || !slot || !flyout || !group) {
      return { error: "missing tray Help nodes" };
    }
    const cardRect = card.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const flyoutRect = flyout.getBoundingClientRect();
    const rows = [...group.children].map((child) => {
      if (child.classList.contains("submenu-divider")) {
        return { kind: "separator" };
      }
      const label = child.querySelector(".item-label");
      const icon = child.querySelector(".item-ico svg");
      const rowRect = child.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      return {
        kind: "item",
        label: label.textContent,
        icon: icon?.outerHTML ?? "",
        labelScroll: label.scrollWidth,
        labelClient: label.clientWidth,
        rowLeft: rowRect.left,
        rowRight: rowRect.right,
        labelRight: labelRect.right,
      };
    });
    return {
      rows,
      flyout: {
        left: flyoutRect.left,
        right: flyoutRect.right,
        top: flyoutRect.top,
        bottom: flyoutRect.bottom,
        width: flyoutRect.width,
        scrollWidth: flyout.scrollWidth,
        clientWidth: flyout.clientWidth,
      },
      card: { left: cardRect.left, right: cardRect.right, width: cardRect.width },
      slot: { left: slotRect.left, right: slotRect.right, width: slotRect.width },
      side: document.getElementById("stage")?.dataset.flyoutSide,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    };
  });
  assert(!report.error, report.error);

  const actual = report.rows.map((row) =>
    row.kind === "separator"
      ? { kind: "separator" }
      : { kind: "item", label: row.label },
  );
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `the ${lang} tray Help rows differ from the standard: ${JSON.stringify(actual)}`,
  );
  for (const row of report.rows.filter((entry) => entry.kind === "item")) {
    assert(
      row.labelScroll <= row.labelClient + 1,
      `the ${lang} tray Help label is clipped: ${row.label} (${row.labelScroll} > ${row.labelClient})`,
    );
    assert(
      row.rowLeft >= report.flyout.left - 1 &&
        row.rowRight <= report.flyout.right + 1 &&
        row.labelRight <= report.flyout.right + 1,
      `the ${lang} tray Help row leaves the flyout: ${row.label}`,
    );
  }
  assert(
    report.flyout.left >= report.slot.left - 1 &&
      report.flyout.right <= report.slot.right + 1 &&
      Math.abs(report.slot.width - 360) <= 1,
    `the ${lang} tray Help flyout does not fit its 360px slot: ${JSON.stringify(report.slot)}`,
  );
  assert(
    report.flyout.width <= report.slot.width + 1,
    `the ${lang} tray Help flyout is wider than its slot: ${report.flyout.width} > ${report.slot.width}`,
  );
  const gap =
    report.side === "left"
      ? report.card.left - report.flyout.right
      : report.flyout.left - report.card.right;
  assert(
    Math.abs(gap - 4) <= 1,
    `the ${lang} tray Help flyout should sit 4px from the card, got ${gap}`,
  );
  assert(
    report.flyout.left >= 0 &&
      report.flyout.right <= report.viewportW + 1 &&
      report.flyout.top >= 0 &&
      report.flyout.bottom <= report.viewportH + 1 &&
      report.flyout.scrollWidth <= report.flyout.clientWidth + 1,
    `the ${lang} tray Help flyout overflows the window`,
  );
  const website = report.rows.find(
    (row) => row.kind === "item" && row.label === copy.website,
  );
  assert(
    website &&
      website.icon.includes("M6 3h12l4 6-10 12L2 9z") &&
      !website.icon.includes("<circle"),
    `the ${lang} tray Help website row must use the suite diamond icon`,
  );

  await tray.evaluate(() => {
    document.querySelector('[data-flyout-trigger="help"]')?.click();
  });
  await waitFor(
    () =>
      tray.evaluate(
        () => !document.getElementById("flyoutHelp")?.classList.contains("is-open"),
      ),
    `the ${lang} tray Help flyout to close`,
  );
  return report;
}

async function checkHelpMenus(app, page) {
  const results = {};
  for (const lang of HELP_LANGUAGES) {
    results[lang] = { more: await measureMoreHelp(page, lang) };
  }
  const tray = await ensureTrayPage(app);
  try {
    for (const lang of HELP_LANGUAGES) {
      results[lang].tray = await measureTrayHelp(tray, page, lang);
    }
  } finally {
    await page.evaluate(() =>
      window.cyberGoAPI.patchSettings({ language: "en" }),
    );
    await app.evaluate(({ BrowserWindow }) => {
      const trayWin = BrowserWindow.getAllWindows().find((candidate) =>
        candidate.webContents.getURL().includes("tray-menu.html"),
      );
      if (trayWin) trayWin.hide();
      const mainWin = BrowserWindow.getAllWindows().find((candidate) =>
        candidate.webContents.getURL().includes("index.html"),
      );
      if (mainWin) {
        mainWin.show();
        mainWin.focus();
      }
    });
    await waitFor(
      () =>
        page.evaluate(
          () =>
            document.getElementById("more-menu-button")?.getAttribute("aria-label") ===
            "More options",
        ),
      "the interface to return to English",
    );
  }
  for (const lang of HELP_LANGUAGES) {
    const moreWidth = Math.round(results[lang].more.flyout.width);
    const trayCard = Math.round(results[lang].tray.card.width);
    const traySlot = Math.round(results[lang].tray.slot.width);
    const trayWidth = Math.round(results[lang].tray.flyout.width);
    console.log(
      `Help menus ${lang}: tray card ${trayCard}px / slot ${traySlot}px (flyout ${trayWidth}px), More ${moreWidth}px`,
    );
  }
  console.log(
    "Help menus match the suite standard in six languages without clipping",
  );
}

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

    await checkHelpMenus(app, page);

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
