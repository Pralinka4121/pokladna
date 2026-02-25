// ==========================================================
// POS: Zákazník (výběr do účtenky + panel)
// ==========================================================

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
