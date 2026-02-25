// ==========================================================
// TOUCH KEYBOARD MODAL (číselník + ABC)
// ==========================================================

let touchKbResolve = null;
let touchKbValue = "";
let touchKbMode = "num";
let touchKbMaxLen = 64;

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
