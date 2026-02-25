
// ==========================================================
// DISPLAY ADAPTER (auto UI přizpůsobení pro různé monitory)
// - přidává třídy na <body> (screen-compact / aspect-4x3)
// - samotné vizuální úpravy jsou v CSS: assets/css/split/99_display_adaptive.css
// ==========================================================

let _posDisplayApplyTimer = null;

function _posDetectDisplayProfile() {
  const w = window.innerWidth || document.documentElement.clientWidth || 0;
  const h = window.innerHeight || document.documentElement.clientHeight || 0;
  const ratio = h ? (w / h) : 1.777;

  // Kompaktní režim: cíleno na 1024×768 (15" 4:3) a 1366×768 (16" 16:9)
  const compact = (h <= 820 || w <= 1180);
  // 4:3 je ~1.333; dáme toleranci, aby to chytlo i 5:4 / jiné "retro" panely
  const aspect4x3 = ratio < 1.45;

  return { w, h, ratio, compact, aspect4x3 };
}

function applyDisplayProfile() {
  try {
    const body = document.body;
    if (!body) return;

    const p = _posDetectDisplayProfile();

    body.classList.toggle('screen-compact', !!p.compact);
    body.classList.toggle('screen-normal', !p.compact);

    body.classList.toggle('aspect-4x3', !!p.aspect4x3);
    body.classList.toggle('aspect-wide', !p.aspect4x3);

    // Debug info (nepovinné) – můžeš si zobrazit v konzoli
    body.dataset.vw = String(p.w);
    body.dataset.vh = String(p.h);
    body.dataset.ratio = String(Math.round(p.ratio * 1000) / 1000);
  } catch (e) {
    console.error(e);
  }
}

function _scheduleApplyDisplayProfile() {
  if (_posDisplayApplyTimer) clearTimeout(_posDisplayApplyTimer);
  _posDisplayApplyTimer = setTimeout(() => {
    _posDisplayApplyTimer = null;
    applyDisplayProfile();
  }, 120);
}

// Start aplikace až po načtení DOM
document.addEventListener('DOMContentLoaded', () => {
  try {
    // Auto přizpůsobení UI podle monitoru
    applyDisplayProfile();
    window.addEventListener('resize', _scheduleApplyDisplayProfile, { passive: true });

    init();

    // --- FULLSCREEN (kiosk) ---
    // V prohlížeči může být fullscreen blokovaný bez uživatelského gesta.
    // Zkusíme to hned po startu a pokud to nejde, zkusíme znovu při prvním dotyku/kliku.
    setupFullscreenKiosk();
  } catch (e) {
    console.error(e);
    alert("Chyba při startu aplikace. Otevři konzoli (F12) pro detaily.");
  }
});

// ---------- FULLSCREEN helpers ----------
function _isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
}

function _requestFullscreen() {
  const el = document.documentElement;
  if (!el) return Promise.reject(new Error('No documentElement'));

  if (el.requestFullscreen) return el.requestFullscreen({ navigationUI: 'hide' });
  if (el.webkitRequestFullscreen) return Promise.resolve(el.webkitRequestFullscreen());
  if (el.mozRequestFullScreen) return Promise.resolve(el.mozRequestFullScreen());
  if (el.msRequestFullscreen) return Promise.resolve(el.msRequestFullscreen());
  return Promise.reject(new Error('Fullscreen API not supported'));
}

function _exitFullscreen() {
  if (document.exitFullscreen) return document.exitFullscreen();
  if (document.webkitExitFullscreen) return Promise.resolve(document.webkitExitFullscreen());
  if (document.mozCancelFullScreen) return Promise.resolve(document.mozCancelFullScreen());
  if (document.msExitFullscreen) return Promise.resolve(document.msExitFullscreen());
  return Promise.reject(new Error('Exit fullscreen API not supported'));
}

function setupFullscreenKiosk() {
  // Pokud běžíme v Electronu, neřešíme web fullscreen (kiosk řeší BrowserWindow).
  // Jen přidáme gesto pro návrat do Windows.
  const isElectron = !!(window.electronAPI && window.electronAPI.isElectron);
  if (isElectron) {
    setupElectronKioskExitGesture();
    return;
  }


  // 1) pokus hned po startu
  setTimeout(() => {
    if (_isFullscreen()) return;
    _requestFullscreen().catch(() => {
      // 2) pokud prohlížeč odmítne (typicky bez gesta), zkusíme to při prvním dotyku/kliku
      const once = () => {
        window.removeEventListener('pointerdown', once, true);
        window.removeEventListener('touchstart', once, true);
        _requestFullscreen().catch(() => {});
      };
      window.addEventListener('pointerdown', once, true);
      window.addEventListener('touchstart', once, true);
    });
  }, 150);

  // 3) gesto prstem: SWIPE nahoru od spodního okraje = ukončit fullscreen (vrátit se do okna)
  //    Pokud fullscreen není, stejné gesto ho zapne.
  let startY = null;
  let startX = null;
  let startT = 0;
  const EDGE_PX = 60;      // jak blízko u spodního okraje musí gesto začít
  const MIN_SWIPE = 140;   // minimální vzdálenost swipu
  const MAX_TIME = 800;    // max čas gesta v ms
  const MAX_X_DRIFT = 120; // tolerance do strany

  window.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    startY = t.clientY;
    startX = t.clientX;
    startT = Date.now();
  }, { passive: true });

  window.addEventListener('touchend', (e) => {
    if (startY == null) return;
    const endT = Date.now();
    const dt = endT - startT;
    const touch = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0] : null;
    if (!touch) {
      startY = null; startX = null; startT = 0;
      return;
    }

    const endY = touch.clientY;
    const endX = touch.clientX;
    const dy = endY - startY;
    const dx = Math.abs(endX - startX);
    const h = window.innerHeight || document.documentElement.clientHeight || 0;

    const startedAtBottom = startY > (h - EDGE_PX);
    const isSwipeUp = dy < -MIN_SWIPE;
    const okTime = dt <= MAX_TIME;
    const okDx = dx <= MAX_X_DRIFT;

    if (startedAtBottom && isSwipeUp && okTime && okDx) {
      if (_isFullscreen()) {
        _exitFullscreen().catch(() => {});
      } else {
        _requestFullscreen().catch(() => {});
      }
    }

    startY = null; startX = null; startT = 0;
  }, { passive: true });
}


// ---------- ELECTRON kiosk exit (gesture + manager PIN) ----------
let _kioskExitPin = "";
let _kioskExitResolve = null;

function setupElectronKioskExitGesture() {
  if (!(window.electronAPI && window.electronAPI.isElectron)) return;

  // V Electronu je okno v kiosku už fullscreen – tady jen hlídáme gesto pro návrat do Windows.
  let startY = null;
  let startX = null;
  let startT = 0;
  const EDGE_PX = 60;      // jak blízko u spodního okraje musí gesto začít
  const MIN_SWIPE = 140;   // minimální vzdálenost swipu
  const MAX_TIME = 800;    // max čas gesta v ms
  const MAX_X_DRIFT = 120; // tolerance do strany

  window.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    startY = t.clientY;
    startX = t.clientX;
    startT = Date.now();
  }, { passive: true });

  window.addEventListener('touchend', (e) => {
    if (startY == null) return;
    const dt = Date.now() - startT;
    const touch = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0] : null;

    const reset = () => { startY = null; startX = null; startT = 0; };

    if (!touch) { reset(); return; }

    const endY = touch.clientY;
    const endX = touch.clientX;
    const dy = endY - startY;
    const dx = Math.abs(endX - startX);
    const h = window.innerHeight || document.documentElement.clientHeight || 0;

    const startedAtBottom = startY > (h - EDGE_PX);
    const isSwipeUp = dy < -MIN_SWIPE;
    const okTime = dt <= MAX_TIME;
    const okDx = dx <= MAX_X_DRIFT;

    if (startedAtBottom && isSwipeUp && okTime && okDx) {
      _handleElectronExitRequest();
    }

    reset();
  }, { passive: true });
}

async function _handleElectronExitRequest() {
  try {
    if (!(window.electronAPI && typeof window.electronAPI.exitKiosk === 'function')) return;

    // Dle zadání: při swipu zespodu nahoru se má odejít z kiosku bez zadávání PINu.
    await window.electronAPI.exitKiosk();
  } catch (e) {
    console.error(e);
  }
}

function _ensureKioskExitModal() {
  if (document.getElementById('modal-kiosk-exit-pin')) return;

  const style = document.createElement('style');
  style.id = 'kiosk-exit-style';
  style.textContent = `
    .kiosk-exit-modal{position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;z-index:999999}
    .kiosk-exit-card{width:420px;max-width:92vw;background:#111827;color:#fff;border-radius:16px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.45)}
    .kiosk-exit-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:linear-gradient(180deg,#0b1220,#111827);border-bottom:1px solid rgba(255,255,255,.08)}
    .kiosk-exit-title{font-weight:800;font-size:16px;letter-spacing:.2px}
    .kiosk-exit-close{width:36px;height:36px;border-radius:10px;border:0;background:rgba(255,255,255,.08);color:#fff;font-size:18px;cursor:pointer}
    .kiosk-exit-body{padding:16px}
    .kiosk-exit-sub{opacity:.85;margin-bottom:10px;font-size:13px}
    .kiosk-exit-display{height:52px;border-radius:12px;background:rgba(255,255,255,.06);display:flex;align-items:center;justify-content:center;font-size:28px;letter-spacing:8px;margin:10px 0 8px 0;border:1px solid rgba(255,255,255,.10)}
    .kiosk-exit-msg{min-height:18px;color:#fca5a5;font-size:13px;margin-bottom:10px}
    .kiosk-exit-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
    .kiosk-exit-key{height:58px;border-radius:14px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.06);color:#fff;font-size:20px;font-weight:800;cursor:pointer}
    .kiosk-exit-key:active{transform:scale(.98)}
    .kiosk-exit-key-back{font-size:18px}
    .kiosk-exit-key-danger{background:rgba(239,68,68,.18);border-color:rgba(239,68,68,.35)}
    .kiosk-exit-key-ok{background:rgba(59,130,246,.25);border-color:rgba(59,130,246,.45)}
  `;
  document.head.appendChild(style);

  const modal = document.createElement('div');
  modal.id = 'modal-kiosk-exit-pin';
  modal.className = 'kiosk-exit-modal';
  modal.innerHTML = `
    <div class="kiosk-exit-card">
      <div class="kiosk-exit-head">
        <div class="kiosk-exit-title">Servisní režim</div>
        <button class="kiosk-exit-close" id="kiosk-exit-close" aria-label="Zavřít">×</button>
      </div>
      <div class="kiosk-exit-body">
        <div class="kiosk-exit-sub">Zadejte manager PIN pro návrat do Windows</div>
        <div class="kiosk-exit-display" id="kiosk-exit-display"></div>
        <div class="kiosk-exit-msg" id="kiosk-exit-msg"></div>
        <div class="kiosk-exit-pad" id="kiosk-exit-pad"></div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const pad = modal.querySelector('#kiosk-exit-pad');
  const mkBtn = (label, cls, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kiosk-exit-key' + (cls ? (' ' + cls) : '');
    b.innerHTML = label;
    b.addEventListener('click', onClick);
    return b;
  };

  // řádek 1
  pad.appendChild(mkBtn('1', '', () => _kioskExitPress('1')));
  pad.appendChild(mkBtn('2', '', () => _kioskExitPress('2')));
  pad.appendChild(mkBtn('3', '', () => _kioskExitPress('3')));
  pad.appendChild(mkBtn('⌫', 'kiosk-exit-key-back', () => _kioskExitBackspace()));

  // řádek 2
  pad.appendChild(mkBtn('4', '', () => _kioskExitPress('4')));
  pad.appendChild(mkBtn('5', '', () => _kioskExitPress('5')));
  pad.appendChild(mkBtn('6', '', () => _kioskExitPress('6')));
  pad.appendChild(mkBtn('Clear', 'kiosk-exit-key-danger', () => _kioskExitClear()));

  // řádek 3
  pad.appendChild(mkBtn('7', '', () => _kioskExitPress('7')));
  pad.appendChild(mkBtn('8', '', () => _kioskExitPress('8')));
  pad.appendChild(mkBtn('9', '', () => _kioskExitPress('9')));
  pad.appendChild(mkBtn('OK', 'kiosk-exit-key-ok', () => _kioskExitSubmit()));

  // řádek 4 (0 uprostřed)
  pad.appendChild(mkBtn('&nbsp;', '', () => {})).disabled = true;
  pad.appendChild(mkBtn('0', '', () => _kioskExitPress('0')));
  pad.appendChild(mkBtn('&nbsp;', '', () => {})).disabled = true;
  pad.appendChild(mkBtn('&nbsp;', '', () => {})).disabled = true;

  const closeBtn = modal.querySelector('#kiosk-exit-close');
  if (closeBtn) closeBtn.addEventListener('click', () => _kioskExitCancel());

  // klik mimo kartu = zavřít
  modal.addEventListener('click', (e) => {
    if (e.target === modal) _kioskExitCancel();
  });
}

function _setKioskExitMsg(text) {
  const el = document.getElementById('kiosk-exit-msg');
  if (el) el.textContent = text || '';
}

function _updateKioskExitDisplay() {
  const el = document.getElementById('kiosk-exit-display');
  if (el) el.textContent = "•".repeat(_kioskExitPin.length);
}

function _kioskExitPress(ch) {
  if (_kioskExitPin.length >= 8) return;
  _kioskExitPin += String(ch);
  _updateKioskExitDisplay();
  _setKioskExitMsg('');
}

function _kioskExitBackspace() {
  _kioskExitPin = _kioskExitPin.slice(0, -1);
  _updateKioskExitDisplay();
}

function _kioskExitClear() {
  _kioskExitPin = '';
  _updateKioskExitDisplay();
  _setKioskExitMsg('');
}

function _kioskExitCancel() {
  const modal = document.getElementById('modal-kiosk-exit-pin');
  if (modal) modal.style.display = 'none';
  if (_kioskExitResolve) {
    _kioskExitResolve(false);
    _kioskExitResolve = null;
  }
}

function _kioskExitSubmit() {
  const pin = String(_kioskExitPin || '');
  if (!pin) {
    _setKioskExitMsg('Zadejte PIN');
    return;
  }

  // Použijeme stejnou logiku jako pro správce (včetně tajného 4121)
  if (typeof _isManagerPin === 'function' && _isManagerPin(pin)) {
    const modal = document.getElementById('modal-kiosk-exit-pin');
    if (modal) modal.style.display = 'none';
    if (_kioskExitResolve) {
      _kioskExitResolve(true);
      _kioskExitResolve = null;
    }
    return;
  }

  _setKioskExitMsg('❌ Neplatný PIN');
  setTimeout(() => { _kioskExitClear(); }, 800);
}

function _promptManagerPinForKioskExit() {
  return new Promise((resolve) => {
    _ensureKioskExitModal();
    _kioskExitPin = '';
    _kioskExitResolve = resolve;
    _updateKioskExitDisplay();
    _setKioskExitMsg('');
    const modal = document.getElementById('modal-kiosk-exit-pin');
    if (modal) modal.style.display = 'flex';
  });
}

// ----------------------------------------------------
// KIOSK EXIT GESTO (Electron): swipe odspodu nahoru
// - funguje kdekoliv v aplikaci
// - dle zadání bez PINu (login PIN do pokladny zůstává)
// ----------------------------------------------------
(function setupKioskExitGesture() {
  // běž jen v Electronu, kde existuje API
  if (!window.electronAPI || typeof window.electronAPI.exitKiosk !== 'function') return;

  let startY = null;
  let startX = null;
  let startedFromBottom = false;
  let fired = false;

  // jak blízko u spodního okraje musí začít swipe (px)
  const BOTTOM_ZONE = 50;

  // jak velký tah nahoru musí být (px)
  const SWIPE_UP_THRESHOLD = 90;

  window.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    startY = t.clientY;
    startX = t.clientX;
    fired = false;

    // musí začít u spodního okraje
    startedFromBottom = startY >= (window.innerHeight - BOTTOM_ZONE);
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!startedFromBottom || fired) return;
    if (!e.touches || e.touches.length !== 1) return;

    const t = e.touches[0];
    const dy = startY - t.clientY;   // kladné = pohyb nahoru
    const dx = Math.abs((startX ?? t.clientX) - t.clientX);

    // jednoduchá ochrana proti vodorovnému swipu
    if (dx > 80) return;

    if (dy >= SWIPE_UP_THRESHOLD) {
      fired = true;
      // zavolá exit z kiosku
      try { window.electronAPI.exitKiosk(); } catch (_) {}
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    startY = null;
    startX = null;
    startedFromBottom = false;
    fired = false;
  }, { passive: true });
})();

// ----------------------------------------------------
// DEV TEST (Mac): klávesová zkratka pro exit kiosku
// Ctrl + Shift + K → vyžádá manager PIN (řeší main.js)
// ----------------------------------------------------
(function setupDevKioskExitHotkey() {
  if (!window.electronAPI || typeof window.electronAPI.exitKiosk !== 'function') return;

  window.addEventListener('keydown', (e) => {
    const isMac = /Mac/i.test(navigator.platform);
    const isDev = true; // v ostré verzi to můžeš vypnout, teď testujeme

    if (!isMac || !isDev) return;

    // Ctrl + Shift + K
    if (e.ctrlKey && e.shiftKey && (e.key === 'K' || e.key === 'k')) {
      e.preventDefault();
      try { window.electronAPI.exitKiosk(); } catch (_) {}
    }
  });
})();

// ----------------------------------------------------
// Windows kiosk: pomocné vyvolání touch klávesnice
// (na některých POS se v kiosk režimu neotevře automaticky)
// ----------------------------------------------------
(function setupWindowsTouchKeyboardOnFocus() {
  if (!window.electronAPI || typeof window.electronAPI.showTouchKeyboard !== 'function') return;

  // pouze zařízení s touch (na běžném PC s myší/klávesnicí to nechceme rušit)
  const hasTouch = (navigator.maxTouchPoints || 0) > 0;
  if (!hasTouch) return;

  let lastCall = 0;

  const shouldTrigger = (el) => {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'textarea') return !(el.readOnly || el.disabled);
    if (tag !== 'input') return false;
    if (el.readOnly || el.disabled) return false;

    const type = (el.getAttribute('type') || 'text').toLowerCase();
    // typy, kde klávesnice nemá smysl
    if (['checkbox','radio','range','button','submit','reset','file','color','hidden'].includes(type)) return false;
    return true;
  };

  // Capturing, aby to fungovalo i v modalech
  document.addEventListener('focusin', (ev) => {
    const t = ev.target;
    if (!shouldTrigger(t)) return;

    const now = Date.now();
    if (now - lastCall < 600) return; // jednoduchý debounce
    lastCall = now;

    try { window.electronAPI.showTouchKeyboard(); } catch (_) {}
  }, true);
})();