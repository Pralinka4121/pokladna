// ==========================================================
// POS: Platby + slevy + dokončení prodeje
// ==========================================================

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

function resetAfterSale() { state.cart = []; state.activeCustomer = null; updateCustomerPanel(); state.activeCategory = "Vše"; state.activePage = 0; updateReceiptDisplay(); renderMainScreen(); }
