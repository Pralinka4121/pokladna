// ==========================================================
// POS: Účtenka (preview + tisk)
// ==========================================================

function prepareReceiptPreview(trans, targetId = 'receipt-preview-area') {
    const area = document.getElementById(targetId);
    if (!area) return;
    const s = state.settings || {};
    const width = s.printerWidth || 80;
    area.style.width = width === 58 ? '220px' : '300px';
    area.style.fontSize = width === 58 ? '0.8rem' : '0.9rem';

    const signFactor = trans && trans.isStorno ? -1 : 1;
    const esc = (x) => (x ?? '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const buildLinesBlock = (lines, cssClass='r-line') => {
        return lines.map(l => (l ?? '').toString()).map(l => l.trim()).filter(l => l.length > 0).map(l => `<div class="${cssClass}">${esc(l)}</div>`).join('');
    };

    const normalizeLines = (v) => { if (Array.isArray(v)) return v; if (typeof v === 'string') return v.split(/\r?\n/); return []; };
    const headerLines = normalizeLines(s.printerHeaderLines);
    const footerLines = normalizeLines(s.printerFooterLines);
    const headerHtml = buildLinesBlock(headerLines, 'r-line');

    let companyHtml = '';
    const c = s.company || {};
    const p = (c.print || {});
    const add = (val) => { if (val && val.toString().trim()) companyHtml += `<div class="r-line">${esc(val)}</div>`; };
    const addLabel = (label, val) => { if (val && val.toString().trim()) companyHtml += `<div class="r-line">${esc(label)}: ${esc(val)}</div>`; };

    // --- Adresa: tisk na 2 řádky (ulice / PSČ+město) ---
    const normalizePsc = (psc) => {
        const raw = (psc ?? '').toString().trim();
        if (!raw) return '';
        return raw.replace(/\s+/g, '');
    };
    const formatPsc = (psc) => {
        const digits = normalizePsc(psc);
        if (!digits) return '';
        if (/^\d{5}$/.test(digits)) return digits.slice(0, 3) + ' ' + digits.slice(3);
        return (psc ?? '').toString().trim();
    };
    const parseLegacyAddress = (fullAddr) => {
        const out = { street: '', city: '', psc: '' };
        const s = (fullAddr ?? '').toString().trim();
        if (!s) return out;

        const parts = s.split(',').map(x => x.trim()).filter(Boolean);
        if (parts.length >= 2) {
            out.street = parts[0];
            const tail = parts.slice(1).join(', ').trim();
            const m = tail.match(/(\d{3}\s?\d{2})/);
            if (m) {
                out.psc = normalizePsc(m[1]);
                const tailNoPsc = tail.replace(m[1], '').replace(/\s{2,}/g, ' ').trim();
                out.city = tailNoPsc.replace(/^[,\s]+|[,\s]+$/g, '');
            } else {
                out.city = tail;
            }
            return out;
        }

        const m = s.match(/(\d{3}\s?\d{2})/);
        if (m) {
            out.psc = normalizePsc(m[1]);
            const before = s.slice(0, m.index).trim();
            const after = s.slice((m.index || 0) + m[1].length).trim();
            if (after) {
                out.street = before;
                out.city = after;
            } else {
                out.street = before;
            }
        } else {
            out.street = s;
        }
        return out;
    };
    const getAddressLines = () => {
        let street = (c.street ?? '').toString().trim();
        let city = (c.city ?? '').toString().trim();
        let psc = (c.psc ?? '').toString().trim();

        // Starší instalace: adresa byla jen v c.address
        if (!street && !city && !psc && c.address) {
            const parsed = parseLegacyAddress(c.address);
            street = parsed.street;
            city = parsed.city;
            psc = parsed.psc;
        }

        const lines = [];
        if (street) lines.push(street);
        const pc = formatPsc(psc);
        let line2 = '';
        if (pc && city) line2 = `${pc} ${city}`;
        else if (pc) line2 = pc;
        else if (city) line2 = city;
        if (line2) lines.push(line2);

        // Když nic z toho nemáme, ale je vyplněné legacy pole, zobrazíme aspoň to.
        if (!lines.length && c.address) lines.push(c.address);
        return lines;
    };

    if (p.companyName) companyHtml += `<div class="r-line r-bold">${esc(c.companyName || '')}</div>`;
    if (p.storeName) companyHtml += `<div class="r-line r-bold">${esc(c.storeName || '')}</div>`;
    if (p.address) getAddressLines().forEach(line => add(line));
    if (p.ico) addLabel('IČ', c.ico || '');
    if (p.dic) addLabel('DIČ', c.dic || '');
    if (p.phone) addLabel('Tel', c.phone || '');
    if (p.mobile) addLabel('Mob', c.mobile || '');
    if (p.www) add(c.www || '');
    if (p.orText) add(c.orText || '');

    const legacyLinesRaw = (s.receiptLines || '').toString().trim();
    const legacyLines = legacyLinesRaw ? legacyLinesRaw.split('\n') : [];
    const legacyHtml = (!headerHtml && !companyHtml && legacyLines.length) ? buildLinesBlock(legacyLines, 'r-line') : '';
    const topHtml = (headerHtml || companyHtml || legacyHtml) ? `${headerHtml}${companyHtml}${legacyHtml}<hr style="border-top:1px dashed #ccc; margin:6px 0;">` : '';

    let custLine = '';
    if (trans.customerName) {
        // Pokud je vybraný zákazník, vytiskneme i jeho číslo (z karty zákazníka)
        let cNum = '';
        if (trans.customerNumber !== undefined && trans.customerNumber !== null) {
            cNum = String(trans.customerNumber).trim();
        }
        // Backward kompatibilita: starší účtenky nemají customerNumber uložené v transakci
        if (!cNum && trans.customerId !== undefined && trans.customerId !== null) {
            const found = (state.customers || []).find(c => c && c.id === trans.customerId);
            if (found && found.customerNumber) cNum = String(found.customerNumber).trim();
        }
        const numHtml = cNum ? `<br>Číslo: ${esc(cNum)}` : '';
        custLine = `<div class="r-line" style="font-weight:bold; border-bottom:1px dashed #ccc; margin-bottom:5px; padding-bottom:5px;">Zákazník: ${esc(trans.customerName)}${numHtml}</div>`;
    }

    let itemsHtml = '';
    let subTotal = 0;
    const getVatCode = (rate) => { if (rate === 0) return 'A'; if (rate === 12) return 'B'; if (rate === 21) return 'C'; return 'X'; };

    (trans.items || []).forEach(i => {
        const originalLinePrice = (i.price * i.qty);
        const discPrice = i.price * (1 - (i.discount || 0) / 100);
        const finalLinePrice = discPrice * i.qty;
        subTotal += finalLinePrice;

        const vatLetter = trans.isVatPayer ? `(${getVatCode(i.vatRate || 0)})` : '';
        const nameLine = `<span>${esc(i.qty)}x ${esc(i.name)}</span>`;
        if ((i.discount || 0) > 0) {
            itemsHtml += `<div class="r-row">${nameLine}<span>${(originalLinePrice*signFactor).toFixed(2)}</span></div>`;
            itemsHtml += `<div class="r-row" style="font-size:0.85em;"><span>Sleva ${(i.discount||0)}%</span><span>${(finalLinePrice*signFactor).toFixed(2)} ${vatLetter}</span></div>`;
        } else {
            itemsHtml += `<div class="r-row">${nameLine}<span>${(finalLinePrice*signFactor).toFixed(2)} ${vatLetter}</span></div>`;
        }
    });

    let discountHtml = '';
    let dVal = trans.discountVal; 
    let dType = trans.discountType;
    if (dVal === undefined && trans.discount > 0) { dVal = trans.discount; dType = 'percent'; }

    if (dVal > 0) {
        let discAmount = 0;
        let discLabel = "";
        if (dType === 'percent') { discAmount = subTotal * (dVal / 100); discLabel = `Sleva (${dVal}%):`; } 
        else { discAmount = dVal; discLabel = `Sleva (Kč):`; }
        if(discAmount > subTotal) discAmount = subTotal;
        discountHtml = `<hr style="border-top:1px dashed #ccc; margin:6px 0;"><div class="r-row"><span>Mezisoučet:</span><span>${subTotal.toFixed(2)} Kč</span></div><div class="r-row"><span>${discLabel}</span><span>${(signFactor * (-discAmount)).toFixed(2)} Kč</span></div>`;
    }

    const total = (trans.total || 0);
    const paid = (trans.paid || total);

    let creditHtml = '';
    if (trans.creditDetails) {
        // Kredit (a případná kombinovaná platba)
        const usedCredit = Number(trans.creditDetails.used) || 0;
        const otherPaid = Math.max(0, (Number(total) || 0) - usedCredit);
        const m = (trans.method || '').toString();
        const isCombined = m.includes('KOMBINOVANÁ') && usedCredit > 0 && otherPaid > 0.005;
        const otherLabel = m.includes('KARTOU') ? 'Placeno kartou:' : (m.includes('HOTOVĚ') ? 'Placeno hotově:' : 'Placeno:');

        creditHtml += `<hr style="border-top:1px dashed #ccc; margin:6px 0;">`;
        if (isCombined) {
            creditHtml += `<div class="r-row"><span>${otherLabel}</span><span>+${otherPaid.toFixed(2)} Kč</span></div>`;
        }
        creditHtml += `<div class="r-row"><span>Placeno kreditem:</span><span>-${usedCredit.toFixed(2)} Kč</span></div>`;
        creditHtml += `<div class="r-row" style="font-weight:bold; margin-top:2px;"><span>Zůstatek kreditu:</span><span>${(Number(trans.creditDetails.after) || 0).toFixed(2)} Kč</span></div>`;
    } else if (trans.splitCreditAmount > 0) {
        // Backward kompatibilita: starší transakce s kombinovanou platbou bez creditDetails
        const usedCredit = Number(trans.splitCreditAmount) || 0;
        const otherPaid = Math.max(0, (Number(total) || 0) - usedCredit);
        const m = (trans.method || '').toString();
        const isCombined = m.includes('KOMBINOVANÁ') && usedCredit > 0 && otherPaid > 0.005;
        const otherLabel = m.includes('KARTOU') ? 'Placeno kartou:' : (m.includes('HOTOVĚ') ? 'Placeno hotově:' : 'Placeno:');

        creditHtml += `<hr style="border-top:1px dashed #ccc; margin:6px 0;">`;
        if (isCombined) {
            creditHtml += `<div class="r-row"><span>${otherLabel}</span><span>+${otherPaid.toFixed(2)} Kč</span></div>`;
        }
        creditHtml += `<div class="r-row"><span>Placeno kreditem:</span><span>-${usedCredit.toFixed(2)} Kč</span></div>`;
    }

    let vatHtml = '';
    if (trans.isVatPayer) {
        const vatSummary = {};
        let globalCoef = 1;
        if (dVal > 0) {
            let discAmount = (dType === 'percent') ? (subTotal * dVal/100) : dVal;
            if(subTotal > 0) globalCoef = (subTotal - discAmount) / subTotal;
        }
        (trans.items || []).forEach(item => {
            const rate = item.vatRate || 0;
            if (!vatSummary[rate]) vatSummary[rate] = { base: 0, tax: 0, total: 0 };
            let itemLineTotal = (item.price * (1 - (item.discount || 0)/100)) * item.qty;
            let finalItemTotal = itemLineTotal * globalCoef * signFactor;
            const base = finalItemTotal / (1 + rate / 100);
            const tax = finalItemTotal - base;
            vatSummary[rate].base += base; vatSummary[rate].tax += tax; vatSummary[rate].total += finalItemTotal;
        });
        // Rozpis DPH: u plátce doplníme i písmeno sazby (A/B/C) úplně vpravo, stejně jako u položek.
        vatHtml += '<hr style="border-top:1px dashed #ccc; margin:6px 0;"><div style="font-weight:700; margin-bottom:4px;">Rozpis DPH</div><div class="vat-table vat-table-codes"><div class="vat-row vat-header"><span>DPH%</span><span>Základ</span><span>Daň</span><span></span></div>';
        const rates = Object.keys(vatSummary).map(r => parseFloat(r)).sort((a,b) => b-a);
        for (const rate of rates) {
            const d = vatSummary[rate];
            vatHtml += `<div class="vat-row"><span>${rate}%</span><span>${d.base.toFixed(2)}</span><span>${d.tax.toFixed(2)}</span><span>(${getVatCode(rate)})</span></div>`;
        }
        vatHtml += '</div>';
    }

    const footerHtml = buildLinesBlock(normalizeLines(s.printerFooterLines), 'r-line');
    const blanks = Math.max(0, Math.min(10, parseInt(s.printerBlankLines ?? 0, 10) || 0));
    let blanksHtml = ''; for (let i=0;i<blanks;i++) blanksHtml += '<div class="r-line">&nbsp;</div>';

    area.innerHTML = `${topHtml}
        <div class="r-center" style="font-weight:700;">ÚČTENKA ${esc(trans.receiptNo || trans.receiptId || trans.id || "")}</div>
        ${trans.isStorno ? `<div class="r-center" style="font-weight:800; letter-spacing:2px; margin:2px 0 6px;">*** STORNO ***</div>` : ``}
        <div class="r-center" style="margin-bottom:6px;">${esc(new Date(trans.date).toLocaleString())}</div>
        ${custLine}
        <div class="r-lines">${itemsHtml}</div>
        ${discountHtml}
        <hr>
        <div class="r-row r-total"><span>CELKEM:</span><span>${total.toFixed(2)} Kč</span></div>
        <div class="r-row"><span>Zaplaceno:</span><span>${paid.toFixed(2)} Kč</span></div>
        ${creditHtml}
        <div class="r-center" style="margin-top:10px"><b>${esc(trans.method || "")}</b></div>
        ${vatHtml}
        ${footerHtml ? `<hr style="border-top:1px dashed #ccc; margin:6px 0;">${footerHtml}` : ''}
        ${blanksHtml}`;
}

// ==========================================
// --- TISK V ELECTRONU (silent + vybraná tiskárna) ---
// ==========================================
async function printCurrentReceipt() {
    const deviceName = (state && state.settings && state.settings.printerDeviceName) ? String(state.settings.printerDeviceName) : "";

    // Electron: tiskneme jen obsah účtenky z preview (spolehlivé, bez prázdné stránky)
    if (window.electronAPI && typeof window.electronAPI.printReceiptHtml === 'function') {
        try {
            const area = document.getElementById('receipt-preview-area');
            // Počkat 2 snímky, aby se receipt DOM jistě vykreslil
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

            const html = area ? area.innerHTML : '';
			const paperMm = parseInt(state?.settings?.printerWidth, 10) || 80;
			const width = paperMm; // 58 / 80

			// Vzhled tisku (písmo + okraje)
			const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
			const defaultScale = (paperMm === 58) ? 80 : 90;
			let fontScale = parseFloat(state?.settings?.printerFontScale);
			if (!Number.isFinite(fontScale)) fontScale = defaultScale;
			fontScale = clamp(fontScale, 50, 150);

			const marginTop = clamp(parseFloat(state?.settings?.printerMarginTop ?? 0) || 0, 0, 20);
			const marginRight = clamp(parseFloat(state?.settings?.printerMarginRight ?? 0) || 0, 0, 20);
			const marginBottom = clamp(parseFloat(state?.settings?.printerMarginBottom ?? 0) || 0, 0, 20);
			const marginLeft = clamp(parseFloat(state?.settings?.printerMarginLeft ?? 0) || 0, 0, 20);
			const fontFamily = (typeof state?.settings?.printerFontFamily === 'string') ? state.settings.printerFontFamily : '';

			const res = await window.electronAPI.printReceiptHtml({
				deviceName,
				html,
				width,
				fontScale,
				marginTop,
				marginRight,
				marginBottom,
				marginLeft,
				fontFamily,
			});
            if (res && res.success === false) {
                console.error("Print failed:", res.failureReason || res);
                if (res.failureReason) showAlert("Tisk se nezdařil: " + res.failureReason);
            }
            return;
        } catch (e) {
            console.error(e);
            // fallback níže
        }
    }

    // Fallback: web tisk (dialog)
    window.print();
}


async function printReceipt() { await printCurrentReceipt(); closeModal('modal-print'); resetAfterSale(); }
