// Rozděleno z assets/js/ui/ui.js – načtení/volba tiskárny (Electron)

// Na webu (Live Server) nelze bezpečně vypsat nainstalované tiskárny z Windows.
// Připraveno pro Electron: očekává se, že bude dostupné window.electronAPI.getPrinters()
// (vrátí pole názvů tiskáren). Když API není dostupné, ukážeme informaci a ponecháme
// uloženou hodnotu (pokud existuje).
async function populatePrinterDeviceSelect(selectedName = "") {
    const sel = document.getElementById('set-printer-device');
    const hint = document.getElementById('printer-device-hint');
    if (!sel) return;

    const setHint = (html) => { if (hint) hint.innerHTML = html || ""; };

    // Vyčistíme select
    sel.innerHTML = '';

    const hasElectronApi = (window.electronAPI && typeof window.electronAPI.getPrinters === 'function');

    if (!hasElectronApi) {
        // Web režim: tiskárny z Windows tu nevylistujeme.
        const opt = document.createElement('option');
        opt.value = selectedName || "";
        opt.textContent = selectedName ? selectedName : "(Dostupné až ve Windows aplikaci)";
        sel.appendChild(opt);

        if (!selectedName) {
            setHint("Seznam tiskáren Windows se načte až ve finální Windows aplikaci (Electron). Zde stačí nastavit ostatní parametry tisku.");
        } else {
            setHint("Uložená tiskárna: <b>" + String(selectedName) + "</b>. Seznam tiskáren se načte až ve Windows aplikaci (Electron)." );
        }
        return;
    }

    try {
        const printers = await window.electronAPI.getPrinters();
        const list = Array.isArray(printers) ? printers : [];

        const empty = document.createElement('option');
        empty.value = "";
        empty.textContent = "— vyberte tiskárnu —";
        sel.appendChild(empty);

        list.forEach((name) => {
            const o = document.createElement('option');
            o.value = name;
            o.textContent = name;
            sel.appendChild(o);
        });

        sel.value = selectedName || "";
        setHint(list.length ? "" : "Nenalezeny žádné nainstalované tiskárny ve Windows.");
    } catch (e) {
        console.error(e);
        const opt = document.createElement('option');
        opt.value = selectedName || "";
        opt.textContent = selectedName ? selectedName : "(Nepodařilo se načíst tiskárny)";
        sel.appendChild(opt);
        setHint("Nepodařilo se načíst seznam tiskáren. Zkontrolujte integraci Electronu.");
    }
}
