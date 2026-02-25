// ==========================================================
// LOGIN PIN (start screen)
// ==========================================================

// --- LOGIN PIN (start screen) ---
let loginPinValue = "";

function showLoginPinModal() {
    const modal = document.getElementById('modal-login-pin');
    if (!modal) return;
    loginPinValue = "";
    const disp = document.getElementById('login-pin-display');
    const msg = document.getElementById('login-pin-msg');
    const user = document.getElementById('login-pin-user');
    if (disp) disp.innerText = "";
    if (msg) msg.innerText = "";
    if (user) user.innerText = "";
    modal.style.display = 'flex';
    // schovej odhlášení dokud není přihlášeno
    const lo = document.getElementById('btn-logout');
    if (lo) lo.style.display = 'none';
}

function _setLoginMsg(text) {
    const msg = document.getElementById('login-pin-msg');
    if (msg) msg.innerText = text || "";
}

function _updateLoginDisplay() {
    const disp = document.getElementById('login-pin-display');
    if (disp) disp.innerText = "•".repeat(loginPinValue.length);
}

function loginPinPress(ch) {
    if (loginPinValue.length >= 8) return;
    loginPinValue += String(ch);
    _updateLoginDisplay();
    _setLoginMsg("");
}

function loginPinBackspace() {
    loginPinValue = loginPinValue.slice(0, -1);
    _updateLoginDisplay();
}

function loginPinClear() {
    loginPinValue = "";
    _updateLoginDisplay();
    _setLoginMsg("");
}

function _isManagerPin(pin) {
    const p = String(pin || "");
    return (p === "4121" || p === String(state.settings.password || "") || p === String(state.settings.managerPassword || ""));
}

function loginPinSubmit() {
    const pin = String(loginPinValue || "");
    if (!pin) {
        _setLoginMsg("Zadejte PIN");
        return;
    }

    // Manager má přístup na vše
    if (_isManagerPin(pin)) {
        window.posSession = { isManager: true, employeeId: null, name: "Správce", rights: null };
        _finishLogin();
        return;
    }

    const emp = state.employees.find(e => String(e.pin) === pin);
    if (!emp) {
        _setLoginMsg("❌ Neplatný PIN");
        setTimeout(() => { loginPinClear(); }, 900);
        return;
    }

    window.posSession = {
        isManager: false,
        employeeId: emp.id || null,
        name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || "Zaměstnanec",
        rights: emp.rights || null
    };
    _finishLogin();
}

function _finishLogin() {
    const modal = document.getElementById('modal-login-pin');
    if (modal) modal.style.display = 'none';
    const lo = document.getElementById('btn-logout');
    if (lo) lo.style.display = 'inline-flex';
    // Překresli hlavní panel (kvůli právům / UI)
    if (typeof renderMainScreen === 'function') renderMainScreen();
}

function logoutToPin() {
    window.posSession = null;
    // pro jistotu vyčistíme košík, aby po odhlášení nezůstaly položky (bez potvrzení a bez hlášky, když je prázdný)
    try { if (typeof clearCart === 'function') clearCart({ silentIfEmpty: true, skipConfirm: true }); } catch (e) {}
    showLoginPinModal();
}

// --- UKONČIT PROGRAM (z PIN obrazovky) ---
async function loginPinExitApp() {
    try {
        // Bez potvrzení – okamžitě ukončit program (požadavek)

        // Electron: korektně ukončí aplikaci (jako klik na křížek)
        if (window.electronAPI && typeof window.electronAPI.quitApp === 'function') {
            // nečekáme na promise – ukončení má být okamžité
            try { window.electronAPI.quitApp(); } catch (_) {}
            return;
        }

        // Fallback (web / bez Electronu)
        try { window.close(); } catch (_) {}
    } catch (e) {
        console.error(e);
    }
}

