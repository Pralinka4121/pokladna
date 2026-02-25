// ==========================================================
// ADMIN: Export docházky do externí aplikace
// ==========================================================

function openAttendanceExportModal() {
    const modal = document.getElementById('modal-attendance-export');
    if (!modal) {
        showAlert('Chybí okno exportu (modal-attendance-export).');
        return;
    }

    // default: tento měsíc
    attExportPreset('THIS_MONTH');
    modal.style.display = 'flex';
}

function attExportPreset(preset) {
    const fromEl = document.getElementById('att-export-from');
    const toEl = document.getElementById('att-export-to');
    if (!fromEl || !toEl) return;

    const now = new Date();
    let from = null;
    let to = null;

    if (preset === 'THIS_MONTH') {
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else if (preset === 'LAST_MONTH') {
        from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        to = new Date(now.getFullYear(), now.getMonth(), 0);
    } else if (preset === 'THIS_YEAR') {
        from = new Date(now.getFullYear(), 0, 1);
        to = new Date(now.getFullYear(), 11, 31);
    } else if (preset === 'ALL') {
        from = null;
        to = null;
    }

    fromEl.value = from ? toLocalDateKey(from) : '';
    toEl.value = to ? toLocalDateKey(to) : '';
    updateAttendanceExportStats();
}

function _getAttendanceExportRange() {
    const fromEl = document.getElementById('att-export-from');
    const toEl = document.getElementById('att-export-to');
    const fromVal = fromEl ? String(fromEl.value || '').trim() : '';
    const toVal = toEl ? String(toEl.value || '').trim() : '';

    // prázdné = bez filtru
    if (!fromVal && !toVal) {
        return { fromKey: null, toKey: null };
    }

    // Pokud je vyplněno jen jedno, druhé dopočítáme "otevřeně"
    let fromKey = fromVal || null;
    let toKey = toVal || null;

    // Pokud je zadané jen od -> do = od (jednodenní export)
    if (fromKey && !toKey) toKey = fromKey;
    // Pokud je zadané jen do -> od = do
    if (!fromKey && toKey) fromKey = toKey;

    // Ochrana proti prohozenému rozsahu
    if (fromKey && toKey && fromKey > toKey) {
        const tmp = fromKey;
        fromKey = toKey;
        toKey = tmp;
    }

    return { fromKey, toKey };
}

function _filterAttendanceByRange(records, range) {
    if (!range || (!range.fromKey && !range.toKey)) return records;
    const fromKey = range.fromKey;
    const toKey = range.toKey;
    return (records || []).filter(r => {
        try {
            const d = new Date(r.timestamp);
            const key = toLocalDateKey(d);
            if (fromKey && key < fromKey) return false;
            if (toKey && key > toKey) return false;
            return true;
        } catch (_) {
            return false;
        }
    });
}

function updateAttendanceExportStats() {
    const box = document.getElementById('att-export-stats');
    if (!box) return;
    const range = _getAttendanceExportRange();
    const filtered = _filterAttendanceByRange(state.attendance || [], range);

    const total = (state.attendance || []).length;
    const empCount = (state.employees || []).length;
    const shown = filtered.length;

    const rangeText = (!range.fromKey && !range.toKey)
        ? 'Všechny záznamy (bez filtru)'
        : `${range.fromKey} → ${range.toKey}`;

    box.innerHTML = `
        <div style="font-weight:bold; margin-bottom:6px;">Co se vyexportuje</div>
        <div>• Zaměstnanci: <b>${empCount}</b></div>
        <div>• Docházka: <b>${shown}</b> záznamů <span style="color:#666;">(celkem v pokladně: ${total})</span></div>
        <div style="margin-top:6px; color:#444;">Rozsah: <b>${rangeText}</b></div>
    `;
}

// Reaguj i při ruční změně datumu
try {
    document.addEventListener('change', (ev) => {
        const id = ev && ev.target && ev.target.id;
        if (id === 'att-export-from' || id === 'att-export-to') {
            updateAttendanceExportStats();
        }
    });
} catch (_) {}

function exportAttendanceToExternalApp() {
    const range = _getAttendanceExportRange();
    const attendance = _filterAttendanceByRange(state.attendance || [], range);

    const payload = {
        __posExportType: 'attendance',
        __posExportVersion: 1,
        exportedAt: new Date().toISOString(),
        range: {
            from: range.fromKey,
            to: range.toKey
        },
        company: (state.settings && state.settings.company) ? state.settings.company : {},
        employees: state.employees || [],
        attendance
    };

    const json = JSON.stringify(payload);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const node = document.createElement('a');
    node.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = (range.fromKey && range.toKey) ? `_${range.fromKey}_${range.toKey}` : '';
    node.download = `dochazka_export_${stamp}${suffix}.json`;
    document.body.appendChild(node);
    node.click();
    node.remove();

    setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch (_) {}
    }, 2500);

    showAlert('Export hotový. Soubor JSON byl stažen.');
    closeModal('modal-attendance-export');
}
