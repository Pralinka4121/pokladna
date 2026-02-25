// ==========================================================
// POS: Košík (zrušení)
// ==========================================================

async function clearCart(opts = {}) {
    const { silentIfEmpty = false, skipConfirm = false } = opts || {};
    if (state.cart.length === 0) {
        if (!silentIfEmpty) showAlert("Košík je již prázdný.");
        return;
    }
    if (!skipConfirm) {
        const confirmed = await showConfirm("Opravdu chcete ZRUŠIT a VYMAZAT celý aktuální nákup?");
        if (!confirmed) return;
    }
    resetAfterSale();
    showAlert("Nákup byl zrušen.");
}
