async function addToCart(id) {
    // LICENCE: blokace markování při expirované licenci
    if (typeof ensureLicenseAllowsSales === 'function') {
        const ok = await ensureLicenseAllowsSales();
        if (!ok) return;
    }

    let p = state.products.find(x => x.id === id);
    if (!p || p.isSpacer) return;

    let price = p.price;
    let qty = p.defaultQtyAmount || 1;

    const needsPrice = !!p.openPrice;
    const needsQty = !p.hasDefaultQty;

    // Dotyková pokladna: velký modal a postupné zadání.
    if (needsPrice) {
        const i = await showTouchNumberInput(`Zadejte cenu (${p.name})`, "");
        if (i === null) return;
        const v = ("" + i).replace(',', '.').trim();
        price = parseFloat(v);
        if (isNaN(price) || price < 0) return showAlert("Neplatná cena");
    }

    if (needsQty) {
        const i = await showTouchNumberInput(`Zadejte množství (${p.name})`, "");
        if (i === null) return;
        const v = ("" + i).replace(',', '.').trim();
        qty = parseFloat(v);
        if (isNaN(qty) || qty <= 0) return showAlert("Neplatné množství");
    }

    let exist = state.cart.find(i => i.id === id && i.price === price && (!i.discount));
    if (exist) exist.qty += qty;
    else state.cart.push({ id: p.id, name: p.name, price: price, qty: qty, vatRate: p.vatRate, discount: 0 });

    updateReceiptDisplay();
}

function updateReceiptDisplay() {
    const l = document.getElementById('cart-list'); l.innerHTML = ''; let t = 0;
    state.cart.forEach((i, idx) => {
        let discPrice = i.price * (1 - (i.discount||0)/100); t += discPrice * i.qty;
        const div = document.createElement('div'); div.className = 'cart-item'; div.onclick = () => openCartItemOptions(idx);
        div.innerHTML = `<div class="cart-item-info"><b>${i.name}</b>${i.discount?` <span class="item-discount-tag">-${i.discount.toFixed(0)}%</span>`:''}<br>${i.qty}x ${i.price}</div><div class="cart-item-price">${(discPrice*i.qty).toFixed(0)} Kč</div>`;
        l.appendChild(div);
    });
    document.getElementById('main-total').innerText = Math.ceil(t) + " Kč";
}

function openCartItemOptions(idx) {
    editingItemIndex = idx;
    editingItemData = { ...state.cart[idx] };

    // --- Reset UI ---
    const qtyEl = document.getElementById('item-edit-qty');
    if (qtyEl) qtyEl.innerText = editingItemData.qty;

    // Reset custom inputs
    const percInp = document.getElementById('custom-percent-input');
    const priceInp = document.getElementById('custom-price-input');
    if (percInp) percInp.value = '';
    if (priceInp) priceInp.value = '';

    // --- GENERUJEME TLAČÍTKA SLEV (DYNAMICKY) ---
    const grid = document.querySelector('#modal-item-edit .discount-grid');
    if (grid) {
        grid.innerHTML = ''; // Vyčistit staré
        // Načíst z nastavení nebo použít default
        const presets = (state.settings && state.settings.discountPresets) ? state.settings.discountPresets : [0, 10, 20, 50, 100];
        
        presets.forEach(val => {
            if (val === null || val === undefined || val === "") return; // Přeskočit prázdné
            
            const btn = document.createElement('button');
            btn.className = 'disc-btn';
            btn.id = 'edisc-' + val; // ID pro stylování aktivního
            
            // Text tlačítka
            if (val == 0) btn.innerText = "0%";
            else if (val == 100) btn.innerText = "GRÁTIS";
            else btn.innerText = `-${val}%`;

            btn.onclick = () => setEditDiscount(val);
            grid.appendChild(btn);
        });
    }

    // Zvýraznění aktivní slevy
    clearDiscountPresetSelection();
    const d = parseFloat(editingItemData.discount || 0) || 0;
    
    // Zkusíme najít tlačítko odpovídající aktuální slevě
    // (zaokrouhlíme na 2 desetinná místa pro jistotu porovnání)
    const rounded = Math.round(d * 100) / 100;
    setActiveDiscountPreset(rounded);
    
    // Pokud sleva neodpovídá žádnému tlačítku a je > 0, zobrazíme ji v custom poli
    const matchingBtn = document.getElementById('edisc-' + rounded);
    if (!matchingBtn && rounded > 0 && percInp) {
        percInp.value = rounded.toString();
    }

    updateItemEditPricePreview();
    const modal = document.getElementById('modal-item-edit');
    if (modal) modal.style.display = 'flex';
}

function clearDiscountPresetSelection() {
    const grid = document.querySelector('#modal-item-edit .discount-grid');
    if(grid) {
        const btns = grid.querySelectorAll('.disc-btn');
        btns.forEach(b => b.classList.remove('active'));
    }
}

function setActiveDiscountPreset(v) {
    clearDiscountPresetSelection();
    const el = document.getElementById('edisc-' + v);
    if (el) el.classList.add('active');
}

function changeEditQty(d) {
    editingItemData.qty += d;
    if (editingItemData.qty < 1) editingItemData.qty = 1;
    document.getElementById('item-edit-qty').innerText = editingItemData.qty;
    updateItemEditPricePreview();
}

async function setEditDiscount(v) {
    // --- KONTROLA OPRÁVNĚNÍ (NOVÉ) ---
    // Pokud zaměstnanec nemá právo "Dávat slevy", vyskočí PIN managera
    if (!await checkPermission('canDiscount')) return;

    // Preset discount button clicked
    editingItemData.discount = v;

    // UI: highlight clicked button, clear custom inputs (last action wins)
    setActiveDiscountPreset(v);
    const percInp = document.getElementById('custom-percent-input');
    const priceInp = document.getElementById('custom-price-input');
    if (percInp) percInp.value = '';
    if (priceInp) priceInp.value = '';

    updateItemEditPricePreview();
}

function onCustomPercentChange(v) {
    // Custom percent input (last action wins)
    clearDiscountPresetSelection();

    const priceInp = document.getElementById('custom-price-input');
    if (priceInp) priceInp.value = '';

    let p = parseFloat(v);
    if (isNaN(p)) p = 0;
    if (p < 0) p = 0;
    if (p > 100) p = 100;

    editingItemData.discount = p;
    updateItemEditPricePreview();
}

function onCustomPriceChange(v) {
    // Custom target price per unit (last action wins)
    clearDiscountPresetSelection();

    const percInp = document.getElementById('custom-percent-input');
    if (percInp) percInp.value = '';

    let np = parseFloat(v);
    if (isNaN(np)) np = 0;
    if (np < 0) np = 0;
    if (np > editingItemData.price) np = editingItemData.price;

    // Convert target unit price -> percent discount
    let disc = 0;
    if (editingItemData.price > 0) {
        disc = (1 - (np / editingItemData.price)) * 100;
    }
    if (disc < 0) disc = 0;
    if (disc > 100) disc = 100;

    editingItemData.discount = Math.round(disc * 100) / 100;
    updateItemEditPricePreview();
}

async function openDiscountNumberPad(type) {
    // Dotykový číselník pro prázdné políčko (žádné psaní klávesnicí)
    if (!editingItemData) return;

    // --- KONTROLA OPRÁVNĚNÍ (NOVÉ) ---
    // Nepustíme ho ani k zadání čísla, pokud na to nemá právo
    if (!await checkPermission('canDiscount')) return;

    if (type === 'percent') {
        const val = await showNumberInput("Sleva v %", "");
        if (val === null || val === undefined) return;
        const inp = document.getElementById('custom-percent-input');
        if (inp) inp.value = (val ?? "").toString();
        onCustomPercentChange(val);
        return;
    }

    if (type === 'price') {
        const val = await showNumberInput("Cena za kus (Kč)", "");
        if (val === null || val === undefined) return;
        const inp = document.getElementById('custom-price-input');
        if (inp) inp.value = (val ?? "").toString();
        onCustomPriceChange(val);
    }
}

function updateItemEditPricePreview() {
    if (!editingItemData) return;

    // Qty
    const qtyEl = document.getElementById('item-edit-qty');
    if (qtyEl) qtyEl.innerText = editingItemData.qty;

    // Title (optional)
    const titleEl = document.getElementById('item-edit-title');
    if (titleEl && editingItemData.name) titleEl.innerText = `Úprava: ${editingItemData.name}`;

    const unit = parseFloat(editingItemData.price || 0) || 0;
    const qty = parseFloat(editingItemData.qty || 0) || 0;
    const disc = parseFloat(editingItemData.discount || 0) || 0;

    const lineTotal = unit * qty;
    const finalTotal = (unit * (1 - (disc / 100))) * qty;

    // Final price display (this ID exists in HTML)
    const finalEl = document.getElementById('item-edit-final-price');
    if (finalEl) finalEl.innerText = `${finalTotal.toFixed(2)} Kč`;

    // If optional elements exist in some versions, update them too (no crash)
    const origEl = document.getElementById('item-edit-original-price');
    if (origEl) origEl.innerText = `${lineTotal.toFixed(2)} Kč`;

    const discEl = document.getElementById('item-edit-discount');
    if (discEl) discEl.innerText = `${disc.toFixed(2)}%`;

    const discPriceEl = document.getElementById('item-edit-discount-price');
    if (discPriceEl) discPriceEl.innerText = `${finalTotal.toFixed(2)} Kč`;
}

function deleteEditedItem() {
    state.cart.splice(editingItemIndex, 1);
    closeModal('modal-item-edit');
    updateReceiptDisplay();
}

function saveItemEdit() {
    state.cart[editingItemIndex] = editingItemData;
    closeModal('modal-item-edit');
    updateReceiptDisplay();
}