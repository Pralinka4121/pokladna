// ==========================================================
// ADMIN: Produkty - import / export
// ==========================================================

function exportProductsToCSV(){
    const rows = state.products.filter(p => !p.isSpacer);
    if(!rows.length) return showAlert("Žádné produkty k exportu.");
    const header = ["PLU","Nazev","EAN","Cena","DPH","Kategorie","Barva","Viditelne","VolnaCena","MaDefaultMnozstvi","DefaultMnozstvi","ZobrazitNaHlavni"];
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
            p.defaultQtyAmount ?? 1,
            (p.showOnMain === false) ? 0 : 1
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
        const showOnMain = String(cols[11]||"1").trim() !== "0";

        if(!name) continue;

        let reason = "";
        if(plu && (existingPLU.has(plu) || seenPLU.has(plu))) reason = `Duplicitní PLU ${plu}`;
        if(!reason && ean && (existingEAN.has(ean) || seenEAN.has(ean))) reason = `Duplicitní EAN ${ean}`;

        const item = { plu, name, ean, price, vatRate, category, color, visible, openPrice, hasDefaultQty, defaultQtyAmount, showOnMain };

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
        const order = normalizeProductOrder(NaN, null, it.category);
        const newProd = {
            id: maxId + 1 + k,
            name: it.name,
            plu: (it.plu || '').toString().trim(),
            ean: it.ean || "",
            price: it.price,
            vatRate: it.vatRate,
            category: it.category,
            order,
            orderMain: normalizeMainOrder(NaN, null),
            visible: !!it.visible,
            showOnMain: (it.showOnMain !== false),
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
