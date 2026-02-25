// --- DATA ---
const predefinedColors = [ { name: "Bílá", value: "#ffffff" }, { name: "Červená", value: "#e74c3c" }, { name: "Zelená", value: "#2ecc71" }, { name: "Modrá", value: "#0078d4" }, { name: "Žlutá", value: "#ffb900" }, { name: "Oranžová", value: "#e67e22" }, { name: "Fialová", value: "#9b59b6" }, { name: "Šedá", value: "#95a5a6" }, { name: "Tmavá", value: "#34495e" }, { name: "Černá", value: "#000000" } ];
// Výchozí produkty (nová instalace musí být čistá – žádná demo data)
const defaultProducts = [];

let state = {
    products: JSON.parse(localStorage.getItem('pos_products')) || defaultProducts,
    categories: JSON.parse(localStorage.getItem('pos_categories')) || null, 
    transactions: JSON.parse(localStorage.getItem('pos_transactions')) || [],
    customers: JSON.parse(localStorage.getItem('pos_customers')) || [], 
    employees: JSON.parse(localStorage.getItem('pos_employees')) || [], 
    attendance: JSON.parse(localStorage.getItem('pos_attendance')) || [],
    
    // --- NOVÉ: Odložené nákupy ---
    parkedOrders: JSON.parse(localStorage.getItem('pos_parked')) || [],
    // ----------------------------

    settings: JSON.parse(localStorage.getItem('pos_settings')) || {
        licenseLevel: 1,
        password: "",
        managerPassword: "",
        receiptLines: "STÁNEK U PARŤÁKA\nIČ: 12345678\nDěkujeme za nákup!",
        nextReceiptId: 1,
        receiptNumberPrefix: "",
        gridCols: 5,
        gridRows: 4,
        isVatPayer: false,
        printerWidth: 80,
        // Název vybrané tiskárny (Windows/Electron)
        printerDeviceName: "",
        autoPrint: false,
        discountPresets: [0, 10, 20, 50, 100, null],
        printerHeaderLines: Array(8).fill(""),
        printerFooterLines: Array(8).fill(""),
        printerBlankLines: 2,
        company: {
            ico: "", dic: "", companyName: "", storeName: "",
            // Adresa (nově rozdělená)
            street: "", city: "", psc: "",
            // Legacy kompatibilita – některé části mohou stále číst company.address
            address: "",
            phone: "", mobile: "", www: "", orText: "",
            print: { ico: true, dic: true, companyName: true, storeName: true, address: true, phone: false, mobile: false, www: false, orText: false }
        }
    },
    cart: [],
    currentDiscount: 0,
    activeCategory: "Vše",
    // stránkování produktů v mřížce (runtime – neukládá se)
    activePage: 0,
    activeCustomer: null,
    importQueue: []
};

if(!Array.isArray(state.products)) state.products = defaultProducts;
if(!Array.isArray(state.transactions)) state.transactions = [];
if(!Array.isArray(state.customers)) state.customers = [];
if(!Array.isArray(state.employees)) state.employees = [];
if(!Array.isArray(state.attendance)) state.attendance = [];
if(!state.settings) state.settings = {};
if(typeof state.settings.printerWidth === 'undefined') state.settings.printerWidth = 80;
if(typeof state.settings.printerDeviceName === 'undefined') state.settings.printerDeviceName = "";
if(typeof state.settings.autoPrint === 'undefined') state.settings.autoPrint = false;
if(!state.settings.password) state.settings.password = "";

// --- MIGRACE: adresa firmy (ulice / město / PSČ) ---
// Starší verze měla jen company.address jako jeden řádek.
// Nově používáme company.street / company.city / company.psc,
// ale legacy pole company.address ponecháváme kvůli kompatibilitě.
if (!state.settings.company) state.settings.company = {};
if (typeof state.settings.company.street === 'undefined') state.settings.company.street = "";
if (typeof state.settings.company.city === 'undefined') state.settings.company.city = "";
if (typeof state.settings.company.psc === 'undefined') state.settings.company.psc = "";
if (typeof state.settings.company.address === 'undefined') state.settings.company.address = "";
if (!state.settings.company.print) state.settings.company.print = {};
if (typeof state.settings.company.print.address === 'undefined') state.settings.company.print.address = true;

if (!state.categories || !Array.isArray(state.categories)) {
    const existingCats = new Set((state.products || []).map(p => p.category).filter(Boolean));
    // Nová instalace: nechceme demo data. Minimální funkční default je „Ostatní“.
    if (existingCats.size === 0) state.categories = ["Ostatní"];
    else state.categories = Array.from(existingCats);
    localStorage.setItem('pos_categories', JSON.stringify(state.categories));
}

let isStornoMode = false;
let isEditMode = false;
let draggedItem = null;
let selectedTransId = null;
let editingItemIndex = null;
let editingItemData = null;
let inputResolve = null; 
let passwordResolve = null;
let confirmResolve = null;
let partialPaymentAmount = 0; 
let editingCustomerIndex = null;
let customerSort = { field: 'name', dir: 'asc' }; 
let editingEmployeeIndex = null; 
let attCurrentPin = ""; 
let attTimeout = null; 

// Aktuálně přihlášený uživatel (jen runtime; neukládá se do localStorage)
// Struktura: { isManager: boolean, employeeId: string|null, name: string, rights: object|null }
window.posSession = window.posSession || null;

// --- CORE ---
function init() {
	sanitizeProductOrders();
    // Pokud ještě nejsou vytvoření žádní zaměstnanci s PINem, neptej se na přihlášení.
    // Umožní to první spuštění demoverze bez "zaseknutí" na neznámém PINu.
    // Jakmile si v Nastavení → Zaměstnanci vytvoříš alespoň 1 zaměstnance s PINem,
    // při dalším spuštění už se přihlášení PINem bude vyžadovat.
    const hasEmployeePin = Array.isArray(state.employees) && state.employees.some(e => String(e.pin || "").trim() !== "");
    if (!window.posSession && !hasEmployeePin) {
        // "Setup" režim – dočasně pustíme jako managera (neukládá se do localStorage)
        window.posSession = { isManager: true, employeeId: null, name: "Správce", rights: null, bootstrap: true };
    }
    renderMainScreen();
    updateReceiptDisplay();
    updateCustomerPanel();
    document.getElementById('input-display-val').addEventListener('keypress', function (e) { if (e.key === 'Enter') confirmInput(); });
    document.getElementById('password-display-val').addEventListener('keypress', function (e) { if (e.key === 'Enter') confirmPassword(); });
    
    const now = new Date();
    const m = (now.getMonth() + 1).toString().padStart(2, '0');
    const picker = document.getElementById('report-month-picker');
    if(picker) picker.value = `${now.getFullYear()}-${m}`;

    // --- NOVÉ: Aktualizace tlačítka odložených nákupů po startu ---
    if(typeof updateParkedOrdersButton === 'function') {
        setTimeout(updateParkedOrdersButton, 500);
    }

    // Při spuštění vyžaduj přihlášení PINem (grafický číselník),
    // ale jen pokud už existuje alespoň 1 zaměstnanec s nastaveným PINem.
    if (!window.posSession && hasEmployeePin && typeof showLoginPinModal === 'function') {
        setTimeout(() => showLoginPinModal(), 0);
    }
}
// Pomocná funkce pro zajištění, že zaměstnanec má objekt práv
function sanitizeEmployeeRights() {
    let changed = false;
    state.employees.forEach(emp => {
        if (!emp.rights) {
            emp.rights = {
                canSettings: false,
                canStorno: false,
                canDashboard: false,
                canClosing: false,
                canDiscount: false
            };
            changed = true;
        }
    });
    if (changed) saveData();
}

// Uprav funkci init() tak, aby volala i tuto kontrolu:
// function init() {
//    sanitizeProductOrders();
//    sanitizeEmployeeRights(); // <--- Přidej tento řádek
//    ...

function saveData() {
    localStorage.setItem('pos_products', JSON.stringify(state.products));
    localStorage.setItem('pos_categories', JSON.stringify(state.categories));
    localStorage.setItem('pos_transactions', JSON.stringify(state.transactions));
    localStorage.setItem('pos_settings', JSON.stringify(state.settings));
    localStorage.setItem('pos_customers', JSON.stringify(state.customers));
    localStorage.setItem('pos_employees', JSON.stringify(state.employees)); 
    localStorage.setItem('pos_attendance', JSON.stringify(state.attendance)); 
    // --- NOVÉ: Uložení odložených nákupů ---
    localStorage.setItem('pos_parked', JSON.stringify(state.parkedOrders)); 

    // --- ELECTRON SNAPSHOT (pojistka proti ztrátě dat při upgradu) ---
    try {
        if (window.electronAPI && typeof window.electronAPI.saveSnapshot === 'function') {
            window.electronAPI.saveSnapshot({
                __snapshotVersion: 1,
                savedAt: new Date().toISOString(),
                data: {
                    products: state.products,
                    categories: state.categories,
                    transactions: state.transactions,
                    settings: state.settings,
                    customers: state.customers,
                    employees: state.employees,
                    attendance: state.attendance,
                    parkedOrders: state.parkedOrders
                },
                extra: {
                    pos_license_active: localStorage.getItem('pos_license_active') || "",
                    pos_sidebar_width: localStorage.getItem('pos_sidebar_width') || ""
                }
            });
        }
    } catch (e) {
        // snapshot je jen pojistka – nechceme kvůli tomu padat
        console.error(e);
    }
}
// Pomocná funkce pro opravu pozic - vložit na konec state.js
function sanitizeProductOrders() {
    // DŮLEŽITÉ:
    // - Každá kategorie má vlastní rozmístění tlačítek (p.order) – NECHCEME globální unikátnost.
    // - Hlavní obrazovka "Výběr" má vlastní rozmístění (p.orderMain).
    // - Necompactujeme mezery ani stránky – zachováváme uživatelské rozložení.
    if (!Array.isArray(state.products)) return;

    let changed = false;

    // --- MIGRACE polí / defaulty ---
    state.products.forEach((p) => {
        if (!p) return;
        if (p.isSpacer) {
            // spacer je globální – držíme jen p.order
            const o = parseInt(p.order, 10);
            if (!Number.isFinite(o) || o < 0) { p.order = 0; changed = true; }
            return;
        }

        // "Zobrazit na hlavní straně" – defaultně true, aby po upgradu nic nezmizelo.
        if (typeof p.showOnMain === 'undefined') {
            p.showOnMain = true;
            changed = true;
        }

        // Nové pole pro rozmístění ve "Výběru".
        // Při migraci nastavíme na původní order (staré verze měly jen 1 layout).
        if (typeof p.orderMain === 'undefined' || p.orderMain === null || p.orderMain === '') {
            p.orderMain = p.order;
            changed = true;
        }

        // MIGRACE: starší verze ukládala PLU do pole "order".
        // Pokud produkt nemá PLU, přeneseme ho z původního order.
        if (p.plu === undefined || p.plu === null) {
            p.plu = (p.order === undefined || p.order === null) ? "" : String(p.order).trim();
            changed = true;
        }

        // pojistky na čísla
        const o = parseInt(p.order, 10);
        if (!Number.isFinite(o) || o < 0) { p.order = 0; changed = true; }
        const om = parseInt(p.orderMain, 10);
        if (!Number.isFinite(om) || om < 0) { p.orderMain = 0; changed = true; }
    });

    // --- Unikátnost order v rámci KATEGORIE ---
    const cats = new Set();
    (state.products || []).forEach(p => {
        if(!p || p.isSpacer) return;
        cats.add(p.category || '');
    });

    cats.forEach(cat => {
        const used = new Set();
        let max = -1;
        const needs = [];

        (state.products || []).forEach(p => {
            if(!p || p.isSpacer) return;
            if((p.category || '') !== cat) return;

            const ord = parseInt(p.order, 10);
            if(!Number.isFinite(ord) || ord < 0 || used.has(ord)){
                needs.push(p);
                return;
            }
            used.add(ord);
            if(ord > max) max = ord;
        });

        let next = (max >= 0) ? (max + 1) : 0;
        needs.forEach(p => {
            while(used.has(next)) next++;
            if(parseInt(p.order,10) !== next){ p.order = next; changed = true; }
            used.add(next);
            next++;
        });
    });

    // --- Unikátnost orderMain pro "Výběr" (napříč produkty) ---
    {
        const used = new Set();
        let max = -1;
        const needs = [];

        (state.products || []).forEach(p => {
            if(!p || p.isSpacer) return;
            const ord = parseInt(p.orderMain, 10);
            if(!Number.isFinite(ord) || ord < 0 || used.has(ord)){
                needs.push(p);
                return;
            }
            used.add(ord);
            if(ord > max) max = ord;
        });

        let next = (max >= 0) ? (max + 1) : 0;
        needs.forEach(p => {
            while(used.has(next)) next++;
            if(parseInt(p.orderMain,10) !== next){ p.orderMain = next; changed = true; }
            used.add(next);
            next++;
        });
    }

    if (changed) saveData();
}