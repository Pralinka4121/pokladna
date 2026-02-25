// Kategorie – vytaženo z původního products_settings.js (rozdělení souborů)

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
        if (state.activeCategory === oldName) {
            state.activeCategory = newName;
            state.activePage = 0;
        }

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
    if (state.activeCategory === cat) {
        state.activeCategory = 'Vše';
        state.activePage = 0;
    }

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
