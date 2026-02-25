// ==========================================================
// Dialogs (Alert / Confirm) - shared across app
// ==========================================================

let confirmResolver = null;

function showConfirm(text) {
    return new Promise((resolve) => {
        const contentEl = document.getElementById('confirm-msg-content');
        const modalEl = document.getElementById('modal-confirm');

        if (contentEl && modalEl) {
            const safe = (text === undefined || text === null) ? '' : String(text);
            contentEl.innerHTML = safe.replace(/\n/g, '<br>');
            modalEl.style.display = 'flex';
            confirmResolver = resolve;
        } else {
            resolve(confirm(text));
        }
    });
}

function resolveConfirm(result) {
    const modalEl = document.getElementById('modal-confirm');
    if (modalEl) modalEl.style.display = 'none';

    if (confirmResolver) {
        confirmResolver(result);
        confirmResolver = null;
    }
}

function showAlert(msg) {
    const alertBox = document.getElementById('alert-msg-content');
    const modal = document.getElementById('modal-alert');
    const modalContent = document.querySelector('#modal-alert .modal-content');
    if (modalContent) modalContent.style.width = '400px';

    if (alertBox && modal) {
        alertBox.innerHTML = (msg === undefined || msg === null) ? '' : String(msg);
        modal.style.display = 'flex';
    } else {
        alert(msg);
    }
}
