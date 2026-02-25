// ==========================================
// --- UNIVERZÁLNÍ SYSTÉM POTVRZOVACÍCH OKEN ---
// ==========================================

let confirmResolver = null;

function showConfirm(text) {
    return new Promise((resolve) => {
        const contentEl = document.getElementById('confirm-msg-content');
        const modalEl = document.getElementById('modal-confirm');
        
        if(contentEl && modalEl) {
            contentEl.innerHTML = text;
            modalEl.style.display = 'flex';
            confirmResolver = resolve;
        } else {
            resolve(confirm(text)); 
        }
    });
}

function resolveConfirm(result) {
    const modalEl = document.getElementById('modal-confirm');
    if(modalEl) modalEl.style.display = 'none';
    
    if (confirmResolver) {
        confirmResolver(result);
        confirmResolver = null;
    }
}

function showAlert(msg) {
    const alertBox = document.getElementById('alert-msg-content');
    const modal = document.getElementById('modal-alert');
    const modalContent = document.querySelector('#modal-alert .modal-content');
    if(modalContent) modalContent.style.width = '400px';

    if(alertBox && modal) {
        alertBox.innerHTML = msg;
        modal.style.display = 'flex';
    } else {
        alert(msg);
    }
}

// ==========================================
// --- HLAVNÍ POS FUNKCE ---
// ==========================================

// --- UPRAVENO: Přidána kontrola oprávnění pro STORNO ---
async function openStorno() { 
    // ZÁMEK: Pokud nemá oprávnění 'canStorno', nepustí ho to dál
    if (!await checkPermission('canStorno')) return;

    if(state.cart.length === 0) return showAlert("Košík je prázdný"); 
    openPaymentModal(true); 
}

function openPaymentModal(storno = false) { 
    if(state.cart.length === 0) return showAlert("Košík je prázdný"); 
    isStornoMode = storno; 
    paymentDiscountType = 'percent';
    paymentDiscountValue = 0;
    partialPaymentAmount = 0; 
    
    document.getElementById('partial-pay-info').style.display = 'none'; 
    document.getElementById('pay-modal-title').innerText = storno ? "STORNO" : "Platba"; 
    
    const globalInp = document.getElementById('global-disc-input');
    if(globalInp) globalInp.value = "";

    // Zákaznická sleva (v %)
    const custDisc = (state.activeCustomer && parseFloat(state.activeCustomer.discountPercent)) || 0;
    if (custDisc > 0) {
        paymentDiscountType = 'percent';
        paymentDiscountValue = Math.max(0, Math.min(100, custDisc));
    }

    renderPaymentDiscountButtons();
    updatePayModalTotal(); 
    updatePayModalCustomerUI(); 
    
    document.getElementById('modal-payment').style.display = 'flex'; 
}

async function openGlobalDiscountInput() {
    // --- KONTROLA OPRÁVNĚNÍ ---
    if (!await checkPermission('canDiscount')) return;

    const inp = document.getElementById('global-disc-input');
    const currentVal = inp.value;
    const result = await showTouchNumberInput('Sleva v Kč', currentVal);
    if (result !== null) {
        inp.value = result;
        setDiscountFixed(result);
    }
}

function renderPaymentDiscountButtons() {
    const grid = document.getElementById('payment-discount-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const presets = (state.settings && state.settings.discountPresets) ? state.settings.discountPresets : [0, 10, 20, 50, 100];

    presets.forEach(val => {
        if (val === null || val === undefined || val === "") return;
        const btn = document.createElement('button');
        btn.className = 'disc-btn'; 
        if (paymentDiscountType === 'percent' && paymentDiscountValue === val) btn.classList.add('active');
        if (val == 0) btn.innerText = "0%";
        else if (val == 100) btn.innerText = "GRÁTIS";
        else btn.innerText = `-${val}%`;
        btn.onclick = () => setDiscountPercent(val);
        grid.appendChild(btn);
    });
}

async function setDiscountPercent(pct) { 
    // --- KONTROLA OPRÁVNĚNÍ ---
    // Pokud je hodnota slevy větší než 0, ověříme práva
    if (parseFloat(pct) > 0) {
        if (!await checkPermission('canDiscount')) return;
    }

    paymentDiscountType = 'percent';
    paymentDiscountValue = parseFloat(pct) || 0;
    document.getElementById('global-disc-input').value = "";
    renderPaymentDiscountButtons(); 
    updatePayModalTotal(); 
}

function setDiscountFixed(val) { 
    const v = parseFloat(val); 
    if(!isNaN(v)) {
        paymentDiscountType = 'fixed';
        paymentDiscountValue = v;
        const btns = document.querySelectorAll('#payment-discount-grid .disc-btn');
        btns.forEach(b => b.classList.remove('active'));
    } else {
        paymentDiscountType = 'percent';
        paymentDiscountValue = 0;
        renderPaymentDiscountButtons(); 
    }
    updatePayModalTotal(); 
}

function updatePayModalTotal() { 
    let rawTotal = 0; 
    state.cart.forEach(item => { let itemDisc = item.discount || 0; rawTotal += (item.price * (1 - itemDisc/100)) * item.qty; }); 
    
    let globalDiscountAmount = 0;
    if(paymentDiscountType === 'percent') globalDiscountAmount = rawTotal * (paymentDiscountValue / 100);
    else globalDiscountAmount = paymentDiscountValue;

    if(globalDiscountAmount > rawTotal) globalDiscountAmount = rawTotal;
    if(globalDiscountAmount < 0) globalDiscountAmount = 0;

    let finalTotal = Math.ceil(rawTotal - globalDiscountAmount);
    let toPay = finalTotal - partialPaymentAmount; 
    
    let displayText = "";
    if (globalDiscountAmount > 0) displayText = `${rawTotal.toFixed(0)} ➔ ${toPay} Kč`;
    else displayText = `${toPay} Kč`; 

    if(isStornoMode) displayText = `-${Math.abs(toPay)} Kč`; 
    
    document.getElementById('pay-modal-total').innerText = displayText; 
}

async function finishPayment(method) { 
    
// LICENCE: pokud je předplatné / trial expirované, nepovolíme dokončení prodeje
if (typeof ensureLicenseAllowsSales === 'function') {
    const ok = await ensureLicenseAllowsSales();
    if (!ok) return;
}

let rawTotal = 0;
    state.cart.forEach(item => { let itemDisc = item.discount || 0; rawTotal += (item.price * (1 - itemDisc/100)) * item.qty; }); 
    
    let globalDiscountAmount = 0;
    if(paymentDiscountType === 'percent') globalDiscountAmount = rawTotal * (paymentDiscountValue / 100);
    else globalDiscountAmount = paymentDiscountValue;
    if(globalDiscountAmount > rawTotal) globalDiscountAmount = rawTotal;

    let calculatedTotal = rawTotal - globalDiscountAmount;
    let finalTotal = Math.ceil(calculatedTotal);
    let roundingDiff = finalTotal - calculatedTotal;
    let creditInfo = null;

    if (method === 'KREDIT') {
        if (isStornoMode) return showAlert("Storno na kredit není podporováno.");
        const cust = state.activeCustomer;
        const toPay = finalTotal - partialPaymentAmount;
        const initialCredit = cust.credit;
        let usedCredit = 0;
        
        if (cust.credit >= toPay) { 
            cust.credit -= toPay; 
            usedCredit = toPay; 
        } else {
            if(cust.credit <= 0) return showAlert("Zákazník nemá kredit.");
            if(await showConfirm(`Použít kredit ${cust.credit} Kč a doplatit zbytek?`)) {
                usedCredit = cust.credit; 
                partialPaymentAmount += cust.credit; 
                cust.credit = 0;
                document.getElementById('partial-pay-info').style.display = 'block';
                document.getElementById('partial-pay-info').innerText = `Doplatit: ${finalTotal - partialPaymentAmount} Kč`;
                document.getElementById('credit-payment-container').style.display = 'none';
                updatePayModalTotal(); 
                updateCustomerPanel(); 
                saveData(); 
                return;
            } else { return; }
        }
        creditInfo = { before: initialCredit, used: usedCredit, after: cust.credit };
    }

    if (partialPaymentAmount > 0 && !creditInfo) {
        creditInfo = { before: partialPaymentAmount, used: partialPaymentAmount, after: 0 };
    }
    
    const now = new Date();
    let finalMethod = method;
    if (partialPaymentAmount > 0) finalMethod = `KOMBINOVANÁ (Kredit + ${method})`;
    if(isStornoMode) { rawTotal = -Math.abs(rawTotal); finalTotal = -Math.abs(finalTotal); roundingDiff = 0; }

    const receiptId = state.settings.nextReceiptId;
    const prefix = (state.settings.receiptNumberPrefix || "").trim();
    const receiptNo = `${prefix}${receiptId}`;

    const transaction = {
        id: receiptId,
        receiptNo: receiptNo, 
        date: now.toISOString(), 
        items: JSON.parse(JSON.stringify(state.cart)), 
        rawTotal: rawTotal, 
        total: finalTotal, 
        rounding: roundingDiff, 
        discountVal: paymentDiscountValue, 
        discountType: paymentDiscountType,
        method: finalMethod, isStorno: isStornoMode, isVatPayer: state.settings.isVatPayer,
        customerId: state.activeCustomer ? state.activeCustomer.id : null,
        customerName: state.activeCustomer ? state.activeCustomer.name : null,
        // Číslo zákazníka (pro tisk na účtence)
        customerNumber: state.activeCustomer ? (state.activeCustomer.customerNumber || "") : null,
        splitCreditAmount: partialPaymentAmount, 
        creditDetails: creditInfo 
    };
    
    state.transactions.push(transaction); 
    state.settings.nextReceiptId++; 
    saveData(); 
    closeModal('modal-payment'); 
    prepareReceiptPreview(transaction);
    if(state.settings.autoPrint) { await printCurrentReceipt(); resetAfterSale(); } else { document.getElementById('modal-print').style.display = 'flex'; resetAfterSale(); }
}

function resetAfterSale() { state.cart = []; state.activeCustomer = null; updateCustomerPanel(); state.activeCategory = "Vše"; updateReceiptDisplay(); renderMainScreen(); }

function prepareReceiptPreview(trans, targetId = 'receipt-preview-area') {
    const area = document.getElementById(targetId);
    if (!area) return;
    const s = state.settings || {};
    const width = s.printerWidth || 80;
    area.style.width = width === 58 ? '220px' : '300px';
    area.style.fontSize = width === 58 ? '0.8rem' : '0.9rem';

    const signFactor = trans && trans.isStorno ? -1 : 1;
    const esc = (x) => (x ?? '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const buildLinesBlock = (lines, cssClass='r-line') => {
        return lines.map(l => (l ?? '').toString()).map(l => l.trim()).filter(l => l.length > 0).map(l => `<div class="${cssClass}">${esc(l)}</div>`).join('');
    };

    const normalizeLines = (v) => { if (Array.isArray(v)) return v; if (typeof v === 'string') return v.split(/\r?\n/); return []; };
    const headerLines = normalizeLines(s.printerHeaderLines);
    const footerLines = normalizeLines(s.printerFooterLines);
    const headerHtml = buildLinesBlock(headerLines, 'r-line');

    let companyHtml = '';
    const c = s.company || {};
    const p = (c.print || {});
    const add = (val) => { if (val && val.toString().trim()) companyHtml += `<div class="r-line">${esc(val)}</div>`; };
    const addLabel = (label, val) => { if (val && val.toString().trim()) companyHtml += `<div class="r-line">${esc(label)}: ${esc(val)}</div>`; };

    // --- Adresa: tisk na 2 řádky (ulice / PSČ+město) ---
    const normalizePsc = (psc) => {
        const raw = (psc ?? '').toString().trim();
        if (!raw) return '';
        return raw.replace(/\s+/g, '');
    };
    const formatPsc = (psc) => {
        const digits = normalizePsc(psc);
        if (!digits) return '';
        if (/^\d{5}$/.test(digits)) return digits.slice(0, 3) + ' ' + digits.slice(3);
        return (psc ?? '').toString().trim();
    };
    const parseLegacyAddress = (fullAddr) => {
        const out = { street: '', city: '', psc: '' };
        const s = (fullAddr ?? '').toString().trim();
        if (!s) return out;

        const parts = s.split(',').map(x => x.trim()).filter(Boolean);
        if (parts.length >= 2) {
            out.street = parts[0];
            const tail = parts.slice(1).join(', ').trim();
            const m = tail.match(/(\d{3}\s?\d{2})/);
            if (m) {
                out.psc = normalizePsc(m[1]);
                const tailNoPsc = tail.replace(m[1], '').replace(/\s{2,}/g, ' ').trim();
                out.city = tailNoPsc.replace(/^[,\s]+|[,\s]+$/g, '');
            } else {
                out.city = tail;
            }
            return out;
        }

        const m = s.match(/(\d{3}\s?\d{2})/);
        if (m) {
            out.psc = normalizePsc(m[1]);
            const before = s.slice(0, m.index).trim();
            const after = s.slice((m.index || 0) + m[1].length).trim();
            if (after) {
                out.street = before;
                out.city = after;
            } else {
                out.street = before;
            }
        } else {
            out.street = s;
        }
        return out;
    };
    const getAddressLines = () => {
        let street = (c.street ?? '').toString().trim();
        let city = (c.city ?? '').toString().trim();
        let psc = (c.psc ?? '').toString().trim();

        // Starší instalace: adresa byla jen v c.address
        if (!street && !city && !psc && c.address) {
            const parsed = parseLegacyAddress(c.address);
            street = parsed.street;
            city = parsed.city;
            psc = parsed.psc;
        }

        const lines = [];
        if (street) lines.push(street);
        const pc = formatPsc(psc);
        let line2 = '';
        if (pc && city) line2 = `${pc} ${city}`;
        else if (pc) line2 = pc;
        else if (city) line2 = city;
        if (line2) lines.push(line2);

        // Když nic z toho nemáme, ale je vyplněné legacy pole, zobrazíme aspoň to.
        if (!lines.length && c.address) lines.push(c.address);
        return lines;
    };

    if (p.companyName) companyHtml += `<div class="r-line r-bold">${esc(c.companyName || '')}</div>`;
    if (p.storeName) companyHtml += `<div class="r-line r-bold">${esc(c.storeName || '')}</div>`;
    if (p.address) getAddressLines().forEach(line => add(line));
    if (p.ico) addLabel('IČ', c.ico || '');
    if (p.dic) addLabel('DIČ', c.dic || '');
    if (p.phone) addLabel('Tel', c.phone || '');
    if (p.mobile) addLabel('Mob', c.mobile || '');
    if (p.www) add(c.www || '');
    if (p.orText) add(c.orText || '');

    const legacyLinesRaw = (s.receiptLines || '').toString().trim();
    const legacyLines = legacyLinesRaw ? legacyLinesRaw.split('\n') : [];
    const legacyHtml = (!headerHtml && !companyHtml && legacyLines.length) ? buildLinesBlock(legacyLines, 'r-line') : '';
    const topHtml = (headerHtml || companyHtml || legacyHtml) ? `${headerHtml}${companyHtml}${legacyHtml}<hr style="border-top:1px dashed #ccc; margin:6px 0;">` : '';

    let custLine = '';
    if (trans.customerName) {
        // Pokud je vybraný zákazník, vytiskneme i jeho číslo (z karty zákazníka)
        let cNum = '';
        if (trans.customerNumber !== undefined && trans.customerNumber !== null) {
            cNum = String(trans.customerNumber).trim();
        }
        // Backward kompatibilita: starší účtenky nemají customerNumber uložené v transakci
        if (!cNum && trans.customerId !== undefined && trans.customerId !== null) {
            const found = (state.customers || []).find(c => c && c.id === trans.customerId);
            if (found && found.customerNumber) cNum = String(found.customerNumber).trim();
        }
        const numHtml = cNum ? `<br>Číslo: ${esc(cNum)}` : '';
        custLine = `<div class="r-line" style="font-weight:bold; border-bottom:1px dashed #ccc; margin-bottom:5px; padding-bottom:5px;">Zákazník: ${esc(trans.customerName)}${numHtml}</div>`;
    }

    let itemsHtml = '';
    let subTotal = 0;
    const getVatCode = (rate) => { if (rate === 0) return 'A'; if (rate === 12) return 'B'; if (rate === 21) return 'C'; return 'X'; };

    (trans.items || []).forEach(i => {
        const originalLinePrice = (i.price * i.qty);
        const discPrice = i.price * (1 - (i.discount || 0) / 100);
        const finalLinePrice = discPrice * i.qty;
        subTotal += finalLinePrice;

        const vatLetter = trans.isVatPayer ? `(${getVatCode(i.vatRate || 0)})` : '';
        const nameLine = `<span>${esc(i.qty)}x ${esc(i.name)}</span>`;
        if ((i.discount || 0) > 0) {
            itemsHtml += `<div class="r-row">${nameLine}<span>${(originalLinePrice*signFactor).toFixed(2)}</span></div>`;
            itemsHtml += `<div class="r-row" style="font-size:0.85em;"><span>Sleva ${(i.discount||0)}%</span><span>${(finalLinePrice*signFactor).toFixed(2)} ${vatLetter}</span></div>`;
        } else {
            itemsHtml += `<div class="r-row">${nameLine}<span>${(finalLinePrice*signFactor).toFixed(2)} ${vatLetter}</span></div>`;
        }
    });

    let discountHtml = '';
    let dVal = trans.discountVal; 
    let dType = trans.discountType;
    if (dVal === undefined && trans.discount > 0) { dVal = trans.discount; dType = 'percent'; }

    if (dVal > 0) {
        let discAmount = 0;
        let discLabel = "";
        if (dType === 'percent') { discAmount = subTotal * (dVal / 100); discLabel = `Sleva (${dVal}%):`; } 
        else { discAmount = dVal; discLabel = `Sleva (Kč):`; }
        if(discAmount > subTotal) discAmount = subTotal;
        discountHtml = `<hr style="border-top:1px dashed #ccc; margin:6px 0;"><div class="r-row"><span>Mezisoučet:</span><span>${subTotal.toFixed(2)} Kč</span></div><div class="r-row"><span>${discLabel}</span><span>${(signFactor * (-discAmount)).toFixed(2)} Kč</span></div>`;
    }

    const total = (trans.total || 0);
    const paid = (trans.paid || total);

    let creditHtml = '';
    if (trans.creditDetails) {
        // Kredit (a případná kombinovaná platba)
        const usedCredit = Number(trans.creditDetails.used) || 0;
        const otherPaid = Math.max(0, (Number(total) || 0) - usedCredit);
        const m = (trans.method || '').toString();
        const isCombined = m.includes('KOMBINOVANÁ') && usedCredit > 0 && otherPaid > 0.005;
        const otherLabel = m.includes('KARTOU') ? 'Placeno kartou:' : (m.includes('HOTOVĚ') ? 'Placeno hotově:' : 'Placeno:');

        creditHtml += `<hr style="border-top:1px dashed #ccc; margin:6px 0;">`;
        if (isCombined) {
            creditHtml += `<div class="r-row"><span>${otherLabel}</span><span>+${otherPaid.toFixed(2)} Kč</span></div>`;
        }
        creditHtml += `<div class="r-row"><span>Placeno kreditem:</span><span>-${usedCredit.toFixed(2)} Kč</span></div>`;
        creditHtml += `<div class="r-row" style="font-weight:bold; margin-top:2px;"><span>Zůstatek kreditu:</span><span>${(Number(trans.creditDetails.after) || 0).toFixed(2)} Kč</span></div>`;
    } else if (trans.splitCreditAmount > 0) {
        // Backward kompatibilita: starší transakce s kombinovanou platbou bez creditDetails
        const usedCredit = Number(trans.splitCreditAmount) || 0;
        const otherPaid = Math.max(0, (Number(total) || 0) - usedCredit);
        const m = (trans.method || '').toString();
        const isCombined = m.includes('KOMBINOVANÁ') && usedCredit > 0 && otherPaid > 0.005;
        const otherLabel = m.includes('KARTOU') ? 'Placeno kartou:' : (m.includes('HOTOVĚ') ? 'Placeno hotově:' : 'Placeno:');

        creditHtml += `<hr style="border-top:1px dashed #ccc; margin:6px 0;">`;
        if (isCombined) {
            creditHtml += `<div class="r-row"><span>${otherLabel}</span><span>+${otherPaid.toFixed(2)} Kč</span></div>`;
        }
        creditHtml += `<div class="r-row"><span>Placeno kreditem:</span><span>-${usedCredit.toFixed(2)} Kč</span></div>`;
    }

    let vatHtml = '';
    if (trans.isVatPayer) {
        const vatSummary = {};
        let globalCoef = 1;
        if (dVal > 0) {
            let discAmount = (dType === 'percent') ? (subTotal * dVal/100) : dVal;
            if(subTotal > 0) globalCoef = (subTotal - discAmount) / subTotal;
        }
        (trans.items || []).forEach(item => {
            const rate = item.vatRate || 0;
            if (!vatSummary[rate]) vatSummary[rate] = { base: 0, tax: 0, total: 0 };
            let itemLineTotal = (item.price * (1 - (item.discount || 0)/100)) * item.qty;
            let finalItemTotal = itemLineTotal * globalCoef * signFactor;
            const base = finalItemTotal / (1 + rate / 100);
            const tax = finalItemTotal - base;
            vatSummary[rate].base += base; vatSummary[rate].tax += tax; vatSummary[rate].total += finalItemTotal;
        });
        vatHtml += '<hr style="border-top:1px dashed #ccc; margin:6px 0;"><div style="font-weight:700; margin-bottom:4px;">Rozpis DPH</div><div class="vat-table"><div class="vat-row vat-header"><span>DPH%</span><span>Základ</span><span>Daň</span></div>';
        const rates = Object.keys(vatSummary).map(r => parseFloat(r)).sort((a,b) => b-a);
        for (const rate of rates) {
            const d = vatSummary[rate];
            vatHtml += `<div class="vat-row"><span>${rate}%</span><span>${d.base.toFixed(2)}</span><span>${d.tax.toFixed(2)}</span></div>`;
        }
        vatHtml += '</div>';
    }

    const footerHtml = buildLinesBlock(normalizeLines(s.printerFooterLines), 'r-line');
    const blanks = Math.max(0, Math.min(10, parseInt(s.printerBlankLines ?? 0, 10) || 0));
    let blanksHtml = ''; for (let i=0;i<blanks;i++) blanksHtml += '<div class="r-line">&nbsp;</div>';

    area.innerHTML = `${topHtml}
        <div class="r-center" style="font-weight:700;">ÚČTENKA ${esc(trans.receiptNo || trans.receiptId || trans.id || "")}</div>
        ${trans.isStorno ? `<div class="r-center" style="font-weight:800; letter-spacing:2px; margin:2px 0 6px;">*** STORNO ***</div>` : ``}
        <div class="r-center" style="margin-bottom:6px;">${esc(new Date(trans.date).toLocaleString())}</div>
        ${custLine}
        <div class="r-lines">${itemsHtml}</div>
        ${discountHtml}
        <hr>
        <div class="r-row r-total"><span>CELKEM:</span><span>${total.toFixed(2)} Kč</span></div>
        <div class="r-row"><span>Zaplaceno:</span><span>${paid.toFixed(2)} Kč</span></div>
        ${creditHtml}
        <div class="r-center" style="margin-top:10px"><b>${esc(trans.method || "")}</b></div>
        ${vatHtml}
        ${footerHtml ? `<hr style="border-top:1px dashed #ccc; margin:6px 0;">${footerHtml}` : ''}
        ${blanksHtml}`;
}

// ==========================================
// --- TISK V ELECTRONU (silent + vybraná tiskárna) ---
// ==========================================
async function printCurrentReceipt() {
    const deviceName = (state && state.settings && state.settings.printerDeviceName) ? String(state.settings.printerDeviceName) : "";

    // Electron: tiskneme jen obsah účtenky z preview (spolehlivé, bez prázdné stránky)
    if (window.electronAPI && typeof window.electronAPI.printReceiptHtml === 'function') {
        try {
            const area = document.getElementById('receipt-preview-area');
            // Počkat 2 snímky, aby se receipt DOM jistě vykreslil
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

            const html = area ? area.innerHTML : '';
			const paperMm = parseInt(state?.settings?.printerWidth, 10) || 80;
			const width = paperMm; // 58 / 80

			// Vzhled tisku (písmo + okraje)
			const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
			const defaultScale = (paperMm === 58) ? 80 : 90;
			let fontScale = parseFloat(state?.settings?.printerFontScale);
			if (!Number.isFinite(fontScale)) fontScale = defaultScale;
			fontScale = clamp(fontScale, 50, 150);

			const marginTop = clamp(parseFloat(state?.settings?.printerMarginTop ?? 0) || 0, 0, 20);
			const marginRight = clamp(parseFloat(state?.settings?.printerMarginRight ?? 0) || 0, 0, 20);
			const marginBottom = clamp(parseFloat(state?.settings?.printerMarginBottom ?? 0) || 0, 0, 20);
			const marginLeft = clamp(parseFloat(state?.settings?.printerMarginLeft ?? 0) || 0, 0, 20);
			const fontFamily = (typeof state?.settings?.printerFontFamily === 'string') ? state.settings.printerFontFamily : '';

			const res = await window.electronAPI.printReceiptHtml({
				deviceName,
				html,
				width,
				fontScale,
				marginTop,
				marginRight,
				marginBottom,
				marginLeft,
				fontFamily,
			});
            if (res && res.success === false) {
                console.error("Print failed:", res.failureReason || res);
                if (res.failureReason) showAlert("Tisk se nezdařil: " + res.failureReason);
            }
            return;
        } catch (e) {
            console.error(e);
            // fallback níže
        }
    }

    // Fallback: web tisk (dialog)
    window.print();
}


async function printReceipt() { await printCurrentReceipt(); closeModal('modal-print'); resetAfterSale(); }

// --- UPRAVENO: Přidána kontrola oprávnění pro UZÁVĚRKU ---
async function openClosing() {
    // Práva:
    // - canClosing = plná uzávěrka (součty + tisk oficiální uzávěrky)
    // - canClosingReceipts = jen náhled účtenek (bez součtů a bez tisku)

    // Pokud není nikdo přihlášený, vyžádej přihlášení (stejně jako checkPermission)
    if (!window.posSession) {
        showAlert("Nejprve se přihlaste zaměstnancem.");
        if (typeof showLoginPinModal === 'function') showLoginPinModal();
        return;
    }

    const session = window.posSession;
    const isManager = !!session.isManager;

    // Načteme práva zaměstnance (přednostně ze state.employees, fallback na session.rights)
    let rights = {};
    if (!isManager) {
        const emp = Array.isArray(state.employees)
            ? state.employees.find(e => e.id === session.employeeId)
            : null;
        rights = (emp && emp.rights) ? emp.rights : (session.rights || {});
    }

    const canFull = isManager || !!rights.canClosing;
    const canReceiptsOnly = isManager || !!rights.canClosingReceipts;

    if (!canFull && !canReceiptsOnly) {
        showAlert("Nemáte oprávnění k denní uzávěrce.");
        return;
    }

    const receiptsOnlyMode = !canFull && canReceiptsOnly;

    // Přepni UI režim (schovej součty + tisk jen pro režim "účtenky")
    const summaryEl = document.getElementById('closing-summary');
    if (summaryEl) summaryEl.style.display = receiptsOnlyMode ? 'none' : 'flex';

    const footerEl = document.getElementById('closing-footer-actions');
    if (footerEl) footerEl.style.display = receiptsOnlyMode ? 'none' : 'block';

    // Data uzávěrky
    const listEl = document.getElementById('closing-list');
    if (listEl) listEl.innerHTML = "";

    // POZOR: transakce ukládáme jako ISO (UTC), takže pro filtr "dnes" i pro čas
    // musíme používat lokální čas přes Date() – ne string slice().
    const todayLocal = new Date().toDateString();
    const todaysTx = (state.transactions || []).filter(t => {
        if (!t || !t.date) return false;
        try { return new Date(t.date).toDateString() === todayLocal; }
        catch (e) { return false; }
    });

    // Součty necháme dopočítat vždy (jen se případně nezobrazí)
    const sums = { total: 0, cash: 0, card: 0, credit: 0 };

    const fmtTime = (iso) => {
        try {
            return new Date(iso).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
        } catch (e) {
            return '';
        }
    };

    const methodLabel = (t) => {
        const m = (t && t.method != null) ? String(t.method) : '';
        if (m) return m;
        const pm = (t && t.paymentMethod != null) ? String(t.paymentMethod) : '';
        if (!pm) return '';
        if (pm === 'cash') return 'HOTOVĚ';
        if (pm === 'card') return 'KARTOU';
        if (pm === 'credit') return 'KREDIT';
        return pm.toUpperCase();
    };

    // Nejnovější nahoře
    const ordered = todaysTx.slice().reverse();

    ordered.forEach(t => {
        const totalVal = Number(t.total) || 0;
        const totalSigned = t.isStorno ? -Math.abs(totalVal) : totalVal;

        // Součty podle metody platby (původní chování)
        sums.total += totalSigned;

        const m = (t.method != null) ? String(t.method) : '';
        if (m === 'HOTOVĚ') sums.cash += totalSigned;
        else if (m === 'KARTOU') sums.card += totalSigned;
        else if (m === 'KREDIT') sums.credit += totalSigned;
        else if (m && m.includes('KOMBINOVANÁ')) {
            const split = Number(t.splitCreditAmount) || 0;
            const splitSigned = totalSigned < 0 ? -Math.abs(split) : split;
            const rest = totalSigned - splitSigned;
            sums.credit += splitSigned;
            if (m.includes('HOTOVĚ')) sums.cash += rest;
            if (m.includes('KARTOU')) sums.card += rest;
        } else {
            // Fallback pro starší strukturu (paymentMethod)
            const pm = (t.paymentMethod != null) ? String(t.paymentMethod) : '';
            if (pm === 'cash') sums.cash += totalSigned;
            else if (pm === 'card') sums.card += totalSigned;
            else if (pm === 'credit') sums.credit += totalSigned;
        }

        // Výpis
        const time = fmtTime(t.date);
        const no = (t.receiptNo != null && String(t.receiptNo).trim())
            ? t.receiptNo
            : (t.id != null ? t.id : (t.number != null ? t.number : ''));
        const lbl = methodLabel(t);
        const clickId = (t.id != null) ? t.id : (t.number != null ? t.number : null);

        if (listEl) {
            const li = document.createElement('div');
            li.className = 'closing-item' + (t.isStorno ? ' storno-item' : '');
            li.innerHTML = `<strong>#${no}</strong> <span style="color:#666">(${time})</span> (${lbl}) <span style="float:right;">${totalSigned.toFixed(0)} Kč</span>`;
            if (clickId !== null) li.onclick = () => openTransactionOptions(clickId);
            listEl.appendChild(li);
        }
    });

    // Součty (jen se případně nezobrazí)
    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.innerText = `${(Number(val) || 0).toFixed(0)} Kč`;
    };
    setText('closing-total', sums.total);
    setText('closing-cash', sums.cash);
    setText('closing-card', sums.card);
    setText('closing-credit', sums.credit);

    document.getElementById('modal-closing').style.display = 'flex';
}

async function printDailyClosing() {
    // Tisk oficiální uzávěrky pouze pro právo canClosing
    if (!await checkPermission('canClosing')) return;
    const today = new Date().toDateString();
    const todayTrans = state.transactions.filter(t => new Date(t.date).toDateString() === today);
    if(todayTrans.length === 0) return alert("Dnes nejsou žádné transakce.");

    let sums = { total: 0, cash: 0, card: 0, credit: 0 };
    const dayVatSummary = {};

    todayTrans.forEach(t => {
        sums.total += t.total;
        if(t.method==='HOTOVĚ') sums.cash += t.total;
        else if(t.method==='KARTOU') sums.card += t.total;
        else if(t.method==='KREDIT') sums.credit += t.total;
        else if(t.method.includes('KOMBINOVANÁ')) {
            sums.credit += (t.splitCreditAmount||0);
            if(t.method.includes('HOTOVĚ')) sums.cash += (t.total - (t.splitCreditAmount||0));
            if(t.method.includes('KARTOU')) sums.card += (t.total - (t.splitCreditAmount||0));
        }

        if (state.settings.isVatPayer) {
            let subTotalTrans = 0;
            (t.items || []).forEach(item => {
                subTotalTrans += (item.price * (1 - (item.discount || 0) / 100)) * item.qty;
            });
            let globalCoef = 1;
            if (t.discountVal > 0) {
                let discAmount = (t.discountType === 'percent') ? (subTotalTrans * t.discountVal / 100) : t.discountVal;
                if (subTotalTrans > 0) globalCoef = (subTotalTrans - discAmount) / subTotalTrans;
            }
            (t.items || []).forEach(item => {
                const rate = item.vatRate || 0;
                if (!dayVatSummary[rate]) dayVatSummary[rate] = { base: 0, tax: 0 };
                let itemLineTotal = (item.price * (1 - (item.discount || 0) / 100)) * item.qty;
                let finalItemTotal = itemLineTotal * globalCoef * signFactor;
                const base = finalItemTotal / (1 + rate / 100);
                const tax = finalItemTotal - base;
                dayVatSummary[rate].base += base;
                dayVatSummary[rate].tax += tax;
            });
        }
    });

    let vatHtml = "";
    if (state.settings.isVatPayer) {
        vatHtml += `<hr style="border-top:1px dashed #ccc; margin:10px 0;"><div style="font-weight:bold; margin-bottom:5px;">SOUHRNNÝ ROZPIS DPH</div><div class="vat-table"><div class="vat-row vat-header" style="display:flex; justify-content:space-between; font-weight:bold; border-bottom:1px solid #eee;"><span>Sazba</span><span>Základ</span><span>Daň</span></div>`;
        const rates = Object.keys(dayVatSummary).map(r => parseFloat(r)).sort((a,b) => b-a);
        rates.forEach(rate => {
            const d = dayVatSummary[rate];
            vatHtml += `<div class="vat-row" style="display:flex; justify-content:space-between; margin-top:3px;"><span>${rate}%</span><span>${d.base.toFixed(2)}</span><span>${d.tax.toFixed(2)}</span></div>`;
        });
        vatHtml += `</div>`;
    }

    const headerLine = ((state.settings.receiptLines || "").split('\n')[0]) || '';
    const area = document.getElementById('receipt-preview-area');
    area.innerHTML = `<div class="r-line" style="font-weight:bold; font-size:1.2rem;">DENNÍ UZÁVĚRKA</div><div class="r-line">${headerLine}</div><div class="r-line">${new Date().toLocaleString('cs-CZ')}</div><hr><div class="r-line" style="font-weight:bold; margin:10px 0;">ROZPIS PLATIDEL</div><div class="r-row"><span>HOTOVOST:</span><span>${sums.cash.toFixed(2)} Kč</span></div><div class="r-row"><span>KARTA:</span><span>${sums.card.toFixed(2)} Kč</span></div><div class="r-row"><span>KREDIT:</span><span>${sums.credit.toFixed(2)} Kč</span></div><div class="r-total" style="font-size:1.5rem; margin-top:15px; border-top: 1px solid #000; padding-top:5px;">OBRAT: ${sums.total.toFixed(2)} Kč</div>${vatHtml}`;
    closeModal('modal-closing');
    document.getElementById('modal-print').style.display = 'flex';
}

function openTransactionOptions(id) { selectedTransId = id; document.getElementById('trans-opt-title').innerText = `Doklad #${id}`; document.getElementById('modal-trans-options').style.display = 'flex'; }
async function reprintTransaction() { const t = state.transactions.find(x=>x.id===selectedTransId); if(t){ closeModal('modal-trans-options'); closeModal('modal-closing'); prepareReceiptPreview(t); if(state.settings.autoPrint) await printCurrentReceipt(); else document.getElementById('modal-print').style.display='flex'; } }

// STORNO z denní uzávěrky: načte vybraný doklad do košíku a otevře platbu ve storno režimu
async function stornoTransaction() {
    // ZÁMEK: Pokud nemá oprávnění 'canStorno', nepustí ho to dál
    if (!await checkPermission('canStorno')) return;

    const t = state.transactions.find(x => x.id === selectedTransId);
    if (!t) {
        showAlert('Doklad nenalezen.');
        return;
    }

    // Zabráníme stornu storna
    if (t.isStorno) {
        showAlert('Tento doklad je již storno.');
        return;
    }

    // Pokud je v košíku rozpracovaný nákup, nepřepisujeme ho potichu
    if (state.cart && state.cart.length > 0) {
        const ok = await showConfirm('V košíku je rozpracovaný nákup. Chcete ho zahodit a načíst STORNO dokladu?');
        if (!ok) return;
    }

    // Načti položky dokladu do košíku (kopie) – slevy/DPH zůstávají dle položek
    state.cart = JSON.parse(JSON.stringify(t.items || []));

    // U storna nechceme automaticky navazovat zákazníka (kredit storno nepodporujeme)
    state.activeCustomer = null;

    // Aktualizace UI
    updateCustomerPanel();
    updateReceiptDisplay();
    renderMainScreen();

    // Zavřít modaly uzávěrky a možností dokladu
    closeModal('modal-trans-options');
    closeModal('modal-closing');

    // Otevřít platbu přímo ve storno režimu, aby nemohlo dojít k omylu přes "ZAPLATIT"
    openPaymentModal(true);
}

function handleParkButton() {
    if (state.cart.length > 0) parkCurrentOrder();
    else if (state.parkedOrders && state.parkedOrders.length > 0) openParkedOrdersList();
    else showAlert("Košík je prázdný a žádné nákupy nejsou odložené.");
}

function parkCurrentOrder() {
    if (state.cart.length === 0) return showAlert("Košík je prázdný.");
    const orderData = {
        id: Date.now(),
        date: new Date().toISOString(),
        cart: JSON.parse(JSON.stringify(state.cart)),
        customer: state.activeCustomer ? JSON.parse(JSON.stringify(state.activeCustomer)) : null,
        total: state.cart.reduce((sum, item) => sum + (item.price * item.qty * (1 - (item.discount || 0) / 100)), 0)
    };
    if(!state.parkedOrders) state.parkedOrders = [];
    state.parkedOrders.push(orderData);
    saveData();
    resetAfterSale();
    updateParkedOrdersButton();
    showAlert(`Nákup odložen. (Celkem: ${state.parkedOrders.length})`);
}

function openParkedOrdersList() {
    if (!state.parkedOrders || state.parkedOrders.length === 0) return showAlert("Žádné odložené nákupy.");
    const modalContentDiv = document.querySelector('#modal-alert .modal-content');
    if(modalContentDiv) modalContentDiv.style.width = '600px';

    const listHtml = state.parkedOrders.map((o, index) => {
        const time = new Date(o.date).toLocaleTimeString('cs-CZ', {hour:'2-digit', minute:'2-digit'});
        const custName = o.customer ? o.customer.name : "Anonym";
        const itemCount = o.cart.reduce((n, i) => n + i.qty, 0);
        return `<div style="background:#fff; border:1px solid #ddd; padding:10px; margin-bottom:8px; border-radius:6px; display:flex; justify-content:space-between; align-items:center; gap: 10px;"><div style="flex: 1; min-width: 0; text-align: left;"><div style="font-weight:bold; font-size: 1.1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${time} - ${custName}</div><div style="font-size:0.9em; color:#666;">${itemCount} pol. | ${Math.round(o.total)} Kč</div></div><div style="flex-shrink: 0;"><button onclick="restoreParkedOrder(${index})" style="background:#2ecc71; color:white; border:none; padding:8px 12px; border-radius:4px; margin-right:5px; cursor:pointer; font-weight:bold;">Načíst</button><button onclick="deleteParkedOrder(${index})" style="background:#e74c3c; color:white; border:none; padding:8px 12px; border-radius:4px; cursor:pointer;">🗑️</button></div></div>`;
    }).join('');

    const modalContent = `<h3 style="margin-top:0;">Odložené nákupy</h3><div style="max-height:400px; overflow-y:auto; background:#f9f9f9; padding:5px; border-radius:5px;">${listHtml}</div><div style="text-align:right; margin-top:10px;"><button onclick="document.getElementById('modal-alert').style.display='none'" class="big-btn" style="background:#7f8c8d; color:white; border:none; padding:10px 20px; border-radius:5px;">Zavřít</button></div>`;
    const alertBox = document.getElementById('alert-msg-content');
    if(alertBox) {
        alertBox.innerHTML = modalContent;
        document.getElementById('modal-alert').style.display = 'flex';
    }
}

function restoreParkedOrder(index) {
    if (state.cart.length > 0) return showAlert("Nejdříve dokončete nebo odložte aktuální nákup v pokladně!");
    const order = state.parkedOrders[index];
    state.cart = order.cart;
    state.activeCustomer = order.customer;
    state.parkedOrders.splice(index, 1);
    saveData();
    updateCustomerPanel();
    updateReceiptDisplay();
    updateParkedOrdersButton();
    document.getElementById('modal-alert').style.display = 'none';
}

async function deleteParkedOrder(index) {
    const confirmed = await showConfirm("Opravdu smazat tento odložený nákup?");
    if(!confirmed) return;
    state.parkedOrders.splice(index, 1);
    saveData();
    document.getElementById('modal-alert').style.display = 'none';
    if(state.parkedOrders.length > 0) openParkedOrdersList();
    updateParkedOrdersButton();
}

function updateParkedOrdersButton() {
    const btn = document.getElementById('btn-parked-orders');
    if (btn) {
        const count = state.parkedOrders ? state.parkedOrders.length : 0;
        btn.innerHTML = count > 0 ? `⏳ <b>Odložené (${count})</b>` : `⏳ Odložené`;
        btn.style.background = "#e67e22";
        btn.style.color = "white";
    }
}

async function clearCart(opts = {}) {
    const { silentIfEmpty = false, skipConfirm = false } = opts || {};
    if (state.cart.length === 0) {
        if (!silentIfEmpty) showAlert("Košík je již prázdný.");
        return;
    }
    if (!skipConfirm) {
        const confirmed = await showConfirm("Opravdu chcete ZRUŠIT a VYMAZAT celý aktuální nákup?");
        if (!confirmed) return;
    }
    resetAfterSale();
    showAlert("Nákup byl zrušen.");
}

// --- LICENCE ---
// Licence se řeší v main procesu (Electron) a do UI si jen taháme stav přes IPC.
// V režimu Live Server (bez Electronu) se licence nekontroluje, aby šlo pohodlně vyvíjet.

let __licenseCache = null;
let __licenseCacheAt = 0;

async function getLicenseStatus(force = false) {
    try {
        const now = Date.now();
        if (!force && __licenseCache && (now - __licenseCacheAt) < 3000) return __licenseCache;

        if (window.electronAPI && typeof window.electronAPI.licenseGetStatus === 'function') {
            const st = await window.electronAPI.licenseGetStatus();
            __licenseCache = st || null;
            __licenseCacheAt = now;
            return __licenseCache;
        }

        // Web / Live Server režim – pro vývoj neblokujeme
        __licenseCache = { mode: 'web', canSell: true, plan: 'web', message: 'Web režim (licence se nekontroluje)' };
        __licenseCacheAt = now;
        return __licenseCache;
    } catch (e) {
        console.error(e);
        // fail-open (ať se UI nerozbije)
        return { mode: 'error', canSell: true, plan: 'error', message: 'Chyba licence (fallback povolen)' };
    }
}

function _formatDateLocal(isoOrYmd) {
    try {
        if (!isoOrYmd) return '';
        // YYYY-MM-DD -> vytvoříme lokální datum
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(isoOrYmd))) {
            const [y,m,d] = String(isoOrYmd).split('-').map(x => parseInt(x, 10));
            const dt = new Date(y, (m||1)-1, d||1);
            return dt.toLocaleDateString('cs-CZ');
        }
        return new Date(isoOrYmd).toLocaleDateString('cs-CZ');
    } catch (_) {
        return '';
    }
}

async function checkLicenseStatus() {
    const statusEl = document.getElementById('license-status-text');
    if (!statusEl) return;

    const st = await getLicenseStatus(true);

    const deviceLine = st && st.deviceId
        ? `<span style="display:block; font-weight:400; font-size:0.85em; color:#666; margin-top:4px;">ID zařízení: ${st.deviceId}</span>`
        : '';

    // Barevné stavy
    if (st && (st.mode === 'perpetual')) {
        const upd = st.updatesUntil ? _formatDateLocal(st.updatesUntil) : '';
        const updTxt = upd ? ` <span style="font-weight:700;">(aktualizace do ${upd})</span>` : '';
        statusEl.innerHTML = `<span style="color:green;">✔ Trvalá licence${st.isDev ? ' (TEST)' : ''}${updTxt}</span>${deviceLine}`;
        return;
    }

    if (st && (st.mode === 'upgrade_required')) {
        const upd = st.updatesUntil ? _formatDateLocal(st.updatesUntil) : '';
        const updTxt = upd ? ` (aktualizace do ${upd})` : '';
        statusEl.innerHTML = `<span style="color:#c0392b;">⛔ Vypršel roční upgrade${updTxt}. Pro tuto verzi aktivujte nový klíč.</span>${deviceLine}`;
        return;
    }

    if (st && (st.mode === 'monthly')) {
        statusEl.innerHTML = `<span style="color:green;">✔ Měsíční licence (do ${_formatDateLocal(st.paidUntil)})</span>${deviceLine}`;
        return;
    }

    if (st && (st.mode === 'monthly_grace')) {
        const until = st.graceUntil ? _formatDateLocal(st.graceUntil) : '';
        const left = (typeof st.daysLeft === 'number') ? ` – zbývá ${st.daysLeft} dní` : '';
        statusEl.innerHTML = `<span style="color:#e67e22;">⚠ Měsíční licence čeká na prodloužení (grace do ${until}${left})</span>${deviceLine}`;
        return;
    }

    if (st && (st.mode === 'trial')) {
        const left = (typeof st.daysLeft === 'number') ? st.daysLeft : null;
        statusEl.innerHTML = `<span style="color:#e67e22;">🧪 DEMO verze${left !== null ? ` (zbývá ${left} dní)` : ''}</span>${deviceLine}`;
        return;
    }

    if (st && (st.mode === 'trial_expired')) {
        statusEl.innerHTML = `<span style="color:#c0392b;">⛔ Vypršela zkušební verze</span>${deviceLine}`;
        return;
    }

    if (st && (st.mode === 'monthly_expired')) {
        statusEl.innerHTML = `<span style="color:#c0392b;">⛔ Vypršelo měsíční předplatné</span>${deviceLine}`;
        return;
    }

    // fallback
    statusEl.innerHTML = `<span style="color:#666;">${(st && st.message) ? st.message : 'Neznámý stav licence'}</span>${deviceLine}`;
}

async function activateLicense() {
    const input = document.getElementById('license-key-input');
    const key = (input && input.value ? input.value : '').trim();

    if (!key) return showAlert("Zadejte prosím licenční klíč.");

    if (window.electronAPI && typeof window.electronAPI.licenseActivate === 'function') {
        const res = await window.electronAPI.licenseActivate(key);

        if (res && res.success) {
            showAlert("Licence byla aktivována.");
        } else {
            showAlert((res && res.error) ? res.error : "Aktivace se nezdařila.");
        }

        await checkLicenseStatus();
        return;
    }

    showAlert("Aktivace licence je dostupná pouze v Electron aplikaci.");
}

// Používá se v markování / platbě – když licence vyprší, nedovolíme prodej.
async function ensureLicenseAllowsSales() {
    const st = await getLicenseStatus();

    // pokud není Electron (vývoj v prohlížeči), neblokujeme
    if (!window.electronAPI || !window.electronAPI.isElectron) return true;

    if (!st || st.canSell !== false) return true;

    let msg = st.message || "Licence není platná.";

    if (st.mode === 'monthly_expired') {
        msg = "Vypršelo měsíční předplatné. Pro pokračování aktivujte nový licenční kód.";
    } else if (st.mode === 'trial_expired') {
        msg = "Vypršela zkušební verze. Pro pokračování aktivujte licenci.";
    } else if (st.mode === 'upgrade_required') {
        msg = "Vypršel roční upgrade pro aktualizace. Pro tuto verzi aktivujte nový licenční klíč.";
    }

    showAlert(`
        <div style="font-size:1.15rem; font-weight:900; margin-bottom:8px;">🔒 Pokladna je uzamčena</div>
        <div style="font-size:1.05rem;">${msg}</div>
        <div style="margin-top:10px; font-size:0.95rem; color:#666;">
            Otevřete <b>Nastavení → Licence / Manager</b> a zadejte aktivační kód.
        </div>
    `);

    return false;
}

window.addEventListener('load', () => { checkLicenseStatus(); });

