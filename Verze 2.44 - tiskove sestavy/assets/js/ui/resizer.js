// ==========================================================
// Sidebar resizer (POS left panel width) - pointer/touch friendly
// ==========================================================

document.addEventListener('DOMContentLoaded', () => {
    const resizer = document.getElementById('resizer');
    const sidebar = document.getElementById('sidebar-panel');

    if (!resizer || !sidebar) return;

    // Load saved width (pozor: ukládá se v px, takže na menším monitoru to může být moc široké)
    const savedWidthRaw = localStorage.getItem('pos_sidebar_width');
    const savedWidth = savedWidthRaw ? parseInt(savedWidthRaw, 10) : NaN;
    if (Number.isFinite(savedWidth) && savedWidth > 0) {
        const vw = window.innerWidth || document.documentElement.clientWidth || 0;
        const minW = 280;
        const maxW = Math.min(800, Math.floor(vw * 0.55));
        let w = savedWidth;
        if (w < minW) w = minW;
        if (w > maxW) w = maxW;
        sidebar.style.width = w + 'px';
    }

    let isResizing = false;
    let activePointerId = null;

    const startResize = (e) => {
        isResizing = true;
        activePointerId = (e && e.pointerId !== undefined) ? e.pointerId : null;
        resizer.classList.add('active');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';

        // Keep pointer capture (touch safe)
        try {
            if (activePointerId !== null && typeof resizer.setPointerCapture === 'function') {
                resizer.setPointerCapture(activePointerId);
            }
        } catch (_) {}

        if (e && typeof e.preventDefault === 'function') e.preventDefault();
    };

    const doResize = (e) => {
        if (!isResizing) return;
        if (activePointerId !== null && e.pointerId !== activePointerId) return;

        const vw = window.innerWidth || document.documentElement.clientWidth || 0;
        const minW = 280;
        const maxW = Math.min(800, Math.floor(vw * 0.55));

        let newWidth = e.clientX;
        if (newWidth < minW) newWidth = minW;
        if (newWidth > maxW) newWidth = maxW;
        sidebar.style.width = newWidth + 'px';

        if (e && typeof e.preventDefault === 'function') e.preventDefault();
    };

    const endResize = (e) => {
        if (!isResizing) return;
        if (activePointerId !== null && e.pointerId !== activePointerId) return;

        isResizing = false;
        resizer.classList.remove('active');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        localStorage.setItem('pos_sidebar_width', sidebar.offsetWidth);

        try {
            if (activePointerId !== null && typeof resizer.releasePointerCapture === 'function') {
                resizer.releasePointerCapture(activePointerId);
            }
        } catch (_) {}

        activePointerId = null;

        if (e && typeof e.preventDefault === 'function') e.preventDefault();
    };

    // Pointer events work for mouse + touch
    resizer.addEventListener('pointerdown', startResize);
    document.addEventListener('pointermove', doResize, { passive: false });
    document.addEventListener('pointerup', endResize, { passive: false });
    document.addEventListener('pointercancel', endResize, { passive: false });
});
