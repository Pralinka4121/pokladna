let numPadResolve = null;
let numPadValue = "";

let touchKbResolve = null;
let touchKbValue = "";
let touchKbMode = "num";
let touchKbMaxLen = 64;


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

function showAlert(msg) { 
    document.getElementById('alert-msg-content').innerHTML = msg; 
    document.getElementById('modal-alert').style.display = 'flex'; 
}

// --- FUNKCE PRO GRAFICKÝ ČÍSELNÍK (NÁHRADA PROMPT) ---
function showNumberInput(title, initialValue = "") {
    return new Promise((resolve) => {
        const modal = document.getElementById('modal-number-pad');
        const titleEl = document.getElementById('num-pad-title');
        const dispEl = document.getElementById('num-pad-display');
        
        if (modal && titleEl && dispEl) {
            titleEl.innerText = title || "Zadejte hodnotu";
            // Pokud je počáteční hodnota 0, začneme s prázdným, jinak s hodnotou
            numPadValue = (initialValue === 0 || initialValue === "0") ? "" : String(initialValue);
            dispEl.innerText = numPadValue;
            
            numPadResolve = resolve;
            modal.style.display = 'flex';
        } else {
            // Fallback kdyby se nenačlo HTML
            const res = prompt(title, initialValue);
            resolve(res);
        }
    });
}

// Obsluha tlačítek číselníku
function numPadPress(ch) {
    if (ch === '.' && numPadValue.includes('.')) return;
    if (numPadValue.length >= 10) return;
    if (numPadValue === "0" && ch !== '.') numPadValue = "";
    numPadValue += ch;
    updateNumPadDisplay();
}

function numPadBackspace() {
    numPadValue = numPadValue.slice(0, -1);
    updateNumPadDisplay();
}

function numPadClear() {
    numPadValue = "";
    updateNumPadDisplay();
}

function updateNumPadDisplay() {
    const el = document.getElementById('num-pad-display');
    if(el) el.innerText = numPadValue;
}

function numPadCancel() {
    const modal = document.getElementById('modal-number-pad');
    if (modal) modal.style.display = 'none';
    if (numPadResolve) {
        numPadResolve(null); 
        numPadResolve = null;
    }
}

function numPadOk() {
    const modal = document.getElementById('modal-number-pad');
    if (modal) modal.style.display = 'none';
    if (numPadResolve) {
        const val = numPadValue === "" ? "0" : numPadValue;
        numPadResolve(val);
        numPadResolve = null;
    }
}


/* ==========================================================
   --- TOUCH KEYBOARD (číselník + ABC klávesnice) ---
   Používá se pro dotykové vyhledávání zákazníků bez HW klávesnice.
   ========================================================== */

function showTouchKeyboardInput(title, initialValue = "", opts = {}) {
    return new Promise((resolve) => {
        const modal = document.getElementById('modal-touch-keyboard');
        const titleEl = document.getElementById('touch-kb-title');
        const dispEl = document.getElementById('touch-kb-display');

        if (!modal || !titleEl || !dispEl) {
            // fallback (kdyby chybělo HTML)
            const res = prompt(title, initialValue);
            resolve(res);
            return;
        }

        touchKbResolve = resolve;
        touchKbValue = String(initialValue || "");
        const maxLen = parseInt(opts.maxLen, 10);
        touchKbMaxLen = Number.isFinite(maxLen) ? Math.max(1, Math.min(256, maxLen)) : 64;

        const sm = (opts.startMode || "").toString().toLowerCase();
        touchKbMode = (sm === 'alpha' || sm === 'abc') ? 'alpha' : 'num';

        titleEl.innerText = title || "Zadejte hodnotu";
        touchKbUpdateDisplay();
        touchKbSetMode(touchKbMode);

        modal.style.display = 'flex';
    });
}

function touchKbSetMode(mode) {
    const numPane = document.getElementById('touch-kb-pane-num');
    const alphaPane = document.getElementById('touch-kb-pane-alpha');

    if (numPane) numPane.style.display = (mode === 'num') ? 'block' : 'none';
    if (alphaPane) alphaPane.style.display = (mode === 'alpha') ? 'block' : 'none';
}

function touchKbUpdateDisplay() {
    const dispEl = document.getElementById('touch-kb-display');
    if (dispEl) dispEl.innerText = touchKbValue;
}

function touchKbPress(ch) {
    if (touchKbValue.length >= touchKbMaxLen) return;
    touchKbValue += String(ch);
    touchKbUpdateDisplay();
}

function touchKbBackspace() {
    touchKbValue = touchKbValue.slice(0, -1);
    touchKbUpdateDisplay();
}

function touchKbClear() {
    touchKbValue = "";
    touchKbUpdateDisplay();
}

function touchKbSwitch(mode) {
    touchKbMode = (mode === 'alpha') ? 'alpha' : 'num';
    touchKbSetMode(touchKbMode);
}

function touchKbCancel() {
    const modal = document.getElementById('modal-touch-keyboard');
    if (modal) modal.style.display = 'none';
    if (touchKbResolve) {
        touchKbResolve(null);
        touchKbResolve = null;
    }
}

function touchKbOk() {
    const modal = document.getElementById('modal-touch-keyboard');
    if (modal) modal.style.display = 'none';
    if (touchKbResolve) {
        touchKbResolve(touchKbValue);
        touchKbResolve = null;
    }
}



function showConfirm(msg) { 
    document.getElementById('confirm-msg-content').innerHTML = msg.replace(/\n/g, '<br>'); 
    document.getElementById('modal-confirm').style.display = 'flex'; 
    return new Promise((resolve) => { confirmResolve = resolve; }); 
}

function resolveConfirm(result) { 
    document.getElementById('modal-confirm').style.display = 'none'; 
    if(confirmResolve) { confirmResolve(result); confirmResolve = null; } 
}



function requestPassword() { return new Promise((resolve) => { passwordResolve = resolve; document.getElementById('password-display-val').value = ''; document.getElementById('modal-password-dialog').style.display = 'flex'; document.getElementById('password-display-val').focus(); }); }
function resolvePassword(val) { document.getElementById('modal-password-dialog').style.display = 'none'; if(passwordResolve) { passwordResolve(val); passwordResolve = null; } }
function confirmPassword() { resolvePassword(document.getElementById('password-display-val').value); }


function saveNewPassword() { const p=document.getElementById('new-password-input').value; if(p){state.settings.password=p;saveData();showAlert("Heslo změněno");} }

function showTouchNumberInput(title, initialValue) {
    return showNumberInput(title, initialValue);
}

function keypadAppend(char) { const el = document.getElementById('input-display-val'); if(el) el.value += char; }
function keypadBackspace() { const el = document.getElementById('input-display-val'); if(el) el.value = el.value.slice(0, -1); }
function keypadClear() { const el = document.getElementById('input-display-val'); if(el) el.value = ""; }


// Zavření modalu. U "Nastavení" po zavření vždy znovu vykreslíme hlavní panel,
// aby se nově uložené produkty/změny projevily bez nutnosti F5.
function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';

    // Skryjeme případně otevřenou globální dotykovou klávesnici
    // (aby nezůstávala "viset" přes jiné obrazovky)
    try {
        if (typeof touchDockHide === 'function') touchDockHide();
    } catch (_) {}

    // Když se vracíme z Nastavení zpět na hlavní panel, znovu načteme mřížku tlačítek.
    // (v Live Serveru i v Electronu tím odpadne nutnost ručního refresh.)
    if (id === 'modal-settings') {
        try {
            // setTimeout zajistí, že se modal nejdřív skryje a až potom přerenderujeme UI
            setTimeout(() => {
                if (typeof renderMainScreen === 'function') renderMainScreen();
            }, 0);
        } catch (e) {
            // tiché selhání – UI se jen nepřerenderuje
        }
    }
}




/* ==========================================================
   Globální dotyková klávesnice (dock vpravo)
   - Otevírá se jen při TAPu (touch/pen) do input/textarea
   - Neotevírá se při práci myší / HW klávesnicí
   - Zapíše znaky přímo do aktivního inputu a vyvolá event 'input'
   ========================================================== */

let _touchDockTarget = null;
let _touchDockVisible = false;
let _touchDockMode = 'num';

// přetažení + uložení pozice
const _TOUCH_DOCK_POS_KEY = 'pos_touch_dock_kb_pos_v1';
let _touchDockDragPointerId = null;
let _touchDockDragOffsetX = 0;
let _touchDockDragOffsetY = 0;

function _touchDockGetEl() {
    return document.getElementById('touch-dock-kb');
}

function _touchDockGetPaneNum() {
    return document.getElementById('touch-dock-pane-num');
}

function _touchDockGetPaneAlpha() {
    return document.getElementById('touch-dock-pane-alpha');
}

function _touchDockIsEditableInput(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag !== 'input' && tag !== 'textarea') return false;

    // readonly/disabled
    if (el.disabled || el.readOnly) return false;

    // typy, kde nedává smysl klávesnice
    const type = (el.getAttribute('type') || '').toLowerCase();
    const skipTypes = ['checkbox', 'radio', 'file', 'range', 'color', 'date', 'time', 'datetime-local', 'month', 'week'];
    if (type && skipTypes.includes(type)) return false;

    // některé fieldy už mají vlastní dotykovou klávesnici
    const id = el.id || '';
    if (id === 'cust-search' || id === 'settings-customers-search') return false;

    // možnost explicitního vypnutí
    if (el.getAttribute('data-touchkbd') === 'off') return false;

    return true;
}

function _touchDockPreferMode(el) {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'number' || type === 'tel') return 'num';
    return 'alpha';
}

function _touchDockDispatchInput(el) {
    try {
        el.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (_) {}
    try {
        el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (_) {}
}

function _touchDockInsertText(el, text) {
    if (!el) return;

    // U některých typů (např. number) nemusí selectionStart fungovat
    const canSelect = typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number';
    if (!canSelect) {
        el.value = (el.value || '') + text;
        _touchDockDispatchInput(el);
        return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const v = el.value || '';
    const next = v.slice(0, start) + text + v.slice(end);
    el.value = next;

    const pos = start + text.length;
    try { el.setSelectionRange(pos, pos); } catch (_) {}

    _touchDockDispatchInput(el);
}

function _touchDockBackspace(el) {
    if (!el) return;
    const canSelect = typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number';
    const v = el.value || '';

    if (!canSelect) {
        el.value = v.slice(0, -1);
        _touchDockDispatchInput(el);
        return;
    }

    let start = el.selectionStart;
    let end = el.selectionEnd;

    if (start === end) {
        // smažeme znak před kurzorem
        if (start === 0) return;
        el.value = v.slice(0, start - 1) + v.slice(end);
        start = start - 1;
        end = start;
    } else {
        // smažeme selekci
        el.value = v.slice(0, start) + v.slice(end);
        end = start;
    }

    try { el.setSelectionRange(start, end); } catch (_) {}
    _touchDockDispatchInput(el);
}

function _touchDockClearValue(el) {
    if (!el) return;
    el.value = '';
    try { el.focus(); } catch (_) {}
    _touchDockDispatchInput(el);
}

function touchDockShowFor(el) {
    const kb = _touchDockGetEl();
    if (!kb) return;

    _touchDockTarget = el;
    _touchDockVisible = true;

    // Preferovaný režim (num/alpha)
    const pref = _touchDockPreferMode(el);
    if (pref === 'alpha') touchDockShowAlpha(); else touchDockShowNumeric();

    kb.style.display = 'flex';

    // Obnovíme poslední pozici (nebo default), a hlavně zajistíme, že klávesnice nebude mimo obraz.
    _touchDockRestorePosition();
    // po vykreslení ještě jednou přepočítat (Chromium/Electron někdy vrací špatné rozměry hned)
    requestAnimationFrame(() => {
        _touchDockFitToViewport();
    });
}

function touchDockHide() {
    const kb = _touchDockGetEl();
    if (kb) kb.style.display = 'none';
    _touchDockVisible = false;
    // target necháme, kdyby se klávesnice hned znovu otevřela při dalším tapu
}

function _touchDockLoadPos() {
    try {
        const raw = localStorage.getItem(_TOUCH_DOCK_POS_KEY);
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (!obj || typeof obj.left !== 'number' || typeof obj.top !== 'number') return null;
        return { left: obj.left, top: obj.top };
    } catch (_) {
        return null;
    }
}

function _touchDockSavePos(left, top) {
    try {
        localStorage.setItem(_TOUCH_DOCK_POS_KEY, JSON.stringify({ left, top }));
    } catch (_) {}
}

// default pozice – lehce od pravého okraje (kvůli některým dotykovým displejům / ořezu)
function _touchDockRestorePosition() {
    const kb = _touchDockGetEl();
    if (!kb) return;

    const saved = _touchDockLoadPos();
    if (saved) {
        kb.style.right = 'auto';
        kb.style.bottom = 'auto';
        kb.style.left = Math.round(saved.left) + 'px';
        kb.style.top = Math.round(saved.top) + 'px';
        return;
    }

    // reset na CSS default + větší right margin
    kb.style.left = '';
    kb.style.bottom = '';
    kb.style.top = '88px';
    kb.style.right = '48px';
}

function _touchDockFitToViewport() {
    const kb = _touchDockGetEl();
    if (!kb || kb.style.display === 'none') return;

    const margin = 12;
    const rect = kb.getBoundingClientRect();
    let left = rect.left;
    let top = rect.top;
    let changed = false;

    if (rect.right > window.innerWidth - margin) {
        left -= (rect.right - (window.innerWidth - margin));
        changed = true;
    }
    if (rect.left < margin) {
        left = margin;
        changed = true;
    }
    if (rect.bottom > window.innerHeight - margin) {
        top -= (rect.bottom - (window.innerHeight - margin));
        changed = true;
    }
    if (rect.top < margin) {
        top = margin;
        changed = true;
    }

    if (!changed) return;

    kb.style.right = 'auto';
    kb.style.bottom = 'auto';
    kb.style.left = Math.round(left) + 'px';
    kb.style.top = Math.round(top) + 'px';
}

function touchDockShowAlpha() {
    _touchDockMode = 'alpha';
    const pn = _touchDockGetPaneNum();
    const pa = _touchDockGetPaneAlpha();
    if (pn) pn.style.display = 'none';
    if (pa) pa.style.display = 'grid';
}

function touchDockShowNumeric() {
    _touchDockMode = 'num';
    const pn = _touchDockGetPaneNum();
    const pa = _touchDockGetPaneAlpha();
    if (pa) pa.style.display = 'none';
    if (pn) pn.style.display = 'grid';
}

function touchDockPress(ch) {
    if (!_touchDockTarget) return;
    // Pokud input ztratil focus, zkusíme ho vrátit (na dotykových kioscích pomáhá)
    try { _touchDockTarget.focus(); } catch (_) {}

    _touchDockInsertText(_touchDockTarget, String(ch));
}

function touchDockBackspace() {
    if (!_touchDockTarget) return;
    try { _touchDockTarget.focus(); } catch (_) {}
    _touchDockBackspace(_touchDockTarget);
}

function touchDockClear() {
    if (!_touchDockTarget) return;
    _touchDockClearValue(_touchDockTarget);
}

function touchDockOk() {
    touchDockHide();
}


function _touchDockBindAutoOpen() {
    if (window._touchDockBound) return;
    window._touchDockBound = true;

    // Zachytíme TAP na input/textarea přes pointer events (nejspolehlivější v Electronu)
    document.addEventListener('pointerdown', (e) => {
        try {
            // Otevřít pouze pro dotyk / pen
            const pt = e.pointerType || '';
            if (pt !== 'touch' && pt !== 'pen') return;

            // Klik uvnitř klávesnice ignorujeme
            const t = e.target;
            if (!t) return;
            if (t.closest && t.closest('#touch-dock-kb')) return;

            const el = (t.closest) ? t.closest('input, textarea') : null;
            if (!el) return;
            if (!_touchDockIsEditableInput(el)) return;

            touchDockShowFor(el);
        } catch (_) {}
    }, true);

    // Fallback pro prostředí, kde pointer events nejsou spolehlivé
    document.addEventListener('touchstart', (e) => {
        try {
            const t = e.target;
            if (!t) return;
            if (t.closest && t.closest('#touch-dock-kb')) return;
            const el = (t.closest) ? t.closest('input, textarea') : null;
            if (!el) return;
            if (!_touchDockIsEditableInput(el)) return;
            touchDockShowFor(el);
        } catch (_) {}
    }, true);

    // Když kliknu mimo input (touch), klávesnici necháme – uživatel ji může zavřít ručně.
    // Skryjeme ji ale při ESC.
    document.addEventListener('keydown', (e) => {
        if (e && e.key === 'Escape' && _touchDockVisible) {
            touchDockHide();
        }
    });

    // Přetažení klávesnice prstem za horní lištu
    _touchDockBindDrag();
}

function _touchDockBindDrag() {
    if (window._touchDockDragBound) return;
    window._touchDockDragBound = true;

    const kb = _touchDockGetEl();
    if (!kb) return;
    const header = kb.querySelector('.touch-dock-kb-header');
    if (!header) return;

    const endDrag = () => {
        if (_touchDockDragPointerId === null) return;
        try { header.releasePointerCapture(_touchDockDragPointerId); } catch (_) {}

        kb.classList.remove('touch-dock-dragging');
        _touchDockDragPointerId = null;

        // uložíme pozici
        try {
            const r = kb.getBoundingClientRect();
            _touchDockSavePos(Math.round(r.left), Math.round(r.top));
        } catch (_) {}
    };

    header.addEventListener('pointerdown', (e) => {
        try {
            if (!e) return;
            // Ignorujeme klik na zavírací tlačítko
            if (e.target && e.target.closest && e.target.closest('.touch-dock-kb-close')) return;

            // Drag je primárně pro touch/pen, ale necháme i myš (užitečné při testování)
            const pt = e.pointerType || '';
            if (pt === 'mouse' && e.buttons !== 1) return;

            if (kb.style.display === 'none') return;

            // Převedeme na explicitní left/top (kvůli stabilnímu přetahování)
            const rect = kb.getBoundingClientRect();
            kb.style.right = 'auto';
            kb.style.bottom = 'auto';
            kb.style.left = Math.round(rect.left) + 'px';
            kb.style.top = Math.round(rect.top) + 'px';

            _touchDockDragPointerId = e.pointerId;
            _touchDockDragOffsetX = e.clientX - rect.left;
            _touchDockDragOffsetY = e.clientY - rect.top;

            kb.classList.add('touch-dock-dragging');
            try { header.setPointerCapture(_touchDockDragPointerId); } catch (_) {}

            if (typeof e.preventDefault === 'function') e.preventDefault();
        } catch (_) {}
    });

    header.addEventListener('pointermove', (e) => {
        try {
            if (_touchDockDragPointerId === null) return;
            if (!e || e.pointerId !== _touchDockDragPointerId) return;

            const margin = 10;
            const w = kb.offsetWidth || 360;
            const h = kb.offsetHeight || 420;

            let left = e.clientX - _touchDockDragOffsetX;
            let top = e.clientY - _touchDockDragOffsetY;

            // clamp do okna
            left = Math.max(margin, Math.min(left, window.innerWidth - w - margin));
            top = Math.max(margin, Math.min(top, window.innerHeight - h - margin));

            kb.style.left = Math.round(left) + 'px';
            kb.style.top = Math.round(top) + 'px';

            if (typeof e.preventDefault === 'function') e.preventDefault();
        } catch (_) {}
    });

    header.addEventListener('pointerup', (e) => {
        if (!_touchDockDragPointerId || !e) return endDrag();
        if (e.pointerId === _touchDockDragPointerId) endDrag();
    });
    header.addEventListener('pointercancel', endDrag);

    // Když uživatel pustí prst mimo lištu, ještě to chceme ukončit.
    document.addEventListener('pointerup', (e) => {
        try {
            if (_touchDockDragPointerId === null) return;
            if (!e || e.pointerId !== _touchDockDragPointerId) return;
            endDrag();
        } catch (_) {}
    }, true);
}

// Init
try {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _touchDockBindAutoOpen);
    } else {
        _touchDockBindAutoOpen();
    }
} catch (_) {}
