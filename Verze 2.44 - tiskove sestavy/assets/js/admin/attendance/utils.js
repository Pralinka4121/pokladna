// ==========================================================
// ADMIN: Docházka helpers
// ==========================================================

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
