// Rozděleno z assets/js/ui/ui.js – logika modalu Nastavení (bez změny funkčnosti)

async function openSettings() { 
    // Přístup do nastavení podle přihlášeného uživatele (PIN na startu)
    const sess = window.posSession;
    if (!sess) {
        showLoginPinModal();
        return;
    }

    const isMaster = !!sess.isManager;
    const emp = (!isMaster && sess.employeeId) ? state.employees.find(e => e.id === sess.employeeId) : null;

    // KONTROLA VSTUPU: Manager vždy; zaměstnanec pouze s právem canSettings
    if (!isMaster && (!emp || !emp.rights || !emp.rights.canSettings)) {
        return showAlert("❌ Nemáte oprávnění ke vstupu do nastavení.");
    }

    // --- POKUD PROŠEL, NASTAVÍME VIDITELNOST ZÁLOŽEK ---
    
    // 1. Tlačítko Dashboard v menu schováme, pokud na něj nemá právo
    const dashBtn = document.querySelector("button[onclick*='tab-dashboard']");
    if (dashBtn) {
        // Zobrazit jen pokud je Master NEBO zaměstnanec s právem canDashboard
        const canSeeDash = isMaster || (emp && emp.rights && emp.rights.canDashboard);
        dashBtn.style.display = canSeeDash ? 'block' : 'none';
        
        // Pokud by byl Dashboard aktivní z minula, přepneme na Basic
        if (!canSeeDash && document.getElementById('tab-dashboard').classList.contains('active')) {
            switchTab('tab-basic', document.querySelector("button[onclick*='tab-basic']"));
        }
    }

    // 2. Tlačítko Účtenky v menu schováme, pokud na něj nemá právo
    const receiptsBtn = document.getElementById('btn-tab-receipts');
    if (receiptsBtn) {
        // Zobrazit jen pokud je Master NEBO zaměstnanec s právem canReceipts
        const canSeeReceipts = isMaster || (emp && emp.rights && emp.rights.canReceipts);
        receiptsBtn.style.display = canSeeReceipts ? 'block' : 'none';

        // Pokud by byly Účtenky aktivní z minula, přepneme na Basic
        if (!canSeeReceipts && document.getElementById('tab-receipts') && document.getElementById('tab-receipts').classList.contains('active')) {
            const basicBtn = document.querySelector("button[onclick*='tab-basic']");
            if (basicBtn) switchTab('tab-basic', basicBtn);
        }
    }

    // Zbytek funkce pro načtení hodnot (stejné jako dříve)
    const safeSetVal = (id, val) => { const el = document.getElementById(id); if(el) el.value = val; };
    const safeSetChk = (id, val) => { const el = document.getElementById(id); if(el) el.checked = !!val; };

    safeSetVal('company-ico', state.settings.company?.ico || "");
    safeSetChk('print-ico', state.settings.company?.print?.ico);
    safeSetVal('company-dic', state.settings.company?.dic || "");
    safeSetChk('print-dic', state.settings.company?.print?.dic);
    safeSetVal('company-name', state.settings.company?.companyName || "");
    safeSetChk('print-company', state.settings.company?.print?.companyName);
    safeSetVal('company-store', state.settings.company?.storeName || "");
    safeSetChk('print-store', state.settings.company?.print?.storeName);

    // Adresa (nově ulice/město/PSČ). Pokud je to stará instalace a má jen "address",
    // zkusíme ji rozumně rozparsovat.
    const comp = state.settings.company || {};
    let streetVal = (comp.street ?? '').toString();
    let cityVal = (comp.city ?? '').toString();
    let pscVal = (comp.psc ?? '').toString();
    if (!streetVal && !cityVal && !pscVal && comp.address) {
        const parsed = parseLegacyAddress(comp.address);
        streetVal = parsed.street;
        cityVal = parsed.city;
        pscVal = parsed.psc;
    }
    safeSetVal('company-street', streetVal || "");
    safeSetVal('company-city', cityVal || "");
    safeSetVal('company-psc', formatPsc(pscVal || ""));
    safeSetChk('print-address', state.settings.company?.print?.address);
    safeSetVal('company-phone', state.settings.company?.phone || "");
    safeSetChk('print-phone', state.settings.company?.print?.phone);
    safeSetVal('company-mobile', state.settings.company?.mobile || "");
    safeSetChk('print-mobile', state.settings.company?.print?.mobile);
    safeSetVal('company-www', state.settings.company?.www || "");
    safeSetChk('print-www', state.settings.company?.print?.www);
    safeSetVal('company-or', state.settings.company?.orText || "");
    safeSetChk('print-or', state.settings.company?.print?.orText);

    safeSetChk('set-vat-payer', state.settings.isVatPayer);
    safeSetVal('set-receipt-prefix', state.settings.receiptNumberPrefix || "");
    safeSetVal('set-receipt-num', state.settings.nextReceiptId);
    safeSetVal('set-grid-cols', state.settings.gridCols || 4);
    safeSetVal('set-grid-rows', state.settings.gridRows || 4);
    safeSetVal('set-printer-width', state.settings.printerWidth);
    safeSetChk('set-auto-print', state.settings.autoPrint);

    // Výběr tiskárny (seznam lze načíst až ve Windows aplikaci přes Electron)
    safeSetVal('set-printer-device', state.settings.printerDeviceName || "");
    if (typeof populatePrinterDeviceSelect === 'function') {
        populatePrinterDeviceSelect(state.settings.printerDeviceName || "");
    }

    // Vzhled tisku (písmo + okraje) – použije se jen při samotném tisku
    const widthNow = parseInt(state.settings.printerWidth || 80, 10);
    const defaultFontScale = (widthNow === 58) ? 80 : 90;
    safeSetVal('set-printer-font-scale', (state.settings.printerFontScale ?? defaultFontScale));
    safeSetVal('set-printer-margin-left', (state.settings.printerMarginLeft ?? 0));
    safeSetVal('set-printer-margin-right', (state.settings.printerMarginRight ?? 0));
    safeSetVal('set-printer-margin-top', (state.settings.printerMarginTop ?? 0));
    safeSetVal('set-printer-margin-bottom', (state.settings.printerMarginBottom ?? 0));
    safeSetVal('set-printer-font-family', (state.settings.printerFontFamily ?? ""));

    const presets = state.settings.discountPresets || [0, 10, 20, 50, 100, null];
    for(let i=0; i<6; i++) {
        const val = (presets[i] === null || presets[i] === undefined) ? "" : presets[i];
        const el = document.getElementById('set-disc-' + (i+1));
        if(el) el.value = val;
    }

    for(let i=1; i<=8; i++) {
        safeSetVal('printer-header-'+i, (state.settings.printerHeaderLines && state.settings.printerHeaderLines[i-1]) || "");
        safeSetVal('printer-footer-'+i, (state.settings.printerFooterLines && state.settings.printerFooterLines[i-1]) || "");
    }
    safeSetVal('printer-blank-lines', state.settings.printerBlankLines || 0);

    renderSettingsEmployees(); 
    renderSettingsCategories(); 
    renderSettingsProducts(); 
    if(typeof renderSettingsCustomers === 'function') renderSettingsCustomers(); 
    
    document.getElementById('modal-settings').style.display = 'flex'; 
}

function saveSettingsAndClose() { 
    const getVal = (id) => document.getElementById(id).value;
    const getChk = (id) => document.getElementById(id).checked;
    const getInt = (id) => parseInt(document.getElementById(id).value);

    const street = getVal('company-street');
    const city = getVal('company-city');
    const psc = getVal('company-psc');
    const legacyAddress = buildLegacyAddress(street, city, psc);

    state.settings.company = {
        ico: getVal('company-ico'),
        dic: getVal('company-dic'),
        companyName: getVal('company-name'),
        storeName: getVal('company-store'),
        // Nové rozdělení adresy
        street: street,
        city: city,
        psc: normalizePsc(psc),
        // Pro kompatibilitu (starší části UI / případné exporty)
        address: legacyAddress,
        phone: getVal('company-phone'),
        mobile: getVal('company-mobile'),
        www: getVal('company-www'),
        orText: getVal('company-or'),
        print: {
            ico: getChk('print-ico'),
            dic: getChk('print-dic'),
            companyName: getChk('print-company'),
            storeName: getChk('print-store'),
            address: getChk('print-address'),
            phone: getChk('print-phone'),
            mobile: getChk('print-mobile'),
            www: getChk('print-www'),
            orText: getChk('print-or')
        }
    };

    state.settings.isVatPayer = getChk('set-vat-payer');
    state.settings.receiptNumberPrefix = getVal('set-receipt-prefix');
    state.settings.nextReceiptId = getInt('set-receipt-num');
    state.settings.gridCols = getInt('set-grid-cols');
    state.settings.gridRows = getInt('set-grid-rows');

    state.settings.printerWidth = getInt('set-printer-width');
    state.settings.autoPrint = getChk('set-auto-print');

    // Uložit vybranou tiskárnu (použije se ve Windows aplikaci / Electron)
    const devEl = document.getElementById('set-printer-device');
    state.settings.printerDeviceName = devEl ? (devEl.value || "") : (state.settings.printerDeviceName || "");

    const newPresets = [];
    for(let i=1; i<=6; i++) {
        const el = document.getElementById('set-disc-' + i);
        if(el && el.value.trim() !== "") {
            newPresets.push(parseFloat(el.value));
        } else {
            newPresets.push(null); 
        }
    }
    state.settings.discountPresets = newPresets;

    const headers = [];
    const footers = [];
    for(let i=1; i<=8; i++) {
        headers.push(getVal('printer-header-'+i));
        footers.push(getVal('printer-footer-'+i));
    }
    state.settings.printerHeaderLines = headers;
    state.settings.printerFooterLines = footers;
    state.settings.printerBlankLines = getInt('printer-blank-lines');

    // Vzhled tisku (písmo + okraje)
    // - velikost písma je v % (50–150)
    // - okraje jsou v mm (0–20)
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const widthNow = parseInt(state.settings.printerWidth || 80, 10);
    const defaultScale = (widthNow === 58) ? 80 : 90;

    let fontScale = parseFloat(getVal('set-printer-font-scale'));
    if (Number.isNaN(fontScale)) fontScale = defaultScale;
    state.settings.printerFontScale = clamp(fontScale, 50, 150);

    let mLeft = parseFloat(getVal('set-printer-margin-left'));
    let mRight = parseFloat(getVal('set-printer-margin-right'));
    let mTop = parseFloat(getVal('set-printer-margin-top'));
    let mBottom = parseFloat(getVal('set-printer-margin-bottom'));
    if (Number.isNaN(mLeft)) mLeft = 0;
    if (Number.isNaN(mRight)) mRight = 0;
    if (Number.isNaN(mTop)) mTop = 0;
    if (Number.isNaN(mBottom)) mBottom = 0;
    state.settings.printerMarginLeft = clamp(mLeft, 0, 20);
    state.settings.printerMarginRight = clamp(mRight, 0, 20);
    state.settings.printerMarginTop = clamp(mTop, 0, 20);
    state.settings.printerMarginBottom = clamp(mBottom, 0, 20);

    const ff = (getVal('set-printer-font-family') || '').toString();
    state.settings.printerFontFamily = ff;

    saveData(); 
    closeModal('modal-settings'); 
    renderMainScreen(); 
}

function switchTab(t, b) {
  // přepnutí záložek
  document.querySelectorAll('.tab-content').forEach(e => e.classList.remove('active'));
  document.querySelectorAll('.settings-menu-item').forEach(e => e.classList.remove('active'));

  const tab = document.getElementById(t);
  if (tab) tab.classList.add('active');
  if (b) b.classList.add('active');

  // vždy skočit nahoru v nastavení (jinak zůstane scroll z předchozí záložky a u dashboardu zmizí hlavička)
  const sc = document.querySelector('.settings-scroll-container');
  if (sc) sc.scrollTop = 0;

  // dashboard: vynutíme přepočet layoutu (graf / canvas)
  if (t === 'tab-dashboard') {
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  }
}

function openSettingsTab(tabId, level, btn) {
    if(state.settings.licenseLevel < level) {
        showAlert("Tato funkce vyžaduje vyšší verzi licence (Level " + level + ").");
        return;
    }
    switchTab(tabId, btn);
}
