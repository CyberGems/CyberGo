import { app, type BrowserWindow } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { hashSecret } from '../shared/auth';
import { TINT_IDS, tintVars } from '../src/lib/tints';
import * as db from './db';
import type { Lang } from '../shared/types';

/**
 * The verification harness that drives the real app and captures its surfaces.
 *
 * It lives in its own module, away from the production main process, and is
 * loaded dynamically only when the double verification signal is present in
 * an unpackaged build. The packaged installer excludes this chunk.
 */
export interface VerifyHarnessContext {
  bootLog: (message: string) => void;
  changed: () => void;
  evaluateReminders: (reason: 'tick' | 'unlock' | 'show') => Promise<void>;
  showCustomTrayMenu: () => void;
  revealTrayMenuWin: () => void;
  locale: () => Lang;
  broadcast: (channel: string, payload?: unknown) => void;
  getMainWindow: () => BrowserWindow | null;
  getReminderWindow: () => BrowserWindow | null;
  setSessionLocked: (value: boolean) => void;
  setQuitting: (value: boolean) => void;
  getTrayMenuWindow: () => BrowserWindow | null;
  hideCustomTrayMenu: () => void;
  showTrayPinTip: (automatic: boolean) => void;
  getTrayPinTipWindow: () => BrowserWindow | null;
  closeTrayPinTip: () => void;
  hideReminders: () => void;
}

export function attachVerifyHarness(ctx: VerifyHarnessContext): void {
  const mainWindow = ctx.getMainWindow();
  if (!mainWindow) return;
  const { bootLog, changed, evaluateReminders, showCustomTrayMenu, revealTrayMenuWin, locale, broadcast } = ctx;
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
            const trayMenuWin = ctx.getTrayMenuWindow();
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
            ctx.hideCustomTrayMenu();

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
            const reminderWindow = ctx.getReminderWindow();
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
              ctx.showTrayPinTip(true);
              await new Promise<void>((resolve) => setTimeout(resolve, 900));
              const trayPinTipWin = ctx.getTrayPinTipWindow();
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
                ctx.closeTrayPinTip();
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
            ctx.setSessionLocked(true);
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
            ctx.setSessionLocked(false);
            ctx.hideReminders();
            changed();

            setTimeout(async () => {
              const shot2 = await settle(reminderWindow ?? null);
              if (shot2) fs.writeFileSync(path.join(shots, `boot-reminders-${lang}.png`), shot2.toPNG());
              ctx.setQuitting(true);
              app.quit();
            }, 900);
          };
          runVerify().catch((error: unknown) => {
            const text = error instanceof Error ? error.stack || error.message : String(error);
            bootLog(`verify failed: ${text}`);
            ctx.setQuitting(true);
            app.quit();
          });
        }, 1200);
      });
}
