// ==========================================================
// ADMIN: Produkty - helpers (ID, duplicity, CSV)
// ==========================================================

function isDuplicatePluOrEan(plu, ean, ignoreIndex){
    const normEAN = (ean || '').trim();
    const normPLU = (plu === null || plu === undefined) ? '' : String(plu).trim();
    for(let i=0;i<state.products.length;i++){
        if(i === ignoreIndex) continue;
        const p = state.products[i];
        if(p.isSpacer) continue;
        // PLU je samostatný kód produktu (nemá souvislost s rozložením tlačítek)
        if(normPLU && String(p.plu ?? '').trim() === normPLU) return { field: 'PLU', value: normPLU, name: p.name };
        if(normEAN && String(p.ean ?? '').trim() === normEAN) return { field: 'EAN', value: normEAN, name: p.name };
    }
    return null;
}

function generateUniqueProductId(){
    // ID chceme jako číslo, unikátní napříč produkty (ignorujeme spacer položky)
    const used = new Set();
    (state.products || []).forEach(p=>{
        if(!p || p.isSpacer) return;
        const n = parseInt(p.id, 10);
        if(!Number.isNaN(n)) used.add(n);
    });

    let next = 1;
    if(used.size){
        const maxId = Math.max(...Array.from(used));
        next = (Number.isFinite(maxId) ? (maxId + 1) : 1);
    }

    while(used.has(next)) next++;
    return next;
}

// Zajistí, že pozice tlačítka (order) je platná a viditelná v mřížce.
// Pokud je hodnota mimo rozsah mřížky nebo koliduje s jiným produktem,
// automaticky se zvolí první volná pozice v rozsahu 0..(cols*rows-1).
function normalizeProductOrder(desiredOrder, ignoreIndex, category){
    // Pozice (order) je teď brána jako rozmístění V RÁMCI KATEGORIE.
    // Díky tomu se rozmístění produktů mezi kategoriemi neovlivňuje.
    const cat = (category === undefined || category === null) ? null : String(category);

    const used = new Set();
    (state.products || []).forEach((p, i) => {
        if (i === ignoreIndex) return;
        if (!p) return;
        // globální spacer rezervuje pozici napříč obrazovkami
        if (p.isSpacer) {
            const o = parseInt(p.order, 10);
            if (Number.isFinite(o) && o >= 0) used.add(o);
            return;
        }
        if (cat !== null && String(p.category || '') !== cat) return;
        const o = parseInt(p.order, 10);
        if (Number.isFinite(o) && o >= 0) used.add(o);
    });

    const desired = parseInt(desiredOrder, 10);
    if (Number.isFinite(desired) && desired >= 0 && !used.has(desired)) return desired;

    // najdeme první volný slot (0..n) – pokud je plná 1. stránka, pokračujeme dál (stránkování)
    let i = 0;
    while (used.has(i)) i++;
    return i;
}

function parseCSVLine(line, delimiter){
    const out=[];
    let cur="", inQ=false;
    for(let i=0;i<line.length;i++){
        const ch=line[i];
        if(ch==='"'){
            if(inQ && line[i+1]==='"'){ cur+='"'; i++; }
            else inQ=!inQ;
        }else if(!inQ && ch===delimiter){
            out.push(cur); cur="";
        }else{
            cur+=ch;
        }
    }
    out.push(cur);
    return out.map(s=>s.trim());
}

function normalizeEAN(v){ return (v||"").trim(); }

// Rozmístění "Výběru" na hlavní obrazovce (p.orderMain)
// Pozice držíme unikátní napříč produkty (jednodušší, bez kolizí při pozdějším zapnutí showOnMain).
function normalizeMainOrder(desiredOrder, ignoreIndex){
    const used = new Set();
    (state.products || []).forEach((p, i) => {
        if(i === ignoreIndex) return;
        if(!p || p.isSpacer) return;
        const o = parseInt(p.orderMain, 10);
        if(Number.isFinite(o) && o >= 0) used.add(o);
    });

    const desired = parseInt(desiredOrder, 10);
    if(Number.isFinite(desired) && desired >= 0 && !used.has(desired)) return desired;

    let i = 0;
    while(used.has(i)) i++;
    return i;
}
