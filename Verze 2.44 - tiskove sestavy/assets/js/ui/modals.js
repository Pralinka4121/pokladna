// ==========================================================
// MODALS (close handlers)
// ==========================================================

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
