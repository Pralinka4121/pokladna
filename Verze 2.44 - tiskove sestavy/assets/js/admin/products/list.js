// ==========================================================
// ADMIN: Produkty - seznam + filtry
// ==========================================================

function toggleProductsSort(){
    productsSortMode = (productsSortMode === 'plu') ? 'name' : 'plu';
    const btn = document.getElementById('btn-sort-products');
    if(btn) btn.innerText = `↕️ Třídit: ${productsSortMode === 'plu' ? 'PLU' : 'Název'}`;
    renderSettingsProducts();
}

function addNewProduct() {
    // Nový produkt se zakládá v modalu (dotykově), ne přepisováním ve výpisu
    openProductEditor(null);
}

function renderSettingsProducts() {
    const search = (document.getElementById('settings-product-search')?.value || "").toLowerCase().trim();
    const onlyVisible = !!document.getElementById('settings-product-only-visible')?.checked;

    // Naplnit filtr kategorií
    const catFilter = document.getElementById('settings-product-cat-filter');
    const current = catFilter?.value || "ALL";
    if (catFilter) {
        catFilter.innerHTML = '<option value="ALL">Vše</option>';
        (state.categories || []).forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.innerText = c;
            catFilter.appendChild(opt);
        });
        // zachovat vybranou hodnotu
        catFilter.value = current && Array.from(catFilter.options).some(o=>o.value===current) ? current : "ALL";
    }
    const selectedCat = catFilter ? catFilter.value : "ALL";

    const host = document.getElementById('settings-products-list');
    if (!host) return;
    host.innerHTML = '';

    let rows = (state.products || []).filter(p => !p.isSpacer);
    if (onlyVisible) rows = rows.filter(p => p.visible);
    if (selectedCat !== "ALL") rows = rows.filter(p => p.category === selectedCat);
    if (search) rows = rows.filter(p => (p.name || "").toLowerCase().includes(search));

    if (productsSortMode === 'name') {
        rows.sort((a,b)=> (a.name||'').localeCompare((b.name||''), 'cs'));
    } else {
        // třídění dle PLU (numericky, pokud to jde)
        rows.sort((a,b)=>{
            const ap = (a.plu ?? '').toString().trim();
            const bp = (b.plu ?? '').toString().trim();
            const an = parseFloat(ap);
            const bn = parseFloat(bp);
            if (!Number.isNaN(an) && !Number.isNaN(bn)) return an - bn;
            return ap.localeCompare(bp, 'cs', { numeric: true, sensitivity: 'base' });
        });
    }

    const countEl = document.getElementById('settings-products-count');
    if (countEl) countEl.innerText = `${rows.length} produktů`;

    if (!rows.length) {
        const empty = document.createElement('div');
        empty.className = 'muted';
        empty.style.padding = '14px 6px';
        empty.innerText = 'Žádné produkty neodpovídají filtru.';
        host.appendChild(empty);
        return;
    }

    // === Table (Gemini style) ===
    const card = document.createElement('div');
    card.className = 'products-table-card';

    const scroll = document.createElement('div');
    scroll.className = 'products-table-scroll';

    const table = document.createElement('table');
    table.className = 'products-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['Název', 'Cena', 'Kategorie', 'DPH', 'Akce'].forEach(t => {
        const th = document.createElement('th');
        th.innerText = t;
        headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement('tbody');

    rows.forEach(p => {
        const idx = state.products.findIndex(x => x.id === p.id);

        const tr = document.createElement('tr');

        // Název (s PLU/EAN/viditelností pod názvem)
        const tdName = document.createElement('td');

        const nameWrap = document.createElement('div');
        nameWrap.className = 'prod-name-wrap';

        const title = document.createElement('div');
        title.className = 'prod-name';
        title.innerText = p.name || "(bez názvu)";
        nameWrap.appendChild(title);

        const sub = document.createElement('div');
        sub.className = 'prod-sub';

        const plu = ((p.plu ?? '') + '').trim();
        const ean = ((p.ean ?? '') + '').trim();

        const subParts = [];
        if (plu) subParts.push(`PLU: ${plu}`);
        if (ean) subParts.push(`EAN: ${ean}`);
        if (p.openPrice) subParts.push('Volná cena');
        if (subParts.length) {
            sub.innerText = subParts.join(' • ');
        }

        if (!p.visible) {
            const hidden = document.createElement('span');
            hidden.className = 'vis-badge hidden';
            hidden.innerText = 'Skryté';
            // vložit před subtext (nebo jen přidat)
            if (subParts.length) {
                const holder = document.createElement('div');
                holder.className = 'prod-subline';
                holder.appendChild(hidden);
                const s2 = document.createElement('span');
                s2.innerText = subParts.join(' • ');
                holder.appendChild(s2);
                sub.innerText = '';
                sub.appendChild(holder);
            } else {
                sub.innerText = '';
                sub.appendChild(hidden);
            }
        }

        if (sub.textContent || sub.children.length) {
            nameWrap.appendChild(sub);
        }

        tdName.appendChild(nameWrap);

        // Cena
        const tdPrice = document.createElement('td');
        tdPrice.className = 'cell-right';
        tdPrice.innerText = p.openPrice ? 'Volná cena' : `${(p.price ?? 0)} Kč`;

        // Kategorie
        const tdCat = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = 'cat-badge';
        badge.setAttribute('data-cat', (p.category || '').trim());
        badge.innerText = p.category || '—';
        tdCat.appendChild(badge);

        // DPH
        const tdVat = document.createElement('td');
        tdVat.className = 'cell-right';
        tdVat.innerText = `${p.vatRate ?? 0}%`;

        // Akce
        const tdAct = document.createElement('td');
        tdAct.className = 'cell-actions';

        const actions = document.createElement('div');
        actions.className = 'row-actions';

        const editBtn = document.createElement('button');
        editBtn.className = 'icon-btn edit';
        editBtn.title = 'Upravit';
        editBtn.onclick = () => openEditProduct(idx);

        const copyBtn = document.createElement('button');
        copyBtn.className = 'icon-btn copy';
        copyBtn.title = 'Kopírovat';
        copyBtn.onclick = () => copyProductCard(idx);

        const delBtn = document.createElement('button');
        delBtn.className = 'icon-btn delete';
        delBtn.title = 'Smazat';
        delBtn.onclick = async () => {
            if (await showConfirm(`Smazat produkt "<b>${p.name}</b>"?`)) {
                state.products.splice(idx, 1);
                saveData();
                renderSettingsProducts();
                renderMainScreen();
            }
        };

        actions.appendChild(editBtn);
        actions.appendChild(copyBtn);
        actions.appendChild(delBtn);
        tdAct.appendChild(actions);

        tr.appendChild(tdName);
        tr.appendChild(tdPrice);
        tr.appendChild(tdCat);
        tr.appendChild(tdVat);
        tr.appendChild(tdAct);

        tbody.appendChild(tr);
    });

    table.appendChild(thead);
    table.appendChild(tbody);
    scroll.appendChild(table);
    card.appendChild(scroll);
    host.appendChild(card);
}


function applyColorPreview(selectEl){
    if(!selectEl) return;
    const v = selectEl.value;
    selectEl.style.backgroundColor = v;
    selectEl.style.color = (v==='#000000' || v==='#34495e') ? 'white' : 'black';
}
