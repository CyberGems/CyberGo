'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Suite-standard tray menu bridge (same channel contract as CyberViewer and
// CyberLauncher). CommonJS on purpose: this package.json uses "type": "module".
const trayMenuBridge = {
  onState: (cb) => {
    const handler = (_event, state) => {
      try {
        if (typeof cb === 'function') cb(state);
      } catch (err) {
        console.error('[TRAY-PRELOAD] onState handler error:', err);
      }
    };
    ipcRenderer.on('tray-menu-state', handler);
    return () => ipcRenderer.removeListener('tray-menu-state', handler);
  },
  onShow: (cb) => {
    const handler = () => {
      try {
        if (typeof cb === 'function') cb();
      } catch (err) {
        console.error('[TRAY-PRELOAD] onShow handler error:', err);
      }
    };
    ipcRenderer.on('tray-menu-show', handler);
    return () => ipcRenderer.removeListener('tray-menu-show', handler);
  },
  onReset: (cb) => {
    const handler = () => {
      try {
        if (typeof cb === 'function') cb();
      } catch (err) {
        console.error('[TRAY-PRELOAD] onReset handler error:', err);
      }
    };
    ipcRenderer.on('tray-menu-reset', handler);
    return () => ipcRenderer.removeListener('tray-menu-reset', handler);
  },
  action: (action, payload) => {
    try {
      ipcRenderer.send('tray-menu-action', action, payload);
    } catch (err) {
      console.error('[TRAY-PRELOAD] action error:', err);
    }
  },
  ready: (rect) => {
    try {
      ipcRenderer.send('tray-menu-ready', rect);
    } catch (err) {
      console.error('[TRAY-PRELOAD] ready error:', err);
    }
  },
  hide: () => {
    try {
      ipcRenderer.send('tray-menu-hide');
    } catch (err) {
      console.error('[TRAY-PRELOAD] hide error:', err);
    }
  },
  requestState: () => {
    try {
      ipcRenderer.send('tray-menu-request-state');
    } catch (err) {
      console.error('[TRAY-PRELOAD] requestState error:', err);
    }
  },
};

const trayPinTipBridge = {
  onState: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_e, state) => cb(state);
    ipcRenderer.on('tray-pin-tip-state', handler);
    return () => ipcRenderer.removeListener('tray-pin-tip-state', handler);
  },
  requestState: () => {
    try {
      ipcRenderer.send('tray-pin-tip-request-state');
    } catch (err) {
      console.error('[TRAY-PRELOAD] request pin state error:', err);
    }
  },
  ready: (height) => {
    try {
      ipcRenderer.send('tray-pin-tip-ready', { height });
    } catch (err) {
      console.error('[TRAY-PRELOAD] pin ready error:', err);
    }
  },
  dismiss: (dontShow) => {
    try {
      ipcRenderer.send('tray-pin-tip-dismiss', Boolean(dontShow));
    } catch (err) {
      console.error('[TRAY-PRELOAD] pin dismiss error:', err);
    }
  },
  openSettings: (dontShow) => {
    try {
      ipcRenderer.send('tray-pin-tip-open-settings', Boolean(dontShow));
    } catch (err) {
      console.error('[TRAY-PRELOAD] pin open settings error:', err);
    }
  },
};

try {
  contextBridge.exposeInMainWorld('trayMenu', trayMenuBridge);
  contextBridge.exposeInMainWorld('trayPinTip', trayPinTipBridge);
  contextBridge.exposeInMainWorld('electronAPI', { trayMenu: trayMenuBridge, trayPinTip: trayPinTipBridge });
} catch (err) {
  console.error('[TRAY-PRELOAD] Failed to expose bridges:', err);
}
