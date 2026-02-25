// ============================================================
// Backup / Restore
// ============================================================
// Pozn.: Účel je „1:1“ migrace mezi počítači.
// - Data (produkty včetně obrázků, účtenky, zákazníci, zaměstnanci + docházka…)
// - Nastavení
// - Odložené nákupy
// - Vybrané UI preference (např. šířka sidebaru)
//
// Důležité:
// - licence v Electronu je uložená v userData/pos_license.json (mimo localStorage)
//   a není součástí tohoto JSON exportu.

function _buildBackupPayload() {
    return {
        __backupVersion: 2,
        exportedAt: new Date().toISOString(),
        data: {
            products: state.products,
            categories: state.categories,
            transactions: state.transactions,
            settings: state.settings,
            customers: state.customers,
            employees: state.employees,
            attendance: state.attendance,
            parkedOrders: state.parkedOrders || []
        },
        extra: {
            // věci mimo state (UI preference apod.)
            localStorage: {
                pos_sidebar_width: localStorage.getItem('pos_sidebar_width') || "",
                pos_license_active: localStorage.getItem('pos_license_active') || ""
            }
        }
    };
}

function exportData() {
    const backup = _buildBackupPayload();

    // Blob je spolehlivější než data: URL (hlavně když jsou v produktech obrázky)
    const json = JSON.stringify(backup);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const node = document.createElement('a');
    node.href = url;
    node.download = `pokladna_zaloha_${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(node);
    node.click();
    node.remove();

    // úklid
    setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch (_) {}
    }, 2500);
}

function importData(input) {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const raw = JSON.parse(e.target.result);

            // Podpora dvou formátů:
            // 1) starý: { products, categories, ... }
            // 2) nový: { __backupVersion, exportedAt, data:{...}, extra:{...} }
            const payload = (raw && raw.data && raw.data.products) ? raw.data : raw;

            if (!payload || !payload.products) {
                alert("Vybraný soubor není platná záloha pokladny.");
                return;
            }

            if (confirm("Opravdu chcete přepsat všechna data v pokladně touto zálohou? Aplikace se restartuje.")) {
                // Načtení všech dat ze zálohy
                state.products = payload.products || [];
                state.categories = payload.categories;
                state.transactions = payload.transactions || [];
                state.settings = payload.settings || {};
                state.customers = payload.customers || [];
                state.employees = payload.employees || [];
                state.attendance = payload.attendance || [];
                state.parkedOrders = payload.parkedOrders || [];

                // Nejprve ulož state do localStorage
                saveData();

                // A pak případné extra klíče (UI preference apod.)
                const extraLS = (raw && raw.extra && raw.extra.localStorage) ? raw.extra.localStorage : null;
                if (extraLS) {
                    if (typeof extraLS.pos_sidebar_width !== 'undefined') {
                        localStorage.setItem('pos_sidebar_width', String(extraLS.pos_sidebar_width || ""));
                    }
                    if (typeof extraLS.pos_license_active !== 'undefined') {
                        localStorage.setItem('pos_license_active', String(extraLS.pos_license_active || ""));
                    }
                }

                location.reload();
            }
        } catch (err) {
            alert("Chyba při čtení souboru zálohy.");
        }
    };

    reader.readAsText(file);
    // umožní nahrát stejný soubor znovu (po opravě apod.)
    try { input.value = ''; } catch (_) {}
}
// DEMO reset: smaže pouze vystavené účtenky (transakce)
async function demoResetReceipts() {
  try {
    const ok = await showConfirm(
      `Opravdu chcete smazat všechny vystavené účtenky?\n\n` +
      `• Smaže se pouze historie účtenek (prodeje).\n` +
      `• Produkty, zaměstnanci, nastavení a zákazníci zůstanou beze změny.\n\n` +
      `Tuto akci nelze vrátit zpět.`
    );
    if (!ok) return;

    // Smaž pouze transakce (účtenky)
    state.transactions = [];

    // Ulož do localStorage
    saveData();

    // Překresli relevantní části UI (pokud existují)
    if (typeof renderSettingsReceipts === 'function') renderSettingsReceipts();
    if (typeof updateDashboard === 'function') updateDashboard();
    if (typeof renderDashboard === 'function') renderDashboard();

    showAlert('Hotovo. Účtenky byly smazány.');
  } catch (e) {
    console.error('DEMO reset failed:', e);
    showAlert('Nepodařilo se smazat účtenky. Zkuste to prosím znovu.');
  }
}

// ============================================================
// Tovární nastavení: vymaže VŠECHNA data (kromě licence)
// - produkty (vč. obrázků)
// - kategorie
// - zákazníci
// - zaměstnanci + docházka
// - účtenky (transakce)
// - odložené nákupy
// - základní nastavení (firma, tisk, slevy, mřížka…)
// Licence zůstává, protože je uložená mimo localStorage (Electron userData).
// ============================================================
async function factoryResetAll() {
  try {
    const ok = await showConfirm(
      `⚠️ TOVÁRNÍ NASTAVENÍ\n\n` +
      `Tato akce kompletně vymaže všechna data v pokladně:\n` +
      `• Zaměstnanci + docházka\n` +
      `• Zákazníci\n` +
      `• Produkty (vč. obrázků) + kategorie\n` +
      `• Účtenky (historie prodejů)\n` +
      `• Odložené nákupy\n` +
      `• Základní nastavení firmy (IČO, DIČ, adresa…), tisk, slevy…\n\n` +
      `Licence se NEMAŽE.\n\n` +
      `Pokračovat?`
    );
    if (!ok) return;

    // Extra ochrana: vyžadujeme PIN správce
    const pin = await showNumberInput('Zadejte PIN správce pro potvrzení', '');
    if (pin === null) return;
    if (typeof _isManagerPin === 'function') {
      if (!_isManagerPin(pin)) {
        showAlert('❌ Neplatný PIN. Tovární nastavení zrušeno.');
        return;
      }
    }

    // Reset runtime stavu
    state.products = [];
    state.categories = ["Ostatní"]; // minimální výchozí kategorie
    state.transactions = [];
    state.customers = [];
    state.employees = [];
    state.attendance = [];
    state.parkedOrders = [];

    state.cart = [];
    state.currentDiscount = 0;
    state.activeCategory = "Vše";
    state.activePage = 0;
    state.activeCustomer = null;

    // Reset nastavení na čisté defaulty (bez demo textů)
    state.settings = {
      licenseLevel: 1,
      password: "",
      managerPassword: "",
      // Legacy řádky na účtence – necháváme prázdné, aby se nepsaly demo údaje
      receiptLines: "",
      nextReceiptId: 1,
      receiptNumberPrefix: "",
      gridCols: 5,
      gridRows: 4,
      isVatPayer: false,
      printerWidth: 80,
      printerDeviceName: "",
      autoPrint: false,
      discountPresets: [0, 10, 20, 50, 100, null],
      printerHeaderLines: Array(8).fill(""),
      printerFooterLines: Array(8).fill(""),
      printerBlankLines: 2,

      // Tisk – volitelné pokročilé parametry (držíme na defaultu)
      printerFontScale: 90,
      printerMarginLeft: 0,
      printerMarginRight: 0,
      printerMarginTop: 0,
      printerMarginBottom: 0,
      printerFontFamily: "",

      company: {
        ico: "",
        dic: "",
        companyName: "",
        storeName: "",
        address: "",
        phone: "",
        mobile: "",
        www: "",
        orText: "",
        print: {
          ico: true,
          dic: true,
          companyName: true,
          storeName: true,
          address: true,
          phone: false,
          mobile: false,
          www: false,
          orText: false
        }
      }
    };

    // UI preference reset (nechceme staré rozložení po továrním resetu)
    try { localStorage.removeItem('pos_sidebar_width'); } catch (_) {}

    // Ulož do localStorage + snapshotu (pojistka pro upgrade)
    saveData();

    // Zruš přihlášení (po resetu je to "nová" pokladna)
    try { window.posSession = null; } catch (_) {}

    showAlert('✅ Hotovo. Pokladna byla uvedena do továrního nastavení. Aplikace se restartuje.');
    setTimeout(() => {
      try { location.reload(); } catch (_) {}
    }, 500);
  } catch (e) {
    console.error('Factory reset failed:', e);
    showAlert('Nepodařilo se provést tovární nastavení.');
  }
}
