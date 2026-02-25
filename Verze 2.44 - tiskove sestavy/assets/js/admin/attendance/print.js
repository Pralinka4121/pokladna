// ==========================================================
// ADMIN: Docházka tisk
// ==========================================================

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
