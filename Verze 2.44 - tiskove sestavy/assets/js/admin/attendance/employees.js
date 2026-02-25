// ==========================================================
// ADMIN: Zaměstnanci (CRUD + práva)
// ==========================================================

/* --- DOCHÁZKA & ZAMĚSTNANCI --- */

function renderSettingsEmployees() {
    const tbody = document.getElementById('settings-employees-body');
    if (!tbody) return;
    tbody.innerHTML = '';
    state.employees.forEach((emp, idx) => {
        const tr = document.createElement('tr');
        
        // Vizuální přehled práv (ikony)
        const r = emp.rights || {};
        const rightsIcons = `
            <span title="Nastavení" style="cursor:help">${r.canSettings ? '⚙️' : '⚪'}</span>
            <span title="Storno" style="cursor:help">${r.canStorno ? '❌' : '⚪'}</span>
            <span title="Tržby" style="cursor:help">${r.canDashboard ? '📊' : '⚪'}</span>
            <span title="Uzávěrka" style="cursor:help">${r.canClosing ? '🧾' : (r.canClosingReceipts ? '👁️' : '⚪')}</span>
            <span title="Slevy" style="cursor:help">${r.canDiscount ? '🏷️' : '⚪'}</span>
            <span title="Účtenky" style="cursor:help">${r.canReceipts ? '📄' : '⚪'}</span>
        `;

        tr.innerHTML = `
            <td>${emp.firstname} ${emp.lastname}</td>
            <td>${emp.phone || ''}</td>
            <td>${emp.pin}</td>
            <td>${emp.rate} Kč</td>
            <td>${emp.surchargeWeekend || 0}% / ${emp.surchargeHoliday || 0}%</td>
            <td style="font-size: 1.1rem; letter-spacing: 3px;">${rightsIcons}</td>
            <td>
                <button onclick="openEmployeeModal('edit', ${idx})" style="background:#f39c12; color:white; padding:5px 10px; border-radius:4px; margin-right:5px;">✏️ Upravit roli</button>
                <button onclick="deleteEmployee(${idx})" style="background:var(--danger); color:white; padding:5px 10px; border-radius:4px;">🗑️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function openEmployeeModal(mode, index = null) {
    const modal = document.getElementById('modal-employee-add');
    
    // Vyčištění polí
    document.getElementById('inp-emp-firstname').value = '';
    document.getElementById('inp-emp-lastname').value = '';
    document.getElementById('inp-emp-address').value = '';
    document.getElementById('inp-emp-phone').value = '';
    document.getElementById('inp-emp-dob').value = '';
    document.getElementById('inp-emp-personalid').value = '';
    document.getElementById('inp-emp-pin').value = '';
    document.getElementById('inp-emp-rate').value = '';
    document.getElementById('inp-emp-surcharge-we').value = '';
    document.getElementById('inp-emp-surcharge-hol').value = '';

    const isEdit = (mode === 'edit' && index !== null);
    if(isEdit) {
        editingEmployeeIndex = index;
        const e = state.employees[index];
        document.getElementById('inp-emp-firstname').value = e.firstname || '';
        document.getElementById('inp-emp-lastname').value = e.lastname || '';
        document.getElementById('inp-emp-address').value = e.address || '';
        document.getElementById('inp-emp-phone').value = e.phone || '';
        document.getElementById('inp-emp-dob').value = e.dob || '';
        document.getElementById('inp-emp-personalid').value = e.personalId || '';
        document.getElementById('inp-emp-pin').value = e.pin || '';
        document.getElementById('inp-emp-rate').value = e.rate || '';
        document.getElementById('inp-emp-surcharge-we').value = e.surchargeWeekend || 0;
        document.getElementById('inp-emp-surcharge-hol').value = e.surchargeHoliday || 0;
        
        // Načtení oprávnění
        const r = e.rights || {};
        if(document.getElementById('chk-rights-settings')) document.getElementById('chk-rights-settings').checked = r.canSettings || false;
        if(document.getElementById('chk-rights-storno')) document.getElementById('chk-rights-storno').checked = r.canStorno || false;
        if(document.getElementById('chk-rights-dashboard')) document.getElementById('chk-rights-dashboard').checked = r.canDashboard || false;
        if(document.getElementById('chk-rights-closing')) document.getElementById('chk-rights-closing').checked = r.canClosing || false;
        if(document.getElementById('chk-rights-closingReceipts')) document.getElementById('chk-rights-closingReceipts').checked = r.canClosingReceipts || false;
        if(document.getElementById('chk-rights-discount')) document.getElementById('chk-rights-discount').checked = r.canDiscount || false;
        if(document.getElementById('chk-rights-receipts')) document.getElementById('chk-rights-receipts').checked = r.canReceipts || false;

        document.getElementById('emp-modal-title').innerText = "Úprava zaměstnance a práv";
    } else {
        editingEmployeeIndex = null;
        document.getElementById('emp-modal-title').innerText = "Nový zaměstnanec";
        // Reset checkboxů
        const boxes = ['settings','storno','dashboard','closing','discount','receipts',
            'closingReceipts'];
        boxes.forEach(b => {
            const el = document.getElementById('chk-rights-' + b);
            if(el) el.checked = false;
        });
    }
    modal.style.display = 'flex';
}

function saveEmployeeForm() {
    // 1. Načtení hodnot z formuláře
    const firstNameVal = document.getElementById('inp-emp-firstname').value.trim();
    const lastNameVal = document.getElementById('inp-emp-lastname').value.trim();
    const pinVal = document.getElementById('inp-emp-pin').value.trim();

    // 2. Kontrola povinných údajů
    if(!firstNameVal || !lastNameVal || !pinVal) return showAlert("Jméno, Příjmení a PIN jsou povinné!");

    // 3. Vytvoření objektu zaměstnance
    const empData = {
        id: editingEmployeeIndex !== null ? state.employees[editingEmployeeIndex].id : Date.now(),
        firstname: firstNameVal, 
        lastname: lastNameVal,
        address: document.getElementById('inp-emp-address').value,
        phone: document.getElementById('inp-emp-phone').value,
        dob: document.getElementById('inp-emp-dob').value,
        personalId: document.getElementById('inp-emp-personalid').value,
        pin: pinVal,
        rate: parseFloat(document.getElementById('inp-emp-rate').value) || 0,
        surchargeWeekend: parseFloat(document.getElementById('inp-emp-surcharge-we').value) || 0,
        surchargeHoliday: parseFloat(document.getElementById('inp-emp-surcharge-hol').value) || 0,
        
        // 4. Uložení oprávnění (checkboxy) s ochranou proti chybějícím prvkům
        rights: {
            canSettings: document.getElementById('chk-rights-settings') ? document.getElementById('chk-rights-settings').checked : false,
            canStorno: document.getElementById('chk-rights-storno') ? document.getElementById('chk-rights-storno').checked : false,
            canDashboard: document.getElementById('chk-rights-dashboard') ? document.getElementById('chk-rights-dashboard').checked : false,
            canClosing: document.getElementById('chk-rights-closing') ? document.getElementById('chk-rights-closing').checked : false,
            canDiscount: document.getElementById('chk-rights-discount') ? document.getElementById('chk-rights-discount').checked : false,
            canClosingReceipts: document.getElementById('chk-rights-closingReceipts') ? document.getElementById('chk-rights-closingReceipts').checked : false,
            canReceipts: document.getElementById('chk-rights-receipts') ? document.getElementById('chk-rights-receipts').checked : false
        }
    };

    // 5. Uložení do pole state.employees
    if(editingEmployeeIndex !== null) {
        state.employees[editingEmployeeIndex] = empData;
    } else {
        state.employees.push(empData);
    }
    
    saveData();
    renderSettingsEmployees();
    closeModal('modal-employee-add');
}

async function deleteEmployee(index) {
    const e = state.employees[index];
    if(await showConfirm(`Smazat zaměstnance: <b>${e.firstname} ${e.lastname}</b>?`)) {
        if(await showConfirm(`Opravdu? Smaže se i historie docházky!`)) {
            state.employees.splice(index, 1);
            saveData();
            renderSettingsEmployees();
        }
    }
}
