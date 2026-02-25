// --- STANDARD POS FUNCTIONS ---
function updateCustomerPanel() {
    const btn = document.getElementById('btn-customer-select');
    const creditDisplay = document.getElementById('active-cust-credit-display');
    if (state.activeCustomer) { btn.innerText = "👤 " + state.activeCustomer.name; btn.classList.add('active'); creditDisplay.innerText = `Kredit: ${state.activeCustomer.credit} Kč`; } 
    else { btn.innerText = "👤 ZÁKAZNÍK"; btn.classList.remove('active'); creditDisplay.innerText = ""; }
    updatePayModalCustomerUI();

    // Zákaznická sleva (v %) – automaticky nastaví slevu na celý nákup
    try {
        const disc = (state.activeCustomer && parseFloat(state.activeCustomer.discountPercent)) || 0;
        paymentDiscountType = 'percent';
        paymentDiscountValue = disc > 0 ? Math.max(0, Math.min(100, disc)) : 0;
        const globalInp = document.getElementById('global-disc-input');
        if (globalInp && paymentDiscountType === 'percent') globalInp.value = "";
        if (typeof renderPaymentDiscountButtons === 'function') renderPaymentDiscountButtons();
        if (typeof updatePayModalTotal === 'function') updatePayModalTotal();
    } catch (e) {}
}

function updatePayModalCustomerUI() { 
    const payBtn = document.getElementById('pay-modal-cust-btn'); 
    const creditContainer = document.getElementById('credit-payment-container'); 
    if(state.activeCustomer) { 
        payBtn.innerText = "👤 " + state.activeCustomer.name; 
        payBtn.classList.add('active'); 
        if(!isStornoMode) { creditContainer.style.display = 'block'; document.getElementById('pay-cust-balance').innerText = state.activeCustomer.credit; } 
    } else { 
        payBtn.innerText = "👤 Zákazník"; 
        payBtn.classList.remove('active'); 
        creditContainer.style.display = 'none'; 
    } 
}


// --- TOUCH HLEDÁNÍ ZÁKAZNÍKA (rozpůlená obrazovka: seznam + klávesnice) ---
function _normText(str) {
    return String(str || "")
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function _isTouchDevice() {
    return (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) || ('ontouchstart' in window);
}

let _custSearchPadBound = false;

function _bindCustomerSearchPad() {
    if (_custSearchPadBound) return;
    const input = document.getElementById('cust-search');
    if (!input) return;

    _custSearchPadBound = true;

    // Na dotyku chceme vždy vidět seznam i klávesnici zároveň
    const show = () => {
        if (_isTouchDevice()) custSearchPadShow();
    };

    input.addEventListener('focus', show);
    input.addEventListener('click', show);

    // Pointerdown je rychlejší než click (lepší pro touch kiosky)
    input.addEventListener('pointerdown', (e) => {
        try {
            if (e && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
                custSearchPadShow();
                // necháme proběhnout fokus
                setTimeout(() => { try { input.focus(); } catch(_){} }, 0);
            }
        } catch (_) {}
    });
}

function custSearchPadShow() {
    const pad = document.getElementById('cust-search-pad');
    if (pad) pad.style.display = 'flex';
}

function custSearchPadHide() {
    const pad = document.getElementById('cust-search-pad');
    if (pad) pad.style.display = 'none';
}

function _custSearchInputEl() {
    return document.getElementById('cust-search');
}

function _custSearchUpdate(val) {
    const input = _custSearchInputEl();
    if (!input) return;
    input.value = val;
    // ihned filtruj seznam, aby uživatel viděl třídění při psaní
    try { renderCustomerList(input.value); } catch (_) {}
}

function custSearchPadPress(ch) {
    const input = _custSearchInputEl();
    if (!input) return;
    _custSearchUpdate((input.value || "") + String(ch));
    try { input.focus(); } catch (_) {}
}

function custSearchPadBackspace() {
    const input = _custSearchInputEl();
    if (!input) return;
    _custSearchUpdate(String(input.value || "").slice(0, -1));
    try { input.focus(); } catch (_) {}
}

function custSearchPadClear() {
    _custSearchUpdate("");
    const input = _custSearchInputEl();
    try { if (input) input.focus(); } catch (_) {}
}

function custSearchPadOk() {
    // Nezavíráme modal – jen necháme uživatele vybrat zákazníka ze seznamu.
    // Klávesnici můžeme případně skrýt na menších obrazovkách:
    if (window.innerWidth < 900) custSearchPadHide();
    const input = _custSearchInputEl();
    try { if (input) input.focus(); } catch (_) {}
}

function custSearchPadShowAlpha() {
    const num = document.getElementById('cust-pad-numeric');
    const alpha = document.getElementById('cust-pad-alpha');
    if (num) num.style.display = 'none';
    if (alpha) alpha.style.display = 'grid';
}

function custSearchPadShowNumeric() {
    const num = document.getElementById('cust-pad-numeric');
    const alpha = document.getElementById('cust-pad-alpha');
    if (alpha) alpha.style.display = 'none';
    if (num) num.style.display = 'grid';
}

function openCustomerSelect() {
    renderCustomerList("");
    const modal = document.getElementById('modal-customer-select');
    const input = document.getElementById('cust-search');
    if (input) input.value = "";
    if (modal) modal.style.display = 'flex';
    _bindCustomerSearchPad();
    // V dotykovém režimu zobrazíme klávesnici vedle seznamu, aby uživatel viděl filtrování v reálném čase
    if (_isTouchDevice()) {
        custSearchPadShow();
    } else {
        custSearchPadHide();
    }
    if (input) input.focus();
}


function renderCustomerList(filter) { 
    const container = document.getElementById('customer-list-container'); 
    container.innerHTML = ''; 
    const needle = _normText(filter); 
    
    // Optimalizace: Vytvoříme fragment a vložíme najednou
    const fragment = document.createDocumentFragment();
    
    state.customers.filter(c => {
        const name = _normText(c.name);
        const note = _normText(c.note || "");
        const num  = _normText(c.customerNumber || "");
        const ean  = _normText(c.ean || "");
        return name.includes(needle) || note.includes(needle) || num.includes(needle) || ean.includes(needle);
    }).forEach(c => { 
        const div = document.createElement('div'); 
        div.className = 'cust-list-item'; 
        div.innerHTML = `<div style="flex:1;"><b>${c.name}</b> <span style="font-size:0.85em;color:#666;">${c.customerNumber?'(Č:'+c.customerNumber+')':''}</span></div><div style="font-weight:bold;color:${c.credit>=0?'green':'red'}">${c.credit} Kč</div>`; 
        div.onclick = () => { state.activeCustomer = c; updateCustomerPanel(); closeModal('modal-customer-select'); }; 
        fragment.appendChild(div); 
    });
    
    container.appendChild(fragment);
}

function checkScannerInput(e) { if (e.key === 'Enter') { const val = e.target.value; const matches = state.customers.filter(c => c.name.toLowerCase().includes(val.toLowerCase()) || (c.customerNumber && c.customerNumber.includes(val)) || (c.ean && c.ean.includes(val))); if (matches.length === 1) { state.activeCustomer = matches[0]; updateCustomerPanel(); closeModal('modal-customer-select'); } } }
function deselectCustomer() { state.activeCustomer = null; updateCustomerPanel(); closeModal('modal-customer-select'); }

function sortCustomers(field) { 
    if(customerSort.field === field) customerSort.dir = customerSort.dir === 'asc' ? 'desc' : 'asc'; 
    else { customerSort.field = field; customerSort.dir = 'asc'; } 
    
    state.customers.sort((a, b) => { 
        let valA = (a[field === 'number' ? 'customerNumber' : field] || '').toString().toLowerCase(); 
        let valB = (b[field === 'number' ? 'customerNumber' : field] || '').toString().toLowerCase(); 
        
        if(field === 'number' || field === 'credit') { 
            valA = parseFloat(a[field === 'number' ? 'customerNumber' : field]) || 0; 
            valB = parseFloat(b[field === 'number' ? 'customerNumber' : field]) || 0; 
        } 
        
        if (valA < valB) return customerSort.dir === 'asc' ? -1 : 1; 
        if (valA > valB) return customerSort.dir === 'asc' ? 1 : -1; 
        return 0; 
    }); 
    
    saveData(); 
    
    // Pokud je otevřené nastavení, překreslíme tabulku
    if(document.getElementById('modal-settings').style.display === 'flex') { 
        renderSettingsCustomers();
    } 
}

// Vykreslení tabulky zákazníků v Nastavení (sekce Zákazníci)
function renderSettingsCustomers() {
    const tbody = document.getElementById('settings-customers-body');
    if (!tbody) return;

    const qEl = document.getElementById('settings-customers-search');
    const qRaw = qEl ? qEl.value.trim() : "";
    const q = qRaw.toLowerCase();

    const normPhone = (s) => {
        if (!s) return "";
        const digits = String(s).replace(/\D+/g, '');
        if (digits.startsWith('420') && digits.length > 9) return digits.slice(3);
        return digits;
    };

    const getPhoneEmail = (note) => {
        if (!note) return { phone: "", email: "" };
        const parts = String(note).split('/');
        const phone = parts[0] ? parts[0].trim() : "";
        const email = parts[1] ? parts[1].trim() : "";
        return { phone, email };
    };

    const filtered = !q
        ? state.customers
        : state.customers.filter((c) => {
            const name = (c.name || "").toLowerCase();
            const num = String(c.customerNumber || "").toLowerCase();
            const ean = String(c.ean || "").toLowerCase();
            const { phone, email } = getPhoneEmail(c.note);
            const phoneNorm = normPhone(phone);
            const qDigits = q.replace(/\D+/g, '');
            return (
                name.includes(q) ||
                num.includes(q) ||
                ean.includes(q) ||
                phone.toLowerCase().includes(q) ||
                email.toLowerCase().includes(q) ||
                (qDigits && phoneNorm.includes(qDigits))
            );
        });

    const rowsHtml = filtered.map((c) => {
        const realIndex = state.customers.indexOf(c);
        const { phone, email } = getPhoneEmail(c.note);

        return `<tr>
            <td>${c.customerNumber || '-'}</td>
            <td>${c.name}</td>
            <td>${c.ean || '-'}</td>
            <td>${phone || ''}${email ? ' / ' + email : ''}</td>
            <td>${parseInt(c.credit, 10) || 0}</td>
            <td>
                <button onclick="depositCustomerCredit(${realIndex})" style="background:var(--success); color:white; padding:10px 12px; border-radius:10px; margin-right:8px;" title="Dobít">💰</button>
                <button onclick="openCustomerHistory(${realIndex})" style="background:#3498db; color:white; padding:10px 12px; border-radius:10px; margin-right:8px;" title="Historie">📜</button>
                <button onclick="openCustomerModal('edit', ${realIndex})" style="background:#f39c12; color:white; padding:10px 12px; border-radius:10px; margin-right:8px;" title="Upravit">✏️</button>
                <button onclick="deleteCustomer(${realIndex})" style="background:var(--danger); color:white; padding:10px 12px; border-radius:10px;" title="Smazat">🗑️</button>
            </td>
        </tr>`;
    }).join('');

    tbody.innerHTML = rowsHtml;
}

function normalizePhone(v) {
    if (!v) return '';
    return v.toString().replace(/\D/g, '');
}

function normalizeEmail(v) {
    if (!v) return '';
    return v.toString().trim().toLowerCase();
}

function normalizeEan(v) {
    if (!v) return '';
    return v.toString().trim().replace(/\s+/g, '');
}

function extractPhoneEmailFromNote(note) {
    let phone = '';
    let email = '';
    if (!note) return { phone, email };
    const parts = note.split('/');
    phone = (parts[0] || '').trim();
    email = (parts[1] || '').trim();
    return { phone, email };
}

async function depositCustomerCredit(index) {
    const c = state.customers[index];
    
    // OPRAVA: Změnili jsme showNumberPad na showNumberInput
    // Druhý parametr "" znamená, že pole bude na začátku prázdné
    const amountStr = await showNumberInput(`Dobít kredit pro: ${c.name}`, "");
    
    if (amountStr === null) return; // Pokud uživatel klikne na Zrušit/Křížek

    const amount = parseInt(String(amountStr).replace(/\s+/g, ''), 10);
    if (isNaN(amount) || amount <= 0) {
        showAlert("Zadejte platnou částku v Kč (bez haléřů).");
        return;
    }

    const current = parseInt(c.credit, 10) || 0;
    c.credit = current + amount;

    saveData();
    // Po dobití znovu seřadíme a překreslíme (aby se aktualizovala částka v tabulce)
    sortCustomers(customerSort.field); 
    showAlert(`Kredit dobit. Stav: <b>${c.credit} Kč</b>`);
}


async function deleteCustomer(index) {
    const c = state.customers[index];
    if(await showConfirm(`Opravdu chcete smazat zákazníka?\n\n<b>${c.name}</b>`)) {
        if(await showConfirm(`⚠️ POZOR: Tato akce je nevratná!\n\nOpravdu smazat?`)) {
            if(state.activeCustomer && state.activeCustomer.id === c.id) { state.activeCustomer = null; updateCustomerPanel(); }
            state.customers.splice(index, 1); 
            saveData(); 
            sortCustomers(customerSort.field); 
        }
    }
}

function openCustomerHistory(index) {
    const c = state.customers[index];
    document.getElementById('history-modal-title').innerText = `Historie: ${c.name}`;
    const history = state.transactions.filter(t => t.customerId === c.id).reverse();
    const tbody = document.getElementById('history-list-body'); tbody.innerHTML = '';
    if (history.length === 0) { tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px;">Žádná historie.</td></tr>'; } 
    else { 
        history.forEach(t => {
            const tr = document.createElement('tr'); tr.style.cursor = "pointer";
            tr.onclick = () => { closeModal('modal-customer-history'); prepareReceiptPreview(t); document.getElementById('modal-print').style.display='flex'; };
            tr.innerHTML = `<td>${new Date(t.date).toLocaleString()}</td><td>#${t.id}</td><td style="font-size:0.9em;color:#555;">${t.items.length} pol.</td><td style="font-weight:bold;">${t.total} Kč</td><td>${t.isStorno?'<span style="color:red">STORNO</span>':t.method}</td>`;
            tbody.appendChild(tr);
        });
    }
    document.getElementById('modal-customer-history').style.display = 'flex';
}

function openCustomerModal(mode, index = null) { 
    const modal = document.getElementById('modal-customer-add'); 
    const title = document.getElementById('cust-modal-title'); 
    document.querySelectorAll('#modal-customer-add input').forEach(i=>i.value=''); 
    if (mode === 'edit' && index !== null) { editingCustomerIndex = index; const c = state.customers[index]; const parts = c.name.split(' '); if (parts.length > 1) { document.getElementById('inp-cust-lastname').value = parts.pop(); document.getElementById('inp-cust-firstname').value = parts.join(' '); } else { document.getElementById('inp-cust-firstname').value = c.name; } document.getElementById('inp-cust-number').value = c.customerNumber || ''; document.getElementById('inp-cust-ean').value = c.ean || ''; document.getElementById('inp-cust-phone').value = c.note ? c.note.split('/')[0].trim() : ''; document.getElementById('inp-cust-start-credit').value = c.credit; document.getElementById('inp-cust-discount').value = (c.discountPercent ?? 0); title.innerText = "Úprava"; } 
    else { editingCustomerIndex = null; title.innerText = "Nový"; } 
    modal.style.display = 'flex'; 
}

function saveCustomerForm() { 
    const fn = document.getElementById('inp-cust-firstname').value.trim(); 
    const ln = document.getElementById('inp-cust-lastname').value.trim(); 
    const num = document.getElementById('inp-cust-number').value.trim(); 
    const ean = document.getElementById('inp-cust-ean').value.trim(); 
    const ph = document.getElementById('inp-cust-phone').value.trim(); 
    const em = document.getElementById('inp-cust-email').value.trim(); 
    const cr = parseFloat(document.getElementById('inp-cust-start-credit').value)||0; let disc = parseFloat(document.getElementById('inp-cust-discount').value)||0; disc = Math.max(0, Math.min(100, disc)); 
    if(!fn && !ln) return showAlert("Jméno je povinné."); 
    const fullName = `${fn} ${ln}`.trim(); 
    const fullNote = `${ph} ${em ? '/ ' + em : ''}`.trim(); 

    const numN = (num || '').trim();
    const eanN = normalizeEan(ean);
    const phoneN = normalizePhone(ph);
    const emailN = normalizeEmail(em);
    const selfId = (editingCustomerIndex !== null && state.customers[editingCustomerIndex]) ? state.customers[editingCustomerIndex].id : null;

    const dup = state.customers.find(c => {
        if (selfId && c.id === selfId) return false; 
        const cNum = (c.customerNumber || '').trim();
        const cEan = normalizeEan(c.ean);
        const pe = extractPhoneEmailFromNote(c.note);
        const cPhone = normalizePhone(pe.phone);
        const cEmail = normalizeEmail(pe.email);
        return (numN && cNum && cNum === numN)
            || (eanN && cEan && cEan === eanN)
            || (phoneN && cPhone && cPhone === phoneN)
            || (emailN && cEmail && cEmail === emailN);
    });

    if (dup) {
        const pe = extractPhoneEmailFromNote(dup.note);
        const dupDetails = [
            dup.customerNumber ? `Číslo: ${dup.customerNumber}` : null,
            dup.ean ? `EAN: ${dup.ean}` : null,
            pe.phone ? `Tel: ${pe.phone}` : null,
            pe.email ? `Email: ${pe.email}` : null,
        ].filter(Boolean).join('<br>');
        return showAlert(`⚠️ Duplicitní zákazník už existuje:<br><b>${dup.name}</b><br>${dupDetails}`);
    }

    if (editingCustomerIndex !== null) { const c = state.customers[editingCustomerIndex]; c.name = fullName; c.customerNumber = num; c.ean = ean; c.note = fullNote; c.credit = cr; c.discountPercent = disc; } 
    else { state.customers.push({ id: Date.now(), name: fullName, customerNumber: num, ean: ean, note: fullNote, credit: cr, discountPercent: disc }); } 
    saveData(); 
    
    // Použijeme stávající sort, který zavolá render
    if(document.getElementById('modal-settings').style.display === 'flex') { 
        sortCustomers(customerSort.field); 
    }
    closeModal('modal-customer-add'); 
}

function handleCustomerImport(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) { processCSV(e.target.result); input.value = ''; };
    reader.readAsText(file);
}

function processCSV(csvText) {
    const lines = csvText.split(/\r\n|\n/);
    const newCustomers = [];
    let duplicatesCount = 0;
    const existingNumbers = new Set(state.customers.filter(c => c.customerNumber).map(c => String(c.customerNumber)));
    let startIndex = (lines[0] && (lines[0].toLowerCase().includes('jmeno') || lines[0].toLowerCase().includes('name'))) ? 1 : 0;
    
    for (let i = startIndex; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = line.split(';').map(col => col.replace(/^"|"$/g, '').trim());
        if (cols.length < 2) continue; 
        const num = cols[0]; const firstName = cols[1]; const lastName = cols[2]; const ean = cols[3]; const phone = cols[4]; const email = cols[5]; const credit = parseFloat(cols[6]) || 0;
        const fullName = `${firstName} ${lastName}`.trim() || "Bez jména";
        if (num && existingNumbers.has(num)) { duplicatesCount++; continue; }
        let note = phone || ""; if (email) note += (note ? " / " : "") + email;
        newCustomers.push({ id: Date.now() + i, name: fullName, customerNumber: num, ean: ean, note: note, credit: credit, _previewFName: firstName, _previewLName: lastName });
    }
    state.importQueue = newCustomers;
    showImportPreview(newCustomers, duplicatesCount);
}

function showImportPreview(customers, duplicates) {
    const tbody = document.getElementById('import-preview-body');
    tbody.innerHTML = '';
    document.getElementById('import-summary-text').innerHTML = customers.length === 0 ? `⚠️ Žádné nové. Duplicit: ${duplicates}` : `✅ Nových: <b>${customers.length}</b>. Duplicit: ${duplicates}`;
    customers.forEach(c => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${c.customerNumber || '-'}</td><td>${c._previewFName}</td><td>${c._previewLName}</td><td>${c.ean || '-'}</td><td>${c.note}</td><td style="color:green; font-weight:bold;">${c.credit}</td>`;
        tbody.appendChild(tr);
    });
    document.getElementById('modal-import-preview').style.display = 'flex';
}

function confirmImport() {
    if (state.importQueue.length > 0) {
        const cleanCustomers = state.importQueue.map(c => { const { _previewFName, _previewLName, ...rest } = c; return rest; });
        state.customers = [...state.customers, ...cleanCustomers];
        saveData();
        if(document.getElementById('modal-settings').style.display === 'flex') sortCustomers(customerSort.field);
        showAlert(`Úspěšně importováno ${state.importQueue.length} zákazníků.`);
    }
    closeModal('modal-import-preview');
    state.importQueue = [];
}

function exportCustomersToCSV() {
    if (state.customers.length === 0) return showAlert("Žádní zákazníci.");
    let csvContent = "\uFEFFCislo;Jmeno;Prijmeni;EAN;Telefon;Email;Kredit\r\n";
    state.customers.forEach(c => {
        let phone = "", email = "";
        if(c.note) { const parts = c.note.split('/'); phone = parts[0] ? parts[0].trim() : ""; email = parts[1] ? parts[1].trim() : ""; }
        const nameParts = c.name.trim().split(' ');
        let lastName = "", firstName = c.name;
        if (nameParts.length > 1) { lastName = nameParts.pop(); firstName = nameParts.join(' '); }
        csvContent += [c.customerNumber||"", firstName, lastName, c.ean||"", phone, email, c.credit].map(i => `"${i}"`).join(";") + "\r\n";
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }));
    link.download = `zakaznici_export_${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

// --- NASTAVENÍ > ZÁKAZNÍCI: DOTYKOVÁ KLÁVESNICE (split: tabulka + klávesnice) ---
let _settingsCustSearchPadBound = false;

function _bindSettingsCustomersSearchPad() {
    if (_settingsCustSearchPadBound) return;
    const input = document.getElementById('settings-customers-search');
    if (!input) return;

    _settingsCustSearchPadBound = true;

    const show = () => {
        try { if (_isTouchDevice()) settingsCustSearchPadShow(); } catch (_) {}
    };

    // focus/click
    input.addEventListener('focus', show);
    input.addEventListener('click', show);

    // pointerdown je spolehlivější pro dotykové displeje
    input.addEventListener('pointerdown', (e) => {
        try {
            if (e && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
                settingsCustSearchPadShow();
                setTimeout(() => { try { input.focus(); } catch(_){} }, 0);
            }
        } catch (_) {}
    });

    // fallback pro některé dotykové režimy
    input.addEventListener('touchstart', () => {
        try {
            settingsCustSearchPadShow();
            setTimeout(() => { try { input.focus(); } catch(_){} }, 0);
        } catch (_) {}
    }, { passive: true });
}

function settingsCustSearchPadShow() {
    const pad = document.getElementById('settings-cust-search-pad');
    if (pad) pad.style.display = 'flex';
    // defaultně zobrazíme čísla (ABC je přepínač)
    settingsCustSearchPadShowNumeric();
}

function settingsCustSearchPadHide() {
    const pad = document.getElementById('settings-cust-search-pad');
    if (pad) pad.style.display = 'none';
}

function _settingsCustSearchInputEl() {
    return document.getElementById('settings-customers-search');
}

function _settingsCustSearchUpdate(val) {
    const input = _settingsCustSearchInputEl();
    if (!input) return;
    input.value = val;

    // Ihned filtruj tabulku, ať je vidět třídění v reálném čase
    try { renderSettingsCustomers(); } catch (_) {}
}

function settingsCustSearchPadPress(ch) {
    const input = _settingsCustSearchInputEl();
    if (!input) return;
    _settingsCustSearchUpdate((input.value || "") + String(ch));
    try { input.focus(); } catch (_) {}
}

function settingsCustSearchPadBackspace() {
    const input = _settingsCustSearchInputEl();
    if (!input) return;
    _settingsCustSearchUpdate(String(input.value || "").slice(0, -1));
    try { input.focus(); } catch (_) {}
}

function settingsCustSearchPadClear() {
    _settingsCustSearchUpdate("");
    const input = _settingsCustSearchInputEl();
    try { if (input) input.focus(); } catch (_) {}
}

function settingsCustSearchPadOk() {
    // Nezavíráme tab – jen necháme zákazníka vybrat z filtrované tabulky.
    // Na menších šířkách můžeme klávesnici skrýt.
    if (window.innerWidth < 900) settingsCustSearchPadHide();
    const input = _settingsCustSearchInputEl();
    try { if (input) input.focus(); } catch (_) {}
}

function settingsCustSearchPadShowAlpha() {
    const num = document.getElementById('settings-cust-pad-numeric');
    const alpha = document.getElementById('settings-cust-pad-alpha');
    if (num) num.style.display = 'none';
    if (alpha) alpha.style.display = 'grid';
}

function settingsCustSearchPadShowNumeric() {
    const num = document.getElementById('settings-cust-pad-numeric');
    const alpha = document.getElementById('settings-cust-pad-alpha');
    if (alpha) alpha.style.display = 'none';
    if (num) num.style.display = 'grid';
}

// navázání handlerů hned po načtení stránky
try {
    document.addEventListener('DOMContentLoaded', _bindSettingsCustomersSearchPad);
    // i když už je DOM ready, zkusíme to ještě jednou "později"
    setTimeout(_bindSettingsCustomersSearchPad, 0);
} catch (_) {}

