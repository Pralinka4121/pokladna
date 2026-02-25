// ==========================================================
// POS: Odložené nákupy
// ==========================================================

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

    const isCompact = !!(document.body && document.body.classList.contains('screen-compact'));
    const is4x3 = !!(document.body && document.body.classList.contains('aspect-4x3'));

    // Uložit původní rozměry modalu (ať neovlivní jiné alerty)
    if (modalContentDiv) {
        if (modalContentDiv.dataset.parkedOrigWidth == null) {
            modalContentDiv.dataset.parkedOrigWidth = modalContentDiv.style.width || '';
            modalContentDiv.dataset.parkedOrigMaxWidth = modalContentDiv.style.maxWidth || '';
            modalContentDiv.dataset.parkedOrigMinHeight = modalContentDiv.style.minHeight || '';
        }

        // Na velkých monitorech necháme „velký“ design (CSS v 14_login_pin_and_more.css se aktivuje
        // jen když je v inline style šířka 600px). Na menších monitorech to zmenšíme a hlavně
        // nepoužijeme obří fonty.
        if (!isCompact) {
            modalContentDiv.style.width = '600px';
            modalContentDiv.style.maxWidth = '';
            modalContentDiv.style.minHeight = '';
        } else {
            modalContentDiv.style.width = is4x3 ? '460px' : '520px';
            modalContentDiv.style.maxWidth = '92vw';
            modalContentDiv.style.minHeight = '';
        }
    }

    const titleFont = isCompact ? '1.0rem' : '1.1rem';
    const metaFont = isCompact ? '0.82rem' : '0.9em';
    const cardPad = isCompact ? '8px' : '10px';
    const btnPad = isCompact ? '6px 10px' : '8px 12px';
    const btnFont = isCompact ? '0.9rem' : '1rem';
    const listMaxH = isCompact ? '300px' : '400px';

    const listHtml = state.parkedOrders.map((o, index) => {
        const time = new Date(o.date).toLocaleTimeString('cs-CZ', {hour:'2-digit', minute:'2-digit'});
        const custName = o.customer ? o.customer.name : "Anonym";
        const itemCount = o.cart.reduce((n, i) => n + i.qty, 0);
        return `<div style="background:#fff; border:1px solid #ddd; padding:${cardPad}; margin-bottom:8px; border-radius:6px; display:flex; justify-content:space-between; align-items:center; gap: 10px;"><div style="flex: 1; min-width: 0; text-align: left;"><div style="font-weight:bold; font-size: ${titleFont}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${time} - ${custName}</div><div style="font-size:${metaFont}; color:#666;">${itemCount} pol. | ${Math.round(o.total)} Kč</div></div><div style="flex-shrink: 0;"><button onclick="restoreParkedOrder(${index})" style="background:#2ecc71; color:white; border:none; padding:${btnPad}; border-radius:4px; margin-right:5px; cursor:pointer; font-weight:bold; font-size:${btnFont};">Načíst</button><button onclick="deleteParkedOrder(${index})" style="background:#e74c3c; color:white; border:none; padding:${btnPad}; border-radius:4px; cursor:pointer; font-size:${btnFont};">🗑️</button></div></div>`;
    }).join('');

    const modalContent = `<h3 style="margin-top:0;">Odložené nákupy</h3><div style="max-height:${listMaxH}; overflow-y:auto; background:#f9f9f9; padding:5px; border-radius:5px;">${listHtml}</div><div style="text-align:right; margin-top:10px;"><button onclick="closeParkedOrdersList()" class="big-btn" style="background:#7f8c8d; color:white; border:none; padding:10px 20px; border-radius:5px;">Zavřít</button></div>`;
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
    closeParkedOrdersList();
}

async function deleteParkedOrder(index) {
    const confirmed = await showConfirm("Opravdu smazat tento odložený nákup?");
    if(!confirmed) return;
    state.parkedOrders.splice(index, 1);
    saveData();
    closeParkedOrdersList();
    if(state.parkedOrders.length > 0) openParkedOrdersList();
    updateParkedOrdersButton();
}

function closeParkedOrdersList() {
    // Zavře modal + vrátí šířku na původní hodnoty
    const modal = document.getElementById('modal-alert');
    if (modal) modal.style.display = 'none';

    const modalContentDiv = document.querySelector('#modal-alert .modal-content');
    if (modalContentDiv && modalContentDiv.dataset.parkedOrigWidth != null) {
        modalContentDiv.style.width = modalContentDiv.dataset.parkedOrigWidth || '';
        modalContentDiv.style.maxWidth = modalContentDiv.dataset.parkedOrigMaxWidth || '';
        modalContentDiv.style.minHeight = modalContentDiv.dataset.parkedOrigMinHeight || '';
    }

    const alertBox = document.getElementById('alert-msg-content');
    if (alertBox) alertBox.innerHTML = '';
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
