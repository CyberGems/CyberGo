(function () {
  // Text for the tip. The main process sends the active language's section of
  // the app catalog with every state push, so this popup reads the same strings
  // as the rest of the app instead of keeping a second dictionary.
  var COPY = {};

  var cardEl = document.getElementById('tipCard');
  var titleEl = document.getElementById('pinTitle');
  var bodyEl = document.getElementById('pinBody');
  var closeBtn = document.getElementById('closeBtn');
  var dontShowRow = document.getElementById('dontShowRow');
  var dontShowCheck = document.getElementById('dontShowCheck');
  var dontShowText = document.getElementById('dontShowText');
  var gotItBtn = document.getElementById('gotItBtn');
  var openSettingsBtn = document.getElementById('openSettingsBtn');
  var gotItLabel = document.getElementById('gotItLabel');
  var openSettingsLabel = document.getElementById('openSettingsLabel');

  var currentState = { lang: 'en', theme: 'cybergo', tint: 'cyan', automatic: true };
  var prevAutomatic = null;
  // Mirrors the accent family in src/lib/tints.ts. This page is plain script
  // with no bundler, so it cannot import the module; only the two values it
  // paints are copied, per face.
  var pinTints = {
    cyan: { dark: '#0d818d', light: '#0d818c' },
    coral: { dark: '#c64d28', light: '#c24924' },
    blue: { dark: '#2e74d2', light: '#2f74d3' },
    violet: { dark: '#705eef', light: '#5a46ec' },
    pink: { dark: '#c723ac', light: '#bf22a5' },
    red: { dark: '#ad1f2f', light: '#a51d2d' },
    green: { dark: '#278450', light: '#27844f' },
    amber: { dark: '#9b6a0d', light: '#9b6b0d' },
    rose: { dark: '#c2456b', light: '#c44a6f' },
    silver: { dark: '#5c6470', light: '#525a66' },
  };

  function applyBrandPalette(palette) {
    if (!palette || typeof palette !== 'object') return;
    var rootStyle = document.documentElement.style;
    ['base', 'mid', 'bright', 'tab', 'line'].forEach(function (key) {
      var value = palette[key];
      if (typeof value === 'string' && value.trim()) {
        rootStyle.setProperty('--brand-' + key, value);
      }
    });
  }

  /** Transparent bleed around the card in tray-pin-tip.css; the window height
      is the card height plus this bleed on both sides. */
  var SHELL_PADDING = 44;
  var STAGE_ICON_SRC = '../icon.png';

  /** Hold the choreography until the app icon is decoded, then let it start
      from the top so the first run never shows an empty source cell. */
  function warmAnimationIcon() {
    var stageEl = document.querySelector('.tray-pin-anim-stage');
    if (!stageEl) return;
    var settled = false;
    var markReady = function () {
      if (settled) return;
      settled = true;
      stageEl.classList.add('is-ready');
    };
    if (typeof Image === 'undefined') {
      markReady();
      return;
    }
    var probe = new Image();
    probe.onload = markReady;
    probe.onerror = markReady;
    probe.src = STAGE_ICON_SRC;
    if (typeof probe.decode === 'function') {
      probe.decode().then(markReady).catch(markReady);
    }
    setTimeout(markReady, 1500);
  }

  function notifyHeight() {
    if (!window.trayPinTip || !cardEl) return;
    requestAnimationFrame(function () {
      var rect = cardEl.getBoundingClientRect();
      var totalHeight = Math.ceil(rect.height) + SHELL_PADDING * 2;
      window.trayPinTip.ready(totalHeight);
    });
  }

  /** Preserves hue while darkening RGB uniformly until white ink clears 4.5:1 contrast. */
  function withReadableWhiteText(hex) {
    var match = /^#([0-9a-fA-F]{6})$/.exec(String(hex || '').trim());
    if (!match) return '#000000';
    var base = [0, 2, 4].map(function (offset) {
      return parseInt(match[1].slice(offset, offset + 2), 16);
    });
    for (var step = 100; step >= 0; step--) {
      var channels = base.map(function (channel) {
        return Math.round((channel * step) / 100);
      });
      var lin = channels.map(function (channel) {
        var v = channel / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      var luminance = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
      if (1.05 / (luminance + 0.05) >= 4.5) {
        return (
          '#' +
          channels
            .map(function (channel) {
              return channel.toString(16).padStart(2, '0');
            })
            .join('')
        );
      }
    }
    return '#000000';
  }

  /** Writes the tinted accent for the current theme (including Gray and Silver). */
  function applyPinTint() {
    var root = document.documentElement;
    var tint = pinTints[currentState.tint] || pinTints.cyan;
    var value = currentState.theme === 'light' ? tint.light : tint.dark;
    root.style.setProperty('--pin-accent', value);
    root.style.setProperty('--pin-primary-fill', withReadableWhiteText(value));
    var rgb = [1, 3, 5].map(function (offset) {
      return parseInt(value.slice(offset, offset + 2), 16);
    }).join(', ');
    root.style.setProperty('--pin-accent-rgb', rgb);
  }

  function createChevronBadge() {
    var badge = document.createElement('span');
    badge.className = 'pin-chevron-inline';
    badge.setAttribute('aria-hidden', 'true');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M3 7.5 6 4.5l3 3');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    badge.appendChild(svg);
    return badge;
  }

  function applyState(state) {
    if (state && typeof state === 'object') {
      currentState = {
        lang: typeof state.lang === 'string' ? state.lang : currentState.lang,
        theme: state.theme === 'gray' || state.theme === 'light' ? state.theme : 'cybergo',
        tint: typeof state.tint === 'string' && pinTints[state.tint] ? state.tint : currentState.tint,
        automatic: state.automatic !== false,
      };
    }

    var lang = currentState.lang;
    if (state && state.text && typeof state.text === 'object') COPY = state.text;
    // The first paint can run before the main process answers. An empty
    // catalog leaves the markup as it is instead of writing "undefined" into
    // the card.
    if (!COPY || typeof COPY.title !== 'string') return;
    var c = COPY;
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-theme', currentState.theme);
    applyPinTint();
    applyBrandPalette(state && state.brandPalette);

    if (titleEl) titleEl.textContent = c.title;
    if (bodyEl) {
      bodyEl.textContent = '';
      bodyEl.appendChild(document.createTextNode(c.bodyBefore));
      bodyEl.appendChild(createChevronBadge());
      bodyEl.appendChild(document.createTextNode(c.bodyAfter));
    }
    if (closeBtn) closeBtn.setAttribute('aria-label', c.close);
    if (dontShowText) dontShowText.textContent = c.dontShow;
    if (dontShowRow) dontShowRow.hidden = !currentState.automatic;
    if (dontShowCheck && prevAutomatic !== currentState.automatic) {
      dontShowCheck.checked = currentState.automatic;
    }
    prevAutomatic = currentState.automatic;
    if (gotItLabel) gotItLabel.textContent = c.gotIt;
    if (openSettingsLabel) openSettingsLabel.textContent = c.openSettings;

    notifyHeight();
  }

  function dismiss() {
    if (!window.trayPinTip) return;
    var dontShow = Boolean(currentState.automatic && dontShowCheck && dontShowCheck.checked);
    window.trayPinTip.dismiss(dontShow);
  }

  function openSettings() {
    if (!window.trayPinTip) return;
    var dontShow = Boolean(currentState.automatic && dontShowCheck && dontShowCheck.checked);
    window.trayPinTip.openSettings(dontShow);
  }

  if (closeBtn) closeBtn.addEventListener('click', dismiss);
  if (gotItBtn) gotItBtn.addEventListener('click', dismiss);
  if (openSettingsBtn) openSettingsBtn.addEventListener('click', openSettings);

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') dismiss();
  });

  warmAnimationIcon();

  if (window.trayPinTip) {
    window.trayPinTip.onState(applyState);
    window.trayPinTip.requestState();
  } else {
    applyState(currentState);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(notifyHeight).catch(function () {});
  }
})();
