// --- PRODUKTY A KATEGORIE (OPRAVENO) ---

let productsSortMode = 'plu'; // 'plu' nebo 'name'
let productsImportQueue = { newItems: [], dupItems: [] };

// Editor produktu (modal)
let editingProductIndex = null; // index ve state.products, nebo null pro nový
// Při kopírování produktu si sem uložíme předvyplněná data pro nový produkt
let productEditorDraft = null;

// Wrapper pro tlačítko „Upravit“ ve výpisu
function openEditProduct(index){
    openProductEditor(index);
}

// Otevře editor jako "nový produkt" s předvyplněnými hodnotami (např. kopie)
function openProductEditorWithDraft(draft){
    productEditorDraft = draft || null;
    openProductEditor(null);
}

// Vytvoří kopii produktu (vyplní editor) – PLU a EAN necháme prázdné kvůli jedinečnosti
function copyProductCard(index){
    const src = state.products && state.products[index];
    if(!src || src.isSpacer) return;

    // deep clone (kvůli image / nested polím)
    const clone = JSON.parse(JSON.stringify(src));
    clone.id = null;
    clone.name = (clone.name || '').trim() ? ((clone.name || '').trim() + ' (kopie)') : 'Nový produkt (kopie)';
    // PLU/EAN musí být unikátní → necháme vyplnit uživatelem
    clone.plu = '';
    clone.ean = '';
    // layout pozice se u nového produktu přidělí automaticky (normalizeProductOrder)
    clone.order = 0;

    openProductEditorWithDraft(clone);
}

// Otevře editor produktu. Pokud index není číslo -> vytvoření nového.
function openProductEditor(index){
    const isEdit = (typeof index === 'number' && index >= 0);
    editingProductIndex = isEdit ? index : null;

    const modal = document.getElementById('modal-product-editor');
    if(!modal) return;

        let p;
        let isCopy = false;

        if(isEdit){
            p = state.products[index];
        } else {
            const base = {
                id: null,
                name: "",
                // PLU je samostatné pole (nemá nic společného s rozložením tlačítek)
                plu: "",
                ean: "",
                price: 0,
                vatRate: 21,
                category: (state.categories && state.categories[0]) ? state.categories[0] : "Ostatní",
                order: 0,
                visible: true,
                color: "#ffffff",
                image: null,
                hasDefaultQty: true,
                defaultQtyAmount: 1,
                openPrice: false
            };

            if(productEditorDraft){
                isCopy = true;
                // merge base + draft (draft má prioritu)
                p = Object.assign({}, base, productEditorDraft);

                // Normalize + defaulty
                p.id = null;
                p.name = (p.name || "").toString();
                p.plu = (p.plu ?? "").toString();
                p.ean = (p.ean ?? "").toString();
                p.price = (p.price ?? 0);
                p.vatRate = (p.vatRate ?? base.vatRate);
                p.category = (p.category || base.category);
                p.order = 0;
                p.visible = (p.visible !== false);
                p.color = (p.color || "#ffffff");
                p.image = (p.image || null);
                p.hasDefaultQty = (p.hasDefaultQty !== false);
                p.defaultQtyAmount = (p.defaultQtyAmount ?? 1);
                p.openPrice = !!p.openPrice;

                productEditorDraft = null;
            } else {
                p = base;
            }
        }

    // Naplnění selectů
    const catSel = document.getElementById('prod-edit-category');
    if(catSel){
        catSel.innerHTML = '';
        (state.categories || ["Ostatní"]).forEach(c=>{
            const opt = document.createElement('option');
            opt.value = c;
            opt.innerText = c;
            catSel.appendChild(opt);
        });
        if(!Array.from(catSel.options).some(o=>o.value===p.category)){
            const opt = document.createElement('option');
            opt.value = p.category;
            opt.innerText = p.category;
            catSel.appendChild(opt);
        }
        catSel.value = p.category;
    }

    const colorSel = document.getElementById('prod-edit-color');
    if(colorSel){
        colorSel.innerHTML = '';
        (predefinedColors || []).forEach(c=>{
            const opt = document.createElement('option');
            opt.value = c.value;
            opt.innerText = c.name;
            colorSel.appendChild(opt);
        });
        // pokud barva není v seznamu, přidáme ji
        if(p.color && !Array.from(colorSel.options).some(o=>o.value===p.color)){
            const opt = document.createElement('option');
            opt.value = p.color;
            opt.innerText = p.color;
            colorSel.appendChild(opt);
        }
        colorSel.value = p.color || "#ffffff";
        colorSel.onchange = () => applyColorPreview(colorSel);
        applyColorPreview(colorSel);
    }

    // Naplnění polí
    document.getElementById('prod-edit-title').innerText = isEdit ? `Upravit produkt` : (isCopy ? `Nový produkt (kopie)` : `Nový produkt`);
    document.getElementById('prod-edit-name').value = p.name || '';
    document.getElementById('prod-edit-price').value = (p.price ?? 0);
    document.getElementById('prod-edit-vat').value = String(p.vatRate ?? 0);
    // V UI je to stále políčko s ID "prod-edit-order", ale význam je PLU.
    document.getElementById('prod-edit-order').value = (p.plu ?? "");
    document.getElementById('prod-edit-ean').value = p.ean || '';
    document.getElementById('prod-edit-visible').checked = !!p.visible;
    document.getElementById('prod-edit-openprice').checked = !!p.openPrice;
    document.getElementById('prod-edit-hasqty').checked = !!p.hasDefaultQty;
    document.getElementById('prod-edit-qty').value = (p.defaultQtyAmount ?? 1);

    // Default množství – pokud není zaškrtnuto, pole zneaktivnit
    const qtyInput = document.getElementById('prod-edit-qty');
    const hasQty = document.getElementById('prod-edit-hasqty');
    if(hasQty && qtyInput){
        const syncQtyDisabled = () => {
            qtyInput.disabled = !hasQty.checked;
            qtyInput.style.opacity = hasQty.checked ? '1' : '0.6';
        };
        hasQty.onchange = syncQtyDisabled;
        syncQtyDisabled();
    }

    // Obrázek
    const imgArea = document.getElementById('prod-edit-image-area');
    if(imgArea) imgArea.dataset.pendingImage = '';
    renderProductImageEditor(p.image);
    // U nového produktu (včetně kopie) držíme obrázek v pendingImage, aby se uložil
    if(imgArea && editingProductIndex === null){
        imgArea.dataset.pendingImage = p.image ? String(p.image) : '';
    }

    // tlačítko smazat
    const delBtn = document.getElementById('prod-edit-delete-btn');
    if(delBtn){
        delBtn.style.display = isEdit ? 'inline-flex' : 'none';
    }

    modal.style.display = 'flex';
}

function renderProductImageEditor(currentImage){
    const area = document.getElementById('prod-edit-image-area');
    if(!area) return;
    area.innerHTML = '';
    if(currentImage){
        const img = document.createElement('img');
        img.src = currentImage;
        img.style.maxWidth = '120px';
        img.style.maxHeight = '120px';
        img.style.borderRadius = '12px';
        img.style.border = '1px solid #ddd';
        area.appendChild(img);

        const btn = document.createElement('button');
        btn.className = 'big-btn';
        btn.style.background = 'var(--danger)';
        btn.style.marginLeft = '12px';
        btn.innerText = 'Odstranit obrázek';
        btn.onclick = () => {
            if(editingProductIndex !== null){
                state.products[editingProductIndex].image = null;
            }
            // u nového produktu držíme jen v DOM, nastavíme na null
            area.dataset.pendingImage = '';
            renderProductImageEditor(null);
        };
        area.appendChild(btn);
    } else {
        const info = document.createElement('div');
        info.className = 'muted';
        info.innerText = 'Bez obrázku';
        area.appendChild(info);

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = () => handleProductImageUpload(input);
        area.appendChild(input);
    }
}

function handleProductImageUpload(input){
    const file = input.files && input.files[0];
    if(!file) return;

    const reader = new FileReader();
    reader.onload = function(e){
        const originalDataUrl = e.target.result;

        const img = new Image();
        img.onload = function(){
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            // lepší kvalita při zmenšování
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';

            const maxSize = 900; // místo 140!
            let w = img.width, h = img.height;

            const scale = Math.min(1, maxSize / Math.max(w, h));
            w = Math.round(w * scale);
            h = Math.round(h * scale);

            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(img, 0, 0, w, h);

            // zachovej typ, PNG nebude rozmazané jako JPEG (hlavně text/loga)
            let dataUrl;
            if ((file.type || '').toLowerCase() === 'image/png') {
                dataUrl = canvas.toDataURL('image/png'); // bezztrátové
            } else {
                dataUrl = canvas.toDataURL('image/jpeg', 0.92); // výrazně lepší než 0.75
            }

            const area = document.getElementById('prod-edit-image-area');
            if(area) area.dataset.pendingImage = dataUrl;

            renderProductImageEditor(dataUrl);
        };
        img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
}

function deleteProductFromModal(){
    if(editingProductIndex === null) return;
    const p = state.products[editingProductIndex];
    showConfirm(`Smazat produkt "<b>${p.name}</b>"?`).then(ok=>{
        if(!ok) return;
        state.products.splice(editingProductIndex, 1);
        saveData();
        closeModal('modal-product-editor');
        renderSettingsProducts();
        renderMainScreen();
    });
}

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
function normalizeProductOrder(desiredOrder, ignoreIndex){
    const cols = (state.settings && state.settings.gridCols) ? parseInt(state.settings.gridCols, 10) : 5;
    const rows = (state.settings && state.settings.gridRows) ? parseInt(state.settings.gridRows, 10) : 4;
    const totalSlots = Math.max(1, (cols || 5) * (rows || 4));

    // nasbíráme obsazené pozice napříč všemi produkty (aby při "Vše" nedocházelo ke kolizím)
    const used = new Set();
    (state.products || []).forEach((p, i) => {
        if (i === ignoreIndex) return;
        if (p && p.isSpacer) return;
        const o = parseInt(p.order, 10);
        if (!Number.isNaN(o)) used.add(o);
    });

    const desired = parseInt(desiredOrder, 10);
    const isBad = Number.isNaN(desired) || desired < 0 || desired >= totalSlots || used.has(desired);
    if (!isBad) return desired;

    // najdeme první volný slot v rozsahu mřížky
    for (let i = 0; i < totalSlots; i++) {
        if (!used.has(i)) return i;
    }
    // mřížka je plná – necháme alespoň nějakou hodnotu (produkt se nemusí zobrazit)
    return Math.max(0, desired);
}

function saveProductFromModal(){
    const name = (document.getElementById('prod-edit-name').value || '').trim();
    if(!name) return showAlert('Vyplňte název produktu.');

    const price = parseFloat(String(document.getElementById('prod-edit-price').value || '0').replace(',', '.')) || 0;
    const vatRate = parseFloat(String(document.getElementById('prod-edit-vat').value || '0').replace(',', '.')) || 0;
    const category = document.getElementById('prod-edit-category').value || 'Ostatní';
    // V UI zůstává input s ID "prod-edit-order", ale jeho význam je PLU.
    const plu = (document.getElementById('prod-edit-order').value || '').toString().trim();
    const ean = (document.getElementById('prod-edit-ean').value || '').trim();
    const color = document.getElementById('prod-edit-color').value || '#ffffff';
    const visible = !!document.getElementById('prod-edit-visible').checked;
    const openPrice = !!document.getElementById('prod-edit-openprice').checked;
    const hasDefaultQty = !!document.getElementById('prod-edit-hasqty').checked;
    const defaultQtyAmount = parseFloat(String(document.getElementById('prod-edit-qty').value || '1').replace(',', '.')) || 1;

    // duplicity
    const dup = isDuplicatePluOrEan(plu, ean, editingProductIndex);
    if(dup){
        return showAlert(`Nalezena duplicita: <b>${dup.field}</b> <b>${dup.value}</b> (existuje u produktu: <b>${dup.name}</b>).`);
    }

    const area = document.getElementById('prod-edit-image-area');
    const pendingImage = area ? (area.dataset.pendingImage || '') : '';
    const image = pendingImage || (editingProductIndex !== null ? (state.products[editingProductIndex].image || null) : null);

    if(editingProductIndex !== null){
        const p = state.products[editingProductIndex];
        // pojistka: produkt musí mít jedinečné ID
        if(p.id === null || p.id === undefined || p.id === ''){
            p.id = generateUniqueProductId();
        }
        p.name = name;
        p.price = price;
        p.vatRate = vatRate;
        p.category = category;
        // Důležité: NEŠAHÁME na p.order (rozložení tlačítek) – to je řízené drag&drop na hlavní obrazovce.
        p.plu = plu;
        p.ean = ean;
        p.color = color;
        p.visible = visible;
        p.openPrice = openPrice;
        p.hasDefaultQty = hasDefaultQty;
        p.defaultQtyAmount = defaultQtyAmount;
        p.image = image;
    } else {
        const newId = generateUniqueProductId();
        // Nový produkt umístíme do první volné pozice v mřížce
        const order = normalizeProductOrder(NaN, null);
        state.products.push({
            id: newId,
            name,
            plu,
            ean,
            price,
            vatRate,
            category,
            order,
            visible,
            color,
            image: image || null,
            hasDefaultQty,
            defaultQtyAmount,
            openPrice
        });
    }

    saveData();
    closeModal('modal-product-editor');
    renderSettingsProducts();
    renderMainScreen();
    showAlert('Produkt uložen.');
}
// (addNewCategory / renderSettingsCategories / deleteCategory jsou níže – v přehlednější podobě)

// --- KATEGORIE (moderní UI + úpravy názvu) ---
function addNewCategory() {
    // tlačítko v UI volá tuto funkci
    openCategoryModal('add');
}

function openCategoryModal(mode, index = null) {
    const modal = document.getElementById('modal-category-editor');
    const title = document.getElementById('cat-edit-title');
    const nameInp = document.getElementById('cat-edit-name');
    const idxInp = document.getElementById('cat-edit-index');
    const delBtn = document.getElementById('btn-cat-delete');

    if (!modal || !title || !nameInp || !idxInp || !delBtn) return;

    if (mode === 'edit' && index !== null) {
        title.innerText = 'Úprava kategorie';
        idxInp.value = String(index);
        nameInp.value = state.categories[index] || '';
        delBtn.style.display = 'block';
    } else {
        title.innerText = 'Nová kategorie';
        idxInp.value = '';
        nameInp.value = '';
        delBtn.style.display = 'none';
    }

    modal.style.display = 'flex';
    setTimeout(() => { nameInp.focus(); nameInp.select(); }, 50);
}

function renderSettingsCategories() {
    const list = document.getElementById('settings-categories-list');
    const search = (document.getElementById('settings-categories-search')?.value || '').toLowerCase().trim();

    // fallback pro staré HTML (když by někdo měl jinou verzi)
    const tbodyFallback = document.getElementById('settings-categories-body');

    const cats = (state.categories || []).filter(c => {
        if (!search) return true;
        return (c || '').toLowerCase().includes(search);
    });

    if (list) {
        list.innerHTML = '';
        if (cats.length === 0) {
            list.innerHTML = `<div class="empty-hint">Žádné kategorie.</div>`;
            return;
        }

        cats.forEach(catName => {
            const idx = state.categories.indexOf(catName);

            // počty produktů v kategorii
            const count = (state.products || []).filter(p => !p.isSpacer && p.category === catName).length;

            const row = document.createElement('div');
            row.className = 'cat-row-card';
            row.innerHTML = `
                <div class="cat-row-main">
                    <div class="cat-row-title">${escapeHtmlCat(catName)}</div>
                    <div class="cat-row-meta">${count} produktů</div>
                </div>
                <div class="cat-row-actions">
                    <button class="icon-btn" onclick="openCategoryModal('edit', ${idx})" title="Upravit">✏️</button>
                    <button class="icon-btn danger" onclick="deleteCategory(${idx})" title="Smazat">🗑️</button>
                </div>
            `;
            list.appendChild(row);
        });
        return;
    }

    // fallback: stará tabulka
    if (tbodyFallback) {
        tbodyFallback.innerHTML = '';
        cats.forEach((cat, idx) => {
            tbodyFallback.innerHTML += `<tr><td>${escapeHtmlCat(cat)}</td><td><button style="color:red" onclick="deleteCategory(${idx})">Smazat</button></td></tr>`;
        });
    }
}

function saveCategoryModal() {
    const nameInp = document.getElementById('cat-edit-name');
    const idxInp = document.getElementById('cat-edit-index');
    if (!nameInp || !idxInp) return;

    const newNameRaw = (nameInp.value || '').trim();
    if (!newNameRaw) return showAlert('Název kategorie je povinný.');

    const newName = newNameRaw; // zachováme velikost písmen, jen ořízneme mezery
    const editIndexStr = (idxInp.value || '').trim();
    const isEdit = editIndexStr !== '';
    const editIndex = isEdit ? parseInt(editIndexStr, 10) : null;

    // duplicita
    const exists = (state.categories || []).some((c, i) => {
        if (isEdit && i === editIndex) return false;
        return (c || '').trim().toLowerCase() === newName.toLowerCase();
    });
    if (exists) return showAlert('Duplicitní název kategorie.');

    if (isEdit && editIndex !== null && state.categories[editIndex] != null) {
        const oldName = state.categories[editIndex];

        // přejmenuj v seznamu kategorií
        state.categories[editIndex] = newName;

        // přejmenuj u produktů
        (state.products || []).forEach(p => {
            if (!p || p.isSpacer) return;
            if (p.category === oldName) p.category = newName;
        });

        // pokud je aktivní kategorie právě ta přejmenovaná
        if (state.activeCategory === oldName) state.activeCategory = newName;

        saveData();
        renderSettingsCategories();
        renderSettingsProducts();
        renderMainScreen();
        closeModal('modal-category-editor');
        showAlert('Kategorie upravena.');
        return;
    }

    // add
    state.categories = state.categories || [];
    state.categories.push(newName);
    saveData();
    renderSettingsCategories();
    renderSettingsProducts();
    renderMainScreen();
    closeModal('modal-category-editor');
    showAlert('Kategorie přidána.');
}

async function deleteCategory(idx) {
    const cat = state.categories?.[idx];
    if (!cat) return;

    // kolik produktů to používá
    const usedBy = (state.products || []).filter(p => !p.isSpacer && p.category === cat);
    if (usedBy.length > 0) {
        const ok = await showConfirm(`Kategorie <b>${escapeHtmlCat(cat)}</b> je přiřazena u <b>${usedBy.length}</b> produktů.<br><br>Smazat kategorii a přesunout tyto produkty do „Ostatní“?`);
        if (!ok) return;

        // zajistit existenci Ostatní
        if (!state.categories.some(c => (c || '').toLowerCase() === 'ostatní')) {
            state.categories.push('Ostatní');
        }
        const target = state.categories.find(c => (c || '').toLowerCase() === 'ostatní') || 'Ostatní';
        usedBy.forEach(p => p.category = target);
    } else {
        const ok = await showConfirm(`Smazat kategorii <b>${escapeHtmlCat(cat)}</b>?`);
        if (!ok) return;
    }

    state.categories.splice(idx, 1);

    // pokud je aktivní kategorie smazaná, přepni na Vše
    if (state.activeCategory === cat) state.activeCategory = 'Vše';

    saveData();
    renderSettingsCategories();
    renderSettingsProducts();
    renderMainScreen();
}

function deleteCategoryFromModal() {
    const idxInp = document.getElementById('cat-edit-index');
    if (!idxInp) return;
    const idx = parseInt(idxInp.value, 10);
    closeModal('modal-category-editor');
    deleteCategory(idx);
}

function escapeHtmlCat(str) {
    return String(str ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}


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

    // naplnit filtr kategorií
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

    const list = document.getElementById('settings-products-list');
    if (!list) return;
    list.innerHTML = '';

    let rows = state.products.filter(p => !p.isSpacer);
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

    rows.forEach(p => {
        const idx = state.products.findIndex(x => x.id === p.id);
        const div = document.createElement('div');
        div.className = 'product-card-row';

        const left = document.createElement('div');
        left.className = 'p-left';

        const title = document.createElement('div');
        title.className = 'p-title';
        title.innerText = p.name || "(bez názvu)";
        left.appendChild(title);

        const meta = document.createElement('div');
        meta.className = 'p-meta';

        meta.innerHTML = `
          <span class="p-pill">${p.openPrice ? 'Volná cena' : (p.price ?? 0) + ' Kč'}</span>
          <span class="p-pill">${p.category || 'Kategorie'}</span>
          <span class="p-pill">PLU ${((p.plu ?? '') + '').trim() || '-'}</span>
          ${p.ean ? `<span class="p-pill">EAN ${p.ean}</span>` : ``}
          <span class="p-pill">DPH ${p.vatRate ?? 0}%</span>
          ${p.visible ? `<span class="p-pill ok">Viditelné</span>` : `<span class="p-pill warn">Skryté</span>`}
	        `;
        left.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'p-actions';
        const editBtn = document.createElement('button');
        editBtn.className = 'icon-btn edit';
        editBtn.title = 'Upravit';
        editBtn.onclick = () => openEditProduct(idx);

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

        const copyBtn = document.createElement('button');
        copyBtn.className = 'icon-btn copy';
        copyBtn.title = 'Kopírovat';
        copyBtn.onclick = () => copyProductCard(idx);

        actions.appendChild(editBtn);
        actions.appendChild(copyBtn);
        actions.appendChild(delBtn);

        div.appendChild(left);
        div.appendChild(actions);
        list.appendChild(div);
    });
}

function applyColorPreview(selectEl){
    if(!selectEl) return;
    const v = selectEl.value;
    selectEl.style.backgroundColor = v;
    selectEl.style.color = (v==='#000000' || v==='#34495e') ? 'white' : 'black';
}




function exportProductsToCSV(){
    const rows = state.products.filter(p => !p.isSpacer);
    if(!rows.length) return showAlert("Žádné produkty k exportu.");
    const header = ["PLU","Nazev","EAN","Cena","DPH","Kategorie","Barva","Viditelne","VolnaCena","MaDefaultMnozstvi","DefaultMnozstvi"];
    let csv = "\uFEFF" + header.join(";") + "\r\n";
    rows.forEach(p=>{
        const line = [
            ((p.plu ?? '') + '').trim(),
            (p.name||"").replace(/;/g, ","),
            p.ean || "",
            p.price ?? 0,
            p.vatRate ?? 0,
            p.category || "",
            p.color || "",
            p.visible ? 1 : 0,
            p.openPrice ? 1 : 0,
            p.hasDefaultQty ? 1 : 0,
            p.defaultQtyAmount ?? 1
        ].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(";");
        csv += line + "\r\n";
    });
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    a.download=`produkty_export_${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

function triggerImportProducts(){
    const inp = document.getElementById('products-import-file');
    if(inp) inp.click();
}

function handleProductsImport(input){
    const file=input.files && input.files[0];
    if(!file) return;
    const reader=new FileReader();
    reader.onload = (e)=> {
        try{
            const text = e.target.result;
            previewProductsImport(text);
        }catch(err){
            console.error(err);
            showAlert("Import se nezdařil (neplatný soubor).");
        }finally{
            input.value='';
        }
    };
    reader.readAsText(file, 'utf-8');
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

function previewProductsImport(csvText){
    const lines = csvText.split(/\r\n|\n/).filter(l=>l.trim().length>0);
    if(!lines.length) return showAlert("Soubor je prázdný.");
    const delim = (lines[0].includes(";") ? ";" : ",");
    let start=0;
    const head = parseCSVLine(lines[0], delim).map(h=>h.toLowerCase());
    const hasHeader = head.includes("plu") || head.includes("nazev") || head.includes("ean");
    if(hasHeader) start=1;

    const existingPLU = new Set(state.products.filter(p=>!p.isSpacer).map(p=>String(p.plu??"").trim()).filter(Boolean));
    const existingEAN = new Set(state.products.filter(p=>!p.isSpacer).map(p=>normalizeEAN(p.ean)).filter(Boolean));

    const seenPLU = new Set();
    const seenEAN = new Set();

    const newItems=[];
    const dupItems=[];

    for(let i=start;i<lines.length;i++){
        const cols = parseCSVLine(lines[i], delim);
        if(cols.length < 2) continue;
        const plu = String(cols[0]).replace(/^"|"$/g,"").trim();
        const name = String(cols[1]).replace(/^"|"$/g,"").trim();
        const ean = normalizeEAN(String(cols[2]||"").replace(/^"|"$/g,""));
        const price = parseFloat(String(cols[3]||"0").replace(",", ".")) || 0;
        const vatRate = parseFloat(String(cols[4]||"0").replace(",", ".")) || 0;
        const category = String(cols[5]||"").replace(/^"|"$/g,"").trim() || ((state.categories||[])[0]||"Ostatní");
        const color = String(cols[6]||"").replace(/^"|"$/g,"").trim() || "#ffffff";
        const visible = String(cols[7]||"1").trim() !== "0";
        const openPrice = String(cols[8]||"0").trim() === "1";
        const hasDefaultQty = String(cols[9]||"1").trim() !== "0";
        const defaultQtyAmount = parseFloat(String(cols[10]||"1").replace(",", ".")) || 1;

        if(!name) continue;

        let reason = "";
        if(plu && (existingPLU.has(plu) || seenPLU.has(plu))) reason = `Duplicitní PLU ${plu}`;
        if(!reason && ean && (existingEAN.has(ean) || seenEAN.has(ean))) reason = `Duplicitní EAN ${ean}`;

        const item = { plu, name, ean, price, vatRate, category, color, visible, openPrice, hasDefaultQty, defaultQtyAmount };

        if(reason){
            dupItems.push({ reason, ...item });
        }else{
            newItems.push(item);
            if(plu) seenPLU.add(plu);
            if(ean) seenEAN.add(ean);
        }
    }

    productsImportQueue = { newItems, dupItems };

    // render preview modal
    const sumEl = document.getElementById('products-import-summary');
    if(sumEl){
        sumEl.innerHTML = `Nové: <b>${newItems.length}</b> | Duplicitní: <b>${dupItems.length}</b>`;
    }
    const nb = document.getElementById('products-import-new-body');
    const db = document.getElementById('products-import-dup-body');
    if(nb){ nb.innerHTML = ""; newItems.slice(0,500).forEach(it=>{
        const tr=document.createElement('tr');
        tr.innerHTML = `<td>${it.plu||""}</td><td>${it.name}</td><td>${it.ean||""}</td><td>${it.price}</td><td>${it.category}</td>`;
        nb.appendChild(tr);
    });}
    if(db){ db.innerHTML=""; dupItems.slice(0,500).forEach(it=>{
        const tr=document.createElement('tr');
        tr.innerHTML = `<td style="color:var(--danger); font-weight:700;">${it.reason}</td><td>${it.plu||""}</td><td>${it.name}</td><td>${it.ean||""}</td>`;
        db.appendChild(tr);
    });}

    document.getElementById('modal-products-import-preview').style.display='flex';
}

function confirmProductsImport(){
    const items = productsImportQueue.newItems || [];
    if(!items.length){
        closeModal('modal-products-import-preview');
        return showAlert("Není nic nového k importu.");
    }
    // append as new products
    let maxId = state.products.length ? Math.max(...state.products.map(p=>p.id||0)) : 0;
    items.forEach((it, k)=>{
        // Pozice v mřížce bereme automaticky (první volné místo), PLU je samostatné pole
        const order = normalizeProductOrder(NaN, null);
        const newProd = {
            id: maxId + 1 + k,
            name: it.name,
            plu: (it.plu || '').toString().trim(),
            ean: it.ean || "",
            price: it.price,
            vatRate: it.vatRate,
            category: it.category,
            order,
            visible: !!it.visible,
            color: it.color || "#ffffff",
            image: null,
            hasDefaultQty: !!it.hasDefaultQty,
            defaultQtyAmount: it.defaultQtyAmount,
            openPrice: !!it.openPrice
        };
        state.products.push(newProd);
    });
    saveData();
    closeModal('modal-products-import-preview');
    renderSettingsProducts();
    renderMainScreen();
    showAlert(`Import hotov. Načteno nových produktů: <b>${items.length}</b>.`);
}

