// ==========================================================
// POS: Licence (Electron IPC)
// ==========================================================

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
