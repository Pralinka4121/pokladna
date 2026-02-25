// ==========================================================
// NUMPAD (grafický číselník)
// ==========================================================

let numPadResolve = null;
let numPadValue = "";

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

function showTouchNumberInput(title, initialValue) {
    return showNumberInput(title, initialValue);
}

function keypadAppend(char) { const el = document.getElementById('input-display-val'); if(el) el.value += char; }
function keypadBackspace() { const el = document.getElementById('input-display-val'); if(el) el.value = el.value.slice(0, -1); }
function keypadClear() { const el = document.getElementById('input-display-val'); if(el) el.value = ""; }
