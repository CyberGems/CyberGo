(function () {
  var COPY = {
    en: {
      title: 'Keep CyberGo visible in the tray',
      bodyBefore: 'Windows hides new icons behind the ',
      bodyAfter: ' arrow. Drag CyberGo to the taskbar, or pin it in Windows Settings.',
      dontShow: "Don't show again",
      gotIt: 'Got it',
      openSettings: 'Open Windows Settings',
      close: 'Close',
    },
    es: {
      title: 'Mantén CyberGo visible en la bandeja',
      bodyBefore: 'Windows oculta los iconos nuevos detrás de la flecha ',
      bodyAfter: '. Arrastra CyberGo a la barra de tareas, o fíjalo en Configuración de Windows.',
      dontShow: 'No mostrar más',
      gotIt: 'Entendido',
      openSettings: 'Abrir Configuración de Windows',
      close: 'Cerrar',
    },
  };

  var cardEl = document.getElementById('tipCard');
  var titleEl = document.getElementById('pinTitle');
  var bodyEl = document.getElementById('pinBody');
  var closeBtn = document.getElementById('closeBtn');
  var dontShowRow = document.getElementById('dontShowRow');
  var dontShowCheck = document.getElementById('dontShowCheck');
  var dontShowText = document.getElementById('dontShowText');
  var gotItBtn = document.getElementById('gotItBtn');
  var openSettingsBtn = document.getElementById('openSettingsBtn');

  var currentState = { lang: 'en', theme: 'cybergo', automatic: true };

  function notifyHeight() {
    if (!window.trayPinTip || !cardEl) return;
    requestAnimationFrame(function () {
      var rect = cardEl.getBoundingClientRect();
      var totalHeight = Math.ceil(rect.height) + 24;
      window.trayPinTip.ready(totalHeight);
    });
  }

  function applyState(state) {
    if (state && typeof state === 'object') {
      currentState = {
        lang: state.lang === 'es' ? 'es' : 'en',
        theme: state.theme === 'gray' || state.theme === 'light' ? state.theme : 'cybergo',
        automatic: state.automatic !== false,
      };
    }

    var lang = currentState.lang;
    var c = COPY[lang] || COPY.en;
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-theme', currentState.theme);

    if (titleEl) titleEl.textContent = c.title;
    if (bodyEl) {
      bodyEl.textContent = '';
      bodyEl.appendChild(document.createTextNode(c.bodyBefore));
      var badge = document.createElement('span');
      badge.className = 'pin-chevron-inline';
      badge.textContent = '^';
      bodyEl.appendChild(badge);
      bodyEl.appendChild(document.createTextNode(c.bodyAfter));
    }
    if (closeBtn) closeBtn.setAttribute('aria-label', c.close);
    if (dontShowText) dontShowText.textContent = c.dontShow;
    if (dontShowRow) dontShowRow.hidden = !currentState.automatic;
    if (gotItBtn) gotItBtn.textContent = c.gotIt;
    if (openSettingsBtn) openSettingsBtn.textContent = c.openSettings;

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
