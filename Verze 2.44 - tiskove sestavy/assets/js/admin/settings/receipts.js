// Rozděleno z assets/js/ui/ui.js – Nastavení > Účtenky (tisk / náhled / smazání)

// ==========================================
// --- NASTAVENÍ: ÚČTENKY (tisk / náhled / smazání)
// ==========================================

function _posDateKey(d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function openSettingsReceiptsTab(btn) {
    // Uživatel už je v Nastavení (openSettings ho pustil),
    // ale samostatně kontrolujeme oprávnění pro tuto záložku.
    if (!await checkPermission('canReceipts')) return;

    switchTab('tab-receipts', btn);

    const inp = document.getElementById('receipts-filter-date');
    if (inp && !inp.value) inp.value = _posDateKey(new Date());

    renderSettingsReceipts();
}

function setReceiptsFilterToday() {
    const inp = document.getElementById('receipts-filter-date');
    if (inp) inp.value = _posDateKey(new Date());
    renderSettingsReceipts();
}

function renderSettingsReceipts() {
    const tbody = document.getElementById('settings-receipts-body');
    const emptyEl = document.getElementById('settings-receipts-empty');
    const dateInp = document.getElementById('receipts-filter-date');
    if (!tbody || !dateInp) return;

    const key = dateInp.value || _posDateKey(new Date());
    if (!dateInp.value) dateInp.value = key;

    const all = Array.isArray(state.transactions) ? state.transactions : [];
    const list = all
        .filter(t => _posDateKey(new Date(t.date)) === key)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    tbody.innerHTML = '';

    if (emptyEl) {
        emptyEl.style.display = list.length ? 'none' : 'block';
    }

    list.forEach(t => {
        const tr = document.createElement('tr');
        tr.className = 'settings-receipt-row' + (t.isStorno ? ' storno' : '');
        tr.dataset.transId = String(t.id);
        tr.addEventListener('click', () => selectSettingsReceipt(t.id));

        const tdNo = document.createElement('td');
        const no = (t.receiptNo || `#${t.id}`);
        tdNo.innerHTML = `<b>${no}</b>` + (t.isStorno ? ` <span class="storno-badge">STORNO</span>` : '');

        const tdTime = document.createElement('td');
        tdTime.textContent = new Date(t.date).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

        const tdTotal = document.createElement('td');
        tdTotal.textContent = `${t.total} Kč`;

        const tdMethod = document.createElement('td');
        tdMethod.textContent = t.method || '';

        const tdActions = document.createElement('td');
        tdActions.style.textAlign = 'right';
        tdActions.style.whiteSpace = 'nowrap';

        const btnPreview = document.createElement('button');
        btnPreview.className = 'btn-icon';
        btnPreview.title = 'Náhled';
        btnPreview.textContent = '👁';
        btnPreview.addEventListener('click', (ev) => {
            ev.stopPropagation();
            selectSettingsReceipt(t.id);
        });

        const btnPrint = document.createElement('button');
        btnPrint.className = 'btn-icon';
        btnPrint.title = 'Tisk';
        btnPrint.textContent = '🖨';
        btnPrint.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            selectSettingsReceipt(t.id);
            await settingsReceiptPrint();
        });

        const btnDelete = document.createElement('button');
        btnDelete.className = 'btn-icon danger';
        btnDelete.title = 'Smazat';
        btnDelete.textContent = '🗑';
        btnDelete.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            selectSettingsReceipt(t.id);
            await settingsReceiptDelete();
        });

        tdActions.appendChild(btnPreview);
        tdActions.appendChild(btnPrint);
        tdActions.appendChild(btnDelete);

        tr.appendChild(tdNo);
        tr.appendChild(tdTime);
        tr.appendChild(tdTotal);
        tr.appendChild(tdMethod);
        tr.appendChild(tdActions);
        tbody.appendChild(tr);
    });

    // Auto-výběr: poslední (nejnovější) doklad
    if (list.length) {
        const currentId = window._settingsSelectedTransId;
        const stillExists = currentId && list.some(x => String(x.id) === String(currentId));
        const pickId = stillExists ? currentId : list[0].id;
        selectSettingsReceipt(pickId);
    } else {
        window._settingsSelectedTransId = null;
        const titleEl = document.getElementById('settings-receipt-preview-title');
        if (titleEl) titleEl.textContent = 'Vyberte účtenku vlevo…';
        const areaEl = document.getElementById('settings-receipt-preview-area');
        if (areaEl) areaEl.innerHTML = '';
    }
}

function selectSettingsReceipt(transId) {
    window._settingsSelectedTransId = transId;

    const all = Array.isArray(state.transactions) ? state.transactions : [];
    const t = all.find(x => String(x.id) === String(transId));

    // Zvýraznění vybrané řádky
    const tbody = document.getElementById('settings-receipts-body');
    if (tbody) {
        tbody.querySelectorAll('tr').forEach(row => {
            row.classList.toggle('selected', String(row.dataset.transId) === String(transId));
        });
    }

    const titleEl = document.getElementById('settings-receipt-preview-title');
    if (!t) {
        if (titleEl) titleEl.textContent = 'Doklad nenalezen.';
        const areaEl = document.getElementById('settings-receipt-preview-area');
        if (areaEl) areaEl.innerHTML = '';
        return;
    }

    const no = t.receiptNo || `#${t.id}`;
    const dt = new Date(t.date);
    if (titleEl) {
        titleEl.textContent = `${no} • ${dt.toLocaleDateString('cs-CZ')} ${dt.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}`;
    }

    if (typeof prepareReceiptPreview === 'function') {
        prepareReceiptPreview(t, 'settings-receipt-preview-area');
    } else {
        const areaEl = document.getElementById('settings-receipt-preview-area');
        if (areaEl) areaEl.innerHTML = '<div class="muted">Náhled není dostupný.</div>';
    }
}

async function settingsReceiptPrint() {
    if (!await checkPermission('canReceipts')) return;

    const id = window._settingsSelectedTransId;
    if (!id) return showAlert('Vyberte nejdříve účtenku.');

    const all = Array.isArray(state.transactions) ? state.transactions : [];
    const t = all.find(x => String(x.id) === String(id));
    if (!t) return showAlert('Doklad nenalezen.');

    // Ujistíme se, že preview je vykreslené
    if (typeof prepareReceiptPreview === 'function') {
        prepareReceiptPreview(t, 'settings-receipt-preview-area');
    }

    const area = document.getElementById('settings-receipt-preview-area');
    const html = area ? area.innerHTML : '';

    const deviceName = (state && state.settings && state.settings.printerDeviceName) ? String(state.settings.printerDeviceName) : '';
    const width = (state && state.settings && state.settings.printerWidth === 58) ? 58 : 80;

    // Electron tisk
    if (window.electronAPI && typeof window.electronAPI.printReceiptHtml === 'function') {
        try {
            const res = await window.electronAPI.printReceiptHtml({ deviceName, html, width });
            if (res && res.success === false) {
                showAlert('Tisk se nezdařil: ' + (res.failureReason || 'Neznámá chyba'));
            }
            return;
        } catch (e) {
            console.error(e);
            // fallback níže
        }
    }

    // Web fallback: otevře samostatné tiskové okno pouze s dokladem
    try {
        const w = window.open('', '_blank', 'width=380,height=600');
        if (!w) return showAlert('Prohlížeč zablokoval tiskové okno.');
        w.document.open();
        w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Účtenka</title>
<style>
  body{margin:0;padding:10px;font-family:system-ui, -apple-system, Segoe UI, Roboto, Arial;}
  .r-line{ text-align:center; font-size:12px; line-height:1.2; }
  .r-row{ display:flex; justify-content:space-between; font-size:12px; margin:2px 0; }
  .r-total{ font-weight:800; font-size:14px; }
  .vat-table{ font-size:11px; }
  .vat-row{ display:flex; justify-content:space-between; }
  .vat-table-codes .vat-row{ display:grid; grid-template-columns: 1fr 1fr 1fr auto; column-gap:8px; align-items:baseline; }
  .vat-table-codes .vat-row span{ text-align:right; }
  .vat-table-codes .vat-row span:first-child{ text-align:left; }
  .vat-table-codes .vat-row span:last-child{ min-width:2.2em; }
</style></head><body>${html}</body></html>`);
        w.document.close();
        w.focus();
        w.print();
        w.close();
    } catch (e) {
        console.error(e);
        showAlert('Tisk se nezdařil.');
    }
}

async function settingsReceiptDelete() {
    if (!await checkPermission('canReceipts')) return;

    const id = window._settingsSelectedTransId;
    if (!id) return showAlert('Vyberte nejdříve účtenku.');

    const all = Array.isArray(state.transactions) ? state.transactions : [];
    const t = all.find(x => String(x.id) === String(id));
    if (!t) return showAlert('Doklad nenalezen.');

    const no = t.receiptNo || `#${t.id}`;
    const ok = (typeof showConfirm === 'function')
        ? await showConfirm(`Opravdu chcete smazat doklad ${no}?`)
        : confirm(`Opravdu chcete smazat doklad ${no}?`);
    if (!ok) return;

    state.transactions = all.filter(x => String(x.id) !== String(id));
    saveData();
    renderSettingsReceipts();
    showAlert('Doklad byl smazán.');
}
