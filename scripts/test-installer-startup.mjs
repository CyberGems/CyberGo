// Automated isolated NSIS test for the CyberGo Start with Windows hook.
//
// Compiles a tiny harness that includes the real `build/installer.nsh` with
// its registry keys redirected to a per-run HKCU subtree, then drives the real
// checkbox page through Win32 messages. It verifies fresh installs, unchecked
// choices, existing registrations, update preservation and uninstall cleanup
// without touching the user's own Run key or installed copy.
//
// Usage: npm run test:installer
// Needs Windows and the NSIS toolchain that electron-builder downloads on its
// first installer build (the cache is also populated by `npm run build:electron`).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUN_VALUE = 'com.cybergo.app';
const HELPER = path.join(root, 'scripts', 'drive-nsis-page.ps1');
const INSTALLER_HOOK = path.join(root, 'build', 'installer.nsh');
const STDUTILS_INCLUDE = path.join(
  root,
  'node_modules',
  'app-builder-lib',
  'templates',
  'nsis',
  'include',
);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function walkFor(rootDir, name, maxDepth = 5) {
  const found = [];
  const visit = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isFile() && entry.name.toLowerCase() === name.toLowerCase()) found.push(full);
      else if (entry.isDirectory()) visit(full, depth + 1);
    }
  };
  visit(rootDir, 0);
  return found;
}

async function findNsisToolchain() {
  let tools;
  try {
    tools = require('app-builder-lib/out/toolsets/windows');
  } catch (error) {
    throw new Error(`app-builder-lib is required to resolve the NSIS toolchain: ${error.message}`);
  }
  const make = await tools.getMakeNsisPath();
  const pluginsRoot = await tools.getNsisPluginsPath();
  const pluginDir = [
    path.join(pluginsRoot, 'x86-unicode'),
    ...walkFor(pluginsRoot, 'StdUtils.dll', 2).map((file) => path.dirname(file)),
  ].find((dir) => fs.existsSync(path.join(dir, 'StdUtils.dll')));
  assert(pluginDir, `x86-unicode NSIS plugins with StdUtils.dll not found under ${pluginsRoot}`);
  return {
    makensis: make.path,
    env: { ...process.env, ...(make.env || {}) },
    pluginDir,
  };
}

function setupRegistryHelpers(testRoot) {
  const runKey = `${testRoot}\\Run`;
  const approvedKey = `${testRoot}\\StartupApproved\\Run`;
  const reg = (args) => spawnSync('reg.exe', args, { encoding: 'utf8', windowsHide: true });
  const get = (key, value) => {
    const result = reg(['query', `HKCU\\${key}`, '/v', value]);
    if (result.status !== 0) return null;
    const line = result.stdout
      .split(/\r?\n/)
      .find((candidate) => candidate.includes(value) && /\bREG_\w+\b/.test(candidate));
    if (!line) return null;
    return line.replace(/^.*?\bREG_\w+\s+/, '').trim();
  };
  const has = (key, value) => reg(['query', `HKCU\\${key}`, '/v', value]).status === 0;
  const set = (key, value, type, data) => {
    const result = reg(['add', `HKCU\\${key}`, '/v', value, '/t', type, '/d', data, '/f']);
    assert(result.status === 0, `reg add failed for ${key}\\${value}: ${result.stderr}`);
  };
  const reset = () => {
    reg(['delete', `HKCU\\${testRoot}`, '/f']);
  };
  return { runKey, approvedKey, get, has, set, reset, cleanup: reset };
}

function writeHarnessScript(file, { pluginDir, runKey, approvedKey }) {
  const q = (value) => value.replace(/\//g, '\\');
  const script = `Unicode true
!include LogicLib.nsh
!include nsDialogs.nsh
!addincludedir "${q(STDUTILS_INCLUDE)}"
!include "StdUtils.nsh"
!addplugindir "${q(pluginDir)}"
LoadLanguageFile "\${NSISDIR}\\Contrib\\Language files\\English.nlf"

!macro MUI_HEADER_TEXT a b
!macroend

!define APP_EXECUTABLE_FILENAME "CyberGo.exe"
!define CG_RUN_KEY "${runKey}"
!define CG_STARTUP_APPROVED_KEY "${approvedKey}"

; Mirrors electron-builder's ${'${isUpdated}'} macro without its build-time
; template wrapper so the installed hook can be compiled standalone.
!macro _isUpdated _a _b _t _f
  \${StdUtils.TestParameter} $R9 "updated"
  StrCmp "$R9" "true" \`\${_t}\` \`\${_f}\`
!macroend
!define isUpdated \`"" isUpdated ""\`

!include "${q(INSTALLER_HOOK)}"

Name "CyberGo Startup Harness"
OutFile "harness.exe"
InstallDir "$LOCALAPPDATA\\CyberGoStartupHarness"
RequestExecutionLevel user
ShowInstDetails nevershow
AutoCloseWindow true

!insertmacro customPageAfterChangeDir
Page instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\\uninstall.exe"
  !insertmacro customInstall
SectionEnd

Section "Uninstall"
  !insertmacro customUnInstall
  Delete "$INSTDIR\\uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
`;
  fs.writeFileSync(file, script);
}

function compileHarness({ makensis, env }, nsi, workDir) {
  const result = spawnSync(makensis, ['/V2', '/WX', '/NOCONFIG', nsi], {
    cwd: workDir,
    env,
    encoding: 'utf8',
    timeout: 60000,
    windowsHide: true,
  });
  assert(
    result.status === 0,
    `makensis failed compiling the startup harness:\n${result.stdout}\n${result.stderr}`,
  );
  return path.join(workDir, 'harness.exe');
}

function runPowerShellPage(harness, installDir, checkbox) {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      HELPER,
      '-Exe',
      harness,
      '-InstallDir',
      installDir,
      '-Checkbox',
      checkbox,
    ],
    { encoding: 'utf8', timeout: 45000, windowsHide: true },
  );
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  assert(result.status === 0, `installer page automation failed for ${checkbox}:\n${output}`);
  const value = (name) => {
    const match = output.match(new RegExp(`^${name}=(\\d+)$`, 'm'));
    assert(match, `missing ${name} in page automation output:\n${output}`);
    return Number(match[1]);
  };
  return { initial: value('INITIAL'), after: value('AFTER') };
}

function runSilent(exe, args, label) {
  const result = spawnSync(exe, args, {
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
  });
  assert(
    result.status === 0,
    `${label} exited ${result.status}:\n${result.stdout ?? ''}\n${result.stderr ?? ''}`,
  );
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, label, timeoutMs = 12000) {
  const started = Date.now();
  for (;;) {
    if (await check()) return;
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out: ${label}`);
    await delay(100);
  }
}

async function main() {
  if (process.platform !== 'win32') {
    console.log('SKIP installer startup test (Windows only)');
    return;
  }
  assert(fs.existsSync(INSTALLER_HOOK), `missing installer hook at ${INSTALLER_HOOK}`);
  assert(fs.existsSync(HELPER), `missing page automation helper at ${HELPER}`);
  const { makensis, env: nsisEnv, pluginDir } = await findNsisToolchain();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cybergo-nsis-'));
  const testRoot = `Software\\CyberGems\\InstallerTest\\CyberGo-${process.pid}-${Date.now()}`;
  const registry = setupRegistryHelpers(testRoot);
  const expected = (installDir) => `"${path.win32.join(installDir, 'CyberGo.exe')}"`;
  const results = [];
  const record = (name) => {
    results.push(name);
    console.log(`PASS ${name}`);
  };

  try {
    const nsi = path.join(workDir, 'harness.nsi');
    writeHarnessScript(nsi, { pluginDir, runKey: registry.runKey, approvedKey: registry.approvedKey });
    const harness = compileHarness({ makensis, env: nsisEnv }, nsi, workDir);
    registry.cleanup();

    // 1. Fresh install: checkbox starts unchecked; checking writes the tray
    //    command (the app's default start-minimized state is true) and clears
    //    any stale StartupApproved value.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-checked');
      registry.set(registry.approvedKey, RUN_VALUE, 'REG_BINARY', '020000000000000000000000');
      const states = runPowerShellPage(harness, dir, 'checked');
      assert(states.initial === 0, `fresh checkbox should start unchecked, got ${states.initial}`);
      assert(states.after === 1, `checking the box should set it checked, got ${states.after}`);
      const value = registry.get(registry.runKey, RUN_VALUE);
      assert(
        value === `${expected(dir)} --hidden`,
        `fresh checked install should write the hidden command, got ${JSON.stringify(value)}`,
      );
      assert(!registry.has(registry.approvedKey, RUN_VALUE), 'checked install must clear StartupApproved');
      assert(fs.existsSync(path.join(dir, 'uninstall.exe')), 'installer should write the uninstaller');
      record('fresh install checked writes the tray Run entry');
    }

    // 2. Fresh install left unchecked keeps Run and StartupApproved clear.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-default-unchecked');
      registry.set(registry.approvedKey, RUN_VALUE, 'REG_BINARY', '020000000000000000000000');
      const states = runPowerShellPage(harness, dir, 'keep');
      assert(states.initial === 0, `fresh default should be unchecked, got ${states.initial}`);
      assert(!registry.has(registry.runKey, RUN_VALUE), 'default unchecked install must not write Run');
      assert(!registry.has(registry.approvedKey, RUN_VALUE), 'unchecked install must clear StartupApproved');
      record('fresh install unchecked leaves startup off');
    }

    // 3. Existing hidden Run entry prechecks the box and keeps --hidden.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-existing-hidden');
      const existing = '"C:\\Old\\CyberGo.exe" --hidden';
      registry.set(registry.runKey, RUN_VALUE, 'REG_SZ', existing);
      registry.set(registry.approvedKey, RUN_VALUE, 'REG_BINARY', '020000000000000000000000');
      const states = runPowerShellPage(harness, dir, 'keep');
      assert(states.initial === 1, `existing Run entry should precheck the box, got ${states.initial}`);
      const value = registry.get(registry.runKey, RUN_VALUE);
      assert(
        value === `${expected(dir)} --hidden`,
        `upgrade should keep --hidden, got ${JSON.stringify(value)}`,
      );
      assert(!registry.has(registry.approvedKey, RUN_VALUE), 'checked upgrade must clear StartupApproved');
      record('existing hidden Run entry prechecks and preserves --hidden');
    }

    // 4. Existing visible Run entry prechecks the box and keeps it visible.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-existing-visible');
      registry.set(registry.runKey, RUN_VALUE, 'REG_SZ', '"C:\\Old\\CyberGo.exe"');
      const states = runPowerShellPage(harness, dir, 'keep');
      assert(states.initial === 1, `existing visible Run entry should precheck, got ${states.initial}`);
      const value = registry.get(registry.runKey, RUN_VALUE);
      assert(
        value === expected(dir),
        `upgrade should keep the visible command, got ${JSON.stringify(value)}`,
      );
      record('existing visible Run entry preserves its command shape');
    }

    // 5. Unchecking an existing entry removes both Run and StartupApproved.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-uncheck-existing');
      registry.set(registry.runKey, RUN_VALUE, 'REG_SZ', '"C:\\Old\\CyberGo.exe" --hidden');
      registry.set(registry.approvedKey, RUN_VALUE, 'REG_BINARY', '020000000000000000000000');
      const states = runPowerShellPage(harness, dir, 'unchecked');
      assert(states.initial === 1 && states.after === 0, `unchecking failed: ${JSON.stringify(states)}`);
      assert(!registry.has(registry.runKey, RUN_VALUE), 'unchecked upgrade must remove Run');
      assert(!registry.has(registry.approvedKey, RUN_VALUE), 'unchecked upgrade must remove StartupApproved');
      record('unchecking removes the existing registration');
    }

    // 6. Silent installs skip the page and never invent or alter startup state.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-silent-fresh');
      runSilent(harness, ['/S', `/D=${dir}`], 'silent install');
      assert(fs.existsSync(path.join(dir, 'uninstall.exe')), 'silent install should complete');
      assert(!registry.has(registry.runKey, RUN_VALUE), 'silent install must leave a fresh Run key absent');
      record('silent install leaves startup untouched');
    }

    // 7. Update-mode installs preserve an existing registration. The silent
    //    path skips the page directly; the interactive path must skip it via
    //    the isUpdated guard too.
    {
      registry.reset();
      const existing = '"C:\\Old\\CyberGo.exe" --hidden';
      const dir = path.join(workDir, 'install-update');
      registry.set(registry.runKey, RUN_VALUE, 'REG_SZ', existing);
      registry.set(registry.approvedKey, RUN_VALUE, 'REG_BINARY', '020000000000000000000000');
      runSilent(harness, ['/S', '--updated', `/D=${dir}`], 'silent update install');
      assert(registry.get(registry.runKey, RUN_VALUE) === existing, 'update must preserve Run');
      assert(registry.has(registry.approvedKey, RUN_VALUE), 'update must preserve StartupApproved');

      const interactiveDir = path.join(workDir, 'install-update-interactive');
      const interactive = spawnSync(harness, ['--updated', `/D=${interactiveDir}`], {
        encoding: 'utf8',
        timeout: 30000,
        windowsHide: true,
      });
      assert(
        interactive.status === 0,
        `interactive update install exited ${interactive.status}:\n${interactive.stdout ?? ''}\n${interactive.stderr ?? ''}`,
      );
      assert(
        fs.existsSync(path.join(interactiveDir, 'uninstall.exe')),
        'interactive update install should complete',
      );
      assert(registry.get(registry.runKey, RUN_VALUE) === existing, 'interactive update must preserve Run');
      assert(registry.has(registry.approvedKey, RUN_VALUE), 'interactive update must preserve StartupApproved');
      record('update installs preserve existing startup registration');
    }

    // 8. Normal uninstall removes Run and StartupApproved.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-uninstall');
      runPowerShellPage(harness, dir, 'checked');
      assert(registry.has(registry.runKey, RUN_VALUE), 'checked install should seed Run');
      const uninstaller = path.join(dir, 'uninstall.exe');
      // Run a copy outside the install directory with _?=, matching the way
      // electron-builder invokes the old uninstaller during an upgrade. NSIS
      // then uninstalls in place from the copy without spawning another temp
      // copy of itself, so completion and directory removal are deterministic.
      const runner = path.join(workDir, 'uninstall-runner-normal.exe');
      fs.copyFileSync(uninstaller, runner);
      runSilent(runner, ['/S', `_?=${dir}`], 'normal uninstall');
      await waitFor(() => !fs.existsSync(dir), 'normal uninstall to finish');
      assert(!registry.has(registry.runKey, RUN_VALUE), 'normal uninstall must remove Run');
      assert(!registry.has(registry.approvedKey, RUN_VALUE), 'normal uninstall must remove StartupApproved');
      record('normal uninstall removes the startup registration');
    }

    // 9. Update-mode uninstall (`--updated`) leaves the registration intact;
    //    the old uninstaller runs with that flag during installer-driven upgrades.
    {
      registry.reset();
      const dir = path.join(workDir, 'install-update-uninstall');
      runPowerShellPage(harness, dir, 'checked');
      const existing = registry.get(registry.runKey, RUN_VALUE);
      registry.set(registry.approvedKey, RUN_VALUE, 'REG_BINARY', '020000000000000000000000');
      const uninstaller = path.join(dir, 'uninstall.exe');
      const runner = path.join(workDir, 'uninstall-runner-updated.exe');
      fs.copyFileSync(uninstaller, runner);
      runSilent(runner, ['/S', '--updated', `_?=${dir}`], 'updated uninstall');
      await waitFor(() => !fs.existsSync(dir), 'updated uninstall to finish', 20000);
      const after = registry.get(registry.runKey, RUN_VALUE);
      assert(after === existing, `updated uninstall must preserve Run (expected ${existing}, got ${after})`);
      assert(registry.has(registry.approvedKey, RUN_VALUE), 'updated uninstall must preserve StartupApproved');
      record('updated uninstall preserves the startup registration');
    }

    console.log(`INSTALLER PASS: ${results.length} isolated Start with Windows scenarios`);
  } finally {
    registry.cleanup();
    const started = Date.now();
    for (;;) {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
        break;
      } catch (error) {
        if (Date.now() - started > 10000) {
          console.warn(`Could not remove temp folder ${workDir}: ${error.message}`);
          break;
        }
        await delay(200);
      }
    }
  }
}

main().catch((error) => {
  console.error('INSTALLER FAIL:', error?.stack || error?.message || error);
  process.exitCode = 1;
});
