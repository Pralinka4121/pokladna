// ==========================================================
// ADMIN: Produkty - editor (modal)
// ==========================================================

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
                // Zobrazit na hlavní straně (tlačítko "Výběr")
                showOnMain: true,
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
                p.showOnMain = (typeof p.showOnMain === 'undefined') ? true : !!p.showOnMain;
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
    // pokud starý produkt nemá flag, defaultně true
    if(typeof p.showOnMain === 'undefined') p.showOnMain = true;
    const som = document.getElementById('prod-edit-showonmain');
    if(som) som.checked = !!p.showOnMain;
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
    const showOnMain = !!(document.getElementById('prod-edit-showonmain') && document.getElementById('prod-edit-showonmain').checked);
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
        const oldCategory = p.category;

        p.name = name;
        p.price = price;
        p.vatRate = vatRate;
        p.category = category;
        // Důležité: NEŠAHÁME na p.order (rozložení tlačítek) – to je řízené drag&drop na hlavní obrazovce.
        p.plu = plu;
        p.ean = ean;
        p.color = color;
        p.visible = visible;
        p.showOnMain = showOnMain;
        p.openPrice = openPrice;
        p.hasDefaultQty = hasDefaultQty;
        p.defaultQtyAmount = defaultQtyAmount;
        p.image = image;

        // Pokud se změnila kategorie, musíme zajistit, že order je unikátní v nové kategorii.
        // Jinak by se produkt mohl "ztratit" (kolize order v rámci zobrazení kategorie).
        if(String(oldCategory || '') !== String(category || '')){
            p.order = normalizeProductOrder(p.order, editingProductIndex, category);
        }

        // Pojistka: orderMain musí existovat a být unikátní napříč produkty.
        // (Rozložení ve "Výběru" je oddělené od kategorií.)
        p.orderMain = normalizeMainOrder(p.orderMain, editingProductIndex);
    } else {
        const newId = generateUniqueProductId();
        // Nový produkt umístíme do první volné pozice v mřížce
        const order = normalizeProductOrder(NaN, null, category);
        state.products.push({
            id: newId,
            name,
            plu,
            ean,
            price,
            vatRate,
            category,
            order,
            // Rozmístění ve "Výběru" (hlavní obrazovka)
            orderMain: normalizeMainOrder(NaN, null),
            visible,
            showOnMain,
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
