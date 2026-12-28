import { execFileSync } from 'node:child_process';
// Minimal deterministic smoke check for CyberGo.
// Verifies that the repo still has its entry points and the core domain vocabulary.
import fs from 'node:fs';
import path from 'node:path';

// Release workflow hardening (SUITE-SECURITY.md section 6): pinned actions,
// build provenance, SBOM and reusable-workflow pins must stay in place.
execFileSync(process.execPath, ['scripts/check-release-workflow.mjs'], { stdio: 'inherit' });

const CHECKS = {
  "CyberClock": {
    "files": [
      "src-tauri/tauri.conf.json",
      "src"
    ],
    "keywords": [
      "clock",
      "timer",
      "calendar"
    ]
  },
  "CyberFeeds": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "rss",
      "feed",
      "youtube"
    ]
  },
  "CyberFiles": {
    "files": [
      "src-tauri/tauri.conf.json",
      "src"
    ],
    "keywords": [
      "dual",
      "pane",
      "file"
    ]
  },
  "CyberGo": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "reminder",
      "agenda",
      "task"
    ]
  },
  "CyberLauncher": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "hotkey",
      "launcher",
      "terminal"
    ]
  },
  "CyberManager": {
    "files": [
      "Directory.Build.props",
      "src"
    ],
    "keywords": [
      "process",
      "task manager",
      "compact"
    ]
  },
  "CyberNotes": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "note",
      "folder",
      "floating"
    ]
  },
  "CyberPaste": {
    "files": [
      "src-tauri/tauri.conf.json",
      "frontend"
    ],
    "keywords": [
      "clipboard",
      "history",
      "local"
    ],
    "walk": [
      "frontend",
      "src-tauri",
      "scripts"
    ]
  },
  "CyberSnap": {
    "files": [
      "Directory.Build.props",
      "tests/CyberSnap.ResultTabs.Smoke"
    ],
    "keywords": [
      "capture",
      "annotation",
      "ocr"
    ]
  },
  "CyberTray": {
    "files": [
      "package.json",
      "src"
    ],
    "keywords": [
      "hotspot",
      "tray",
      "shortcut"
    ]
  },
  "CyberViewer": {
    "files": [
      "package.json",
      "main.js"
    ],
    "keywords": [
      "viewer",
      "video",
      "audio"
    ],
    "walk": [
      "."
    ]
  },
  "CyberWall": {
    "files": [
      "Directory.Build.props",
      "src"
    ],
    "keywords": [
      "firewall",
      "mode",
      "connection"
    ]
  }
};
// The package name identifies the app, so the check works from a checkout in
// any directory; the folder name is only a fallback for repos without one.
const packageName = (() => {
  try {
    return String(JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')).name ?? '').toLowerCase();
  } catch {
    return '';
  }
})();
const APP = Object.keys(CHECKS).find((key) => key.toLowerCase() === packageName) ?? path.basename(process.cwd());
const cfg = CHECKS[APP];
if (!cfg) {
  console.error(`No smoke config for ${APP}`);
  process.exit(1);
}

const problems = [];
for (const rel of cfg.files) {
  if (!fs.existsSync(path.resolve(rel))) problems.push(`missing: ${rel}`);
}

const skip = new Set(['node_modules', 'dist', 'target', 'bin', 'obj', '.git', 'artifacts']);
const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.cs', '.rs', '.json', '.html', '.css']);
const chunks = [];
function walk(dir, depth = 0) {
  if (depth > 8 || !fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, depth + 1);
    else if (exts.has(path.extname(entry.name))) {
      try { chunks.push(fs.readFileSync(full, 'utf8')); } catch {}
    }
  }
}
for (const dir of cfg.walk ?? ['src', 'tests', 'src-tauri']) walk(dir);
const corpus = chunks.join('\n').toLowerCase();

for (const kw of cfg.keywords) {
  if (!corpus.includes(kw.toLowerCase())) problems.push(`missing keyword: ${kw}`);
}

if (fs.existsSync('package.json')) {
  try {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    if (!pkg.scripts?.build && !pkg.scripts?.dev && !pkg.scripts?.start) problems.push('package.json has no build/dev/start script');
  } catch (err) {
    problems.push(`invalid package.json: ${err.message}`);
  }
}

if (fs.existsSync('src-tauri/Cargo.toml')) {
  const cargo = fs.readFileSync('src-tauri/Cargo.toml', 'utf8');
  if (!cargo.includes('[package]')) problems.push('src-tauri/Cargo.toml has no [package] section');
}

if (!fs.existsSync('LICENSE')) problems.push('missing: LICENSE');

if (problems.length) {
  console.error(`SMOKE FAIL ${APP}`);
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log(`SMOKE PASS ${APP} (${cfg.files.length} paths, ${cfg.keywords.length} keywords)`);

const mainTs = fs.readFileSync(path.resolve('electron/main.ts'), 'utf8');
const dbTs = fs.readFileSync(path.resolve('electron/db.ts'), 'utf8');
if (!mainTs.includes('isOnboardingDone') || !dbTs.includes('onboarding_done') || !fs.existsSync(path.resolve('src/components/OnboardingModal.tsx'))) {
  console.error('SMOKE FAIL CyberGo onboarding integration missing');
  process.exit(1);
}

// Settings search: the registry, sidebar field and in-place markers are wired.
if (!fs.existsSync(path.resolve('src/lib/settingsSearch.ts'))) {
  console.error('SMOKE FAIL CyberGo settings search registry missing');
  process.exit(1);
}
const settingsModalSource = fs.readFileSync(path.resolve('src/components/SettingsModal.tsx'), 'utf8');
const settingsSearchSource = fs.readFileSync(path.resolve('src/lib/settingsSearch.ts'), 'utf8');
if (
  !settingsSearchSource.includes('SETTINGS_SEARCH_ENTRIES')
  || !settingsModalSource.includes('settingsSearchPlaceholder')
  || !settingsModalSource.includes('aria-keyshortcuts="Control+F"')
  || !settingsModalSource.includes('data-settings-search-unit')
  || !settingsModalSource.includes('data-settings-search-tab')
) {
  console.error('SMOKE FAIL CyberGo settings search wiring missing');
  process.exit(1);
}
console.log('SMOKE PASS CyberGo settings search wiring');

// Keyboard shortcuts sheet: the sheet, Help menu entry and tray action are
// wired to the same modal, and the renderer receives the tray request.
const shortcutsModalPath = path.resolve('src/components/ShortcutsModal.tsx');
const shortcutsSheetPath = path.resolve('src/lib/shortcutsSheet.ts');
const titleBarSource = fs.readFileSync(path.resolve('src/components/TitleBar.tsx'), 'utf8');
const preloadSource = fs.readFileSync(path.resolve('electron/preload.ts'), 'utf8');
const trayMenuSource = fs.readFileSync(path.resolve('public/tray/tray-menu.js'), 'utf8');
if (!fs.existsSync(shortcutsModalPath) || !fs.existsSync(shortcutsSheetPath)) {
  console.error('SMOKE FAIL CyberGo keyboard shortcuts sheet files missing');
  process.exit(1);
}
const shortcutsModalSource = fs.readFileSync(shortcutsModalPath, 'utf8');
const shortcutsSheetSource = fs.readFileSync(shortcutsSheetPath, 'utf8');
if (
  !shortcutsModalSource.includes('DialogPanel')
  || !shortcutsModalSource.includes('useModalKeys(true')
  || !shortcutsModalSource.includes('onBackdropMouseDown={onClose}')
  || ![
    "id: 'openSheet'",
    "id: 'commandPalette'",
    "id: 'listMove'",
    "id: 'settingsSearch'",
    "id: 'dialogConfirm'",
  ].every((anchor) => shortcutsSheetSource.includes(anchor))
) {
  console.error('SMOKE FAIL CyberGo keyboard shortcuts sheet wiring missing');
  process.exit(1);
}
if (
  !titleBarSource.includes('onOpenShortcuts')
  || !titleBarSource.includes('labels.keyboardShortcuts')
  || !mainTs.includes("action === 'shortcuts'")
  || !mainTs.includes("webContents.send('open-shortcuts')")
  || !preloadSource.includes("ipcRenderer.on('open-shortcuts'")
  || !trayMenuSource.includes("action: 'shortcuts'")
  || !trayMenuSource.includes("label: t('keyboardShortcuts')")
) {
  console.error('SMOKE FAIL CyberGo keyboard shortcuts Help and tray wiring missing');
  process.exit(1);
}
console.log('SMOKE PASS CyberGo keyboard shortcuts sheet wiring');

// The login item starts the app in the tray. If the flag or its wiring is
// lost, the window pops open at every login without anything failing.
if (
  !mainTs.includes('startsHidden(process.argv)')
  || !mainTs.includes('loginItemArgs(')
  || mainTs.split('reconcileLoginFromOs();').length < 3
  || !mainTs.includes('LOGIN_ITEM_NAME')
) {
  console.error('SMOKE FAIL CyberGo hidden login startup wiring missing');
  process.exit(1);
}

// The installer owns the initial Start with Windows opt-in, using the same
// Run value and hidden flag Electron writes, and removes it on uninstall.
const installerNsh = fs.readFileSync(path.resolve('build/installer.nsh'), 'utf8');
if (
  !installerNsh.includes('!macro customPageAfterChangeDir')
  || !installerNsh.includes('!macro customInstall')
  || !installerNsh.includes('!macro customUnInstall')
  || !installerNsh.includes('"com.cybergo.app"')
  || !installerNsh.includes('--hidden')
) {
  console.error('SMOKE FAIL CyberGo installer Start with Windows wiring missing');
  process.exit(1);
}
console.log('SMOKE PASS CyberGo installer and login startup wiring');

// The tray icon is derived from the application icon, and the installer icon
// is a separate file that has to carry the same drawing. Replacing one and
// forgetting the others is silent: the window would show the new mark while
// the tray kept the old one. Both are checked from the files themselves.
const iconProblems = [];
const iconPath = path.resolve('public/icon.png');
// A PNG header carries its size in the IHDR chunk, which is enough here and
// avoids pulling an image library into a smoke check.
const pngSize = (buffer) => {
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
};

const trayPath = path.resolve('public/tray.png');
const icoPath = path.resolve('build/icon.ico');
for (const file of [iconPath, trayPath, icoPath]) {
  if (!fs.existsSync(file)) iconProblems.push(`missing icon file: ${path.relative(process.cwd(), file)}`);
}
if (!iconProblems.length) {
  const icon = pngSize(fs.readFileSync(iconPath));
  const tray = pngSize(fs.readFileSync(trayPath));
  if (!icon) iconProblems.push('public/icon.png is not a PNG');
  else if (icon.width !== icon.height || icon.width < 256) iconProblems.push(`public/icon.png is ${icon.width}x${icon.height}, expected a square of at least 256`);
  if (!tray) iconProblems.push('public/tray.png is not a PNG');
  else if (tray.width !== 32 || tray.height !== 32) iconProblems.push(`public/tray.png is ${tray.width}x${tray.height}, expected 32x32`);

  // An ICO keeps its frames in a directory after the header: one 16-byte entry
  // each, with the width and height in the first two bytes (0 means 256).
  const ico = fs.readFileSync(icoPath);
  if (ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) iconProblems.push('build/icon.ico has no ICO header');
  const frames = ico.readUInt16LE(4);
  if (frames < 6) iconProblems.push(`build/icon.ico has ${frames} frame(s), expected at least 6`);
  const sizes = new Set();
  for (let i = 0; i < frames; i += 1) {
    const offset = 6 + i * 16;
    const width = ico[offset] === 0 ? 256 : ico[offset];
    const height = ico[offset + 1] === 0 ? 256 : ico[offset + 1];
    sizes.add(`${width}x${height}`);
  }
  for (const expected of ['16x16', '32x32', '48x48', '64x64', '128x128', '256x256']) {
    if (!sizes.has(expected)) iconProblems.push(`build/icon.ico is missing the ${expected} frame`);
  }
}
if (iconProblems.length) {
  console.error('SMOKE FAIL CyberGo icon set');
  for (const problem of iconProblems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('SMOKE PASS CyberGo icon set (tray derived, ico at six sizes)');

// The tray blink: the attention frame has to exist next to the calm one, and
// the wiring has to refresh it when a reminder is waiting and when the last
// one is answered.
const trayAlertPath = path.resolve('public/tray-alert.png');
const trayAttentionPath = path.resolve('electron/tray-attention.ts');
const trayAttentionTestPath = path.resolve('electron/tray-attention.test.ts');
const attentionProblems = [];
if (!fs.existsSync(trayAttentionPath)) attentionProblems.push('electron/tray-attention.ts is missing');
if (!fs.existsSync(trayAttentionTestPath)) attentionProblems.push('electron/tray-attention.test.ts is missing');
if (!fs.existsSync(trayAlertPath)) attentionProblems.push('public/tray-alert.png is missing');
else {
  const alert = pngSize(fs.readFileSync(trayAlertPath));
  if (!alert) attentionProblems.push('public/tray-alert.png is not a PNG');
  else if (alert.width !== 32 || alert.height !== 32) {
    attentionProblems.push(`public/tray-alert.png is ${alert.width}x${alert.height}, expected 32x32`);
  }
}
const attentionSource = fs.readFileSync(path.resolve('electron/main.ts'), 'utf8');
for (const anchor of [
  'createTrayAttention',
  'tray-alert.png',
  'refreshTrayAttention',
  'trayAttention.stop()',
]) {
  if (!attentionSource.includes(anchor)) attentionProblems.push(`electron/main.ts is missing ${anchor}`);
}
if (!attentionSource.includes('isDue(item, Date.now())')) {
  attentionProblems.push('electron/main.ts does not wait for the reminders that are due');
}
if (attentionProblems.length) {
  console.error('SMOKE FAIL CyberGo tray attention blink');
  for (const problem of attentionProblems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('SMOKE PASS CyberGo tray attention blink (alert frame, pending list, refresh)');

// Renderer isolation: every BrowserWindow must set sandbox: true and
// webSecurity: true explicitly. Relying on Electron's default is not
// compliance, and a `sandbox: false` here would let a compromised renderer
// read Node from the preload. The check reads electron/main.ts, the only
// file that creates windows, so a new window without the flags fails
// instead of shipping.
const mainSource = fs.readFileSync(path.join(process.cwd(), 'electron/main.ts'), 'utf8');
const windowBodies = [...mainSource.matchAll(/new BrowserWindow\(\{([\s\S]*?)\}\)/g)].map((m) => m[1]);
if (windowBodies.length === 0) {
  console.error('SMOKE FAIL renderer isolation: no BrowserWindow factories found in electron/main.ts');
  process.exit(1);
}
const isolationProblems = [];
for (const [index, body] of windowBodies.entries()) {
  if (!/sandbox:\s*true/.test(body)) isolationProblems.push(`window #${index + 1} does not set sandbox: true`);
  if (!/webSecurity:\s*true/.test(body)) isolationProblems.push(`window #${index + 1} does not set webSecurity: true`);
  if (!/contextIsolation:\s*true/.test(body)) isolationProblems.push(`window #${index + 1} does not set contextIsolation: true`);
  if (!/nodeIntegration:\s*false/.test(body)) isolationProblems.push(`window #${index + 1} does not set nodeIntegration: false`);
}
if (isolationProblems.length) {
  console.error('SMOKE FAIL renderer isolation (sandbox / webSecurity):');
  for (const problem of isolationProblems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log(`SMOKE PASS every BrowserWindow sets sandbox: true (${windowBodies.length} windows scanned)`);

execFileSync(process.execPath, ['scripts/check-tray-help.mjs'], { stdio: 'inherit' });
execFileSync(process.execPath, ['scripts/check-github-star.mjs'], { stdio: 'inherit' });
execFileSync(process.execPath, ['--test', 'tests/keyboard-inventory.checks.mjs'], { stdio: 'inherit' });
