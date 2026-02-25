// --- DASHBOARD (MANAŽERSKÝ PŘEHLED) V4 ---
// UI: index.html (tab-dashboard) + assets/css/sections/admin-dashboard-v4.css
// Data: state.transactions (+ state.products pro kategorie)

(function () {
  // --- Helpers ---
  function pad2(n) { return String(n).padStart(2, '0'); }

  const CZ_DOW = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
  const MONTHS_FULL = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
  const MONTHS_SHORT = ['Led', 'Úno', 'Bře', 'Dub', 'Kvě', 'Čer', 'Čvc', 'Srp', 'Zář', 'Říj', 'Lis', 'Pro'];

  function safeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtPlainKc(v) {
    const n = Math.round(safeNum(v));
    const sign = n < 0 ? '-' : '';
    const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return sign + s;
  }

  function fmtKc(v) { return fmtPlainKc(v) + ' Kč'; }

  function daysInMonth(year, month1to12) { return new Date(year, month1to12, 0).getDate(); }

  function toCzShortDate(d) {
    // 1.2. Po
    const day = d.getDate();
    const m = d.getMonth() + 1;
    const dow = CZ_DOW[d.getDay()] || '';
    return `${day}.${m}. ${dow}`;
  }

  function getTransactions() {
    if (typeof state !== 'undefined' && state && Array.isArray(state.transactions)) return state.transactions;
    if (typeof window !== 'undefined' && window.state && Array.isArray(window.state.transactions)) return window.state.transactions;
    return [];
  }

  function getProducts() {
    if (typeof state !== 'undefined' && state && Array.isArray(state.products)) return state.products;
    if (typeof window !== 'undefined' && window.state && Array.isArray(window.state.products)) return window.state.products;
    return [];
  }

  function buildProductCategoryMap() {
    const map = {};
    const prods = getProducts();
    prods.forEach(p => {
      if (!p) return;
      const id = p.id;
      if (id === undefined || id === null) return;
      map[id] = String(p.category || 'Nezařazeno');
    });
    return map;
  }

  function getTxDate(t) {
    const d = new Date(t && t.date);
    return isNaN(d) ? null : d;
  }

  // --- Payments split (gross) ---
  function getPaymentSplitGross(trans) {
    const total = safeNum(trans && trans.total);
    let cash = 0, card = 0, credit = 0;
    const method = (trans && trans.method) ? String(trans.method) : '';

    if (method === 'HOTOVĚ') cash = total;
    else if (method === 'KARTOU') card = total;
    else if (method === 'KREDIT') credit = total;
    else if (method && method.includes('KOMBINOVANÁ')) {
      const c = safeNum(trans && trans.splitCreditAmount);
      credit += c;
      const rest = total - c;
      if (method.includes('HOTOVĚ')) cash += rest;
      else if (method.includes('KARTOU')) card += rest;
      else cash += rest;
    } else {
      // fallback – pokud je metoda neznámá, dáme to do hotovosti
      cash = total;
    }
    return { total, cash, card, credit };
  }

  // --- Transaction items (gross/net) - robust (discount + rounding) ---
  function computeTransactionItemsFinal(trans, categoryMap) {
    const items = Array.isArray(trans && trans.items) ? trans.items : [];
    if (items.length === 0) return [];

    const totalAbs = Math.abs(safeNum(trans.total));
    const totalSign = (safeNum(trans.total) < 0 || trans.isStorno) ? -1 : 1;

    // rawTotal je už po položkových slevách; když chybí, dopočítáme
    let rawAbs = Math.abs(safeNum(trans.rawTotal));
    let itemsRawAbs = 0;

    const itemBaseAbs = items.map(it => {
      const qty = safeNum(it.qty);
      const price = safeNum(it.price);
      const disc = safeNum(it.discount); // % sleva
      const base = qty * price * (1 - disc / 100);
      const abs = Math.abs(base);
      itemsRawAbs += abs;
      return abs;
    });

    if (rawAbs <= 0.00001) rawAbs = itemsRawAbs;

    // globální sleva (percent / fixed)
    const discType = (trans && trans.discountType) ? String(trans.discountType) : 'percent';
    const discValAbs = Math.abs(safeNum(trans && trans.discountVal));
    let discAmountAbs = 0;

    if (discValAbs > 0.00001) {
      if (discType === 'percent') discAmountAbs = rawAbs * (discValAbs / 100);
      else discAmountAbs = discValAbs; // fixed
      if (discAmountAbs > rawAbs) discAmountAbs = rawAbs;
      if (discAmountAbs < 0) discAmountAbs = 0;
    }

    let afterDiscAbs = rawAbs - discAmountAbs;
    if (afterDiscAbs < 0) afterDiscAbs = 0;

    // Ratio pro dorovnání na reálný total (zaokrouhlení)
    const ratio = afterDiscAbs > 0 ? (totalAbs / afterDiscAbs) : 1;

    const out = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i] || {};
      const baseAbs = itemBaseAbs[i] || 0;

      let grossAbs = baseAbs;

      if (discValAbs > 0.00001) {
        if (discType === 'percent') {
          grossAbs = baseAbs * (1 - discValAbs / 100);
        } else {
          // fixed sleva: rozdělíme poměrem
          const share = rawAbs > 0 ? (baseAbs / rawAbs) : 0;
          grossAbs = baseAbs - discAmountAbs * share;
        }
      }

      grossAbs = Math.max(0, grossAbs) * ratio;
      const gross = totalSign * grossAbs;

      const vatRate = safeNum(it.vatRate);
      const net = vatRate ? (gross / (1 + vatRate / 100)) : gross;

      const pid = it.id;
      const category = (categoryMap && pid != null && categoryMap[pid]) ? categoryMap[pid] : 'Nezařazeno';

      out.push({
        id: pid,
        name: String(it.name || 'Produkt'),
        category,
        gross,
        net,
        vatRate
      });
    }
    return out;
  }

  function getTxNetTotal(trans, categoryMap) {
    const items = computeTransactionItemsFinal(trans, categoryMap);
    let sum = 0;
    items.forEach(it => sum += safeNum(it.net));
    return sum;
  }

  function getTxValue(trans, mode, categoryMap) {
    if (mode === 'net') return getTxNetTotal(trans, categoryMap);
    return safeNum(trans.total);
  }

  function getPaymentSplitValue(trans, mode, categoryMap) {
    const grossSplit = getPaymentSplitGross(trans);
    if (mode !== 'net') return grossSplit;

    const netTotal = getTxNetTotal(trans, categoryMap);
    const total = grossSplit.total;

    if (Math.abs(total) < 0.00001) {
      return { total: netTotal, cash: 0, card: 0, credit: 0 };
    }

    const pCash = grossSplit.cash / total;
    const pCard = grossSplit.card / total;
    const pCredit = grossSplit.credit / total;

    return {
      total: netTotal,
      cash: netTotal * pCash,
      card: netTotal * pCard,
      credit: netTotal * pCredit
    };
  }

  // --- SVG chart helpers (crisp) ---
  function getChartHeightFromCanvas(canvas, fallback) {
    const h = canvas && canvas.getAttribute('height');
    const n = Number(h);
    return Number.isFinite(n) && n > 0 ? n : (fallback || 300);
  }

  function ensureSvgChart(canvas, heightPx) {
    if (!canvas || !canvas.parentElement) return null;
    const wrap = canvas.parentElement;

    let svg = wrap.querySelector('svg.dashv4-svg-chart');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('dashv4-svg-chart');
      svg.style.display = 'block';
      svg.style.width = '100%';
      svg.style.height = heightPx + 'px';
      svg.style.pointerEvents = 'none';
      wrap.appendChild(svg);
    }
    // vypneme canvas, používáme SVG (canvas necháme jen jako "holder" kvůli rozměrům)
    canvas.style.display = 'none';

    const rect = wrap.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(160, Math.round(heightPx));

    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));
    svg.style.height = heightPx + 'px';

    return { svg, w, h };
  }

  function svgClear(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function svgRect(svg, x, y, w, h, opt) {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', String(x));
    r.setAttribute('y', String(y));
    r.setAttribute('width', String(w));
    r.setAttribute('height', String(h));
    if (opt && opt.rx != null) r.setAttribute('rx', String(opt.rx));
    if (opt && opt.ry != null) r.setAttribute('ry', String(opt.ry));
    r.setAttribute('fill', (opt && opt.fill) ? opt.fill : '#000');
    svg.appendChild(r);
    return r;
  }

  function svgLine(svg, x1, y1, x2, y2, opt) {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.setAttribute('x1', String(x1));
    l.setAttribute('y1', String(y1));
    l.setAttribute('x2', String(x2));
    l.setAttribute('y2', String(y2));
    l.setAttribute('stroke', (opt && opt.stroke) ? opt.stroke : '#000');
    l.setAttribute('stroke-width', (opt && opt.width) ? String(opt.width) : '1');
    svg.appendChild(l);
    return l;
  }

  function svgText(svg, x, y, text, opt) {
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', String(x));
    t.setAttribute('y', String(y));
    t.textContent = String(text);

    t.setAttribute('fill', (opt && opt.fill) ? opt.fill : '#000');
    t.setAttribute('font-size', (opt && opt.size) ? String(opt.size) : '12');
    t.setAttribute('font-weight', (opt && opt.weight) ? String(opt.weight) : '700');
    t.setAttribute('font-family', 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace');

    if (opt && opt.anchor) t.setAttribute('text-anchor', opt.anchor);
    if (opt && opt.baseline) t.setAttribute('dominant-baseline', opt.baseline);

    svg.appendChild(t);
    return t;
  }

  function formatCompact(v) {
    // v je v tisících Kč (např. 124.5) -> vrátí string pro osu
    const abs = Math.abs(v);
    if (abs >= 1000) return (Math.round(v / 10) / 100) + 'M'; // tis. tis = mil.
    if (abs >= 100) return Math.round(v) + '';
    if (abs >= 10) return (Math.round(v * 10) / 10) + '';
    return (Math.round(v * 10) / 10) + '';
  }

  // --- Render functions ---
  function getMode() {
    const btnGross = document.getElementById('dashv4-btn-gross');
    const btnNet = document.getElementById('dashv4-btn-net');
    if (btnNet && btnNet.classList.contains('active')) return 'net';
    if (btnGross && btnGross.classList.contains('active')) return 'gross';
    return 'gross';
  }

  function setMode(mode) {
    const btnGross = document.getElementById('dashv4-btn-gross');
    const btnNet = document.getElementById('dashv4-btn-net');
    if (!btnGross || !btnNet) return;

    if (mode === 'net') {
      btnNet.classList.add('active');
      btnGross.classList.remove('active');
    } else {
      btnGross.classList.add('active');
      btnNet.classList.remove('active');
    }
  }

  function renderYearChart(year, mode, categoryMap) {
    const canvas = document.getElementById('dashv4-year-chart');
    const titleEl = document.getElementById('dashv4-year-title');
    if (!canvas) return;

    if (titleEl) {
      titleEl.textContent = `Vývoj tržeb ${year}`;
    }

    const txs = getTransactions();
    const monthTotals = Array.from({ length: 12 }, () => 0);
    let hasData = false;

    txs.forEach(t => {
      const d = getTxDate(t);
      if (!d || d.getFullYear() !== year) return;
      const val = getTxValue(t, mode, categoryMap);
      monthTotals[d.getMonth()] += val;
      if (Math.abs(val) > 0.0001) hasData = true;
    });

    // do tisíců
    const monthTotalsK = monthTotals.map(v => v / 1000);

    // Na některých POS displejích (škálování/zoom) měl kontejner grafu menší výšku,
    // než fixní canvas height=220. SVG se pak ořezalo a nebyly vidět popisky měsíců.
    // Proto bereme skutečnou vnitřní výšku wrapperu (bez paddingu).
    let height = getChartHeightFromCanvas(canvas, 220);
    const wrap = canvas.parentElement;
    if (wrap && wrap.getBoundingClientRect && typeof window !== 'undefined' && window.getComputedStyle) {
      const r = wrap.getBoundingClientRect();
      if (r && Number.isFinite(r.height) && r.height > 0) {
        const cs = window.getComputedStyle(wrap);
        const pt = parseFloat(cs.paddingTop) || 0;
        const pb = parseFloat(cs.paddingBottom) || 0;
        const innerH = Math.round(r.height - pt - pb);
        if (innerH > 0) height = innerH;
      }
    }

    const s = ensureSvgChart(canvas, height);
    if (!s) return;
    const { svg, w, h } = s;
    svgClear(svg);

    if (!hasData) {
      svgText(svg, w / 2, h / 2, 'Žádná data pro tento rok', { anchor: 'middle', fill: '#94a3b8', size: 16, weight: 900, baseline: 'middle' });
      return;
    }

    const padding = { top: 18, right: 14, bottom: 34, left: 64 };
    const chartW = w - padding.left - padding.right;
    const chartH = h - padding.top - padding.bottom;
    const maxVal = Math.max(1, ...monthTotalsK.map(v => Math.abs(v)));

    // grid
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const y = Math.round(padding.top + (chartH * (i / ticks))) + 0.5;
      const val = maxVal * (1 - i / ticks);
      svgLine(svg, padding.left, y, padding.left + chartW, y, { stroke: '#eef2f7', width: 1 });
      svgText(svg, padding.left - 10, y, formatCompact(val), { anchor: 'end', fill: '#64748b', size: 12, weight: 900, baseline: 'middle' });
    }

    const barSlot = chartW / 12;
    const gap = Math.max(6, Math.round(barSlot * 0.25));
    const bw = Math.max(10, Math.round(barSlot - gap));

    for (let i = 0; i < 12; i++) {
      const v = monthTotalsK[i];
      const barH = (Math.abs(v) / maxVal) * chartH;
      const x = Math.round(padding.left + i * barSlot + gap / 2);
      const y = Math.round(padding.top + chartH - barH);

      const fill = (Math.abs(v) > 0.0001) ? '#2563eb' : '#e2e8f0';
      if (barH > 1) {
        svgRect(svg, x, y, bw, barH, { fill, rx: 6, ry: 6 });
      } else {
        // nulový sloupec jako "půl pixel" čárka
        svgRect(svg, x, padding.top + chartH - 1, bw, 1, { fill, rx: 2, ry: 2 });
      }

      // label měsíce
      svgText(svg, x + bw / 2, h - padding.bottom + 18, MONTHS_SHORT[i], { anchor: 'middle', fill: '#64748b', size: 12, weight: 900, baseline: 'middle' });

      // hodnota v bar-u (jen když se vejde)
      if (barH >= 26) {
        const txt = (Math.abs(v) >= 100) ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
        svgText(svg, x + bw / 2, y + 14, txt, { anchor: 'middle', fill: '#ffffff', size: 12, weight: 900, baseline: 'middle' });
      }
    }
  }

  function renderDailyTable(year, month1to12, mode, categoryMap) {
    const body = document.getElementById('dashv4-daily-body');
    if (!body) return { total: 0, cash: 0, card: 0, credit: 0 };

    body.innerHTML = '';

    const txs = getTransactions();
    const dim = daysInMonth(year, month1to12);

    // agregace po dnech
    const byDay = {};
    for (let d = 1; d <= dim; d++) {
      byDay[d] = { total: 0, cash: 0, card: 0, credit: 0 };
    }

    txs.forEach(t => {
      const d = getTxDate(t);
      if (!d) return;
      if (d.getFullYear() !== year || (d.getMonth() + 1) !== month1to12) return;

      const split = getPaymentSplitValue(t, mode, categoryMap);
      const day = d.getDate();

      byDay[day].total += safeNum(split.total);
      byDay[day].cash += safeNum(split.cash);
      byDay[day].card += safeNum(split.card);
      byDay[day].credit += safeNum(split.credit);
    });

    // render jen dny, kde je něco (stejně jako vzor)
    let hasAny = false;
    const monthTotals = { total: 0, cash: 0, card: 0, credit: 0 };

    for (let day = 1; day <= dim; day++) {
      const r = byDay[day];
      if (Math.abs(r.total) < 0.0001) continue;

      hasAny = true;

      monthTotals.total += r.total;
      monthTotals.cash += r.cash;
      monthTotals.card += r.card;
      monthTotals.credit += r.credit;

      const dateObj = new Date(year, month1to12 - 1, day);
      const isWeekend = (dateObj.getDay() === 0 || dateObj.getDay() === 6);

      const row = document.createElement('div');
      row.className = 'dashv4-row' + (isWeekend ? ' is-weekend' : '');

      row.innerHTML = `
        <div class="dashv4-cell-date">${toCzShortDate(dateObj)}</div>
        <div class="dashv4-cell-total">${fmtPlainKc(r.total)}</div>
        <div class="dashv4-cell-pay">${fmtPlainKc(r.cash)}</div>
        <div class="dashv4-cell-pay">${fmtPlainKc(r.card)}</div>
        <div class="dashv4-cell-pay">${(Math.abs(r.credit) < 0.0001) ? '-' : fmtPlainKc(r.credit)}</div>
      `;

      body.appendChild(row);
    }

    if (!hasAny) {
      const empty = document.createElement('div');
      empty.className = 'dashv4-empty';
      empty.textContent = 'Žádná data pro tento měsíc';
      body.appendChild(empty);
      return { total: 0, cash: 0, card: 0, credit: 0 };
    }

    // pokud je víc řádků, přidáme trochu prostoru dole (aby poslední řádek nebyl nalepený)
    const spacer = document.createElement('div');
    spacer.style.height = '10px';
    body.appendChild(spacer);

    return monthTotals;
  }

  function renderCategories(year, month1to12, mode, categoryMap) {
    const list = document.getElementById('dashv4-cat-list');
    if (!list) return { totalsByCat: {}, total: 0 };

    list.innerHTML = '';

    const txs = getTransactions();
    const totalsByCat = {};
    let total = 0;

    txs.forEach(t => {
      const d = getTxDate(t);
      if (!d) return;
      if (d.getFullYear() !== year || (d.getMonth() + 1) !== month1to12) return;

      const items = computeTransactionItemsFinal(t, categoryMap);
      items.forEach(it => {
        const val = (mode === 'net') ? safeNum(it.net) : safeNum(it.gross);
        if (Math.abs(val) < 0.00001) return;
        const cat = String(it.category || 'Nezařazeno');
        totalsByCat[cat] = safeNum(totalsByCat[cat]) + val;
        total += val;
      });
    });

    const pairs = Object.entries(totalsByCat)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

    if (pairs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'dashv4-empty';
      empty.textContent = 'Žádná data pro tento měsíc';
      list.appendChild(empty);
      return { totalsByCat, total: 0 };
    }

    const maxVal = Math.max(1, ...pairs.map(p => Math.abs(p[1])));

    // barvy (rotace)
    const palette = [
      { bar: '#2563eb', text: '#2563eb' }, // blue
      { bar: '#22c55e', text: '#16a34a' }, // green
      { bar: '#a855f7', text: '#7c3aed' }, // purple
      { bar: '#06b6d4', text: '#0891b2' }, // cyan
      { bar: '#f59e0b', text: '#c2410c' }, // amber/orange
      { bar: '#ef4444', text: '#dc2626' }  // red
    ];

    // zobrazíme max 10 kategorií (když jich je víc, bude to dlouhé)
    const showCount = Math.min(10, pairs.length);

    for (let i = 0; i < showCount; i++) {
      const [cat, v] = pairs[i];
      const ratio = Math.min(1, Math.abs(v) / maxVal);
      const color = palette[i % palette.length];

      const item = document.createElement('div');
      item.className = 'dashv4-cat';
      item.innerHTML = `
        <div class="dashv4-cat-row">
          <span class="dashv4-cat-name">${cat}</span>
          <span class="dashv4-cat-val" style="color:${color.text};">${fmtKc(v)}</span>
        </div>
        <div class="dashv4-cat-bar-bg">
          <div class="dashv4-cat-bar" style="width:${Math.round(ratio * 100)}%; background:${color.bar};"></div>
        </div>
      `;
      list.appendChild(item);
    }

    return { totalsByCat, total };
  }

  function renderSummary(monthTotals, mode) {
    const totalEl = document.getElementById('dashv4-period-total');
    const badgesEl = document.getElementById('dashv4-pay-badges');

    if (totalEl) totalEl.textContent = fmtKc(monthTotals.total);
    if (!badgesEl) return;

    const totalAbs = Math.abs(safeNum(monthTotals.total));
    const cashAbs = Math.abs(safeNum(monthTotals.cash));
    const cardAbs = Math.abs(safeNum(monthTotals.card));
    const creditAbs = Math.abs(safeNum(monthTotals.credit));

    const pct = (x) => totalAbs > 0 ? Math.round((x / totalAbs) * 100) : 0;

    badgesEl.innerHTML = `
      <span class="dashv4-badge cash"><i class="fa-solid fa-money-bill"></i> ${pct(cashAbs)}%</span>
      <span class="dashv4-badge card"><i class="fa-regular fa-credit-card"></i> ${pct(cardAbs)}%</span>
      <span class="dashv4-badge credit"><i class="fa-solid fa-tag"></i> ${pct(creditAbs)}%</span>
    `;
  }

  function exportMonthlyCSV(year, month1to12, mode, categoryMap) {
    const txs = getTransactions();
    const dim = daysInMonth(year, month1to12);

    const byDay = {};
    for (let d = 1; d <= dim; d++) byDay[d] = { total: 0, cash: 0, card: 0, credit: 0 };

    txs.forEach(t => {
      const d = getTxDate(t);
      if (!d) return;
      if (d.getFullYear() !== year || (d.getMonth() + 1) !== month1to12) return;

      const split = getPaymentSplitValue(t, mode, categoryMap);
      const day = d.getDate();
      byDay[day].total += safeNum(split.total);
      byDay[day].cash += safeNum(split.cash);
      byDay[day].card += safeNum(split.card);
      byDay[day].credit += safeNum(split.credit);
    });

    let csv = 'Datum;Celkem;Hotově;Kartou;Kredit\n';
    for (let day = 1; day <= dim; day++) {
      const r = byDay[day];
      if (Math.abs(r.total) < 0.0001) continue;
      const dObj = new Date(year, month1to12 - 1, day);
      const dateTxt = `${day}.${month1to12}.${year}`;
      csv += `${dateTxt};${Math.round(r.total)};${Math.round(r.cash)};${Math.round(r.card)};${Math.round(r.credit)}\n`;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dashboard_${year}-${pad2(month1to12)}_${mode}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function renderAll() {
    const yearSel = document.getElementById('dashv4-year');
    const monthSel = document.getElementById('dashv4-month');
    const monthNameEl = document.getElementById('dashv4-month-name');

    if (!yearSel || !monthSel) return;

    const mode = getMode();
    const year = Number(yearSel.value);
    const month1to12 = Number(monthSel.value);

    if (monthNameEl) monthNameEl.textContent = MONTHS_FULL[month1to12 - 1] || '—';

    const categoryMap = buildProductCategoryMap();

    renderYearChart(year, mode, categoryMap);
    const monthTotals = renderDailyTable(year, month1to12, mode, categoryMap);
    renderCategories(year, month1to12, mode, categoryMap);
    renderSummary(monthTotals, mode);
  }

  function initDashboardV4() {
    const yearSel = document.getElementById('dashv4-year');
    const monthSel = document.getElementById('dashv4-month');
    const btnGross = document.getElementById('dashv4-btn-gross');
    const btnNet = document.getElementById('dashv4-btn-net');
    const exportBtn = document.getElementById('dashv4-export-btn');

    // Pokud nejsme v DOMu (nebo se ještě nenačetl tab), zkusíme později
    if (!yearSel || !monthSel || !btnGross || !btnNet) {
      setTimeout(initDashboardV4, 250);
      return;
    }

    // Naplnění selectů
    const txs = getTransactions();
    const years = new Set();
    txs.forEach(t => {
      const d = getTxDate(t);
      if (!d) return;
      years.add(d.getFullYear());
    });

    const now = new Date();
    years.add(now.getFullYear());

    const sortedYears = Array.from(years).sort((a, b) => b - a);
    yearSel.innerHTML = '';
    sortedYears.forEach(y => {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      yearSel.appendChild(opt);
    });

    // Default rok (aktuální)
    yearSel.value = String(now.getFullYear());

    // Měsíce
    monthSel.innerHTML = '';
    for (let i = 1; i <= 12; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = MONTHS_FULL[i - 1];
      monthSel.appendChild(opt);
    }

    monthSel.value = String(now.getMonth() + 1);

    // Events
    yearSel.addEventListener('change', () => renderAll());
    monthSel.addEventListener('change', () => renderAll());

    btnGross.addEventListener('click', () => {
      setMode('gross');
      renderAll();
    });

    btnNet.addEventListener('click', () => {
      setMode('net');
      renderAll();
    });

    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const mode = getMode();
        const year = Number(yearSel.value);
        const month1to12 = Number(monthSel.value);
        const categoryMap = buildProductCategoryMap();
        exportMonthlyCSV(year, month1to12, mode, categoryMap);
      });
    }

    // Re-render při resize (kvůli SVG chartu)
    window.addEventListener('resize', () => renderAll());

    // první render
    renderAll();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(initDashboardV4, 150));
  }
})();
