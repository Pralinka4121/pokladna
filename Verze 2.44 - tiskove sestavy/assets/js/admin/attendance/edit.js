// ==========================================================
// ADMIN: Docházka editace záznamů
// ==========================================================

function openAttendanceEdit(id) {
    const record = state.attendance.find(a => a.id === id);
    if (!record) return;
    document.getElementById('att-edit-id').value = id;
    document.getElementById('att-edit-empid').value = record.empId;
    document.getElementById('att-edit-type').value = record.type;
    const dateObj = new Date(record.timestamp);
    document.getElementById('att-edit-date').value = toLocalDateKey(dateObj);
    document.getElementById('att-edit-time-only').value = dateObj.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    document.getElementById('modal-attendance-edit').style.display = 'flex';
}

function openAttendanceAdd(empId) {
    document.getElementById('att-edit-id').value = "NEW"; 
    document.getElementById('att-edit-empid').value = empId;
    const now = new Date();
    document.getElementById('att-edit-date').value = toLocalDateKey(now);
    document.getElementById('att-edit-time-only').value = now.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    document.getElementById('modal-attendance-edit').style.display = 'flex';
}

function saveAttendanceRecord() {
    const id = document.getElementById('att-edit-id').value;
    const datePart = document.getElementById('att-edit-date').value;
    const timePart = document.getElementById('att-edit-time-only').value;
    if (!datePart || !timePart) return alert("Vyplňte datum a čas!");
    const ts = new Date(`${datePart}T${timePart}`).toISOString();
    if (id === "NEW") {
        state.attendance.push({ id: Date.now(), empId: parseInt(document.getElementById('att-edit-empid').value), type: document.getElementById('att-edit-type').value, timestamp: ts });
    } else {
        const r = state.attendance.find(a => a.id == id);
        if (r) { r.type = document.getElementById('att-edit-type').value; r.timestamp = ts; }
    }
    saveData();
    closeModal('modal-attendance-edit');
    renderAttendanceReportByMode();
}

async function deleteAttendanceRecord() {
    const id = document.getElementById('att-edit-id').value;
    if (id === "NEW") { closeModal('modal-attendance-edit'); return; }
    if (await showConfirm("Opravdu smazat tento záznam docházky?")) {
        const idx = state.attendance.findIndex(a => a.id == id);
        if (idx > -1) {
            state.attendance.splice(idx, 1);
            saveData();
            closeModal('modal-attendance-edit');
            renderAttendanceReportByMode();
        }
    }
}
