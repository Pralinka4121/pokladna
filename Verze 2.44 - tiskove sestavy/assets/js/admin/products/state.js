// ==========================================================
// ADMIN: Produkty - state
// ==========================================================

// Produkty – vytaženo z původního products_settings.js (rozdělení souborů)

// --- PRODUKTY A KATEGORIE (OPRAVENO) ---

let productsSortMode = 'plu'; // 'plu' nebo 'name'
let productsImportQueue = { newItems: [], dupItems: [] };

// Editor produktu (modal)
let editingProductIndex = null; // index ve state.products, nebo null pro nový
// Při kopírování produktu si sem uložíme předvyplněná data pro nový produkt
let productEditorDraft = null;
