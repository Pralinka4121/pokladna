const { contextBridge, ipcRenderer } = require('electron');

// API do rendereru (web aplikace)
contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // tiskárny
  getPrinters: () => ipcRenderer.invoke('getPrinters'),

  // silent print
  print: (opts) => ipcRenderer.invoke('print', opts || {}),

  // tisk pouze účtenky (spolehlivé)
  printReceiptHtml: (payload) => ipcRenderer.invoke('printReceiptHtml', payload || {}),

  // pojistka dat (snapshot)
  saveSnapshot: (snapshot) => ipcRenderer.invoke('saveSnapshot', snapshot),
  loadSnapshot: () => ipcRenderer.invoke('loadSnapshot'),

  // licence
  licenseGetStatus: () => ipcRenderer.invoke('license:getStatus'),
  licenseActivate: (key) => ipcRenderer.invoke('license:activate', key),
  licenseDeactivate: () => ipcRenderer.invoke('license:deactivate'),


  // kiosk exit
  exitKiosk: () => ipcRenderer.invoke('exitKiosk'),

  // ukončit aplikaci (např. tlačítko na PIN obrazovce)
  quitApp: () => ipcRenderer.invoke('app:quit'),

  // Windows touch klávesnice (TabTip / OSK)
  showTouchKeyboard: () => ipcRenderer.invoke('showTouchKeyboard')
});

// Auto-restore: když by se po upgradu vymazal/změnil storage, zkusíme obnovit z pos_snapshot.json
window.addEventListener('DOMContentLoaded', async () => {
  try {
    const hasCore =
      !!localStorage.getItem('pos_settings') ||
      !!localStorage.getItem('pos_products') ||
      !!localStorage.getItem('pos_transactions');

    if (hasCore) return;

    const snap = await ipcRenderer.invoke('loadSnapshot');
    if (!snap || typeof snap !== 'object') return;

    const data = snap.data || snap;

    if (data.products) localStorage.setItem('pos_products', JSON.stringify(data.products));
    if (data.categories !== undefined) localStorage.setItem('pos_categories', JSON.stringify(data.categories));
    if (data.transactions) localStorage.setItem('pos_transactions', JSON.stringify(data.transactions));
    if (data.settings) localStorage.setItem('pos_settings', JSON.stringify(data.settings));
    if (data.customers) localStorage.setItem('pos_customers', JSON.stringify(data.customers));
    if (data.employees) localStorage.setItem('pos_employees', JSON.stringify(data.employees));
    if (data.attendance) localStorage.setItem('pos_attendance', JSON.stringify(data.attendance));
    if (data.parkedOrders) localStorage.setItem('pos_parked', JSON.stringify(data.parkedOrders));

    const extra = snap.extra || snap.localStorage || {};
    if (extra.pos_license_active !== undefined) localStorage.setItem('pos_license_active', String(extra.pos_license_active || ""));
    if (extra.pos_sidebar_width !== undefined) localStorage.setItem('pos_sidebar_width', String(extra.pos_sidebar_width || ""));

    // Reload s obnovenými daty
    location.reload();
  } catch (e) {
    console.error('Snapshot restore failed', e);
  }
});
