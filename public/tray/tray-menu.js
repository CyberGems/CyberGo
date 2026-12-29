'use strict';

// Suite-standard tray menu (pattern from CyberViewer / CyberLauncher, adapted
// to CyberGo). DOM popup rendered in tray-menu.html; state arrives from the
// main process via tray-preload.cjs and every item reports back through
// 'tray-menu-action'.

const ICONS = {
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>',
  window: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="10" y1="4" x2="10" y2="8"/><line x1="2" y1="8" x2="22" y2="8"/><line x1="6" y1="4" x2="6" y2="8"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M3 4.5A2.5 2.5 0 0 1 5.5 2H11v18H5.5A2.5 2.5 0 0 0 3 22.5z"/><path d="M21 4.5A2.5 2.5 0 0 0 18.5 2H13v18h5.5a2.5 2.5 0 0 1 2.5 2.5z"/></svg>',
  faq: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  tag: '<svg viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
  diamond: '<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="M9 3l3 6 3-6"/></svg>',
  quit: '<svg viewBox="0 0 24 24"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
  chevronLeft: '<svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
  arrowRight: '<svg viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  appDefault: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  bug: '<svg viewBox="0 0 24 24"><path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
  clipboard: '<svg viewBox="0 0 24 24"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 13h6"/><path d="M9 17h6"/></svg>',
};

function getApi() {
  return window.trayMenu || (window.electronAPI && window.electronAPI.trayMenu) || null;
}
const stageEl = document.getElementById('stage');
const cardEl = document.getElementById('card');
const headEl = document.getElementById('head');
const headDividerEl = document.getElementById('headDivider');
const groupEl = document.getElementById('group');
const exitDividerEl = document.getElementById('exitDivider');
const exitGroupEl = document.getElementById('exitGroup');
const flyoutHelpEl = document.getElementById('flyoutHelp');
const flyoutSuiteEl = document.getElementById('flyoutSuite');

let currentState = {
  version: '',
  lang: 'en',
  isVisible: false,
  shortcut: 'Alt+Shift+G',
  hasPassword: false,
  suiteApps: [],
  flyoutSide: 'left',
  verticalAlign: 'bottom',
};
let activeFlyout = null;
let flyoutOpenTimer = null;
let flyoutCloseTimer = null;

function cancelFlyoutTimers() {
  if (flyoutOpenTimer) {
    clearTimeout(flyoutOpenTimer);
    flyoutOpenTimer = null;
  }
  if (flyoutCloseTimer) {
    clearTimeout(flyoutCloseTimer);
    flyoutCloseTimer = null;
  }
}

function getFlyoutElement(target) {
  if (target === 'help') return flyoutHelpEl;
  if (target === 'suite') return flyoutSuiteEl;
  return null;
}

function setActiveFlyout(target) {
  activeFlyout = target;
  const flyouts = [
    ['help', flyoutHelpEl],
    ['suite', flyoutSuiteEl],
  ];
  for (const [id, el] of flyouts) {
    if (!el) continue;
    const isOpen = id === activeFlyout;
    el.classList.toggle('is-open', isOpen);
    el.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
  }
  if (cardEl) {
    const triggers = cardEl.querySelectorAll('[data-flyout-trigger]');
    for (const btn of triggers) {
      const isOpen = btn.dataset.flyoutTrigger === activeFlyout;
      btn.classList.toggle('is-flyout-open', isOpen);
      btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
  }
}

function scheduleFlyoutOpen(target) {
  cancelFlyoutTimers();
  if (activeFlyout === target) return;
  const delay = activeFlyout !== null ? 60 : 120;
  flyoutOpenTimer = setTimeout(() => {
    flyoutOpenTimer = null;
    setActiveFlyout(target);
  }, delay);
}

function scheduleFlyoutClose() {
  cancelFlyoutTimers();
  if (activeFlyout === null) return;
  flyoutCloseTimer = setTimeout(() => {
    flyoutCloseTimer = null;
    setActiveFlyout(null);
  }, 220);
}

function openFlyoutAndFocusFirst(target) {
  cancelFlyoutTimers();
  setActiveFlyout(target);
  requestAnimationFrame(() => {
    const el = getFlyoutElement(target);
    if (!el) return;
    const firstBtn = el.querySelector('button.item:not(.item-empty)');
    if (firstBtn) firstBtn.focus();
  });
}

function closeFlyoutAndReturnFocus() {
  const prev = activeFlyout;
  cancelFlyoutTimers();
  setActiveFlyout(null);
  if (prev && cardEl) {
    const trigger = cardEl.querySelector(`[data-flyout-trigger="${prev}"]`);
    if (trigger) trigger.focus();
  }
}

/**
 * Text for the tray menu.
 *
 * The main process sends the active language's section of the app catalog in
 * every `tray-menu-state` push. There used to be a local `{ en, es }` table
 * here, which meant a language could reach the window and never the tray, and
 * a string added to one dictionary was invisible to the other.
 */
let trayText = {};

function t(key, vars = {}) {
  const template = trayText[key];
  let text = typeof template === 'string' ? template : key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replace(`{${k}}`, String(v));
  }
  return text;
}

function makeSeparator() {
  const sep = document.createElement('div');
  sep.className = 'submenu-divider';
  sep.setAttribute('role', 'separator');
  return sep;
}

function makeItem(def) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('role', 'menuitem');
  btn.className = 'item' + (def.danger ? ' item-danger' : '') + (def.donate ? ' item-donate' : '') + (def.stacked ? ' item-stacked' : '') + (def.disabled ? ' item-empty' : '');
  // App-style bubble via [data-tooltip]; a native title would use the OS style.
  if (def.title) btn.dataset.tooltip = def.title;

  if (def.img) {
    const img = document.createElement('img');
    img.className = def.stacked ? 'item-suite-img' : 'item-img';
    img.src = def.img;
    img.alt = '';
    img.draggable = false;
    img.addEventListener('error', () => {
      img.style.display = 'none';
      const fallbackIco = document.createElement('span');
      fallbackIco.className = def.stacked ? 'item-ico item-suite-ico' : 'item-ico';
      fallbackIco.innerHTML = ICONS[def.fallbackIcon] || (def.stacked ? ICONS.diamond : ICONS.appDefault);
      btn.prepend(fallbackIco);
    }, { once: true });
    btn.appendChild(img);
  } else if (def.icon) {
    const ico = document.createElement('span');
    ico.className = 'item-ico';
    ico.innerHTML = ICONS[def.icon] || ICONS.appDefault;
    btn.appendChild(ico);
  }

  if (def.stacked) {
    const copy = document.createElement('div');
    copy.className = 'item-copy';
    const name = document.createElement('div');
    name.className = 'item-name';
    name.textContent = def.label;
    copy.appendChild(name);
    if (def.desc) {
      const desc = document.createElement('div');
      desc.className = 'item-desc';
      desc.textContent = def.desc;
      copy.appendChild(desc);
    }
    btn.appendChild(copy);
  } else {
    const lbl = document.createElement('span');
    lbl.className = 'item-label';
    lbl.textContent = def.label;
    btn.appendChild(lbl);
  }

  if (def.shortcut) {
    const sc = document.createElement('span');
    sc.className = 'item-shortcut';
    sc.textContent = def.shortcut;
    btn.appendChild(sc);
  }

  if (def.trailingIcon) {
    const ch = document.createElement('span');
    ch.className = 'item-chevron';
    ch.innerHTML = ICONS[def.trailingIcon] || ICONS.chevron;
    btn.appendChild(ch);
  }

  if (def.localAction) {
    btn.dataset.flyoutTrigger = def.localAction;
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', activeFlyout === def.localAction ? 'true' : 'false');
    if (activeFlyout === def.localAction) {
      btn.classList.add('is-flyout-open');
    }
    btn.addEventListener('mouseenter', () => {
      scheduleFlyoutOpen(def.localAction);
    });
  } else if (def.inMainCard) {
    btn.addEventListener('mouseenter', () => {
      scheduleFlyoutClose();
    });
  }

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (def.disabled) return;
    if (def.localAction) {
      cancelFlyoutTimers();
      setActiveFlyout(activeFlyout === def.localAction ? null : def.localAction);
    } else if (def.action) {
      cancelFlyoutTimers();
      setActiveFlyout(null);
      const api = getApi();
      if (api && api.action) {
        api.action(def.action, def.payload);
      }
    }
  });

  return btn;
}

function applyBrandPalette(palette) {
  if (!palette || typeof palette !== 'object') return;
  const rootStyle = document.documentElement.style;
  for (const key of ['base', 'mid', 'bright', 'tab', 'line']) {
    const value = palette[key];
    if (typeof value === 'string' && value.trim()) {
      rootStyle.setProperty(`--brand-${key}`, value);
    }
  }
}

function applyAccentPalette(palette, theme) {
  if (!palette || typeof palette !== 'object') return;
  const rootStyle = document.documentElement.style;
  if (typeof palette.accent === 'string' && palette.accent.trim()) {
    rootStyle.setProperty('--accent', palette.accent);
  }
  if (typeof palette.accentLight === 'string' && palette.accentLight.trim()) {
    rootStyle.setProperty('--accent-light', palette.accentLight);
  }
  if (typeof palette.rgbComma === 'string' && palette.rgbComma.trim()) {
    rootStyle.setProperty('--accent-rgb', palette.rgbComma);
  }
  if (typeof palette.onAccent === 'string' && palette.onAccent.trim()) {
    rootStyle.setProperty('--accent-on', palette.onAccent);
  }
  if (typeof palette.rgbComma === 'string' && palette.rgbComma.trim()) {
    rootStyle.setProperty('--accent-glow', `rgba(${palette.rgbComma}, ${theme === 'light' ? '0.18' : '0.2'})`);
  }
}

function createBrandLogoSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  };
  const svg = make('svg', {
    viewBox: '0 0 535 535',
    'fill-rule': 'evenodd',
    'clip-rule': 'evenodd',
    class: 'head-logo',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  for (const cy of ['257', '370', '143']) {
    svg.appendChild(make('circle', {
      fill: 'var(--brand-mid, #249bb3)',
      cx: '486',
      cy,
      r: '44',
    }));
  }
  svg.appendChild(make('path', {
    fill: 'var(--brand-base, #11161f)',
    stroke: 'var(--brand-tab, #7bc6d4)',
    'stroke-width': '17',
    'stroke-miterlimit': '22.9256',
    d: 'M12 62l0 410c0,12 8,27 16,34 9,8 21,14 34,14l373 0c26,0 50,-23 50,-50l0 -406c0,-10 -4,-20 -9,-27 -1,-2 -2,-2 -3,-4 -8,-10 -22,-19 -36,-19l-377 0c-23,0 -48,24 -48,48z',
  }));
  svg.appendChild(make('path', {
    fill: 'var(--brand-bright, #5fd4e8)',
    d: 'M231 130c-42,3 -77,42 -83,89 -5,37 10,74 -23,107 -5,5 -19,19 -19,26 0,15 11,28 26,28l229 0c14,0 25,-10 25,-24 1,-17 -11,-22 -18,-29 -8,-9 -14,-19 -18,-32 -12,-33 8,-86 -25,-127 -13,-16 -36,-36 -63,-38 -1,-18 -2,-29 -16,-29 -13,0 -15,16 -15,29z',
  }));
  svg.appendChild(make('path', {
    fill: 'var(--brand-mid, #249bb3)',
    d: 'M334 122c0,24 37,34 44,97 3,25 0,33 19,33 37,0 -13,-140 -53,-140 -6,0 -10,4 -10,10z',
  }));
  svg.appendChild(make('path', {
    fill: 'var(--brand-mid, #249bb3)',
    d: 'M243 433c36,0 45,-18 56,-41l-105 0c6,22 25,42 49,41z',
  }));
  svg.appendChild(make('path', {
    fill: 'var(--brand-mid, #249bb3)',
    d: 'M158 122c0,24 -38,34 -44,97 -3,25 0,33 -19,33 -38,0 12,-140 52,-140 7,0 11,4 11,10z',
  }));
  return svg;
}

function renderHead() {
  headEl.replaceChildren();
  headDividerEl.style.display = 'block';
  const version = (currentState && currentState.version) || '';
  headEl.className = 'head';
  headEl.setAttribute('role', 'button');
  headEl.setAttribute('tabindex', '0');

  const logo = createBrandLogoSvg();

  const titleWrap = document.createElement('span');
  titleWrap.className = 'head-title';

  const wordmark = document.createElement('span');
  wordmark.className = 'brand-wordmark';
  const prefix = document.createElement('span');
  prefix.className = 'brand-wordmark__prefix';
  prefix.textContent = 'Cyber';
  const suffix = document.createElement('span');
  suffix.className = 'brand-wordmark__suffix';
  suffix.textContent = 'Go';
  wordmark.appendChild(prefix);
  wordmark.appendChild(suffix);

  const ver = document.createElement('span');
  ver.className = 'head-ver';
  ver.textContent = `v${version}`;

  titleWrap.appendChild(wordmark);
  titleWrap.appendChild(ver);
  if (currentState && currentState.dev) {
    const devChip = document.createElement('span');
    devChip.className = 'head-dev';
    devChip.textContent = 'Dev';
    titleWrap.appendChild(devChip);
  }

  headEl.appendChild(logo);
  headEl.appendChild(titleWrap);
  headEl.dataset.tooltip = t('about');
  headEl.onmouseenter = () => {
    scheduleFlyoutClose();
  };
  headEl.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const api = getApi();
    if (api && api.action) api.action('about');
  };
  headEl.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      const api = getApi();
      if (api && api.action) api.action('about');
    }
  };
}

function makeSuiteBrandHead(brandNode) {
  const head = document.createElement('div');
  head.className = 'flyout-head';
  head.appendChild(brandNode);
  return head;
}

function makeFlyoutDivider() {
  const div = document.createElement('div');
  div.className = 'divider';
  return div;
}

function renderMainView() {
  const isVis = Boolean(currentState && currentState.isVisible);
  const shortcut = (currentState && currentState.shortcut) || '';
  const showSuite = currentState ? currentState.showSuiteRecommendations !== false : true;
  const hasPassword = Boolean(currentState && currentState.hasPassword);

  const items = [];

  // Live status row
  const statusRow = document.createElement('div');
  statusRow.className = 'status-row';
  statusRow.innerHTML = `
    <span class="status-dot ${isVis ? 'active' : 'idle'}" aria-hidden="true"></span>
    <span class="status-text">${isVis ? t('statusVisible') : t('statusHidden')}</span>
  `;
  statusRow.addEventListener('mouseenter', () => scheduleFlyoutClose());
  items.push(statusRow);

  // Show / Hide action
  items.push(
    makeItem({
      action: isVis ? 'hide' : 'show',
      icon: 'window',
      label: isVis ? t('hide') : t('show'),
      inMainCard: true,
    })
  );

  // Quick capture
  items.push(
    makeItem({
      action: 'quick-capture',
      icon: 'plus',
      label: t('quickCapture'),
      shortcut: shortcut || undefined,
      inMainCard: true,
    })
  );

  // Reminders
  items.push(
    makeItem({
      action: 'reminders',
      icon: 'bell',
      label: t('reminders'),
      inMainCard: true,
    })
  );

  // Lock (only meaningful with a password set; shown muted otherwise)
  items.push(
    makeItem({
      action: 'lock',
      icon: 'lock',
      label: hasPassword ? t('lock') : t('lockUnavailable'),
      disabled: !hasPassword,
      title: hasPassword ? undefined : t('lockUnavailable'),
      inMainCard: true,
    })
  );

  // Side-by-side flyout submenus
  items.push(makeSeparator());
  items.push(
    makeItem({
      localAction: 'help',
      icon: 'help',
      label: t('help'),
      trailingIcon: 'chevron',
    })
  );
  if (showSuite) {
    items.push(
      makeItem({
        localAction: 'suite',
        icon: 'diamond',
        label: t('suite'),
        trailingIcon: 'chevron',
      })
    );
  }

  groupEl.replaceChildren(...items);

  // Exit button
  exitDividerEl.style.display = 'block';
  exitGroupEl.style.display = 'flex';
  exitGroupEl.replaceChildren(
    makeItem({
      action: 'quit',
      icon: 'quit',
      label: t('quit'),
      danger: true,
      inMainCard: true,
    })
  );
}

function renderHelpFlyout() {
  if (!flyoutHelpEl) return;
  const group = document.createElement('div');
  group.className = 'group group-bottom';
  group.replaceChildren(
    makeItem({ action: 'shortcuts', icon: 'keyboard', label: t('keyboardShortcuts') }),
    makeItem({ action: 'help-docs', icon: 'book', label: t('docs') }),
    makeItem({ action: 'help-faq', icon: 'faq', label: t('faq') }),
    makeItem({ action: 'help-changelog', icon: 'tag', label: t('changelog') }),
    makeItem({ action: 'help-issues', icon: 'bug', label: t('reportIssue') }),
    makeItem({ action: 'copy-diagnostics', icon: 'clipboard', label: t('copyDiagnostics') }),
    makeSeparator(),
    makeItem({ action: 'help-star', icon: 'star', label: t('star') }),
    makeItem({ action: 'help-website', icon: 'diamond', label: t('website') }),
    makeItem({ action: 'help-donate', icon: 'heart', label: t('donate'), donate: true }),
    makeSeparator(),
    makeItem({ action: 'show-tray-pin-tip', icon: 'pin', label: t('pinTray') }),
    makeSeparator(),
    makeItem({ action: 'help-check-updates', icon: 'refresh', label: t('checkUpdates') }),
    makeItem({ action: 'about', icon: 'info', label: t('about') })
  );
  flyoutHelpEl.replaceChildren(group);
}

function renderSuiteFlyout() {
  if (!flyoutSuiteEl) return;
  const apps = (currentState && Array.isArray(currentState.suiteApps)) ? currentState.suiteApps : [];
  const sisterApps = apps.filter((a) => a && a.slug !== 'cybergo');

  const brandBtn = document.createElement('button');
  brandBtn.type = 'button';
  brandBtn.className = 'suite-brand-mark';
  brandBtn.innerHTML = `<img class="suite-brand-logo" src="../cybergems-logo.svg" alt="" onerror="this.onerror=null;this.src='../cybergems-logo.png'"><span class="suite-brand-name">CyberGems</span>`;
  brandBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const api = getApi();
    if (api && api.action) api.action('suite-home');
  };

  const items = sisterApps.map((app) => {
    return makeItem({
      action: 'suite-app',
      payload: { site: app.site, slug: app.slug },
      img: `../suite/${app.slug}.png`,
      icon: 'diamond',
      label: app.name,
      desc: app.desc,
      stacked: true,
    });
  });

  items.push(makeSeparator());
  items.push(
    makeItem({
      action: 'suite-view-all',
      icon: 'arrowRight',
      label: t('viewAllSuite'),
    })
  );

  const group = document.createElement('div');
  group.className = 'group group-bottom';
  group.replaceChildren(...items);

  flyoutSuiteEl.replaceChildren(
    makeSuiteBrandHead(brandBtn),
    makeFlyoutDivider(),
    group
  );
}

function renderView(prepared = false) {
  const htmlLang = currentState && (currentState.htmlLang || currentState.lang);
  if (typeof htmlLang === 'string') {
    document.documentElement.lang = htmlLang;
  }
  applyBrandPalette(currentState && currentState.brandPalette);
  applyAccentPalette(currentState && currentState.accentPalette, currentState && currentState.theme);
  if (currentState && typeof currentState.theme === 'string') {
    document.documentElement.dataset.theme = ['cybergo', 'gray', 'light'].includes(currentState.theme) ? currentState.theme : 'cybergo';
  }
  if (stageEl) {
    stageEl.dataset.flyoutSide = currentState?.flyoutSide === 'right' ? 'right' : 'left';
    stageEl.dataset.verticalAlign = currentState?.verticalAlign === 'top' ? 'top' : 'bottom';
  }

  renderHead();
  groupEl.className = 'group';
  renderMainView();
  renderHelpFlyout();
  renderSuiteFlyout();

  const showSuite = currentState ? currentState.showSuiteRecommendations !== false : true;
  if (activeFlyout === 'suite' && !showSuite) {
    activeFlyout = null;
  }
  setActiveFlyout(activeFlyout);

  reportSize(prepared);
}

function measureCardHeight(el) {
  if (!el) return 0;
  return Math.max(el.scrollHeight, Math.ceil(el.getBoundingClientRect().height));
}

let revealRaf = null;

function cancelPendingReveal() {
  if (revealRaf !== null) { cancelAnimationFrame(revealRaf); revealRaf = null; }
}

function sendMeasuredSize(prepared) {
  if (!cardEl) return;
  if (stageEl) void stageEl.offsetWidth;
  const pad = 24;
  const showSuite = currentState ? currentState.showSuiteRecommendations !== false : true;
  const cardH = Math.max(
    measureCardHeight(cardEl),
    measureCardHeight(flyoutHelpEl),
    showSuite ? measureCardHeight(flyoutSuiteEl) : 0
  );
  const h = Math.ceil(cardH + 2 * pad);
  const w = Math.ceil(cardEl.offsetWidth + 2 * pad);
  const api = getApi();
  if (api && api.ready && w > 0 && h > 0) {
    api.ready({ width: w, height: h, view: 'main', prepared: Boolean(prepared) });
  }
}

function reportSize(prepared) {
  sendMeasuredSize(prepared);
}

function hideMenu() {
  cancelFlyoutTimers();
  setActiveFlyout(null);
  const api = getApi();
  if (api && api.hide) {
    api.hide();
  }
}

if (cardEl) {
  cardEl.addEventListener('mouseleave', () => {
    scheduleFlyoutClose();
  });
}

for (const flyoutEl of [flyoutHelpEl, flyoutSuiteEl]) {
  if (!flyoutEl) continue;
  flyoutEl.addEventListener('mouseenter', () => {
    cancelFlyoutTimers();
  });
  flyoutEl.addEventListener('mouseleave', () => {
    scheduleFlyoutClose();
  });
}

document.addEventListener('mousedown', (e) => {
  const target = e.target;
  if (!(target instanceof Node)) return;
  if (cardEl && cardEl.contains(target)) return;
  const openFlyout = getFlyoutElement(activeFlyout);
  if (openFlyout && openFlyout.contains(target)) return;
  hideMenu();
});

// Global key handlers
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (activeFlyout !== null) {
      closeFlyoutAndReturnFocus();
    } else {
      hideMenu();
    }
    return;
  }

  const flyoutSide = currentState?.flyoutSide === 'right' ? 'right' : 'left';
  const openKey = flyoutSide === 'left' ? 'ArrowLeft' : 'ArrowRight';
  const closeKey = flyoutSide === 'left' ? 'ArrowRight' : 'ArrowLeft';
  const openFlyoutEl = getFlyoutElement(activeFlyout);
  const activeEl = document.activeElement;
  const inFlyout = Boolean(openFlyoutEl && activeEl && openFlyoutEl.contains(activeEl));

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const scope = (inFlyout && openFlyoutEl) ? openFlyoutEl : cardEl;
    if (!scope) return;
    const buttons = Array.from(scope.querySelectorAll('button.item:not(.item-empty)'));
    if (buttons.length === 0) return;
    e.preventDefault();
    const idx = buttons.indexOf(activeEl);
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = idx === -1
      ? (delta > 0 ? 0 : buttons.length - 1)
      : (idx + delta + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
    return;
  }

  if (e.key === openKey || (!inFlyout && e.key === closeKey)) {
    const triggerTarget = activeEl && activeEl.dataset ? activeEl.dataset.flyoutTrigger : null;
    if (!inFlyout && triggerTarget) {
      e.preventDefault();
      openFlyoutAndFocusFirst(triggerTarget);
      return;
    }
  }

  if (e.key === closeKey && activeFlyout !== null) {
    e.preventDefault();
    closeFlyoutAndReturnFocus();
  }
});

// Disable right-click menu inside tray menu
document.addEventListener('contextmenu', (e) => e.preventDefault());

// Blur dismiss
window.addEventListener('blur', () => {
  cancelFlyoutTimers();
  setActiveFlyout(null);
  setTimeout(() => {
    const api = getApi();
    if (api && api.hide) api.hide();
  }, 100);
});

function resetHiddenState() {
  cancelPendingReveal();
  cancelFlyoutTimers();
  setActiveFlyout(null);
}

// Subscribe to IPC
let ipcInitialized = false;
function initIpc() {
  if (ipcInitialized) return true;
  const api = getApi();
  if (!api) return false;

  if (api.onState) {
    api.onState((state) => {
      if (state) {
        currentState = { ...currentState, ...state };
        if (state.text && typeof state.text === 'object') trayText = state.text;
        if (state.resetView) {
          cancelFlyoutTimers();
          activeFlyout = null;
        }
      }
      renderView(Boolean(state && state.prepareReveal));
    });
  }

  if (api.onShow) {
    api.onShow(() => {
      cancelPendingReveal();
      revealRaf = requestAnimationFrame(() => {
        revealRaf = null;
        if (stageEl) stageEl.classList.remove('is-offscreen');
      });
    });
  }

  if (api.onReset) {
    api.onReset(() => resetHiddenState());
  }

  ipcInitialized = true;
  return true;
}

if (!initIpc()) {
  window.addEventListener('DOMContentLoaded', () => {
    if (!initIpc()) {
      setTimeout(initIpc, 50);
      setTimeout(initIpc, 200);
    }
  });
}
