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

function openAttendanceTerminal() {
    attCurrentPin = "";
    document.getElementById('att-pin-display').innerText = "";
    document.getElementById('att-message').innerText = "";
    document.getElementById('modal-attendance-terminal').style.display = 'flex';
}

function attPinInput(num) {
    if(attCurrentPin.length < 6) {
        attCurrentPin += num;
        document.getElementById('att-pin-display').innerText = "*".repeat(attCurrentPin.length);
    }
}

function attPinClear() {
    attCurrentPin = "";
    document.getElementById('att-pin-display').innerText = "";
    document.getElementById('att-message').innerText = "";
}

function handleAttendanceAction(action) {
    const emp = state.employees.find(e => e.pin === attCurrentPin);
    const msgEl = document.getElementById('att-message');
    
    if(!emp) {
        msgEl.innerText = "❌ Neplatný PIN";
        msgEl.style.color = "var(--danger)";
        setTimeout(() => { msgEl.innerText = ""; attPinClear(); }, 1500);
        return;
    }

    const empLogs = state.attendance.filter(a => a.empId === emp.id).sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp));
    const lastLog = empLogs.length > 0 ? empLogs[0] : null;
    const lastStatus = lastLog ? lastLog.type : 'OUT'; 

    if (action === 'IN') {
        if (lastStatus === 'IN') { showAttError("Už jste v práci!"); return; }
        if (lastStatus === 'LUNCH_START') { showAttError("Jste na obědě! Musíte se vrátit (Oběd příchod)."); return; }
    }
    if (action === 'OUT') {
        if (lastStatus === 'OUT') { showAttError("Už jste odhlášen!"); return; }
    }
    if (action === 'LUNCH_START') {
        if (lastStatus === 'OUT') { showAttError("Nejste v práci!"); return; }
        if (lastStatus === 'LUNCH_START') { showAttError("Už jste na obědě!"); return; }
    }
    if (action === 'LUNCH_END') {
        if (lastStatus !== 'LUNCH_START') { showAttError("Nejste na obědě!"); return; }
    }

    const record = {
        id: Date.now(),
        empId: emp.id,
        type: action, 
        timestamp: new Date().toISOString()
    };
    
    state.attendance.push(record);
    saveData();

    let actionText = "";
    if(action === 'IN') actionText = "Vítejte,";
    if(action === 'LUNCH_START') actionText = "Dobrou chuť,";
    if(action === 'LUNCH_END') actionText = "Vítejte zpět,";
    if(action === 'OUT') actionText = "Na shledanou,";

    msgEl.innerText = `✅ ${actionText} ${emp.firstname}!`;
    msgEl.style.color = "var(--success)";

    if(attTimeout) clearTimeout(attTimeout);
    attTimeout = setTimeout(() => {
        closeModal('modal-attendance-terminal');
    }, 3000);
    
    attCurrentPin = "";
    document.getElementById('att-pin-display').innerText = "OK";
}

function showAttError(msg) {
    const msgEl = document.getElementById('att-message');
    msgEl.innerText = `⚠️ ${msg}`;
    msgEl.style.color = "var(--danger)";
    attCurrentPin = "";
    document.getElementById('att-pin-display').innerText = "";
}

function showWhoIsWorking() {
    const listEl = document.getElementById('active-employees-list');
    listEl.innerHTML = '';
    
    const active = [];
    state.employees.forEach(emp => {
        const logs = state.attendance.filter(a => a.empId === emp.id).sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp));
        const lastLog = logs.length > 0 ? logs[0] : null;
        
        if (lastLog && (lastLog.type === 'IN' || lastLog.type === 'LUNCH_END' || lastLog.type === 'LUNCH_START')) {
            active.push({ name: `${emp.firstname} ${emp.lastname}`, status: lastLog.type, time: lastLog.timestamp });
        }
    });

    if(active.length === 0) {
        listEl.innerHTML = '<p style="text-align:center">Nikdo není přihlášen.</p>';
    } else {
        active.forEach(a => {
            let statusText = "";
            let color = "";
            if(a.status === 'IN' || a.status === 'LUNCH_END') { statusText = "V PRÁCI"; color = "green"; }
            else if(a.status === 'LUNCH_START') { statusText = "NA OBĚDĚ"; color = "orange"; }
            
            const time = new Date(a.time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
            
            const div = document.createElement('div');
            div.style.padding = "10px";
            div.style.borderBottom = "1px solid #eee";
            div.innerHTML = `<b>${a.name}</b> <span style="float:right; color:${color}; font-weight:bold;">${statusText} (${time})</span>`;
            listEl.appendChild(div);
        });
    }
    document.getElementById('modal-active-employees').style.display = 'flex';
}

function openAttendanceReport() {
    const picker = document.getElementById('report-month-picker');
    if (!picker.value) {
        const now = new Date();
        const m = (now.getMonth() + 1).toString().padStart(2, '0');
        picker.value = `${now.getFullYear()}-${m}`;
    }

    const empSelect = document.getElementById('report-employee-filter');
    empSelect.innerHTML = '<option value="ALL">Všichni zaměstnanci (Tisk hromadně)</option>';
    
    state.employees.forEach(emp => {
        const opt = document.createElement('option');
        opt.value = emp.id;
        opt.innerText = `${emp.firstname} ${emp.lastname}`;
        empSelect.appendChild(opt);
    });

    renderAttendanceReportByMode();
    document.getElementById('modal-attendance-report').style.display = 'flex';
}

function getAttendancePrintMode() {
    const el = document.querySelector('input[name="att-print-mode"]:checked');
    return el ? el.value : 'DETAIL';
}

function renderAttendanceReportByMode() {
    const mode = getAttendancePrintMode();
    const empFilter = document.getElementById('report-employee-filter');
    if (empFilter) {
        if (mode === 'SUMMARY') {
            empFilter.value = 'ALL';
            empFilter.disabled = true;
            empFilter.style.opacity = '0.6';
        } else {
            empFilter.disabled = false;
            empFilter.style.opacity = '1';
        }
    }
    if (mode === 'SUMMARY') renderAttendanceSummaryReport();
    else renderAttendanceReport();
}

function renderAttendanceReport() {
    const picker = document.getElementById('report-month-picker');
    const [year, month] = picker.value.split('-').map(Number);
    const filterId = document.getElementById('report-employee-filter').value;
    
    const container = document.getElementById('report-tables-container');
    container.innerHTML = '';

    let employeesToShow = state.employees;
    if (filterId !== "ALL") {
        employeesToShow = state.employees.filter(e => e.id == filterId);
    }

    employeesToShow.forEach(emp => {
        const logs = state.attendance.filter(r => {
            const d = new Date(r.timestamp);
            return r.empId === emp.id && d.getFullYear() === year && d.getMonth() + 1 === month;
        }).sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));

        const page = document.createElement('div');
        page.className = 'report-page';

        const addBtn = `<button class="edit-controls-print" onclick="openAttendanceAdd(${emp.id})" style="float:right; background:var(--success); color:white; border:none; padding:5px 10px; border-radius:4px; cursor:pointer;">+ Přidat</button>`;

        const header = `
            <div class="report-header">
                <h2>VÝKAZ DOCHÁZKY</h2>
                <h3>${emp.firstname} ${emp.lastname} (ID: ${emp.personalId})</h3>
                <p>Období: ${month}/${year}</p>
                ${addBtn}
            </div>
        `;

        const days = {};
        logs.forEach(log => {
            const dayKey = new Date(log.timestamp).toLocaleDateString();
            if(!days[dayKey]) days[dayKey] = [];
            days[dayKey].push(log);
        });

        let totalHoursMonth = 0;
        let totalWageMonth = 0;
        let rows = '';

        Object.keys(days).forEach(day => {
            const dayLogs = days[day];
            let workTimeMs = 0;
            let lastInTime = null;

            dayLogs.forEach(l => {
                const t = new Date(l.timestamp).getTime();
                if(l.type === 'IN' || l.type === 'LUNCH_END') lastInTime = t;
                if((l.type === 'LUNCH_START' || l.type === 'OUT') && lastInTime !== null) {
                    workTimeMs += (t - lastInTime);
                    lastInTime = null;
                }
            });

            const hours = workTimeMs / (1000 * 60 * 60);
            const dateObj = new Date(dayLogs[0].timestamp); 
            const isWeekend = (dateObj.getDay() === 0 || dateObj.getDay() === 6);
            
            let surcharge = isWeekend ? (emp.surchargeWeekend || 0) : 0;
            const currentRate = emp.rate * (1 + surcharge/100);
            const wage = hours * currentRate;

            totalHoursMonth += hours;
            totalWageMonth += wage;

            const timesStr = dayLogs.map(l => {
                const time = new Date(l.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
                let icon = l.type==='IN'?'🌞':(l.type==='LUNCH_START'?'🍲':(l.type==='LUNCH_END'?'😋':'🏠'));
                
                return `
                    <span class="edit-controls-print" title="Upravit" style="cursor:pointer; color:blue; margin-right:5px;" onclick="openAttendanceEdit(${l.id})">${icon} ${time}</span>
                    <span class="print-show" style="display:none; margin-right:5px;">${time} (${l.type === 'IN' ? 'PŘ' : l.type === 'OUT' ? 'OD' : 'PAU'})</span>
                `; 
            }).join(' | ');

            const rowStyle = isWeekend ? 'style="background-color:#ffe6e6 !important; color:#c0392b !important;"' : '';
            const weekendLabel = isWeekend ? ' (Víkend)' : '';

            rows += `<tr ${rowStyle}>
                <td>${day}${weekendLabel}</td>
                <td>${timesStr}</td>
                <td>${hours.toFixed(2)} h</td>
                <td><b>${Math.ceil(wage)} Kč</b></td>
            </tr>`;
        });

        const tableHtml = `
            <table class="print-table">
                <thead>
                    <tr>
                        <th style="width:20%">Datum</th>
                        <th style="width:40%">Průběh</th>
                        <th style="width:20%">Odpracováno</th>
                        <th style="width:20%">Mzda</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
                <tfoot>
                    <tr style="background:#ddd; font-weight:bold;">
                        <td colspan="2" style="text-align:right;">CELKEM:</td>
                        <td>${totalHoursMonth.toFixed(2)} h</td>
                        <td>${Math.ceil(totalWageMonth)} Kč</td>
                    </tr>
                </tfoot>
            </table>
        `;

        const footer = `
            <div class="report-footer">
                <div class="sign-box"><br><br>Podpis zaměstnance</div>
                <div class="sign-box"><br><br>Podpis vedoucího</div>
            </div>
        `;

        page.innerHTML = header + tableHtml + footer;
        container.appendChild(page);
    });
}

function renderAttendanceSummaryReport() {
    const picker = document.getElementById('report-month-picker');
    const [year, month] = picker.value.split('-').map(Number);
    const container = document.getElementById('report-tables-container');
    container.innerHTML = '';

    const employees = [...state.employees].sort((a, b) => {
        const an = `${a.lastname||''} ${a.firstname||''}`.trim().toLowerCase();
        const bn = `${b.lastname||''} ${b.firstname||''}`.trim().toLowerCase();
        return an.localeCompare(bn);
    });
    if (employees.length === 0) {
        container.innerHTML = '<p style="text-align:center; padding:20px; color:black;">Žádní zaměstnanci.</p>';
        return;
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    const holidays = getCzechHolidaysSet(year);

    const monthLogsByEmp = new Map();
    state.attendance.forEach(r => {
        const d = new Date(r.timestamp);
        if (d.getFullYear() !== year || (d.getMonth() + 1) !== month) return;
        if (!monthLogsByEmp.has(r.empId)) monthLogsByEmp.set(r.empId, []);
        monthLogsByEmp.get(r.empId).push(r);
    });

    const perPage = 10;
    for (let start = 0; start < employees.length; start += perPage) {
        const chunk = employees.slice(start, start + perPage);
        const page = document.createElement('div');
        page.className = 'report-page summary-page';
        const monthName = getCzechMonthName(month);
        page.innerHTML = `<div class="report-header"><h2>CELKOVÝ PŘEHLED DOCHÁZKY</h2><h3>${monthName} ${year}</h3></div>`;

        const table = document.createElement('table');
        table.className = 'attendance-summary-table';
        
        let hr = `<thead><tr><th class="sum-sticky-col">Zaměstnanec</th>`;
        for(let d=1; d<=daysInMonth; d++){
            const dateObj = new Date(year, month-1, d);
            const isWeekend = (dateObj.getDay() === 0 || dateObj.getDay() === 6);
            hr += `<th class="sum-day-h ${isWeekend?'sum-weekend':''}">${d}</th>`;
        }
        hr += `<th class="sum-total-col">Celkem</th></tr></thead>`;
        table.innerHTML = hr;

        const tbody = document.createElement('tbody');
        chunk.forEach(emp => {
            const logs = monthLogsByEmp.get(emp.id) || [];
            const dailyMinutes = computeDailyMinutesMap(logs);
            let totalMinutes = 0;
            let tr = `<tr><td class="sum-sticky-col"><b>${emp.lastname} ${emp.firstname}</b></td>`;
            for (let day = 1; day <= daysInMonth; day++) {
                const key = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
                const mins = dailyMinutes.get(key) || 0;
                totalMinutes += mins;
                tr += `<td class="sum-cell">${mins > 0 ? minutesToHHMM(mins) : ''}</td>`;
            }
            tr += `<td class="sum-total-col"><b>${minutesToHHMM(totalMinutes)}</b></td></tr>`;
            tbody.innerHTML += tr;
        });
        table.appendChild(tbody);
        page.appendChild(table);
        container.appendChild(page);
    }
}

function computeDailyMinutesMap(sortedLogs) {
    const byDay = new Map();
    for (const log of sortedLogs) {
        const d = new Date(log.timestamp);
        const key = toLocalDateKey(d);
        if (!byDay.has(key)) byDay.set(key, []);
        byDay.get(key).push(log);
    }
    const out = new Map();
    for (const [dayKey, logs] of byDay.entries()) {
        let minutes = 0;
        let lastInMs = null;
        for (const l of logs) {
            const t = new Date(l.timestamp).getTime();
            if (l.type === 'IN' || l.type === 'LUNCH_END') lastInMs = t;
            if ((l.type === 'LUNCH_START' || l.type === 'OUT') && lastInMs !== null) {
                minutes += Math.round((t - lastInMs) / 60000);
                lastInMs = null;
            }
        }
        out.set(dayKey, minutes);
    }
    return out;
}

function minutesToHHMM(totalMinutes) {
    const h = Math.floor(totalMinutes / 60);
    const m = Math.abs(totalMinutes % 60);
    return `${h}:${String(m).padStart(2, '0')}`;
}

function toLocalDateKey(dateObj) {
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
}

function getCzechMonthName(m) { return ['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'][m-1]; }

function getCzechHolidaysSet(y) {
    const set = new Set();
    ['01-01','05-01','05-08','07-05','07-06','09-28','10-28','11-17','12-24','12-25','12-26'].forEach(md => set.add(`${y}-${md}`));
    return set;
}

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

function printAttendanceReport() {
    const mode = getAttendancePrintMode();
    const styleId = 'dynamic-print-style';
    let style = document.getElementById(styleId);
    if (style) style.remove();
    style = document.createElement('style');
    style.id = styleId;
    if (mode === 'SUMMARY') {
        style.innerHTML = `@media print { @page { size: A4 landscape; margin: 1cm; } .report-page { width: 100% !important; max-width: none !important; } body { min-width: 1024px; } }`;
    } else {
        style.innerHTML = `@media print { @page { size: A4 portrait; margin: 1cm; } }`;
    }
    document.head.appendChild(style);
    window.print();
    window.addEventListener('afterprint', () => { const s = document.getElementById(styleId); if(s) s.remove(); }, { once: true });
}

// ============================================================
// Export zaměstnanců + docházky do externí aplikace (JSON)
// - bez zásahu do dat (jen čtení)
// - volitelný filtr od/do + rychlé presety
// ============================================================

function openAttendanceExportModal() {
    const modal = document.getElementById('modal-attendance-export');
    if (!modal) {
        showAlert('Chybí okno exportu (modal-attendance-export).');
        return;
    }

    // default: tento měsíc
    attExportPreset('THIS_MONTH');
    modal.style.display = 'flex';
}

function attExportPreset(preset) {
    const fromEl = document.getElementById('att-export-from');
    const toEl = document.getElementById('att-export-to');
    if (!fromEl || !toEl) return;

    const now = new Date();
    let from = null;
    let to = null;

    if (preset === 'THIS_MONTH') {
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else if (preset === 'LAST_MONTH') {
        from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        to = new Date(now.getFullYear(), now.getMonth(), 0);
    } else if (preset === 'THIS_YEAR') {
        from = new Date(now.getFullYear(), 0, 1);
        to = new Date(now.getFullYear(), 11, 31);
    } else if (preset === 'ALL') {
        from = null;
        to = null;
    }

    fromEl.value = from ? toLocalDateKey(from) : '';
    toEl.value = to ? toLocalDateKey(to) : '';
    updateAttendanceExportStats();
}

function _getAttendanceExportRange() {
    const fromEl = document.getElementById('att-export-from');
    const toEl = document.getElementById('att-export-to');
    const fromVal = fromEl ? String(fromEl.value || '').trim() : '';
    const toVal = toEl ? String(toEl.value || '').trim() : '';

    // prázdné = bez filtru
    if (!fromVal && !toVal) {
        return { fromKey: null, toKey: null };
    }

    // Pokud je vyplněno jen jedno, druhé dopočítáme "otevřeně"
    let fromKey = fromVal || null;
    let toKey = toVal || null;

    // Pokud je zadané jen od -> do = od (jednodenní export)
    if (fromKey && !toKey) toKey = fromKey;
    // Pokud je zadané jen do -> od = do
    if (!fromKey && toKey) fromKey = toKey;

    // Ochrana proti prohozenému rozsahu
    if (fromKey && toKey && fromKey > toKey) {
        const tmp = fromKey;
        fromKey = toKey;
        toKey = tmp;
    }

    return { fromKey, toKey };
}

function _filterAttendanceByRange(records, range) {
    if (!range || (!range.fromKey && !range.toKey)) return records;
    const fromKey = range.fromKey;
    const toKey = range.toKey;
    return (records || []).filter(r => {
        try {
            const d = new Date(r.timestamp);
            const key = toLocalDateKey(d);
            if (fromKey && key < fromKey) return false;
            if (toKey && key > toKey) return false;
            return true;
        } catch (_) {
            return false;
        }
    });
}

function updateAttendanceExportStats() {
    const box = document.getElementById('att-export-stats');
    if (!box) return;
    const range = _getAttendanceExportRange();
    const filtered = _filterAttendanceByRange(state.attendance || [], range);

    const total = (state.attendance || []).length;
    const empCount = (state.employees || []).length;
    const shown = filtered.length;

    const rangeText = (!range.fromKey && !range.toKey)
        ? 'Všechny záznamy (bez filtru)'
        : `${range.fromKey} → ${range.toKey}`;

    box.innerHTML = `
        <div style="font-weight:bold; margin-bottom:6px;">Co se vyexportuje</div>
        <div>• Zaměstnanci: <b>${empCount}</b></div>
        <div>• Docházka: <b>${shown}</b> záznamů <span style="color:#666;">(celkem v pokladně: ${total})</span></div>
        <div style="margin-top:6px; color:#444;">Rozsah: <b>${rangeText}</b></div>
    `;
}

// Reaguj i při ruční změně datumu
try {
    document.addEventListener('change', (ev) => {
        const id = ev && ev.target && ev.target.id;
        if (id === 'att-export-from' || id === 'att-export-to') {
            updateAttendanceExportStats();
        }
    });
} catch (_) {}

function exportAttendanceToExternalApp() {
    const range = _getAttendanceExportRange();
    const attendance = _filterAttendanceByRange(state.attendance || [], range);

    const payload = {
        __posExportType: 'attendance',
        __posExportVersion: 1,
        exportedAt: new Date().toISOString(),
        range: {
            from: range.fromKey,
            to: range.toKey
        },
        company: (state.settings && state.settings.company) ? state.settings.company : {},
        employees: state.employees || [],
        attendance
    };

    const json = JSON.stringify(payload);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const node = document.createElement('a');
    node.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = (range.fromKey && range.toKey) ? `_${range.fromKey}_${range.toKey}` : '';
    node.download = `dochazka_export_${stamp}${suffix}.json`;
    document.body.appendChild(node);
    node.click();
    node.remove();

    setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch (_) {}
    }, 2500);

    showAlert('Export hotový. Soubor JSON byl stažen.');
    closeModal('modal-attendance-export');
}