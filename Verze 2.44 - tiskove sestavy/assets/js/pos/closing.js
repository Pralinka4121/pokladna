// ==========================================================
// POS: Denní uzávěrka + práce s doklady
// ==========================================================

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
