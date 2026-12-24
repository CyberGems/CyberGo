#!/usr/bin/env node
/**
 * Static guard for the suite tray Help standard in CyberGo.
 *
 * It pins the Help row order, icons, destinations and labels of both the tray
 * flyout and the in-app More menu in all six shipped languages. The runtime
 * geometry and clipping check lives in `scripts/e2e-desktop.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const normalize = (text) => text.replace(/\r\n/g, '\n');
const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

const LANGS = ['en', 'es', 'de', 'fr', 'it', 'pt'];

const TOP = {
  keyboardShortcuts: {
    en: 'Keyboard shortcuts', es: 'Atajos de teclado', de: 'Tastenkürzel',
    fr: 'Raccourcis clavier', it: 'Scorciatoie da tastiera', pt: 'Atalhos de teclado',
  },
  helpDocs: {
    en: 'Online documentation', es: 'Documentación online', de: 'Online-Dokumentation',
    fr: 'Documentation en ligne', it: 'Documentazione online', pt: 'Documentação online',
  },
  helpFaq: {
    en: 'FAQ', es: 'Preguntas frecuentes', de: 'Häufige Fragen',
    fr: 'Questions fréquentes', it: 'Domande frequenti', pt: 'Perguntas frequentes',
  },
  helpChangelog: {
    en: 'Changelog', es: 'Registro de cambios', de: 'Änderungsprotokoll',
    fr: 'Journal des modifications', it: 'Registro delle modifiche', pt: 'Registro de alterações',
  },
  helpReportIssue: {
    en: 'Report an issue', es: 'Reportar un problema', de: 'Problem melden',
    fr: 'Signaler un problème', it: 'Segnala un problema', pt: 'Relatar um problema',
  },
  githubStar: {
    en: 'Star on GitHub', es: 'Dar una estrella en GitHub', de: 'Mit einem Stern auf GitHub markieren',
    fr: 'Mettre une étoile sur GitHub', it: 'Metti una stella su GitHub', pt: 'Dar uma estrela no GitHub',
  },
  helpWebsite: {
    en: 'Official website', es: 'Sitio web oficial', de: 'Offizielle Website',
    fr: 'Site officiel', it: 'Sito ufficiale', pt: 'Site oficial',
  },
  helpPinTray: {
    en: 'Keep visible in tray...', es: 'Mantener visible en la bandeja...',
    de: 'Im Infobereich sichtbar halten...', fr: 'Garder visible dans la zone de notification...',
    it: 'Mantieni visibile nella barra delle applicazioni...', pt: 'Manter visível na bandeja...',
  },
  helpCheckUpdates: {
    en: 'Check for updates...', es: 'Buscar actualizaciones...', de: 'Nach Updates suchen...',
    fr: 'Rechercher des mises à jour...', it: 'Controlla aggiornamenti...', pt: 'Verificar atualizações...',
  },
  helpAbout: {
    en: 'About CyberGo...', es: 'Acerca de CyberGo...', de: 'Info zu CyberGo...',
    fr: 'À propos de CyberGo...', it: 'Informazioni su CyberGo...', pt: 'Sobre o CyberGo...',
  },
};

const DIAGNOSTICS = {
  en: 'Copy diagnostics', es: 'Copiar diagnóstico', de: 'Diagnose kopieren',
  fr: 'Copier les diagnostics', it: 'Copia diagnostica', pt: 'Copiar diagnóstico',
};

const TRAY = {
  copyDiagnostics: DIAGNOSTICS,
  keyboardShortcuts: TOP.keyboardShortcuts,
  docs: TOP.helpDocs,
  faq: TOP.helpFaq,
  changelog: TOP.helpChangelog,
  reportIssue: TOP.helpReportIssue,
  star: TOP.githubStar,
  website: TOP.helpWebsite,
  donate: {
    en: 'Donate', es: 'Donar', de: 'Spenden', fr: 'Faire un don', it: 'Dona', pt: 'Doar',
  },
  pinTray: TOP.helpPinTray,
  checkUpdates: TOP.helpCheckUpdates,
  about: TOP.helpAbout,
};

for (const lang of LANGS) {
  let catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/locales', `${lang}.json`), 'utf8'));
  } catch (error) {
    failures.push(`${lang}.json is not valid JSON: ${error.message}`);
    continue;
  }
  check(!('aboutEntry' in catalog), `${lang}.json still carries the removed aboutEntry key`);
  for (const [key, values] of Object.entries(TOP)) {
    check(catalog[key] === values[lang], `${lang}.json ${key} should be ${JSON.stringify(values[lang])}, got ${JSON.stringify(catalog[key])}`);
  }
  for (const [key, values] of Object.entries(TRAY)) {
    check(catalog.tray?.[key] === values[lang], `${lang}.json tray.${key} should be ${JSON.stringify(values[lang])}, got ${JSON.stringify(catalog.tray?.[key])}`);
  }
  check(catalog.about?.copyDiagnostics === DIAGNOSTICS[lang], `${lang}.json about.copyDiagnostics should match the shared extra label`);
}

// Tray Help flyout: exact row order, actions, icons and catalog keys.
const trayJs = normalize(read('public/tray/tray-menu.js'));
const helpBody = trayJs.match(/function renderHelpFlyout\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
const trayTokens = [];
for (const line of helpBody.split('\n')) {
  const trimmed = line.trim();
  if (trimmed.startsWith('makeItem(')) {
    trayTokens.push({
      kind: 'item',
      action: trimmed.match(/action:\s*'([^']+)'/)?.[1] ?? null,
      icon: trimmed.match(/icon:\s*'([^']+)'/)?.[1] ?? null,
      labelKey: trimmed.match(/label:\s*t\('([^']+)'\)/)?.[1] ?? null,
    });
  } else if (trimmed.startsWith('makeSeparator()')) {
    trayTokens.push({ kind: 'separator' });
  }
}
const expectedTray = [
  { kind: 'item', action: 'copy-diagnostics', icon: 'clipboard', labelKey: 'copyDiagnostics' },
  { kind: 'separator' },
  { kind: 'item', action: 'shortcuts', icon: 'keyboard', labelKey: 'keyboardShortcuts' },
  { kind: 'item', action: 'help-docs', icon: 'book', labelKey: 'docs' },
  { kind: 'item', action: 'help-faq', icon: 'faq', labelKey: 'faq' },
  { kind: 'item', action: 'help-changelog', icon: 'tag', labelKey: 'changelog' },
  { kind: 'item', action: 'help-issues', icon: 'bug', labelKey: 'reportIssue' },
  { kind: 'separator' },
  { kind: 'item', action: 'help-star', icon: 'star', labelKey: 'star' },
  { kind: 'item', action: 'help-website', icon: 'diamond', labelKey: 'website' },
  { kind: 'item', action: 'help-donate', icon: 'heart', labelKey: 'donate' },
  { kind: 'separator' },
  { kind: 'item', action: 'show-tray-pin-tip', icon: 'pin', labelKey: 'pinTray' },
  { kind: 'separator' },
  { kind: 'item', action: 'help-check-updates', icon: 'refresh', labelKey: 'checkUpdates' },
  { kind: 'item', action: 'about', icon: 'info', labelKey: 'about' },
];
check(JSON.stringify(trayTokens) === JSON.stringify(expectedTray), `tray Help rows differ from the standard: ${JSON.stringify(trayTokens)}`);
for (const icon of ['clipboard', 'bug', 'refresh']) {
  check(trayJs.includes(`${icon}: '<svg`), `tray-menu.js is missing the ${icon} icon`);
}

const trayHtml = normalize(read('public/tray/tray-menu.html'));
check(/id="flyoutHelp"[^>]*class="[^"]*\bflyout-help\b/.test(trayHtml), 'tray flyoutHelp is missing the flyout-help class');

// Tray CSS: wide reserved slot, content-sized Help flyout, no clipping.
const trayCss = normalize(read('public/tray/tray-menu.css'));
check(/\.flyout-slot\s*\{[^}]*width:\s*360px;[^}]*flex:\s*0 0 360px;/s.test(trayCss), 'tray flyout slot must reserve 360px');
check(/\.flyout\.flyout-help\s*\{[^}]*width:\s*max-content;[^}]*min-width:\s*292px;/s.test(trayCss), 'tray Help flyout must size to max-content');
check(/\.flyout-help\s+\.item-label\s*\{[^}]*overflow:\s*visible;[^}]*text-overflow:\s*clip;/s.test(trayCss), 'tray Help labels must not be clipped');
check(/\.stage\[data-flyout-side="left"\]\s+\.flyout\.is-open,\s*\.stage\[data-flyout-side="right"\]\s+\.flyout\.is-open\s*\{[^}]*transform:\s*translateX\(0\)\s*scale\(1\);/s.test(trayCss), 'open tray flyout must reset the entry transform on both sides');

// Electron main: destinations, IPC actions and geometry.
const mainJs = normalize(read('electron/main.ts'));
const helpUrls = {
  docs: 'https://github.com/CyberGems/CyberGo/wiki',
  faq: 'https://github.com/CyberGems/CyberGo/wiki/FAQ',
  changelog: 'https://github.com/CyberGems/CyberGo/blob/main/CHANGELOG.md',
  issues: 'https://github.com/CyberGems/CyberGo/issues',
  website: 'https://cybergems.org',
  donate: 'https://github.com/CyberGems/CyberGo#%EF%B8%8F-donate',
};
for (const [key, url] of Object.entries(helpUrls)) {
  check(mainJs.includes(`${key}: '${url}'`), `electron/main.ts TRAY_HELP_URLS.${key} is not ${url}`);
}
for (const anchor of [
  'const TRAY_MENU_FLYOUT_WIDTH = 360;',
  "if (action === 'help-issues')",
  'void shell.openExternal(TRAY_HELP_URLS.issues);',
  "if (action === 'help-check-updates')",
  "mainWindow.webContents.send('open-check-updates');",
  "if (action === 'copy-diagnostics')",
  "ipcMain.handle('tray:show-pin-tip'",
  'showTrayPinTip(false);',
]) {
  check(mainJs.includes(anchor), `electron/main.ts missing ${anchor}`);
}

const preloadJs = normalize(read('electron/preload.ts'));
for (const anchor of [
  'showTrayPinTip: () => Promise<boolean>;',
  "showTrayPinTip: () => ipcRenderer.invoke('tray:show-pin-tip'),",
  'onCheckUpdates: (cb: () => void) => () => void;',
  "ipcRenderer.on('open-check-updates'",
]) {
  check(preloadJs.includes(anchor), `electron/preload.ts missing ${anchor}`);
}
const appTsx = normalize(read('src/App.tsx'));
check(appTsx.includes('api.onCheckUpdates(() => checkFromMenuRef.current())'), 'App.tsx does not listen for the tray update-check request');

// In-app More menu: exact Help row order, extra block, no Donate inside Help.
const titleBar = normalize(read('src/components/TitleBar.tsx'));
const helpStart = titleBar.indexOf("id: 'help'");
const rowsStart = titleBar.indexOf('rows: [', helpStart);
const helpEnd = titleBar.indexOf('\n      ],', rowsStart);
check(helpStart !== -1 && rowsStart !== -1 && helpEnd !== -1, 'TitleBar.tsx Help section not found');
const helpBlock = titleBar.slice(rowsStart, helpEnd);
const moreTokens = [];
for (const line of helpBlock.split('\n')) {
  const idMatch = line.match(/\{?\s*id:\s*'([^']+)'/);
  if (!idMatch) continue;
  const divider = line.includes('divider: true');
  moreTokens.push({ kind: divider ? 'separator' : 'item', id: idMatch[1] });
}
const expectedMore = [
  { kind: 'item', id: 'diagnostics' },
  { kind: 'separator', id: 'diagnostics-divider' },
  { kind: 'item', id: 'shortcuts' },
  { kind: 'item', id: 'docs' },
  { kind: 'item', id: 'faq' },
  { kind: 'item', id: 'changelog' },
  { kind: 'item', id: 'issues' },
  { kind: 'separator', id: 'help-divider-1' },
  { kind: 'item', id: 'github-star' },
  { kind: 'item', id: 'website' },
  { kind: 'separator', id: 'help-divider-2' },
  { kind: 'item', id: 'pin-tray' },
  { kind: 'separator', id: 'help-divider-3' },
  { kind: 'item', id: 'updates' },
  { kind: 'item', id: 'about' },
];
check(JSON.stringify(moreTokens) === JSON.stringify(expectedMore), `More Help rows differ from the standard: ${JSON.stringify(moreTokens)}`);
check(!helpBlock.includes('labels.donate'), 'More Help must omit Donate (it stays top-level)');
check(/labels\.helpReportIssue/.test(helpBlock), 'More Help is missing the issues label');
check(/icon:\s*<Gem size=\{14\} \/>[^\n]*label:\s*labels\.helpWebsite/.test(helpBlock), 'More Help website row must use the suite gem icon');
check(!titleBar.includes('<Globe'), 'More Help still uses a globe icon');
check(/labels\.helpPinTray/.test(helpBlock) && /api\.showTrayPinTip/.test(helpBlock), 'More Help pin row is not wired');
check(/labels\.helpCheckUpdates/.test(helpBlock) && /onCheckUpdates\?\.\(\)/.test(helpBlock), 'More Help update row is not wired');
check(/labels\.helpAbout/.test(helpBlock) && /onOpenAbout\?\.\(\)/.test(helpBlock), 'More Help About row is not wired');
check(titleBar.includes('Donate goes first, the convention of the suite.'), 'More menu lost the top-level Donate convention comment');
const donateIndex = titleBar.indexOf('labels.donate');
const sectionsIndex = titleBar.indexOf('sections.map(');
check(donateIndex !== -1 && sectionsIndex !== -1 && donateIndex < sectionsIndex, 'Donate must stay before the section toggles in the More menu');
for (const [key, url] of Object.entries({
  docs: helpUrls.docs,
  faq: helpUrls.faq,
  changelog: helpUrls.changelog,
  issues: helpUrls.issues,
  website: helpUrls.website,
})) {
  check(titleBar.includes(`${key}: '${url}'`), `TitleBar.tsx HELP_URLS.${key} is not ${url}`);
}
const indexCss = normalize(read('src/index.css'));
check(/\.more-menu\s*\{[^}]*width:\s*max-content;[^}]*min-width:\s*240px;/s.test(indexCss), 'More menu must grow with its content');
check(/\.more-menu-label\s*\{[^}]*white-space:\s*nowrap;/s.test(indexCss), 'More menu labels must stay on one line');

if (failures.length) {
  console.error(`SMOKE FAIL CyberGo tray Help standard (${failures.length} problem(s)):`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('SMOKE PASS CyberGo tray Help standard (six languages, tray + More)');
