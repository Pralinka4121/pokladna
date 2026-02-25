// Rozděleno z assets/js/ui/ui.js – kontrola oprávnění (PIN / práva zaměstnance)

// --- UNIVERZÁLNÍ KONTROLA OPRÁVNĚNÍ ---
async function checkPermission(permissionName) {
    const sess = window.posSession;
    if (!sess) {
        showLoginPinModal();
        return false;
    }

    // Manager má vždy přístup
    if (sess.isManager) return true;

    // Zaměstnanec – ověříme práva přihlášeného
    let rights = sess.rights || null;
    if (!rights && sess.employeeId) {
        const emp = state.employees.find(e => e.id === sess.employeeId);
        rights = emp ? (emp.rights || null) : null;
    }

    if (rights && rights[permissionName]) return true;

    showAlert("❌ Nemáte dostatečné oprávnění pro tuto akci.");
    return false;
}
