// ==========================================================
// ADMIN: Docházka výkazy
// ==========================================================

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
