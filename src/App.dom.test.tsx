import assert from 'node:assert/strict';
import test from 'node:test';
import type { Bootstrap, Item, ItemDraft, PublicSettings } from '@shared/types';
import { setupDom } from './test/dom';

const { mount, act, flushFrames, dom } = await setupDom();
const { copyOf } = await import('./i18n');

const copy = copyOf('en');

function item(id: string, title: string, at: string): Item {
  return {
    id,
    kind: 'task',
    title,
    notes: '',
    allDay: false,
    startAt: null,
    endAt: null,
    importance: 'normal',
    color: '',
    groupId: null,
    recurrence: null,
    remindMinutes: 0,
    occurrenceAt: at,
    nextFireAt: null,
    snoozeUntil: null,
    alertKey: null,
    completedAt: null,
    deletedAt: null,
    remoteId: null,
    syncRev: 0,
    createdAt: '',
    updatedAt: '',
  };
}

const settings: PublicSettings = {
  theme: 'cybergo',
  tint: 'coral',
  colorIntensity: 100,
  language: 'en',
  soundEnabled: false,
  soundPath: '',
  lockLevel: 'hard',
  lockOnLaunch: false,
  autobackup: false,
  autobackupKeep: 3,
  openAtLogin: true,
  startMinimized: true,
  reminderAlwaysOnTop: true,
  reminderDisplayId: 0,
  reminderDisplayBounds: null,
  reminderPosition: 'bottom-right',
  passwordHint: '',
  authMethod: 'password',
  accessLogEnabled: false,
  onboardingDone: true,
  showSuiteRecommendations: true,
};

function bootstrap(overrides: Partial<PublicSettings> = {}, hasPassword = false): Bootstrap {
  return {
    items: [
      item('a', 'Alpha', '2026-01-01T10:00:00'),
      item('b', 'Beta', '2026-01-02T10:00:00'),
      { ...item('c', 'Gamma', '2026-01-03T10:00:00'), deletedAt: '2026-01-04T10:00:00' },
    ],
    groups: [],
    settings: { ...settings, ...overrides },
    locked: false,
    hasPassword,
    recovery: null,
  };
}

interface RenderOptions {
  saveError?: string;
  patchError?: boolean;
  hasPassword?: boolean;
  settings?: Partial<PublicSettings>;
}

/**
 * The whole preload API. Unknown members answer like the real ones: a
 * subscription returns its unsubscribe, a list returns an empty array and
 * everything else resolves.
 */
function createApi(options: RenderOptions = {}) {
  const calls: string[] = [];
  let confirmFirstClose: (() => void) | null = null;
  let openShortcutsListener: (() => void) | null = null;
  const saved: ItemDraft[] = [];
  const patches: Record<string, unknown>[] = [];
  const base: Record<string, unknown> = {
    getBootstrap: async () => bootstrap(options.settings, options.hasPassword),
    getAppInfo: async () => ({
      version: '0.0.0',
      electron: '',
      chrome: '',
      node: '',
      platform: 'win32',
      arch: 'x64',
      osRelease: '',
    }),
    onConfirmFirstClose: (callback: () => void) => {
      confirmFirstClose = callback;
      return () => {};
    },
    onOpenShortcuts: (callback: () => void) => {
      openShortcutsListener = callback;
      return () => { openShortcutsListener = null; };
    },
    respondFirstClose: async (action: string, remember: boolean) => {
      calls.push(`close:${action}:${remember}`);
    },
    completeItem: async (id: string) => {
      calls.push(`complete:${id}`);
    },
    deleteItem: async (id: string) => {
      calls.push(`delete:${id}`);
    },
    saveItem: async (draft: ItemDraft) => {
      if (options.saveError) throw new Error(options.saveError);
      saved.push(draft);
    },
    restoreItem: async (id: string) => {
      calls.push(`restore:${id}`);
    },
    emptyTrash: async () => {
      calls.push('emptyTrash');
    },
    patchSettings: async (patch: Record<string, unknown>) => {
      patches.push(patch);
      if (options.patchError) throw new Error('disk full');
    },
  };
  const api = new Proxy(base, {
    get(target, prop) {
      if (typeof prop === 'symbol' || prop in target) return Reflect.get(target, prop);
      const name = String(prop);
      return () => {
        if (name.startsWith('on')) return () => {};
        if (name.startsWith('list')) return Promise.resolve([]);
        return Promise.resolve(undefined);
      };
    },
  });
  (dom.window as unknown as { cyberGoAPI: unknown }).cyberGoAPI = api;
  return {
    calls,
    saved,
    patches,
    confirmFirstClose: () => confirmFirstClose!(),
    openShortcutsRequest: () => openShortcutsListener?.(),
  };
}

async function render(options: RenderOptions = {}) {
  const api = createApi(options);
  localStorage.clear();
  const { default: App } = await import('./App');
  const view = await mount(<App />);
  await flushFrames();
  return { view, ...api };
}

function rows() {
  return Array.from(document.querySelectorAll<HTMLElement>('.row'));
}

function selectedRows() {
  return rows().filter((row) => row.classList.contains('selected')).map((row) => row.getAttribute('data-id'));
}

function press(key: string, init: KeyboardEventInit = {}, target: HTMLElement = document.body) {
  return act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

function click(target: HTMLElement) {
  return act(async () => {
    target.click();
  });
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!;
  return act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}

function menuItem(label: string) {
  return Array.from(document.querySelectorAll<HTMLElement>('.item-context-menu .text-context-menu-item'))
    .find((node) => node.textContent === label)!;
}

async function openRowMenu(target: HTMLElement) {
  await act(async () => {
    target.dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  });
}

test('the table keeps its selection while a dialog owns the keyboard', async () => {
  const { view } = await render();
  assert.equal(rows().length, 2);

  await press('ArrowDown');
  assert.deepEqual(selectedRows(), ['a']);

  const settingsButton = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.settings}"]`)!;
  await act(async () => {
    settingsButton.click();
  });
  await flushFrames();
  assert.notEqual(document.querySelector('[role="dialog"]'), null);

  await press('ArrowDown');
  assert.deepEqual(selectedRows(), ['a']);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('[role="dialog"]'), null);

  await press('ArrowDown');
  assert.deepEqual(selectedRows(), ['b']);
  await view.unmount();
});

test('the palette closes with Escape and runs a row with Enter', async () => {
  const { view } = await render();
  const paletteButton = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.commandShortcut}"]`)!;

  await click(paletteButton);
  await flushFrames();
  assert.notEqual(document.querySelector('.palette'), null);
  await press('Escape');
  assert.equal(document.querySelector('.palette'), null);

  await click(paletteButton);
  await flushFrames();
  await press('Enter');
  await flushFrames();
  assert.equal(document.querySelector('.palette'), null);
  // The first row creates a new event, so its editor is what opens.
  assert.notEqual(document.querySelector('[role="dialog"]'), null);
  await view.unmount();
});

test('a double click opens the item from the table', async () => {
  const { view } = await render();
  await act(async () => {
    rows()[0].dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true }));
  });
  await flushFrames();
  const dialog = document.querySelector('[role="dialog"]');
  assert.notEqual(dialog, null);
  assert.equal(dialog!.querySelector<HTMLInputElement>('input[data-focus]')?.value, 'Alpha');
  await view.unmount();
});

test('the close-window dialog answers with the keyboard', async () => {
  const { view, calls, confirmFirstClose } = await render();

  await act(async () => {
    confirmFirstClose();
  });
  await flushFrames();
  assert.equal(document.querySelector('#close-window-title')?.textContent, copy.closeWindowTitle);
  await press('Escape');
  assert.equal(document.querySelector('#close-window-title'), null);

  await act(async () => {
    confirmFirstClose();
  });
  await flushFrames();
  await press('Enter');
  await flushFrames();
  assert.deepEqual(calls, ['close:tray:false']);

  await act(async () => {
    confirmFirstClose();
  });
  await flushFrames();
  await press(' ');
  await flushFrames();
  assert.deepEqual(calls, ['close:tray:false', 'close:quit:false']);
  await view.unmount();
});

test('the row menu edits, completes and deletes', async () => {
  const { view, calls } = await render();

  await openRowMenu(rows()[0]);
  await click(menuItem(copy.edit));
  await flushFrames();
  const editor = document.querySelector('[role="dialog"]');
  assert.notEqual(editor, null);
  assert.equal(editor!.querySelector<HTMLInputElement>('input[data-focus]')?.value, 'Alpha');
  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('[role="dialog"]'), null);

  await openRowMenu(rows()[0]);
  await click(menuItem(copy.markDone));
  await flushFrames();
  assert.deepEqual(calls, ['complete:a']);
  assert.deepEqual(selectedRows(), []);

  await openRowMenu(rows()[0]);
  await click(menuItem(copy.delete));
  await flushFrames();
  const confirm = document.querySelector('#confirm-title');
  assert.notEqual(confirm, null);
  await click(Array.from(document.querySelectorAll<HTMLButtonElement>('.row-actions .btn')).at(-1)!);
  await flushFrames();
  assert.deepEqual(calls, ['complete:a', 'delete:a']);
  await view.unmount();
});

test('the search narrows the table and the clear button restores it', async () => {
  const { view } = await render();
  const search = document.querySelector<HTMLInputElement>('input.search')!;
  await typeInto(search, 'alpha');
  assert.deepEqual(rows().map((row) => row.getAttribute('data-id')), ['a']);
  await click(document.querySelector<HTMLButtonElement>(`.search-clear[aria-label="${copy.clearSearch}"]`)!);
  assert.equal(rows().length, 2);
  await view.unmount();
});

test('the sidebar filters narrow the table', async () => {
  const { view } = await render();
  const nav = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('.nav-btn'))
    .find((node) => node.textContent?.includes(label))!;
  await click(nav(copy.overdue));
  assert.equal(rows().length, 2);
  await click(nav(copy.today));
  assert.equal(rows().length, 0);
  await click(nav(copy.all));
  assert.equal(rows().length, 2);
  await view.unmount();
});

test('editing an item saves the changed draft', async () => {
  const { view, saved } = await render();
  await act(async () => {
    rows()[0].dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true }));
  });
  await flushFrames();
  const title = document.querySelector<HTMLInputElement>('[role="dialog"] input[data-focus]')!;
  assert.equal(title.value, 'Alpha');
  await typeInto(title, 'Alpha edited');
  await press('Enter');
  await flushFrames();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, 'a');
  assert.equal(saved[0].title, 'Alpha edited');
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await view.unmount();
});

test('the trash restores an item and empties the rest', async () => {
  const { view, calls } = await render();
  const nav = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('.nav-btn'))
    .find((node) => node.textContent?.includes(label))!;
  await click(nav(copy.trash));
  assert.deepEqual(rows().map((row) => row.getAttribute('data-id')), ['c']);

  await click(rows()[0]);
  const restore = Array.from(document.querySelectorAll<HTMLElement>('.side-foot .btn'))
    .find((node) => node.textContent === copy.restore)!;
  await click(restore);
  assert.deepEqual(calls, ['restore:c']);

  const clear = Array.from(document.querySelectorAll<HTMLElement>('.side-foot .btn'))
    .find((node) => node.textContent === copy.clearTrash)!;
  await click(clear);
  await flushFrames();
  assert.equal(document.querySelector('#confirm-title')?.textContent, copy.confirmTrash);
  await click(Array.from(document.querySelectorAll<HTMLButtonElement>('.row-actions .btn')).at(-1)!);
  await flushFrames();
  assert.deepEqual(calls, ['restore:c', 'emptyTrash']);
  await view.unmount();
});

test('a save that fails keeps the editor open with the message', async () => {
  const { view } = await render({ saveError: 'title is empty' });
  await act(async () => {
    rows()[0].dispatchEvent(new dom.window.MouseEvent('dblclick', { bubbles: true }));
  });
  await flushFrames();
  const title = document.querySelector<HTMLInputElement>('[role="dialog"] input[data-focus]')!;
  await typeInto(title, 'Still here');
  await press('Enter');
  await flushFrames();
  const dialog = document.querySelector('[role="dialog"]');
  assert.notEqual(dialog, null);
  assert.ok(dialog!.textContent?.includes(copy.needTitle), `missing the message: ${dialog!.textContent}`);
  await view.unmount();
});

test('the start-minimized setting is saved from the settings dialog', async () => {
  const { view, patches } = await render();
  await click(document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.settings}"]`)!);
  await flushFrames();
  const label = Array.from(document.querySelectorAll<HTMLLabelElement>('.check'))
    .find((node) => node.textContent?.includes(copy.startMinimized))!;
  const checkbox = label.querySelector<HTMLInputElement>('input')!;
  assert.equal(checkbox.checked, true);
  await click(checkbox);
  assert.deepEqual(patches, [{ startMinimized: false }]);
  await view.unmount();
});

test('the start-minimized setting is hidden without start with Windows', async () => {
  const { view } = await render({ settings: { openAtLogin: false } });
  await click(document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.settings}"]`)!);
  await flushFrames();
  const labels = Array.from(document.querySelectorAll<HTMLLabelElement>('.check'));
  assert.equal(labels.some((node) => node.textContent?.includes(copy.startWithWindows)), true);
  assert.equal(labels.some((node) => node.textContent?.includes(copy.startMinimized)), false);
  await view.unmount();
});

/**
 * The narrow layout hides `.toolbar-label` with CSS, so a toolbar button whose
 * text lives only in that span loses its accessible name. The names have to be
 * on the button itself, which is what a screen reader and Playwright both read.
 */
test('every toolbar button keeps an accessible name without its visible label', async () => {
  const { view } = await render();
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.toolbar button'));
  // The label is removed before the name is read, so a button that relies on
  // the hidden span is left unnamed exactly as the narrow layout leaves it.
  const unnamed = buttons
    .filter((button) => {
      button.querySelector('.toolbar-label')?.remove();
      const name = (button.getAttribute('aria-label') ?? '').trim() || (button.textContent ?? '').trim();
      return name === '';
    })
    .map((button) => button.className);
  // Unmounted before asserting: a failed assertion would otherwise leave the
  // app mounted and the runner hanging on its timers.
  await view.unmount();
  assert.ok(buttons.length >= 5, `the toolbar should render its buttons, found ${buttons.length}`);
  assert.deepEqual(unnamed, [], `toolbar buttons without a name: ${unnamed.join(', ')}`);
});

async function openSettings() {
  await click(document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.settings}"]`)!);
  await flushFrames();
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  assert.notEqual(dialog, null);
  return dialog;
}

function settingsSearch(dialog: HTMLElement) {
  return dialog.querySelector<HTMLInputElement>('.settings-search-wrap input')!;
}

function visibleUnits() {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-settings-search-unit]'))
    .map((node) => node.getAttribute('data-settings-search-unit'));
}

test('settings search filters real controls across tabs and reports the count', async () => {
  const { view } = await render();
  const dialog = await openSettings();
  const search = settingsSearch(dialog);
  assert.notEqual(search, null);
  assert.equal(dialog.querySelector('.settings-nav')?.contains(search), true);
  assert.equal(document.activeElement, search);
  assert.equal(search.getAttribute('placeholder'), copy.settingsSearchPlaceholder);

  await typeInto(search, 'file');
  assert.deepEqual(visibleUnits().sort(), ['data.actions', 'data.transfer', 'notifications.sound']);
  assert.equal(document.querySelector('.settings-search-status')?.textContent, '3 settings found');
  assert.deepEqual(
    Array.from(document.querySelectorAll<HTMLElement>('[data-settings-search-tab]'))
      .map((node) => node.getAttribute('data-settings-search-tab')),
    ['notifications', 'data'],
  );
  assert.equal(document.querySelector('[data-settings-search-unit="general.language"]'), null);
  const soundToggle = dialog.querySelector<HTMLInputElement>('[data-settings-search-unit="notifications.sound"] input')!;
  assert.equal(soundToggle.disabled, false);
  await view.unmount();
});

test('settings search shows no results and the clear button restores the tab', async () => {
  const { view } = await render();
  const dialog = await openSettings();
  const search = settingsSearch(dialog);

  await typeInto(search, 'zzzz');
  assert.equal(visibleUnits().length, 0);
  assert.equal(document.querySelector('.settings-search-status')?.textContent, copy.settingsSearchNoResults);

  await click(dialog.querySelector<HTMLButtonElement>('.settings-search-wrap .search-clear')!);
  assert.equal(search.value, '');
  assert.equal(document.querySelector('.settings-search-status'), null);
  assert.notEqual(document.querySelector('[data-settings-search-unit="general.language"]'), null);
  assert.notEqual(document.querySelector('[data-settings-search-unit="general.theme"]'), null);
  assert.equal(document.activeElement, search);
  await view.unmount();
});

test('Ctrl+F focuses the settings search and Escape clears before closing', async () => {
  const { view } = await render();
  const dialog = await openSettings();
  const search = settingsSearch(dialog);
  const close = dialog.querySelector<HTMLButtonElement>('.settings-header-close')!;
  await act(async () => close.focus());
  assert.equal(document.activeElement, close);

  await act(async () => {
    document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', {
      key: 'f',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    }));
  });
  assert.equal(document.activeElement, search);

  await typeInto(search, 'language');
  assert.equal(document.querySelector('.settings-search-status')?.textContent, '1 setting found');
  assert.notEqual(document.querySelector('[data-settings-search-unit="general.language"]'), null);

  await press('Escape');
  assert.notEqual(document.querySelector('[role="dialog"]'), null);
  assert.equal(search.value, '');
  assert.equal(document.activeElement, search);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await view.unmount();
});

test('choosing a tab clears the settings search', async () => {
  const { view } = await render();
  const dialog = await openSettings();
  const search = settingsSearch(dialog);
  await typeInto(search, 'file');
  const dataTab = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.settings-nav-btn'))
    .find((button) => button.textContent?.includes(copy.data))!;
  await click(dataTab);
  assert.equal(search.value, '');
  assert.equal(document.querySelector('.settings-search-status'), null);
  const dataHeading = document.querySelector<HTMLElement>('.settings-tab-heading')!;
  assert.equal(dataHeading.querySelector('h2')?.textContent, copy.dataTitle);
  assert.notEqual(document.querySelector('[data-settings-search-unit="data.backupList"]'), null);
  await view.unmount();
});

test('the settings search field opens the app text context menu', async () => {
  const { view } = await render();
  const dialog = await openSettings();
  const search = settingsSearch(dialog);
  await act(async () => {
    search.dispatchEvent(new dom.window.MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 20,
      clientY: 20,
    }));
  });
  const menu = document.querySelector<HTMLElement>('.text-context-menu');
  assert.notEqual(menu, null);
  assert.deepEqual(
    Array.from(menu!.querySelectorAll('.text-context-menu-item')).map((node) => node.textContent),
    [
      copy.contextUndo,
      copy.contextRedo,
      copy.contextCut,
      copy.contextCopy,
      copy.contextPaste,
      copy.contextSelectAll,
      copy.contextDelete,
    ],
  );
  await act(async () => {
    menu!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(document.querySelector('.text-context-menu'), null);
  assert.notEqual(document.querySelector('[role="dialog"]'), null);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await view.unmount();
});

test('the quick setup reopens from Settings without marking onboarding again', async () => {
  const { view, patches } = await render({ settings: { onboardingDone: true } });
  const settingsDialog = await openSettings();
  const row = settingsDialog.querySelector<HTMLElement>('.settings-welcome-guide');
  assert.notEqual(row, null);
  assert.equal(row!.textContent?.includes(copy.welcomeGuideTitle), true);
  assert.equal(row!.textContent?.includes(copy.welcomeGuideDesc), true);

  const show = Array.from(row!.querySelectorAll<HTMLButtonElement>('button'))
    .find((button) => button.textContent === copy.showWelcomeGuide)!;
  await click(show);
  await flushFrames();

  const onboarding = document.querySelector<HTMLElement>('[role="dialog"]');
  assert.notEqual(onboarding, null);
  assert.equal(onboarding!.querySelector('.onboarding-title')?.textContent, copy.onboarding.step1Title);
  assert.equal(onboarding!.querySelector('.onboarding-steps li[aria-current="step"]')?.textContent, copy.onboarding.steps.welcome);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.deepEqual(patches, []);
  await view.unmount();
});

async function openShortcutsWithKeyboard() {
  await press('/', { ctrlKey: true });
  await flushFrames();
  const dialog = document.querySelector<HTMLElement>('.shortcuts-sheet');
  assert.notEqual(dialog, null);
  return dialog!;
}

test('Ctrl+/ opens the shortcuts sheet, filters it and restores focus on close', async () => {
  const { view } = await render();
  const toolbarSearch = document.querySelector<HTMLInputElement>('input.search')!;
  await act(async () => toolbarSearch.focus());
  await press('/', { ctrlKey: true }, toolbarSearch);
  assert.equal(document.querySelector('.shortcuts-sheet'), null, 'Ctrl+/ must not fire while typing in a field');

  const row = rows()[0];
  await act(async () => row.focus());
  const dialog = await openShortcutsWithKeyboard();

  assert.equal(dialog.getAttribute('role'), 'dialog');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  const titleId = dialog.getAttribute('aria-labelledby');
  assert.ok(titleId, 'the dialog needs a labelled title');
  assert.equal(document.getElementById(titleId!)?.textContent, copy.shortcutsSheet.title);
  assert.equal(dialog.querySelector('.shortcuts-sheet-heading p')?.textContent, copy.shortcutsSheet.subtitle);
  assert.equal(dialog.querySelector('.shortcuts-sheet-group h3')?.textContent, copy.shortcutsSheet.groups.general);
  assert.ok(dialog.textContent?.includes(copy.shortcutsSheet.items.openSheet));

  const search = dialog.querySelector<HTMLInputElement>('input[type="search"]')!;
  assert.equal(document.activeElement, search);
  assert.equal(search.getAttribute('placeholder'), copy.shortcutsSheet.searchPlaceholder);
  assert.equal(search.getAttribute('aria-label'), copy.shortcutsSheet.searchLabel);

  await typeInto(search, 'palette');
  const paletteGroups = [...dialog.querySelectorAll('.shortcuts-sheet-group')];
  assert.equal(paletteGroups.length, 2, 'General and Command palette both mention palette');
  assert.ok(paletteGroups.some((group) => group.querySelector('h3')?.textContent === copy.shortcutsSheet.groups.palette));
  assert.ok(dialog.textContent?.includes(copy.shortcutsSheet.items.commandPalette));

  await typeInto(search, 'zzzz-not-a-shortcut');
  assert.equal(dialog.querySelector('.shortcuts-sheet-empty')?.textContent?.trim(), copy.shortcutsSheet.noResults);

  await press('Escape');
  await flushFrames();
  assert.notEqual(document.querySelector('.shortcuts-sheet'), null, 'Escape clears the search first');
  assert.equal(search.value, '');
  assert.equal(document.activeElement, search);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('.shortcuts-sheet'), null);
  assert.equal(document.activeElement, row);
  await view.unmount();
});

test('the Help menu opens the shortcuts sheet and restores focus to the menu button', async () => {
  const { view } = await render();
  const menuButton = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.moreMenuLabel}"]`)!;
  assert.notEqual(menuButton, null);
  await click(menuButton);
  await flushFrames();
  const helpToggle = Array.from(document.querySelectorAll<HTMLButtonElement>('.more-menu-section-toggle'))
    .find((button) => button.textContent?.includes(copy.sectionHelp))!;
  assert.notEqual(helpToggle, null);
  await click(helpToggle);
  await flushFrames();
  const entry = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menu"] .menu-item'))
    .find((button) => button.textContent?.includes(copy.keyboardShortcuts))!;
  assert.notEqual(entry, null);
  assert.equal(entry.querySelector('.more-menu-shortcut')?.textContent, 'Ctrl+/');
  assert.equal(entry.getAttribute('aria-keyshortcuts'), 'Control+/');

  await act(async () => entry.focus());
  await click(entry);
  await flushFrames();
  assert.notEqual(document.querySelector('.shortcuts-sheet'), null);
  assert.equal(document.querySelector('.more-menu'), null);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('.shortcuts-sheet'), null);
  assert.equal(document.activeElement, menuButton);
  await view.unmount();
});

test('the More Help submenu follows the suite standard and keeps Donate on top', async () => {
  const { view } = await render();
  const menuButton = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.moreMenuLabel}"]`)!;
  assert.notEqual(menuButton, null);
  await click(menuButton);
  await flushFrames();

  const menus = [...document.querySelectorAll<HTMLElement>('[role="menu"]')];
  assert.equal(menus.length, 1, 'the More menu should be open');
  const rootMenu = menus[0];
  assert.equal(rootMenu.querySelector<HTMLButtonElement>('button.menu-item')?.textContent?.trim(), copy.donate);

  const helpToggle = rootMenu.querySelector<HTMLButtonElement>('button[data-section="help"]')!;
  assert.notEqual(helpToggle, null);
  await click(helpToggle);
  await flushFrames();

  const flyouts = [...document.querySelectorAll<HTMLElement>('[role="menu"]')];
  assert.equal(flyouts.length, 2, 'the Help flyout should be open beside the More menu');
  const flyout = flyouts.find((menu) => menu !== rootMenu)!;
  assert.notEqual(flyout, null);

  const expected = [
    { kind: 'item', label: copy.keyboardShortcuts },
    { kind: 'item', label: copy.helpDocs },
    { kind: 'item', label: copy.helpFaq },
    { kind: 'item', label: copy.helpChangelog },
    { kind: 'item', label: copy.helpReportIssue },
    { kind: 'item', label: copy.about.copyDiagnostics },
    { kind: 'separator' },
    { kind: 'item', label: copy.githubStar },
    { kind: 'item', label: copy.helpWebsite },
    { kind: 'separator' },
    { kind: 'item', label: copy.helpPinTray },
    { kind: 'separator' },
    { kind: 'item', label: copy.helpCheckUpdates },
    { kind: 'item', label: copy.helpAbout },
  ] as const;

  const actual = [...flyout.children].map((child) => {
    if (child.classList.contains('more-menu-divider')) return { kind: 'separator' as const };
    const button = child as HTMLButtonElement;
    return {
      kind: 'item' as const,
      label: button.querySelector('.more-menu-label')?.textContent ?? '',
      icon: button.querySelector('svg')?.getAttribute('class') ?? '',
    };
  });
  assert.deepEqual(
    actual.map(({ kind, ...rest }) => ({ kind, ...('label' in rest ? { label: rest.label } : {}) })),
    expected.map((row) => ({ ...row })),
  );
  assert.ok(!actual.some((row) => row.kind === 'item' && row.label === copy.donate), 'Donate must not be repeated in Help');
  const website = actual.find((row) => row.kind === 'item' && row.label === copy.helpWebsite);
  const websiteIcon = website && website.kind === 'item' ? website.icon : '';
  assert.ok(websiteIcon.includes('lucide-gem'), 'website row must use the suite gem icon');
  assert.ok(!websiteIcon.includes('globe'), 'website row must not use a globe');
  await view.unmount();
});

test('the shortcuts sheet closes from the X button and the backdrop and traps Tab', async () => {
  const { view } = await render();
  const opener = document.querySelector<HTMLButtonElement>(`button[aria-label="${copy.commandShortcut}"]`)!;
  await act(async () => opener.focus());
  const dialog = await openShortcutsWithKeyboard();

  const close = dialog.querySelector<HTMLButtonElement>('.shortcuts-sheet-close')!;
  const footerClose = dialog.querySelector<HTMLButtonElement>('.shortcuts-sheet-footer .btn')!;
  assert.equal(close.getAttribute('aria-label'), copy.close);
  assert.ok(footerClose.textContent?.includes(copy.close));

  await act(async () => footerClose.focus());
  await press('Tab', {}, footerClose);
  assert.equal(document.activeElement, close);

  await click(close);
  await flushFrames();
  assert.equal(document.querySelector('.shortcuts-sheet'), null);
  assert.equal(document.activeElement, opener);

  const reopened = await openShortcutsWithKeyboard();
  const backdrop = reopened.parentElement!;
  await act(async () => {
    backdrop.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  });
  await flushFrames();
  assert.equal(document.querySelector('.shortcuts-sheet'), null);
  assert.equal(document.activeElement, opener);
  await view.unmount();
});

test('the shortcuts search field uses the shared text context menu', async () => {
  const { view } = await render();
  const dialog = await openShortcutsWithKeyboard();
  const search = dialog.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    search.dispatchEvent(new dom.window.MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 20,
      clientY: 20,
    }));
  });
  const menu = document.querySelector<HTMLElement>('.text-context-menu');
  assert.notEqual(menu, null);
  assert.deepEqual(
    Array.from(menu!.querySelectorAll('.text-context-menu-item')).map((node) => node.textContent),
    [
      copy.contextUndo,
      copy.contextRedo,
      copy.contextCut,
      copy.contextCopy,
      copy.contextPaste,
      copy.contextSelectAll,
      copy.contextDelete,
    ],
  );
  await act(async () => {
    menu!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(document.querySelector('.text-context-menu'), null);
  assert.notEqual(document.querySelector('.shortcuts-sheet'), null);

  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('.shortcuts-sheet'), null);
  await view.unmount();
});

test('the tray request opens the shortcuts sheet', async () => {
  const { view, openShortcutsRequest } = await render();
  await act(async () => {
    openShortcutsRequest();
  });
  await flushFrames();
  assert.notEqual(document.querySelector('.shortcuts-sheet'), null);
  await press('Escape');
  await flushFrames();
  assert.equal(document.querySelector('.shortcuts-sheet'), null);
  await view.unmount();
});

function navButton(dialog: HTMLElement, label: string) {
  return Array.from(dialog.querySelectorAll<HTMLButtonElement>('.settings-nav-btn'))
    .find((button) => button.textContent?.includes(label))!;
}

function settingsSaved(dialog: HTMLElement) {
  return dialog.querySelector<HTMLElement>('.settings-saved')!;
}

test('a failed settings write shows an error instead of a save', async () => {
  const { view } = await render({ patchError: true });
  const dialog = await openSettings();
  await click(navButton(dialog, copy.notifications));
  const sound = dialog.querySelector<HTMLInputElement>('[data-settings-search-unit="notifications.sound"] input')!;
  assert.equal(sound.checked, false);
  await click(sound);
  await flushFrames();
  assert.equal(settingsSaved(dialog).textContent?.includes(copy.settingsSaveError), true);
  assert.equal(settingsSaved(dialog).getAttribute('role'), 'alert');
  assert.equal(settingsSaved(dialog).classList.contains('is-error'), true);
  await view.unmount();
});

test('the lock level is a radiogroup that announces the active level', async () => {
  const { view, patches } = await render({ settings: { lockLevel: 'hard' } });
  const dialog = await openSettings();
  await click(navButton(dialog, copy.security));
  const group = dialog.querySelector<HTMLElement>('[data-settings-search-unit="security.lockLevel"]')!;
  assert.equal(group.getAttribute('role'), 'radiogroup');
  assert.equal(group.getAttribute('aria-label'), copy.lockLevel);
  const radios = Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
  assert.deepEqual(
    radios.map((radio) => [radio.textContent?.includes(copy.lockVisible), radio.getAttribute('aria-checked')]),
    [[true, 'false'], [false, 'false'], [false, 'true']],
  );
  await click(radios[0]);
  await flushFrames();
  assert.deepEqual(patches.at(-1), { lockLevel: 'visible' });
  await view.unmount();
});

test('the sound label reflects the enabled state', async () => {
  const { view } = await render({ settings: { soundEnabled: false } });
  const dialog = await openSettings();
  await click(navButton(dialog, copy.notifications));
  const label = dialog.querySelector<HTMLElement>('[data-settings-search-unit="notifications.sound"]')!;
  assert.equal(label.textContent?.includes(`${copy.sound}: ${copy.soundOff}`), true);
  await view.unmount();
});

test('removing the password asks for confirmation first', async () => {
  const { view } = await render({ hasPassword: true });
  const dialog = await openSettings();
  await click(navButton(dialog, copy.security));
  const remove = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'))
    .find((button) => button.textContent === copy.removePassword)!;
  assert.notEqual(remove, null);
  await click(remove);
  await flushFrames();
  const confirm = dialog.querySelector<HTMLElement>('.settings-remove-confirm')!;
  assert.notEqual(confirm, null);
  assert.equal(confirm.textContent?.includes(copy.confirmRemoveCredentials), true);
  await view.unmount();
});

test('general and notification hints sit inside their cards', async () => {
  const { view } = await render({ settings: { openAtLogin: true } });
  const dialog = await openSettings();
  const startup = dialog.querySelector<HTMLElement>('[data-settings-search-unit="general.startWithWindows"]')!;
  assert.equal(startup.classList.contains('settings-check-card'), true);
  assert.equal(startup.textContent?.includes(copy.trayHint), true);
  const recommendations = dialog.querySelector<HTMLElement>('[data-settings-search-unit="general.showSuiteRecommendations"]')!;
  assert.equal(recommendations.textContent?.includes(copy.showSuiteRecommendationsHint), true);
  const minimized = dialog.querySelector<HTMLElement>('[data-settings-search-unit="general.startMinimized"]')!;
  assert.equal(minimized.textContent?.includes(copy.startMinimizedHint), true);
  await click(navButton(dialog, copy.notifications));
  const sound = dialog.querySelector<HTMLElement>('[data-settings-search-unit="notifications.sound"]')!;
  assert.equal(sound.classList.contains('settings-sound-card'), true);
  assert.equal(sound.textContent?.includes(copy.soundHelp), true);
  const clear = Array.from(sound.querySelectorAll<HTMLButtonElement>('button'))
    .find((button) => button.textContent === copy.defaultSound)!;
  assert.equal(clear.disabled, true);
  await view.unmount();
});

test('the launch label follows the saved method and warns without credentials', async () => {
  const { view } = await render({ settings: { authMethod: 'password' } });
  const dialog = await openSettings();
  await click(navButton(dialog, copy.security));
  const lockOnLaunch = dialog.querySelector<HTMLElement>('[data-settings-search-unit="security.lockOnLaunch"]')!;
  assert.equal(lockOnLaunch.textContent?.includes(copy.lockOnLaunchPassword), true);
  assert.equal(lockOnLaunch.textContent?.includes(copy.lockOnLaunchPin), false);
  const group = dialog.querySelector<HTMLElement>('[data-settings-search-unit="security.lockLevel"]')!;
  assert.equal(group.nextElementSibling?.textContent, copy.noPassword);
  await view.unmount();

  const pin = await render({ settings: { authMethod: 'pin' } });
  const pinDialog = await openSettings();
  await click(navButton(pinDialog, copy.security));
  const pinLabel = pinDialog.querySelector<HTMLElement>('[data-settings-search-unit="security.lockOnLaunch"]')!;
  assert.equal(pinLabel.textContent?.includes(copy.lockOnLaunchPin), true);
  assert.equal(pinLabel.textContent?.includes(copy.lockOnLaunchPassword), false);
  await pin.view.unmount();
});
