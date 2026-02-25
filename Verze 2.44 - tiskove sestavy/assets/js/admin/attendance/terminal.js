// ==========================================================
// ADMIN: Docházka terminál (PIN + příchod/odchod)
// ==========================================================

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
