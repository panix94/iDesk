/* ============================================================
   iDesk — Foto e documenti nell'archivio privato (passo 0.7b)
   ------------------------------------------------------------
   Riduce le foto, ne fa la miniatura, le carica e dà gli indirizzi
   temporanei per mostrarle. Le chiamate a Supabase stanno in Store
   (js/store.js). Le schermate arrivano con la Fase 3 del piano.
   ============================================================ */

'use strict';

const MEDIA_MAX_SIDE = 1600;
const MEDIA_THUMB_SIDE = 320;
const MEDIA_QUALITY = 0.8;
const MEDIA_MAX_BYTES = 10485760;
/* Gli indirizzi firmati valgono un'ora: si richiedono poco prima che scadano */
const MEDIA_URL_SECONDS = 3600;
const mediaUrlCache = new Map();
/* Il browser non scrive un testo oltre i 500 milioni di caratteri circa: con
   troppe foto il backup intero non uscirebbe, dati compresi */
const MEDIA_BACKUP_BYTES = 200 * 1024 * 1024;

function loadMediaImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Questa immagine non si può leggere: prova con un’altra.')); };
    img.src = url;
  });
}

function drawMediaJpeg(img, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const pen = canvas.getContext('2d');
  /* Un disegno trasparente in JPEG diventerebbe nero */
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob
    ? resolve({ blob, width: canvas.width, height: canvas.height })
    : reject(new Error('Foto troppo grande per questo dispositivo.'))), 'image/jpeg', MEDIA_QUALITY));
}

/* Pronto per il caricamento: { blob, thumb, mime, width, height }. Un PDF resta
   com'è, senza miniatura. */
async function prepareMedia(file) {
  if (file.type === 'application/pdf') {
    if (!file.size || file.size > MEDIA_MAX_BYTES) throw new Error('Il PDF deve essere più piccolo di 10 MB.');
    return { blob: file, thumb: null, mime: file.type, width: null, height: null };
  }
  if (!String(file.type || '').startsWith('image/')) throw new Error('Puoi aggiungere solo foto e PDF.');
  const img = await loadMediaImage(file);
  const full = await drawMediaJpeg(img, MEDIA_MAX_SIDE);
  const small = await drawMediaJpeg(img, MEDIA_THUMB_SIDE);
  return { blob: full.blob, thumb: small.blob, mime: 'image/jpeg', width: full.width, height: full.height };
}

/* info: { job_id, intervention_id, kind, phase, caption, taken_at } */
async function uploadMedia(file, info) {
  return Store.addMedia(await prepareMedia(file), info || {});
}

/* Indirizzi temporanei: Map da id a indirizzo. small = miniatura, se c'è.
   Un file che non si trova manca dalla Map: gli altri si vedono lo stesso. */
async function mediaUrls(rows, small) {
  const pathOf = (row) => (small && row.thumb_path) || row.storage_path;
  const now = Date.now();
  const missing = [...new Set(rows.map(pathOf))].filter((path) => !(mediaUrlCache.has(path) && mediaUrlCache.get(path).until > now));
  if (missing.length) {
    (await Store.signMedia(missing, MEDIA_URL_SECONDS)).forEach((url, path) => {
      mediaUrlCache.set(path, { url, until: now + (MEDIA_URL_SECONDS - 300) * 1000 });
    });
  }
  return new Map(rows.map((row) => [row.id, mediaUrlCache.get(pathOf(row))])
    .filter(([, saved]) => saved && saved.until > now).map(([id, saved]) => [id, saved.url]));
}

/* ---------- Backup: il file viaggia dentro il JSON ---------- */
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(text) {
  const m = String(text || '').match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([a-z0-9+/=]+)$/i);
  if (!m) return null;
  try {
    return new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1].toLowerCase() });
  } catch (err) {
    return null;
  }
}

/* Le righe di media con il loro file, dalle più recenti. failed = quanti non si
   sono scaricati, left = quanti non ci stanno */
async function mediaForBackup(rows, maxBytes = MEDIA_BACKUP_BYTES) {
  const out = [];
  let failed = 0;
  let left = 0;
  let bytes = 0;
  for (const row of rows) {
    if (bytes + row.size > maxBytes) {
      left += 1;
      out.push(row);
      continue;
    }
    bytes += row.size;
    try {
      out.push({ ...row, file: await blobToDataUrl(await Store.downloadMedia(row.storage_path)) });
    } catch (err) {
      console.error(err);
      failed += 1;
      out.push(row);
    }
  }
  return { rows: out, failed, left };
}

/* Un file del backup torna nell'archivio così com'era, con percorso nuovo */
async function restoreMedia(row, links) {
  const blob = dataUrlToBlob(row.file);
  if (!blob) throw new Error('File mancante nel backup.');
  const ready = await prepareMedia(blob);
  return Store.addMedia({ ...ready, blob, mime: blob.type, width: row.width || ready.width, height: row.height || ready.height }, { ...row, ...links });
}
