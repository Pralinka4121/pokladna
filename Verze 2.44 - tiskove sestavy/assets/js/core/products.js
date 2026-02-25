function toggleEditMode() { 
    isEditMode = !isEditMode; 
    const btn = document.getElementById('edit-layout-btn');
    if(btn) {
        btn.innerText = isEditMode ? '🔓 Odemčeno' : '🔒 Zamčeno';
        btn.className = `edit-btn ${isEditMode ? 'on' : 'off'}`;
    }
    renderMainScreen(); 
}

// =============================================
// Layout order helpers
// - Každá kategorie má vlastní rozmístění (p.order)
// - Hlavní obrazovka "Výběr" má vlastní rozmístění (p.orderMain)
// =============================================
function _posIsSelectionView(){
    return ((state.activeCategory || 'Vše') === 'Vše');
}

function _posGetLayoutOrder(p){
    if(!p) return 0;
    // Spacer je globální (rezervuje prázdné místo napříč obrazovkami)
    if(!!p.isSpacer) return parseInt(p.order, 10) || 0;

    if(_posIsSelectionView()){
        // Výběr: preferuj orderMain, fallback na order (migrace)
        const v = (p.orderMain !== undefined && p.orderMain !== null) ? p.orderMain : p.order;
        const n = parseInt(v, 10);
        return Number.isFinite(n) ? n : 0;
    }
    const n = parseInt(p.order, 10);
    return Number.isFinite(n) ? n : 0;
}

function _posSetLayoutOrder(p, newOrder){
    if(!p || !Number.isFinite(+newOrder)) return;
    const n = parseInt(newOrder, 10);
    if(!Number.isFinite(n)) return;

    if(!!p.isSpacer){
        p.order = n;
        return;
    }

    if(_posIsSelectionView()){
        p.orderMain = n;
    }else{
        p.order = n;
    }
}

function _posFindOccupantByOrder(order, ignoreId){
    const ord = parseInt(order, 10);
    if(!Number.isFinite(ord)) return null;
    const ignore = (ignoreId !== undefined && ignoreId !== null) ? String(ignoreId) : null;

    if(_posIsSelectionView()){
        // Výběr = jen viditelné + showOnMain
        return (state.products || []).find(p => {
            if(!p) return false;
            if(ignore && String(p.id) === ignore) return false;
            if(!!p.isSpacer) return false;
            if(!p.visible) return false;
            if(!p.showOnMain) return false;
            return _posGetLayoutOrder(p) === ord;
        }) || null;
    }

    const cat = state.activeCategory;
    return (state.products || []).find(p => {
        if(!p) return false;
        if(ignore && String(p.id) === ignore) return false;
        if(!!p.isSpacer) return false;
        if(!p.visible) return false;
        if(p.category !== cat) return false;
        // v kategorii používáme p.order
        const n = parseInt(p.order, 10);
        return Number.isFinite(n) && n === ord;
    }) || null;
}

function _posRemoveFromLayout(productId){
    try{
        const p = (state.products || []).find(x => x && String(x.id) === String(productId));
        if(!p) return;
        if(!!p.isSpacer) return;

        if(_posIsSelectionView()){
            // Odstranit z "Výběru" = odškrtnout "Zobrazit na hlavní straně"
            p.showOnMain = false;
        }else{
            // Odstranit z kategorie na POS = odškrtnout "Viditelné v pokladně"
            p.visible = false;
        }

        saveData();
        renderMainScreen();
    }catch(err){
        console.error(err);
    }
}

// ----------------------------------------------------------
// Přidání produktu do prázdné pozice (klik na "+" v edit módu)
// ----------------------------------------------------------
let _slotPickerTargetOrder = null;
let _slotPickerCandidates = [];

function openSlotPicker(targetOrder){
    try{
        _slotPickerTargetOrder = parseInt(targetOrder, 10);
        if(!Number.isFinite(_slotPickerTargetOrder)) return;

        const modal = document.getElementById('modal-slot-picker');
        if(!modal) return;

        // kandidáti podle aktivní kategorie
        const activeCat = state.activeCategory || 'Vše';
        if(activeCat === 'Vše'){
            // Výběr: dovolíme vybrat z libovolných viditelných produktů
            _slotPickerCandidates = (state.products || []).filter(p => p && !p.isSpacer && p.visible);
        }else{
            _slotPickerCandidates = (state.products || []).filter(p => p && !p.isSpacer && p.visible && p.category === activeCat);
        }

        // řazení pro pohodlný výběr
        _slotPickerCandidates.sort((a,b)=> (a.name||'').localeCompare((b.name||''), 'cs', { sensitivity: 'base' }));

        const title = document.getElementById('slot-picker-title');
        if(title){
            title.textContent = (activeCat === 'Vše') ? 'Přidat produkt do Výběru' : `Přidat produkt (${activeCat})`;
        }

        const search = document.getElementById('slot-picker-search');
        if(search) search.value = '';
        renderSlotPickerList('');

        modal.style.display = 'flex';
        if(search){
            setTimeout(()=>{ try{ search.focus(); }catch(_){} }, 50);
        }
    }catch(err){
        console.error(err);
    }
}

function renderSlotPickerList(q){
    const list = document.getElementById('slot-picker-list');
    if(!list) return;

    const query = (q||'').toString().trim().toLowerCase();
    let items = _slotPickerCandidates || [];
    if(query){
        items = items.filter(p => {
            const name = (p.name || '').toString().toLowerCase();
            const plu = (p.plu || '').toString().toLowerCase();
            const ean = (p.ean || '').toString().toLowerCase();
            return name.includes(query) || plu.includes(query) || ean.includes(query);
        });
    }

    list.innerHTML = '';
    if(!items.length){
        const empty = document.createElement('div');
        empty.className = 'muted';
        empty.style.padding = '10px 4px';
        empty.textContent = 'Nenalezeny žádné produkty.';
        list.appendChild(empty);
        return;
    }

    // bezpečnost: nerenďrujeme nekonečně dlouhé seznamy
    items.slice(0, 400).forEach(p => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slot-picker-item';
        btn.onclick = () => slotPickerSelectProduct(p.id);

        const left = document.createElement('div');
        left.className = 'slot-left';

        const name = document.createElement('div');
        name.className = 'slot-name';
        name.textContent = p.name || '';
        left.appendChild(name);

        const meta = document.createElement('div');
        meta.className = 'slot-meta';
        const priceTxt = p.openPrice ? 'Volná cena' : ((p.price ?? 0) + ' Kč');
        meta.appendChild(document.createTextNode(`${p.category || ''} • ${priceTxt}`));
        if(!!p.showOnMain){
            const badge = document.createElement('span');
            badge.className = 'slot-picker-badge';
            badge.textContent = 'Výběr';
            meta.appendChild(badge);
        }
        left.appendChild(meta);

        const right = document.createElement('div');
        right.className = 'slot-right';
        right.textContent = (p.vatRate !== undefined && p.vatRate !== null) ? `${p.vatRate}%` : '';

        btn.appendChild(left);
        btn.appendChild(right);

        list.appendChild(btn);
    });
}

function slotPickerSelectProduct(productId){
    try{
        const targetOrder = _slotPickerTargetOrder;
        if(!Number.isFinite(targetOrder)) return;
        const prod = (state.products || []).find(p => p && p.id == productId);
        if(!prod) return;

        // Pokud přidáváme do "Výběru" (hlavní stránka), automaticky to zapneme.
        const isSelection = ((state.activeCategory || 'Vše') === 'Vše');
        if(isSelection){
            prod.showOnMain = true;
        }

        const oldOrder = _posGetLayoutOrder(prod);

        // Pokud je cílová pozice obsazená jiným produktem (v rámci stejného pohledu), prohodíme.
        const occ = _posFindOccupantByOrder(targetOrder, prod.id);
        if(occ && Number.isFinite(oldOrder)){
            _posSetLayoutOrder(occ, oldOrder);
        }

        _posSetLayoutOrder(prod, targetOrder);
        saveData();
        closeModal('modal-slot-picker');
        renderMainScreen();
    }catch(err){
        console.error(err);
    }
}

function renderMainScreen() { 
    const grid = document.getElementById('product-grid'); 
    if (!grid) return;

    if(typeof state.activePage !== 'number' || !Number.isFinite(state.activePage)) state.activePage = 0;

    // Načtení nastavení mřížky
    const cols = state.settings.gridCols || 5;
    const rows = state.settings.gridRows || 4;
    const totalSlots = cols * rows;

    // Nastavení CSS mřížky
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    grid.style.gridAutoRows = ``; // řádky řídí gridTemplateRows

    // Vykreslení kategorií
    const catBar = document.getElementById('category-bar'); 
    if(catBar) {
        const usedCats = new Set(state.products.filter(p=>p.visible).map(p=>p.category));
        const cats = ["Vše", ...state.categories.filter(c=>usedCats.has(c))];

        // Pokud je aktivní kategorie mimo dostupné (např. dříve vybraná, ale už nemá viditelné produkty),
        // přepneme bezpečně na "Vše" – jinak se na hlavní obrazovce nezobrazí žádná tlačítka.
        if(state.activeCategory !== 'Vše' && !cats.includes(state.activeCategory)) {
            state.activeCategory = 'Vše';
            state.activePage = 0;
        }

        catBar.innerHTML = '';
        cats.forEach(c => { 
            const b = document.createElement('button'); 
            b.className = `cat-btn ${state.activeCategory===c?'active':''}`; 
            // "Vše" na hlavní obrazovce používáme jako "Výběr" (featured)
            b.innerText = (c === 'Vše') ? 'Výběr' : c; 
            b.onclick=()=>{state.activeCategory=c; state.activePage=0; renderMainScreen()}; 
            catBar.appendChild(b); 
        });
    }

    grid.innerHTML = ''; 
    
    // Filtrování produktů pro aktuální kategorii
    // Pozn.: "Vše" na POS = "Výběr" (zobrazení jen produktů se showOnMain)
    const filteredProducts = (state.products || []).filter(p => {
        if(!p) return false;
        if(p.isSpacer) return true;
        if(!p.visible) return false;

        if(state.activeCategory === 'Vše'){
            // Výběr: jen označené produkty
            return !!p.showOnMain;
        }
        return p.category === state.activeCategory;
    });

    // ----------------------------------------
    // Stránkování (pokud produktů > mřížka)
    // ----------------------------------------
    let maxOrder = 0;
    filteredProducts.forEach(p => {
        const o = _posGetLayoutOrder(p);
        if(Number.isFinite(o) && o > maxOrder) maxOrder = o;
    });
    const pageCount = Math.max(1, Math.floor(maxOrder / totalSlots) + 1);
    if(state.activePage < 0) state.activePage = 0;
    if(state.activePage >= pageCount) state.activePage = pageCount - 1;
    const pageStart = state.activePage * totalSlots;

    const pageControls = document.getElementById('page-controls');
    if(pageControls){
        pageControls.innerHTML = '';
        if(pageCount > 1){
            pageControls.style.display = 'flex';

            const prev = document.createElement('button');
            prev.className = 'page-btn';
            prev.type = 'button';
            prev.innerText = '◀';
            prev.disabled = (state.activePage <= 0);
            prev.onclick = ()=>{ state.activePage = Math.max(0, state.activePage - 1); renderMainScreen(); };

            const ind = document.createElement('div');
            ind.className = 'page-indicator';
            ind.textContent = `${state.activePage + 1}/${pageCount}`;

            const next = document.createElement('button');
            next.className = 'page-btn';
            next.type = 'button';
            next.innerText = '▶';
            next.disabled = (state.activePage >= pageCount - 1);
            next.onclick = ()=>{ state.activePage = Math.min(pageCount - 1, state.activePage + 1); renderMainScreen(); };

            pageControls.appendChild(prev);
            pageControls.appendChild(ind);
            pageControls.appendChild(next);
        }else{
            pageControls.style.display = 'none';
        }
    }

    // Vytvoření mapy pozic (POZOR: "order" = pozice v mřížce, PLU je samostatné pole)
    const productMap = {};
    // order držíme jako pozici v mřížce – používáme integer, aby seděl s indexem slotu (0..totalSlots-1)
    filteredProducts.forEach(p => {
        const ord = _posGetLayoutOrder(p);
        if(Number.isFinite(ord)) productMap[ord] = p;
    });

    // VYKRESLENÍ KOMPLETNÍ MŘÍŽKY (stránkovaná podle pageStart)
    for (let i = 0; i < totalSlots; i++) {
        const ord = pageStart + i;
        const p = productMap[ord];
        if (p) {
            // Pokud je na pozici produkt, vykreslíme ho
            grid.appendChild(createProductCard(p));
        } else {
            // Pokud je pozice prázdná, vykreslíme neviditelný slot
            const emptySlot = document.createElement('div');
            
            if (isEditMode) {
                // V editačním módu je to viditelná Drop-zóna
                emptySlot.className = 'product-card drop-zone';
                emptySlot.innerHTML = `<span style="opacity:0.1; font-size:2rem;">+</span>`;
                emptySlot.dataset.order = ord;
                emptySlot.addEventListener('dragover', (e) => e.preventDefault());
                emptySlot.addEventListener('dragenter', function() { this.classList.add('drag-over'); });
                emptySlot.addEventListener('dragleave', function() { this.classList.remove('drag-over'); });
                emptySlot.addEventListener('drop', handleDropOnEmpty);

                // Klik na "+" otevře výběr produktu pro tuto pozici
                emptySlot.addEventListener('click', () => openSlotPicker(ord));
            } else {
                // V zamčeném módu je to úplně prázdný, neklikatelný prostor
                emptySlot.style.visibility = 'hidden'; 
                emptySlot.style.pointerEvents = 'none';
            }
            grid.appendChild(emptySlot);
        }
    }
}

function createProductCard(p) {
    const el = document.createElement('div'); 
    el.className = `product-card ${p.isSpacer ? 'spacer' : ''}`; 
    el.dataset.id = p.id;

    if(!p.isSpacer) { 
        el.style.backgroundColor = p.color || '#ffffff'; 
        const isDark = (p.color === '#000000' || p.color === '#34495e');
        el.style.color = isDark ? 'white' : 'black';
        el.innerHTML = (p.image ? `<div class="prod-img-container"><img src="${p.image}" class="prod-img-element"></div>` : '') + 
                       `<div class="prod-content"><div class="prod-name">${p.name}</div><div class="prod-price">${p.openPrice ? 'Volná' : p.price + ' Kč'}</div></div>`;
    }

    if(isEditMode) { 
        el.classList.add('draggable'); 
        el.draggable = true; 
        el.addEventListener('dragstart', function(e) { 
            window.draggedId = this.dataset.id; 
            this.classList.add('dragging'); 
        }); 
        el.addEventListener('dragover', (e) => e.preventDefault()); 
        el.addEventListener('drop', handleDropOnProduct); 
        el.addEventListener('dragenter', function() { this.classList.add('drag-over'); }); 
        el.addEventListener('dragleave', function() { this.classList.remove('drag-over'); }); 

        // --- ODSTRANIT (jen v edit módu) ---
        if(!p.isSpacer){
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'pos-remove-btn';
            rm.title = 'Odstranit';
            rm.setAttribute('aria-label', 'Odstranit');
            rm.innerHTML = '🗑';
            // Nechceme, aby klik na remove spustil drag
            rm.addEventListener('pointerdown', (e)=>{ e.preventDefault(); e.stopPropagation(); });
            rm.addEventListener('click', (e)=>{ e.preventDefault(); e.stopPropagation(); _posRemoveFromLayout(p.id); });
            el.appendChild(rm);
        }

        // --- TOUCH/PEN podpora (HTML drag&drop na dotyku nefunguje spolehlivě) ---
        // Řešení: vlastní "drag" přes Pointer Events.
        el.addEventListener('pointerdown', (e) => _posTouchDragStart(e, el));
    } else if(!p.isSpacer) { 
        el.onclick = () => addToCart(p.id); 
    }
    return el;
}

// =============================================
// TOUCH DRAG (Pointer Events) – produkty v mřížce
// =============================================
const _posTouchDrag = {
    active: false,
    pointerId: null,
    sourceEl: null,
    sourceId: null,
    lastOver: null
};

let _posTouchDragInitDone = false;

function _posEnsureTouchDragHandlers() {
    if (_posTouchDragInitDone) return;
    _posTouchDragInitDone = true;

    // Globální posluchače – běží jen když je aktivní drag.
    document.addEventListener('pointermove', _posTouchDragMove, { passive: false });
    document.addEventListener('pointerup', _posTouchDragEnd, { passive: false });
    document.addEventListener('pointercancel', _posTouchDragEnd, { passive: false });
}

function _posTouchDragStart(e, el) {
    try {
        if (!isEditMode) return;
        // necháme myš na původním HTML drag&drop (funguje dobře)
        if (!(e.pointerType === 'touch' || e.pointerType === 'pen')) return;

        _posEnsureTouchDragHandlers();

        e.preventDefault();

        _posTouchDrag.active = true;
        _posTouchDrag.pointerId = e.pointerId;
        _posTouchDrag.sourceEl = el;
        _posTouchDrag.sourceId = el.dataset.id;
        window.draggedId = el.dataset.id;

        el.classList.add('dragging');
        // aby nám pohyb ne"utekl" mimo element
        if (typeof el.setPointerCapture === 'function') {
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
        }
    } catch (err) {
        console.error(err);
    }
}

function _posFindDropTargetFromPoint(x, y) {
    let el = document.elementFromPoint(x, y);
    while (el && el !== document.body) {
        if (el.classList && (el.classList.contains('product-card') || el.classList.contains('drop-zone'))) {
            return el;
        }
        el = el.parentElement;
    }
    return null;
}

function _posSetOverTarget(target) {
    if (_posTouchDrag.lastOver && _posTouchDrag.lastOver !== target) {
        try { _posTouchDrag.lastOver.classList.remove('drag-over'); } catch (_) {}
    }
    _posTouchDrag.lastOver = target;
    if (target) {
        try { target.classList.add('drag-over'); } catch (_) {}
    }
}

function _posTouchDragMove(e) {
    if (!_posTouchDrag.active) return;
    if (_posTouchDrag.pointerId !== null && e.pointerId !== _posTouchDrag.pointerId) return;

    // zablokujeme scroll/pan během přesunu
    e.preventDefault();

    const target = _posFindDropTargetFromPoint(e.clientX, e.clientY);

    // Neoznačuj jako cíl sám sebe
    if (target && target.dataset && target.dataset.id && _posTouchDrag.sourceId && target.dataset.id === _posTouchDrag.sourceId) {
        _posSetOverTarget(null);
        return;
    }

    _posSetOverTarget(target);
}

function _posTouchDragEnd(e) {
    if (!_posTouchDrag.active) return;
    if (_posTouchDrag.pointerId !== null && e.pointerId !== _posTouchDrag.pointerId) return;

    e.preventDefault();

    const sourceEl = _posTouchDrag.sourceEl;
    const over = _posTouchDrag.lastOver;

    // cleanup vizuál
    if (sourceEl) {
        try { sourceEl.classList.remove('dragging'); } catch (_) {}
        if (typeof sourceEl.releasePointerCapture === 'function') {
            try { sourceEl.releasePointerCapture(e.pointerId); } catch (_) {}
        }
    }
    if (over) {
        try { over.classList.remove('drag-over'); } catch (_) {}
    }

    // zrušit state
    _posTouchDrag.active = false;
    _posTouchDrag.pointerId = null;
    _posTouchDrag.sourceEl = null;
    _posTouchDrag.sourceId = null;
    _posTouchDrag.lastOver = null;

    // Drop akce
    if (!over) return;

    // Pokud je cíl produkt, swap
    if (over.dataset && over.dataset.id) {
        try {
            handleDropOnProduct.call(over, { preventDefault: () => {} });
        } catch (err) {
            console.error(err);
        }
        return;
    }

    // Pokud je cíl prázdný slot
    if (over.dataset && over.dataset.order !== undefined) {
        try {
            handleDropOnEmpty.call(over, { preventDefault: () => {} });
        } catch (err) {
            console.error(err);
        }
    }
}

function handleDropOnProduct(e) { 
    e.preventDefault();
    this.classList.remove('drag-over');
    const targetId = this.dataset.id;
    if(window.draggedId == targetId) return;

    const source = state.products.find(p => p.id == window.draggedId);
    const target = state.products.find(p => p.id == targetId);

    if(source && target) {
        const sOrd = _posGetLayoutOrder(source);
        const tOrd = _posGetLayoutOrder(target);
        _posSetLayoutOrder(source, tOrd);
        _posSetLayoutOrder(target, sOrd);
        saveData();
        renderMainScreen();
    }
}

function handleDropOnEmpty(e) {
    e.preventDefault();
    this.classList.remove('drag-over');
    const newOrder = parseInt(this.dataset.order);
    const source = state.products.find(p => p.id == window.draggedId);
    
    if(!source || !Number.isFinite(newOrder)) return;

    // DŮLEŽITÉ: Rozmístění je oddělené:
    // - Výběr (hlavní) používá orderMain
    // - Kategorie používají order
    // a navíc NECHCEME prohazovat produkty mezi kategoriemi.
    const occ = _posFindOccupantByOrder(newOrder, source.id);
    if(occ){
        const temp = _posGetLayoutOrder(source);
        _posSetLayoutOrder(source, _posGetLayoutOrder(occ));
        _posSetLayoutOrder(occ, temp);
    }else{
        _posSetLayoutOrder(source, newOrder);
    }

    saveData();
    renderMainScreen();
}