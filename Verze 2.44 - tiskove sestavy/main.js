const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');

const APP_PROTOCOL = 'app';
const APP_HOST = 'pos';


// -------------------- Licence (offline-first) --------------------
// Jednoduchý licenční základ pro pokladnu:
// - 14 dní plná DEMO verze
// - licence: měsíční / trvalá (ročně upgrade řešíme přes datum "updatesUntil")
// - měsíční: pokud není zaplaceno, zablokuje markování až 7. den v dalším měsíci
//
// Pozn.: Online aktivaci přes vlastní server (Node/Express) lze doplnit později.
// Aktuálně podporujeme offline aktivační token ve formátu: POS2.<payload>.<sig>
// kde <sig> je ECDSA P-256 podpis (SHA-256) v IEEE-P1363 formátu (64 bytů).
// Soukromý klíč je pouze v tvém generátoru. V pokladně je jen veřejný klíč.

const LICENSE_PRODUCT_ID = 'pos-pokladna';
const LICENSE_TRIAL_DAYS = 14;
const LICENSE_MONTHLY_GRACE_DAYS = 7;

// --- Offline licence (bez serveru) ---
// Aktivační kód je podepsaný token ve formátu: POS2.<payload>.<sig>
// - payload je base64url(JSON)
// - sig je ECDSA P-256 podpis (SHA-256) v IEEE-P1363 formátu (64 bytů) base64url
// V pokladně je pouze veřejný klíč. Soukromý klíč je jen ve tvém generátoru.
const LICENSE_TOKEN_PREFIX = 'POS2';

// Veřejný klíč pro ověření licenčních tokenů (JWK, ECDSA P-256)
const LICENSE_PUBLIC_JWK = {"kty": "EC", "x": "72sI1JYAQkpKnlssqR_kjo3DIsCDE3LknCWU7Fw5Oys", "y": "JkWYON1qG_ajhVy1riTVwjz3Doe7nS2L2NylRwDMM2w", "crv": "P-256"};

// Interní testovací klíč (funguje jen na vyjmenovaných zařízeních)
const LICENSE_DEV_KEY = 'DEV-4121';
const LICENSE_DEV_ALLOWED_DEVICE_IDS = new Set([
  'POS-D8E6-21AC-7545',
  'POS-3C03-80D1-FBE3'
]);



// --- Offline krátký aktivační klíč (snadné ruční zadání) ---
// Formát: XXXX-XXXX-XXXX-XXXX (bez prefixu)
// Interně je to Base32 (16 znaků = 80 bitů) s kontrolou přes HMAC-SHA256.
// POZOR: Tento klíč je určený pro OFFLINE aktivaci bez serveru.
// Generátor (HTML) obsahuje tajný klíč, tento soubor (pokladna) obsahuje jen ověřovací tajemství.
// Pokud by někdo extrahoval asar a reverse-engineeroval aplikaci, může teoreticky tajemství získat.
// Pro malé/SMB použití je to běžný kompromis za offline provoz a krátký klíč.
const LICENSE_SHORT_KEY_VERSION = 1;
// Base32 abeceda bez 0/O a 1/I (aby se to nepletlo při ručním zadání)
const LICENSE_SHORT_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Tajný klíč pro HMAC (musí být stejný v generátoru i v pokladně) – base64url bez =
const LICENSE_SHORT_SECRET_B64 = 'LzK9AlZpiSvPBt_Tb1oL11kaGRTbY3cpiqte42uAW50';
// Základ pro datum (počítáme dny od 2020-01-01 UTC)
const LICENSE_SHORT_BASE_DATE_UTC_MS = Date.UTC(2020, 0, 1);
// Datum build verze (používá se pro roční upgrade / aktualizace)
// -> při nové verzi se to automaticky posune podle času souboru main.js
function _getBuildDate() {
  try {
    const st = fs.statSync(__filename);
    return (st && st.mtime) ? new Date(st.mtime) : new Date();
  } catch (_) {
    return new Date();
  }
}
const APP_BUILD_DATE = _getBuildDate();

const licenseStateFile = () => path.join(app.getPath('userData'), 'pos_license.json');

function _safeReadJson(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const txt = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(txt);
  } catch (e) {
    console.error('[license] read error', e);
    return fallback;
  }
}

function _safeWriteJson(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (e) {
    console.error('[license] write error', e);
    return false;
  }
}

function _makeDeviceId() {
  // Krátké ID zařízení (pro aktivaci / podporu)
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase(); // 12 znaků
  return `POS-${hex.slice(0,4)}-${hex.slice(4,8)}-${hex.slice(8)}`;
}

function _ensureLicenseState() {
  const file = licenseStateFile();
  const st = _safeReadJson(file, {}) || {};
  let changed = false;

  if (!st.deviceId || typeof st.deviceId !== 'string') {
    st.deviceId = _makeDeviceId();
    changed = true;
  }
  if (!st.firstRunAt || typeof st.firstRunAt !== 'string') {
    st.firstRunAt = new Date().toISOString();
    changed = true;
  }
  if (!st.license || typeof st.license !== 'object') {
    st.license = null; // { plan, paidUntil, updatesUntil, token, activatedAt, ... }
    changed = true;
  }

  if (changed) _safeWriteJson(file, st);
  return st;
}

function _b64urlEncode(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function _b64urlDecodeToBuffer(str) {
  const s = (str || '').toString().replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s + pad, 'base64');
}



// ----- Krátký klíč: Base32 decode + HMAC ověření -----
let _b32MapCache = null;
function _getB32Map() {
  if (_b32MapCache) return _b32MapCache;
  const map = Object.create(null);
  const alpha = LICENSE_SHORT_ALPHABET;
  for (let i = 0; i < alpha.length; i++) map[alpha[i]] = i;
  _b32MapCache = map;
  return map;
}

function _normalizeShortKey(rawKey) {
  return String(rawKey || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, ''); // odstraní pomlčky / mezery
}

function _looksLikeShortKey(rawKey) {
  const s = _normalizeShortKey(rawKey);
  return s.length === 16;
}

function _base32DecodeToBuffer(base32Str) {
  const s = String(base32Str || '').toUpperCase();
  const map = _getB32Map();

  let bits = 0;
  let value = 0;
  const out = [];

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const v = map[ch];
    if (v === undefined) return null;

    value = (value << 5) | v;
    bits += 5;

    while (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 0xff);
    }
  }

  // očekáváme přesně 80 bitů => 10 bytů, bez zbytku
  if (bits !== 0) return null;
  return Buffer.from(out);
}

let _shortSecretBuf = null;
function _getShortSecretBuf() {
  if (_shortSecretBuf) return _shortSecretBuf;
  _shortSecretBuf = _b64urlDecodeToBuffer(LICENSE_SHORT_SECRET_B64);
  return _shortSecretBuf;
}

function _daysSinceBaseToYmd(days) {
  const ms = LICENSE_SHORT_BASE_DATE_UTC_MS + (days * 86400000);
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function _hmacShortKey(deviceId, payloadInt) {
  const secret = _getShortSecretBuf();
  if (!secret || !secret.length) return null;

  const msg = `${LICENSE_PRODUCT_ID}|${String(deviceId || '').trim()}|${payloadInt}`;
  const digest = crypto.createHmac('sha256', secret).update(msg, 'utf8').digest();
  return digest.subarray(0, 7); // 56 bitů
}

function _verifyAndDecodeShortKey(rawKey, expectedDeviceId) {
  const clean = _normalizeShortKey(rawKey);

  if (clean.length !== 16) return { ok: false, error: 'Neplatný formát kódu.' };

  const decoded = _base32DecodeToBuffer(clean);
  if (!decoded || decoded.length !== 10) return { ok: false, error: 'Neplatný formát kódu.' };

  const payloadInt = ((decoded[0] << 16) | (decoded[1] << 8) | decoded[2]) >>> 0;
  const mac = decoded.subarray(3, 10);

  const version = (payloadInt >>> 20) & 0x0f;
  const planBits = (payloadInt >>> 18) & 0x03;
  const days = (payloadInt >>> 2) & 0xffff;
  // const reserved = payloadInt & 0x03;

  if (version !== LICENSE_SHORT_KEY_VERSION) {
    return { ok: false, error: 'Neplatná verze licenčního kódu.' };
  }

  let plan = null;
  if (planBits === 0) plan = 'perpetual';
  else if (planBits === 1) plan = 'monthly';
  else return { ok: false, error: 'Neznámý typ licence.' };

  const deviceId = String(expectedDeviceId || '').trim();
  const expectedMac = _hmacShortKey(deviceId, payloadInt);
  if (!expectedMac || expectedMac.length !== 7) return { ok: false, error: 'Chyba ověření licence.' };

  try {
    if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expectedMac))) {
      return { ok: false, error: 'Neplatný nebo poškozený kód.' };
    }
  } catch (_) {
    // fallback
    if (String(mac.toString('hex')) !== String(expectedMac.toString('hex'))) {
      return { ok: false, error: 'Neplatný nebo poškozený kód.' };
    }
  }

  const ymd = _daysSinceBaseToYmd(days);

  const payload = {
    productId: LICENSE_PRODUCT_ID,
    deviceId,
    plan,
    issuedAt: new Date().toISOString(),
    licenseId: null,
    customer: null
  };

  if (plan === 'perpetual') payload.updatesUntil = ymd;
  if (plan === 'monthly') payload.paidUntil = ymd;

  return { ok: true, payload };
}


let _licensePublicKeyObj = null;

function _getLicensePublicKeyObj() {
  if (_licensePublicKeyObj) return _licensePublicKeyObj;
  try {
    _licensePublicKeyObj = crypto.createPublicKey({ key: LICENSE_PUBLIC_JWK, format: 'jwk' });
  } catch (e) {
    console.error('[license] public key error', e);
    _licensePublicKeyObj = null;
  }
  return _licensePublicKeyObj;
}

function _verifyTokenSignature(payloadB64, sigB64) {
  try {
    const pubKey = _getLicensePublicKeyObj();
    if (!pubKey) return false;

    const sig = _b64urlDecodeToBuffer(sigB64);
    if (!sig || sig.length !== 64) return false;

    const data = Buffer.from(String(payloadB64 || ''), 'utf8');
    return crypto.verify('sha256', data, { key: pubKey, dsaEncoding: 'ieee-p1363' }, sig);
  } catch (e) {
    console.error('[license] verify error', e);
    return false;
  }
}

function _verifyAndDecodeToken(token, expectedDeviceId) {
  const t = String(token || '').trim();
  const parts = t.split('.');
  if (parts.length !== 3) return { ok: false, error: 'Neplatný formát kódu.' };
  if (parts[0] !== LICENSE_TOKEN_PREFIX) return { ok: false, error: 'Neplatný formát kódu.' };

  const payloadB64 = parts[1];
  const sigB64 = parts[2];

  if (!_verifyTokenSignature(payloadB64, sigB64)) {
    return { ok: false, error: 'Neplatný nebo poškozený kód.' };
  }

  let payload;
  try {
    payload = JSON.parse(_b64urlDecodeToBuffer(payloadB64).toString('utf-8'));
  } catch (e) {
    return { ok: false, error: 'Neplatný obsah kódu.' };
  }

  // základní validace
  if (!payload || typeof payload !== 'object') return { ok: false, error: 'Neplatný obsah kódu.' };
  if (payload.productId !== LICENSE_PRODUCT_ID) return { ok: false, error: 'Tento kód není pro tuto aplikaci.' };
  if (expectedDeviceId && payload.deviceId && payload.deviceId !== expectedDeviceId) {
    return { ok: false, error: 'Kód je vázán na jiné zařízení.' };
  }
  if (payload.plan !== 'monthly' && payload.plan !== 'perpetual') {
    return { ok: false, error: 'Neznámý typ licence.' };
  }

  // pro perpetual očekáváme updatesUntil (roční upgrade)
  if (payload.plan === 'perpetual') {
    if (payload.updatesUntil && !_parseYmdEndOfDay(payload.updatesUntil)) {
      return { ok: false, error: 'Neplatné datum aktualizací.' };
    }
  }

  // pro monthly očekáváme paidUntil
  if (payload.plan === 'monthly') {
    if (!payload.paidUntil || !_parseYmdEndOfDay(payload.paidUntil)) {
      return { ok: false, error: 'Chybí datum měsíční licence.' };
    }
  }

  return { ok: true, payload };
}

function _parseYmdEndOfDay(ymd) {
  // očekává YYYY-MM-DD, vrací lokální Date na konci dne
  if (!ymd || typeof ymd !== 'string') return null;
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10) - 1;
  const d = parseInt(m[3], 10);
  return new Date(y, mo, d, 23, 59, 59, 999);
}

function _daysLeft(toDate) {
  try {
    const now = new Date();
    const diff = (toDate.getTime() - now.getTime());
    return Math.max(0, Math.ceil(diff / (24 * 3600 * 1000)));
  } catch (_) {
    return 0;
  }
}

function _computeLicenseStatus(st) {
  const now = new Date();

  // 1) aktivovaná licence (dev / token)
  if (st.license && typeof st.license === 'object') {
    const lic = st.license;

    if (lic.plan === 'perpetual') {
      const updEnd = lic.updatesUntil ? _parseYmdEndOfDay(lic.updatesUntil) : null;

      // Roční upgrade / aktualizace: pokud je build aplikace novější než updatesUntil, vyžadujeme nový klíč
      if (updEnd && APP_BUILD_DATE > updEnd) {
        return {
          mode: 'upgrade_required',
          canSell: false,
          plan: 'perpetual',
          deviceId: st.deviceId,
          message: 'Vypršel roční upgrade pro aktualizace. Pro tuto verzi aktivujte nový licenční klíč.',
          updatesUntil: lic.updatesUntil || null,
          isDev: !!lic.isDev,
          buildDate: APP_BUILD_DATE.toISOString()
        };
      }

      return {
        mode: 'perpetual',
        canSell: true,
        plan: 'perpetual',
        deviceId: st.deviceId,
        message: 'Trvalá licence',
        updatesUntil: lic.updatesUntil || null,
        isDev: !!lic.isDev,
        buildDate: APP_BUILD_DATE.toISOString()
      };
    }

    if (lic.plan === 'monthly') {
      const paidUntil = _parseYmdEndOfDay(lic.paidUntil);
      if (!paidUntil) {
        // chybné údaje -> ber jako neaktivní
        return {
          mode: 'invalid',
          canSell: false,
          plan: 'monthly',
          deviceId: st.deviceId,
          message: 'Neplatná licence (chybí datum).'
        };
      }

      const graceEnd = new Date(paidUntil.getTime() + LICENSE_MONTHLY_GRACE_DAYS * 24 * 3600 * 1000);

      if (now <= paidUntil) {
        return {
          mode: 'monthly',
          canSell: true,
          plan: 'monthly',
          deviceId: st.deviceId,
          paidUntil: lic.paidUntil,
          graceUntil: graceEnd.toISOString(),
          daysLeft: _daysLeft(paidUntil),
          message: 'Měsíční licence je aktivní'
        };
      }

      if (now <= graceEnd) {
        return {
          mode: 'monthly_grace',
          canSell: true,
          plan: 'monthly',
          deviceId: st.deviceId,
          paidUntil: lic.paidUntil,
          graceUntil: graceEnd.toISOString(),
          daysLeft: _daysLeft(graceEnd),
          message: 'Měsíční licence – čeká na prodloužení'
        };
      }

      return {
        mode: 'monthly_expired',
        canSell: false,
        plan: 'monthly',
        deviceId: st.deviceId,
        paidUntil: lic.paidUntil,
        graceUntil: graceEnd.toISOString(),
        message: 'Vypršelo měsíční předplatné'
      };
    }
  }

  // 2) trial
  const firstRun = new Date(st.firstRunAt || now.toISOString());
  const trialEnd = new Date(firstRun.getTime() + LICENSE_TRIAL_DAYS * 24 * 3600 * 1000);

  if (now <= trialEnd) {
    return {
      mode: 'trial',
      canSell: true,
      plan: 'trial',
      deviceId: st.deviceId,
      trialEndsAt: trialEnd.toISOString(),
      daysLeft: _daysLeft(trialEnd),
      message: `Zkušební verze (zbývá ${_daysLeft(trialEnd)} dní)`
    };
  }

  return {
    mode: 'trial_expired',
    canSell: false,
    plan: 'trial',
    deviceId: st.deviceId,
    trialEndsAt: trialEnd.toISOString(),
    message: 'Vypršela zkušební verze'
  };
}



// Stabilní origin pro data (localStorage) -> app://pos
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_PROTOCOL,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      allowServiceWorkers: true
    }
  }
]);

let mainWindow = null;

function registerAppProtocol() {
  protocol.registerFileProtocol(APP_PROTOCOL, (request, callback) => {
    try {
      const url = new URL(request.url);
      if (url.host && url.host !== APP_HOST) {
        // Nečekaný host – pro jistotu vrátíme chybu
        return callback({ error: -10 }); // net::ERR_ACCESS_DENIED
      }

      let pathname = decodeURIComponent(url.pathname || '/');
      if (pathname === '/' || pathname.trim() === '') pathname = '/index.html';

      const appPath = app.getAppPath();
      const targetPath = path.normalize(path.join(appPath, pathname));

      // Ochrana proti ../
      if (!targetPath.startsWith(appPath)) {
        return callback({ error: -10 }); // net::ERR_ACCESS_DENIED
      }

      callback({ path: targetPath });
    } catch (err) {
      console.error('protocol error', err);
      callback({ error: -324 }); // net::ERR_EMPTY_RESPONSE
    }
  });
}

function createWindow() {
  const isDev = !app.isPackaged;

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    backgroundColor: '#0b1220',
    kiosk: !isDev,       // v ostré (packaged) verzi kiosk
    fullscreen: !isDev,  // v ostré (packaged) verzi fullscreen
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setMenuBarVisibility(false);

  // Blokace F5 / Ctrl+R / DevTools v kiosk režimu
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    const key = (input.key || '').toLowerCase();
    const isCtrl = !!(input.control || input.meta); // meta pro mac
    const isAlt = !!input.alt;
    const isShift = !!input.shift;

    // reload / close
    if (key === 'f5' || (isCtrl && key === 'r') || (isCtrl && key === 'w') || (isAlt && key === 'f4')) {
      event.preventDefault();
      return;
    }

    // devtools
    if (isCtrl && isShift && (key === 'i' || key === 'j' || key === 'c')) {
      event.preventDefault();
      return;
    }
  });

  win.once('ready-to-show', () => win.show());

  win.loadURL(`${APP_PROTOCOL}://${APP_HOST}/`);

  return win;
}

// -------------------- IPC --------------------

ipcMain.handle('getPrinters', async (event) => {
  try {
    const wc = event.sender;
    const printers = typeof wc.getPrintersAsync === 'function'
      ? await wc.getPrintersAsync()
      : (typeof wc.getPrinters === 'function' ? wc.getPrinters() : []);

    return (printers || []).map(p => p && p.name).filter(Boolean);
  } catch (e) {
    console.error(e);
    return [];
  }
});

ipcMain.handle('print', async (event, opts = {}) => {
  const wc = event.sender;
  const deviceName = typeof opts.deviceName === 'string' ? opts.deviceName : '';
  const silent = typeof opts.silent === 'boolean' ? opts.silent : true;

  return new Promise((resolve) => {
    try {
      wc.print(
        { silent, printBackground: true, deviceName },
        (success, failureReason) => resolve({ success, failureReason: failureReason || '' })
      );
    } catch (e) {
      console.error(e);
      resolve({ success: false, failureReason: String(e && e.message ? e.message : e) });
    }
  });
});

// Tisk HTML účtenky v samostatném okně (aby se neaplikoval @media print z hlavní aplikace)
ipcMain.handle('printReceiptHtml', async (event, payload = {}) => {
  const deviceName = typeof payload.deviceName === 'string' ? payload.deviceName : '';
  const silent = typeof payload.silent === 'boolean' ? payload.silent : true;
  const paperMm = parseInt(payload.width, 10) || 80;
  const html = typeof payload.html === 'string' ? payload.html : '';

  if (!html.trim()) {
    return { success: false, failureReason: 'Empty receipt HTML.' };
  }

  // šířka papíru v px (používáme stejné hodnoty jako náhled v aplikaci)
  const paperPx = paperMm === 58 ? 220 : 300;

  // --- Nastavení vzhledu tisku (písmo + okraje) ---
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const numOr = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const defaultScale = (paperMm === 58) ? 80 : 90;
  const fontScale = clamp(numOr(payload.fontScale, defaultScale), 50, 150);

  const marginTop = clamp(numOr(payload.marginTop, 0), 0, 20);
  const marginRight = clamp(numOr(payload.marginRight, 0), 0, 20);
  const marginBottom = clamp(numOr(payload.marginBottom, 0), 0, 20);
  const marginLeft = clamp(numOr(payload.marginLeft, 0), 0, 20);

  const defaultFontStack = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
  const rawFontFamily = (payload.fontFamily || '').toString().trim();
  const safeFontFamily = rawFontFamily.replace(/[\r\n<>;]/g, '').slice(0, 200);
  const fontFamily = safeFontFamily ? safeFontFamily : defaultFontStack;

  const doc = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Receipt</title>
  <style>
    /* Minimalistický, ostrý tisk */
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin:0; padding:0; background:#fff; color:#000; }
    body { font-family: ${fontFamily}; font-size: ${fontScale}%; }
    .paper { width: ${paperPx}px; padding: ${marginTop}mm ${marginRight}mm ${marginBottom}mm ${marginLeft}mm; box-sizing: border-box; }
    .r-center { text-align:center; }
    .r-row { display:flex; justify-content:space-between; gap:10px; }
    .r-row span:first-child { flex: 1 1 auto; min-width: 0; }
    .r-row span:last-child { flex: 0 0 auto; text-align:right; }
    .r-line { text-align:center; margin:2px 0; white-space: pre-wrap; }
    .r-bold { font-weight:700; }
    .r-total { font-weight:800; font-size:1.1em; }

    /* DPH tabulka (když je plátce) */
    .vat-table { display:flex; flex-direction:column; gap:2px; }
    .vat-row { display:flex; justify-content:space-between; gap:8px; }
    .vat-row span { width: 33%; text-align:right; }
    .vat-row span:first-child { text-align:left; }
    .vat-header { font-weight:700; border-bottom:1px solid #eee; padding-bottom:2px; margin-bottom:2px; }

    /* Rozpis DPH na účtence s písmenem sazby (A/B/C) úplně vpravo */
    .vat-table-codes .vat-row {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr auto;
      column-gap: 8px;
      align-items: baseline;
    }
    .vat-table-codes .vat-row span { width:auto; text-align:right; }
    .vat-table-codes .vat-row span:first-child { text-align:left; }
    .vat-table-codes .vat-row span:last-child { min-width: 24px; }

    hr { border:none; border-top:1px dashed #000; margin:6px 0; }
    @page { margin: 0; }
  </style>
</head>
<body>
  <div class="paper">
    ${html}
  </div>
</body>
</html>`;

  // V macOS/některých ovladačích může být data: URL problematické -> uložíme do temp souboru a načteme přes loadFile
  const tmpDir = app.getPath('temp');
  const tmpFile = path.join(tmpDir, `pos_receipt_${Date.now()}_${Math.random().toString(16).slice(2)}.html`);

  try {
    fs.writeFileSync(tmpFile, doc, 'utf8');
  } catch (e) {
    console.error(e);
    return { success: false, failureReason: 'Cannot write temp receipt file.' };
  }

  const printWin = new BrowserWindow({
    width: Math.max(360, paperPx + 40),
    height: 650,
    show: false,
    backgroundColor: '#ffffff',
    // Důležité: ať okno renderuje i když je skryté (kvůli tisku)
    paintWhenInitiallyHidden: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // ať není throttling na pozadí (může způsobit prázdný tisk u některých sestav)
      backgroundThrottling: false
    }
  });

  try {
    await printWin.loadFile(tmpFile);

    // Počkej na 2 animation frame (jistota, že layout proběhl)
    await printWin.webContents.executeJavaScript(
      'new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))'
    );

    // Force render (některé ovladače/printery v macOS tisknou prázdně, když okno ještě "nepaintlo")
    try { await printWin.webContents.capturePage(); } catch (_) {}

    return await new Promise((resolve) => {
      try {
        printWin.webContents.print(
          { silent, printBackground: true, deviceName },
          (success, failureReason) => {
            try { if (!printWin.isDestroyed()) printWin.close(); } catch (_) {}
            try { fs.unlinkSync(tmpFile); } catch (_) {}
            resolve({ success, failureReason: failureReason || '' });
          }
        );
      } catch (e) {
        console.error(e);
        try { if (!printWin.isDestroyed()) printWin.close(); } catch (_) {}
        try { fs.unlinkSync(tmpFile); } catch (_) {}
        resolve({ success: false, failureReason: String(e && e.message ? e.message : e) });
      }
    });
  } catch (e) {
    console.error(e);
    try { if (!printWin.isDestroyed()) printWin.close(); } catch (_) {}
    try { fs.unlinkSync(tmpFile); } catch (_) {}
    return { success: false, failureReason: String(e && e.message ? e.message : e) };
  }
});
const snapshotFile = () => path.join(app.getPath('userData'), 'pos_snapshot.json');

ipcMain.handle('saveSnapshot', async (event, snapshot) => {
  try {
    fs.writeFileSync(snapshotFile(), JSON.stringify(snapshot, null, 2), 'utf-8');
    return { success: true };
  } catch (e) {
    console.error(e);
    return { success: false, error: String(e && e.message ? e.message : e) };
  }
});

ipcMain.handle('loadSnapshot', async () => {
  try {
    const f = snapshotFile();
    if (!fs.existsSync(f)) return null;
    const txt = fs.readFileSync(f, 'utf-8');
    return JSON.parse(txt);
  } catch (e) {
    console.error(e);
    return null;
  }
});


// -------------------- Licence IPC --------------------
ipcMain.handle('license:getStatus', async () => {
  try {
    const st = _ensureLicenseState();
    return _computeLicenseStatus(st);
  } catch (e) {
    console.error(e);
    return { mode: 'error', canSell: true, message: 'Chyba licence (fallback povolen).' };
  }
});

ipcMain.handle('license:activate', async (event, rawKey) => {
  try {
    const key = String(rawKey || '').trim();
    if (!key) return { success: false, error: 'Zadejte prosím licenční klíč.' };

    const st = _ensureLicenseState();

    // Tajný testovací klíč (pro tvoje testovací PC)
    if (key === LICENSE_DEV_KEY) {
      if (!LICENSE_DEV_ALLOWED_DEVICE_IDS.has(st.deviceId)) {
        return { success: false, error: 'Tento testovací klíč není pro toto zařízení.' };
      }
      st.license = {
        plan: 'perpetual',
        activatedAt: new Date().toISOString(),
        updatesUntil: '2099-12-31',
        isDev: true,
        token: 'DEV'
      };
      _safeWriteJson(licenseStateFile(), st);
      return { success: true, status: _computeLicenseStatus(st) };
    }


    // Krátký offline klíč (XXXX-XXXX-XXXX-XXXX)
    if (_looksLikeShortKey(key)) {
      const vr = _verifyAndDecodeShortKey(key, st.deviceId);
      if (!vr.ok) return { success: false, error: vr.error || 'Neplatný kód.' };

      const p = vr.payload || {};
      const lic = {
        plan: p.plan,
        activatedAt: new Date().toISOString(),
        token: String(key || '').trim(),
        paidUntil: p.paidUntil || null,
        updatesUntil: p.updatesUntil || null,
        licenseId: p.licenseId || null,
        customer: p.customer || null,
        isDev: false
      };

      st.license = lic;
      _safeWriteJson(licenseStateFile(), st);
      return { success: true, status: _computeLicenseStatus(st) };
    }

    // Offline aktivační token (POS2.<payload>.<sig>)
    if (key.startsWith(LICENSE_TOKEN_PREFIX + '.')) {
      const vr = _verifyAndDecodeToken(key, st.deviceId);
      if (!vr.ok) return { success: false, error: vr.error || 'Neplatný kód.' };

      const p = vr.payload || {};
      const lic = {
        plan: p.plan,
        activatedAt: new Date().toISOString(),
        token: key,
        paidUntil: p.paidUntil || null,
        updatesUntil: p.updatesUntil || null,
        licenseId: p.licenseId || null,
        customer: p.customer || null
      };

      st.license = lic;
      _safeWriteJson(licenseStateFile(), st);
      return { success: true, status: _computeLicenseStatus(st) };
    }

    // Online aktivace (volitelné) – zatím není nasazeno
    return { success: false, error: 'Neplatný licenční klíč. Zadejte krátký aktivační klíč ve formátu XXXX-XXXX-XXXX-XXXX.' };
  } catch (e) {
    console.error(e);
    return { success: false, error: String(e && e.message ? e.message : e) };
  }
});

ipcMain.handle('license:deactivate', async () => {
  try {
    const st = _ensureLicenseState();
    st.license = null;
    _safeWriteJson(licenseStateFile(), st);
    return { success: true, status: _computeLicenseStatus(st) };
  } catch (e) {
    console.error(e);
    return { success: false, error: String(e && e.message ? e.message : e) };
  }
});

ipcMain.handle('exitKiosk', async (event) => {
  try {
    const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    if (!win) return { success: false };
    // Pozn.: dle zadání se při odchodu z kiosku gestem NEVYŽADUJE žádný PIN.
    // (Přihlášení do pokladny PINem zůstává zachované.)

    // --- vypnout kiosk/fullscreen ---
    win.setKiosk(false);
    win.setFullScreen(false);
    win.setAlwaysOnTop(false);
    win.show();

    return { success: true };
  } catch (e) {
    console.error(e);
    return { success: false, error: String(e && e.message ? e.message : e) };
  }
});

// Ukončit aplikaci (např. tlačítko na PIN obrazovce)
// Pozn.: Na některých POS sestavách může zůstat Electron proces viset (např. kvůli
// otevřenému handle). Proto zkoušíme nejdříve standardní ukončení jako při kliknutí
// na křížek a když se aplikace do chvíle neukončí, použijeme tvrdší fallback.
ipcMain.handle('app:quit', async (event) => {
  try {
    const senderWin = BrowserWindow.fromWebContents(event.sender);
    const win = senderWin || mainWindow;

    const relaxWindow = (w) => {
      if (!w || w.isDestroyed()) return;
      try { w.setKiosk(false); } catch (_) {}
      try { w.setFullScreen(false); } catch (_) {}
      try { w.setAlwaysOnTop(false); } catch (_) {}
      try { w.show(); } catch (_) {}
    };

    // 1) chovej se jako klik na X: zavři okna
    const wins = BrowserWindow.getAllWindows();
    for (const w of wins) {
      relaxWindow(w);
      try { w.close(); } catch (_) {}
    }

    // 2) ještě jednou zkus standardní quit (pokud okna zůstanou)
    setTimeout(() => {
      try { app.quit(); } catch (_) {}

      // 3) pojistka: pokud by app.quit() neukončil proces, ukončíme ho natvrdo
      setTimeout(() => {
        try { app.exit(0); } catch (_) {}
      }, 700);
    }, 120);

    // Pro jistotu: pokud máme konkrétní okno, zkusíme ho zavřít hned (kvůli UX)
    if (win && !win.isDestroyed()) {
      relaxWindow(win);
      try { win.close(); } catch (_) {}
    }

    return { success: true };
  } catch (e) {
    console.error(e);
    return { success: false, error: String(e && e.message ? e.message : e) };
  }
});

// -------------------- Windows Touch Keyboard (TabTip / OSK) --------------------
// V kiosk režimu se Windows touch klávesnice někdy neotevře automaticky.
// Renderer si může vyžádat zobrazení přes IPC a main proces zkusí spustit TabTip/OSK.

// Pozn.: child_process.spawn() u selhání (např. EACCES / ENOENT) emituje "error" event.
// Pokud na ChildProcess není navěšený listener, Node/Electron to bere jako neodchycenou
// výjimku a spadne celý main proces (přesně ten dialog "A JavaScript error occurred").
// Proto VŽDY chytáme "error" event a případně zkusíme další kandidát.

async function _spawnDetachedSafe(cmd, args = []) {
  return new Promise((resolve) => {
    try {
      const cp = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });

      let settled = false;
      const done = (ok, err) => {
        if (settled) return;
        settled = true;
        resolve({ ok, err });
      };

      cp.once('spawn', () => done(true, null));
      cp.once('error', (e) => done(false, e));

      // "fire-and-forget"
      cp.unref();
    } catch (e) {
      resolve({ ok: false, err: e });
    }
  });
}

async function _tryLaunchWindowsKeyboard() {
  try {
    if (process.platform !== 'win32') return { success: false, reason: 'not-win32' };

    const candidates = [];

    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pfx86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const windir = process.env.windir || 'C:\\Windows';

    // Modern touch keyboard
    candidates.push(path.join(pf, 'Common Files', 'microsoft shared', 'ink', 'TabTip.exe'));
    candidates.push(path.join(pfx86, 'Common Files', 'microsoft shared', 'ink', 'TabTip.exe'));

    // Accessibility on-screen keyboard
    candidates.push(path.join(windir, 'System32', 'osk.exe'));

    let lastErr = null;

    for (const exe of candidates) {
      try {
        if (!fs.existsSync(exe)) continue;

        const res = await _spawnDetachedSafe(exe);
        if (res.ok) return { success: true, launched: exe };
        lastErr = res.err;
      } catch (e) {
        lastErr = e;
      }
    }

    // Poslední pokus – zkusit OSK z PATH
    {
      const res = await _spawnDetachedSafe('osk.exe');
      if (res.ok) return { success: true, launched: 'osk.exe' };
      lastErr = res.err;
    }

    return {
      success: false,
      reason: 'not-found',
      error: lastErr ? String(lastErr && lastErr.message ? lastErr.message : lastErr) : ''
    };
  } catch (e) {
    console.error(e);
    return { success: false, reason: String(e && e.message ? e.message : e) };
  }
}

ipcMain.handle('showTouchKeyboard', async () => {
  return _tryLaunchWindowsKeyboard();
});

// -------------------- App lifecycle --------------------

app.whenReady().then(() => {
  // Windows identita aplikace (kvůli userData složce / notifikacím)
  try { app.setAppUserModelId('cz.pos.pokladna'); } catch (_) {}

  registerAppProtocol();
  mainWindow = createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
