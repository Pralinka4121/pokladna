// Rozděleno z assets/js/ui/ui.js – ARES + adresa (ulice/město/PSČ)

// --- ARES API ---
// Pomocné funkce pro adresu (ulice / město / PSČ)
function normalizePsc(psc) {
    const raw = (psc ?? '').toString().trim();
    if (!raw) return '';
    // necháme jen číslice a mezery; běžně chceme 5 číslic
    const digits = raw.replace(/\s+/g, '');
    return digits;
}

function formatPsc(psc) {
    const digits = normalizePsc(psc);
    if (!digits) return '';
    if (/^\d{5}$/.test(digits)) return digits.slice(0, 3) + ' ' + digits.slice(3);
    return (psc ?? '').toString().trim();
}

function parseLegacyAddress(fullAddr) {
    const out = { street: '', city: '', psc: '' };
    const s = (fullAddr ?? '').toString().trim();
    if (!s) return out;

    // typicky: "Ulice 12, Město 76316" nebo "Ulice 12, 76316 Město"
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

    // bez čárky: zkusíme najít PSČ
    const m = s.match(/(\d{3}\s?\d{2})/);
    if (m) {
        out.psc = normalizePsc(m[1]);
        const before = s.slice(0, m.index).trim();
        const after = s.slice((m.index || 0) + m[1].length).trim();
        // pokud je text za PSČ, bereme ho jako město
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
}

function buildLegacyAddress(street, city, psc) {
    const st = (street ?? '').toString().trim();
    const ct = (city ?? '').toString().trim();
    const pc = formatPsc(psc);

    let second = '';
    if (pc && ct) second = `${pc} ${ct}`;
    else if (pc) second = pc;
    else if (ct) second = ct;

    if (st && second) return `${st}, ${second}`;
    if (st) return st;
    return second;
}

async function fetchAresCompany(){
    const icoEl = document.getElementById('company-ico');
    const ico = icoEl ? (icoEl.value || "").replace(/\s+/g,"").trim() : "";
    if (!ico){ showAlert("Zadejte IČO."); return; }
    try{
        const url = `https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${encodeURIComponent(ico)}`;
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok){ showAlert("ARES: nepodařilo se načíst údaje."); return; }
        const data = await res.json();
        const safeSet = (id, val) => { const el=document.getElementById(id); if(el) el.value = val || ""; };

        safeSet('company-name', data.obchodniJmeno || "");
        safeSet('company-dic', data.dic || "");

        const s = data.sidlo || {};
        const street = (s.nazevUlice ? s.nazevUlice : "");
        const cp = (s.cisloPopisne ? String(s.cisloPopisne) : "");
        const co = (s.cisloOrientacni ? String(s.cisloOrientacni) : "");
        let addrStreet = street;
        if(cp) addrStreet += (addrStreet?" ":"") + cp;
        if(co) addrStreet += "/" + co;
        const mesto = s.nazevObce || "";
        const psc = (s.psc ? String(s.psc) : "");

        safeSet('company-street', addrStreet);
        safeSet('company-city', mesto);
        safeSet('company-psc', formatPsc(psc));
        showAlert("Údaje z ARES načteny.");
    }catch(e){
        console.error(e);
        showAlert("Chyba při komunikaci s ARES.");
    }
}
