# Refactor – rozdělení do složek (bez změny funkčnosti)

Co jsem udělal:
- `style.css` přesunut do `assets/css/style.css`
- inline `<style>` z `index.html` přesunut do `assets/css/inline.css`
- JS soubory roztříděny do:
  - `assets/js/core/` (stav, data, košík…)
  - `assets/js/ui/` (UI modaly, číselníky, klávesnice, helpery)
  - `assets/js/pos/` (hlavní POS obrazovka)
  - `assets/js/admin/` (jednotlivé admin záložky)

Důležité rozdělení adminu (aby šla měnit grafika i funkce po částech):
- Zaměstnanci + docházka (včetně exportu): `assets/js/admin/attendance.js`
- Zákazníci: `assets/js/admin/customers.js`
- Produkty: `assets/js/admin/products.js`
- Kategorie: `assets/js/admin/categories.js`
- Dashboard: `assets/js/admin/dashboard.js`

Rozdělení „Nastavení“ (původně bylo hodně logiky v `ui.js`):
- `assets/js/admin/settings/ares.js` (ARES + adresa ulice/město/PSČ)
- `assets/js/admin/settings/permissions.js` (kontrola oprávnění)
- `assets/js/admin/settings/printers.js` (výběr tiskárny – Electron)
- `assets/js/admin/settings/settings.js` (open/save + přepínání záložek)
- `assets/js/admin/settings/receipts.js` (Nastavení → Účtenky)

Izolace stylu pro editaci produktu:
- modal `#modal-product-editor` má třídu `admin-products-edit`
- pro úpravy vzhledu editace produktu používej:
  - `assets/css/sections/admin-products-edit.css`

Poznámka:
- Nešahal jsem do klíčů v `localStorage` ani do záloh/obnovy → stávající data zůstanou zachována.
- `assets/js/admin/products_settings.js` zůstává jako „legacy“ (už se nenačítá v `index.html`), aby bylo možné dohledat původní kód.

Spuštění:
- `npm install`
- `npm start`

Nebo otevři `index.html` přes Live Server ve VS Code.
