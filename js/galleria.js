/* ============================================================
   iDesk — Galleria delle foto di un lavoro (Fase 3)
   ------------------------------------------------------------
   Il riquadro "Foto" nella scheda del lavoro: caricamento di più
   foto con "Riprova", filtri per momento e intervento, foto a
   schermo intero, didascalia, condivisione. I file li gestisce
   js/media.js, le chiamate a Supabase stanno in Store.
   ============================================================ */

'use strict';

const PHOTO_PHASES = [['prima', 'Prima'], ['durante', 'Durante'], ['dopo', 'Dopo']];

/* ---------- Quali foto ---------- */
/* visit: '' = tutte, NO_VISIT = quelle senza intervento, altrimenti l'intervento */
const NO_VISIT = 'senza';
let gallery = { jobId: '', visit: '', picking: false, picked: new Set() };

function jobPhotos(jobId) {
  const when = (row) => String(row.taken_at || row.created_at || '');
  return state.media.filter((m) => m.job_id === jobId && m.kind === 'foto' && String(m.mime).startsWith('image/'))
    .sort((a, b) => when(a).localeCompare(when(b)) || String(a.id).localeCompare(String(b.id)));
}

/* Le foto divise per intervento, dal più vecchio; in fondo quelle senza */
function photoGroups(jobId) {
  const all = jobPhotos(jobId);
  const visits = interventionsForJob(jobId);
  const known = new Set(visits.map((i) => i.id));
  return visits.map((i) => ({ id: i.id, label: visitLabel(i), rows: all.filter((m) => m.intervention_id === i.id) }))
    .concat({ id: NO_VISIT, label: 'Senza intervento', rows: all.filter((m) => !known.has(m.intervention_id)) })
    .filter((group) => group.rows.length);
}

function shownGroups() {
  return photoGroups(gallery.jobId).filter((group) => !gallery.visit || group.id === gallery.visit);
}

function shownPhotos() { return shownGroups().flatMap((group) => group.rows); }

function visitLabel(visit) {
  return fmtDate(visit.date) + ' · ' + (visit.title || 'Intervento');
}

function photoLabel(row) {
  const phase = PHOTO_PHASES.find(([key]) => key === row.phase);
  return [phase ? phase[1] : '', row.caption].filter(Boolean).join(', ') || 'Foto del lavoro';
}

/* ---------- Riquadro nella scheda ---------- */
function openGallery(jobId) {
  if (gallery.jobId !== jobId) gallery = { jobId, visit: '', picking: false, picked: new Set() };
  renderGallery();
}

function renderGallery() {
  const box = $('#job-gallery');
  if (!box || $('#job-id').value !== gallery.jobId) return;
  const all = jobPhotos(gallery.jobId);
  const groups = photoGroups(gallery.jobId);
  if (!groups.some((group) => group.id === gallery.visit)) gallery.visit = '';
  if (!all.length) gallery.picking = false;
  gallery.picked = new Set([...gallery.picked].filter((id) => all.some((m) => m.id === id)));
  const rows = shownPhotos();
  const picked = gallery.picked.size;

  box.innerHTML = photoProgressHtml(gallery.jobId) +
    (groups.some((group) => group.id !== NO_VISIT) ? '<div class="chips photo-visits">' + [{ id: '', label: 'Tutte', rows: all }, ...groups].map((group) =>
      '<button type="button" class="chip' + (gallery.visit === group.id ? ' active' : '') + '" aria-pressed="' + (gallery.visit === group.id) +
      '" data-action="photo-visit" data-id="' + esc(group.id) + '">' + esc(group.label) + ' (' + group.rows.length + ')</button>').join('') + '</div>' : '') +
    (rows.length ? shownGroups().map((group) => (!gallery.visit && groups.length > 1 ? '<h4 class="photo-group">' + esc(group.label) + '</h4>' : '') + '<div class="view-photos">' + group.rows.map((m) =>
      '<button type="button" class="photo-tile" data-action="photo-open" data-id="' + esc(m.id) + '"' +
      (gallery.picking ? ' aria-pressed="' + gallery.picked.has(m.id) + '"' : '') + ' aria-label="' + esc(photoLabel(m)) + '">' +
      '<img alt="" decoding="async">' + (gallery.picking ? '<span class="photo-tick">' + ICONS.check + '</span>' : '') + '</button>').join('') + '</div>').join('')
      : '<p class="muted">Nessuna foto ancora.</p>') +
    '<div class="photo-tools">' + (gallery.picking
      ? '<button type="button" class="btn primary" data-action="photo-share-picked"' + (picked ? '' : ' disabled') + '>Condividi' + (picked ? ' (' + picked + ')' : '') + '</button>' +
        '<button type="button" class="btn ghost" data-action="photo-pick">Annulla</button>'
      : '<button type="button" class="btn ghost photo-shoot" data-action="photo-shoot">' + ICONS.camera + '<span>Scatta</span></button>' +
        '<button type="button" class="btn ghost" data-action="photo-add">' + ICONS.plus + '<span>Aggiungi foto</span></button>' +
        (all.length ? '<button type="button" class="btn ghost" data-action="photo-pick">Scegli e condividi</button>' : '')) + '</div>';
  showThumbs(box, rows);
}

async function showThumbs(box, rows) {
  if (!rows.length) return;
  let urls = new Map();
  try {
    urls = await mediaUrls(rows, true);
  } catch (err) {
    console.error(err);
  }
  const asked = new Set(rows.map((row) => row.id));
  box.querySelectorAll('.photo-tile').forEach((tile) => {
    /* Il riquadro può essere stato ridisegnato intanto con altre foto */
    if (!asked.has(tile.dataset.id)) return;
    const url = urls.get(tile.dataset.id);
    tile.classList.toggle('missing', !url);
    const img = tile.querySelector('img');
    img.onerror = () => tile.classList.add('missing');
    if (url) img.src = url;
  });
}

/* ---------- Caricamento ----------
   Una foto per volta, anche a scheda chiusa. Quelle non riuscite restano in
   coda con "Riprova", già ridotte. */
let photoQueue = [];
let photoBatch = { jobId: '', done: 0, total: 0 };
let photoQueueRunning = false;

/* Dove vanno le foto nuove: l'intervento che si sta guardando, altrimenti quello
   di oggi. Il momento segue lo stato del lavoro. Si cambiano dalla foto. */
function newPhotoPlace(job) {
  const visit = gallery.jobId === job.id ? gallery.visit : '';
  const status = jobStatus(job);
  const today = interventionsForJob(job.id).filter((i) => i.date === todayISO() && i.status !== 'Annullato');
  return {
    phase: status === 'Chiuso' ? 'dopo' : (status === 'In corso' ? 'durante' : 'prima'),
    intervention_id: visit === NO_VISIT ? null : visit || (today.length === 1 ? today[0].id : null)
  };
}

function addJobPhotos(jobId, files) {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job || !files.length) return Promise.resolve();
  const place = newPhotoPlace(job);
  if (!photoQueue.some((p) => p.jobId === jobId)) photoBatch = { jobId, done: 0, total: 0 };
  if (photoBatch.jobId === jobId) photoBatch.total += files.length;
  photoQueue = photoQueue.concat(files.map((file) => ({ file, jobId, userId: state.user.id, place, ready: null, failed: false })));
  return runPhotoQueue();
}

function retryPhotos(jobId) {
  photoQueue.forEach((p) => { if (p.jobId === jobId) p.failed = false; });
  return runPhotoQueue();
}

function dropFailedPhotos(jobId) {
  photoQueue = photoQueue.filter((p) => p.jobId !== jobId || !p.failed);
  renderGallery();
}

/* Uscendo dall'account o eliminando il lavoro la sua coda finisce */
function waitingPhotos() {
  photoQueue = photoQueue.filter((p) => state.user && p.userId === state.user.id && state.jobs.some((j) => j.id === p.jobId));
  return photoQueue.length;
}

async function runPhotoQueue() {
  if (photoQueueRunning) { renderGallery(); return; }
  photoQueueRunning = true;
  let added = 0;
  try {
    for (;;) {
      waitingPhotos();
      const item = photoQueue.find((p) => !p.failed);
      if (!item) break;
      renderGallery();
      try {
        if (!item.ready) item.ready = await prepareMedia(item.file);
      } catch (err) {
        console.error(err);
        toast(err.message, 'error');
        photoQueue = photoQueue.filter((p) => p !== item);
        if (photoBatch.jobId === item.jobId) photoBatch.total -= 1;
        continue;
      }
      try {
        const time = Number(item.file.lastModified);
        await Store.addMedia(item.ready, { ...item.place, job_id: item.jobId, kind: 'foto', taken_at: time ? new Date(time).toISOString() : null });
        photoQueue = photoQueue.filter((p) => p !== item);
        if (photoBatch.jobId === item.jobId) photoBatch.done += 1;
        added += 1;
      } catch (err) {
        console.error(err);
        item.failed = true;
        item.why = photoErrorText(err);
      }
    }
  } finally {
    photoQueueRunning = false;
  }
  renderGallery();
  const failed = photoQueue.length;
  if (failed) toast(failed === 1 ? 'Una foto non è stata caricata: apri il lavoro e tocca Riprova.' : failed + ' foto non sono state caricate: apri il lavoro e tocca Riprova.', 'error');
  else if (added) toast(added + (added === 1 ? ' foto aggiunta.' : ' foto aggiunte.'), 'success');
}

/* Perché l'archivio non ha preso la foto: senza il motivo «Riprova» non aiuta */
function photoErrorText(err) {
  const text = String((err && err.message) || err || '').trim();
  const code = String((err && (err.statusCode || err.status || err.code)) || '');
  if (/fetch|network|timeout/i.test(text)) return 'la rete è caduta o è troppo lenta.';
  if (code === '401' || /jwt|token/i.test(text)) return 'l’accesso è scaduto: esci, rientra e riprova.';
  return 'l’archivio ha risposto «' + (text.slice(0, 160) || 'errore senza spiegazione') + '»' + (code ? ' (codice ' + code + ')' : '') + '.';
}

function photoProgressHtml(jobId) {
  const mine = photoQueue.filter((p) => p.jobId === jobId);
  if (!mine.length) return '';
  const waiting = mine.filter((p) => !p.failed).length;
  if (waiting) {
    const known = photoBatch.jobId === jobId && photoBatch.total;
    return '<div class="photo-progress" role="status"><p>' + (known ? 'Carico la foto ' + Math.min(photoBatch.done + 1, photoBatch.total) + ' di ' + photoBatch.total : 'Foto da caricare: ' + waiting) + '…</p>' +
      (known ? '<progress max="' + photoBatch.total + '" value="' + photoBatch.done + '"></progress>' : '') + '</div>';
  }
  return '<div class="photo-progress failed" role="alert"><p>' + (mine.length === 1 ? 'Una foto non è stata caricata.' : mine.length + ' foto non sono state caricate.') + '</p>' +
    (mine[0].why ? '<p class="photo-why">Motivo: ' + esc(mine[0].why) + '</p>' : '') +
    '<button type="button" class="btn primary" data-action="photo-retry">Riprova</button>' +
    '<button type="button" class="btn ghost" data-action="photo-drop">Lascia perdere</button></div>';
}

/* ---------- Schermo intero ---------- */
let viewer = { ids: [], id: '' };

function viewerRow() { return state.media.find((m) => m.id === viewer.id); }

function openPhoto(id) {
  viewer = { ids: shownPhotos().map((m) => m.id), id };
  openModal('photo-modal');
  showPhoto();
}

function movePhoto(step) {
  const next = viewer.ids[viewer.ids.indexOf(viewer.id) + step];
  if (!next || !$('#photo-form').hidden) return;
  viewer.id = next;
  showPhoto();
}

async function showPhoto() {
  const row = viewerRow();
  if (!row) { closeModal($('#photo-modal')); return; }
  const at = viewer.ids.indexOf(row.id);
  const visit = state.interventions.find((i) => i.id === row.intervention_id);
  $('#photo-title').textContent = 'Foto ' + (at + 1) + ' di ' + viewer.ids.length;
  $('#photo-caption').textContent = row.caption;
  $('#photo-info').textContent = [(PHOTO_PHASES.find(([key]) => key === row.phase) || [])[1], fmtDate(localDay(row.taken_at || row.created_at)), visit ? visit.title : ''].filter(Boolean).join(' · ');
  $('#photo-prev').disabled = at <= 0;
  $('#photo-next').disabled = at >= viewer.ids.length - 1;
  editPhoto(false);
  const img = $('#photo-image');
  const current = () => viewer.id === row.id;
  const error = $('#photo-error');
  error.hidden = true;
  img.alt = photoLabel(row);
  img.removeAttribute('src');
  img.onerror = () => { if (current() && img.getAttribute('src')) error.hidden = false; };
  try {
    /* Subito la miniatura già scaricata, poi la foto intera */
    const small = (await mediaUrls([row], true)).get(row.id);
    if (current() && small) img.src = small;
    const near = [row, ...[at + 1, at - 1].map((n) => state.media.find((m) => m.id === viewer.ids[n]))].filter(Boolean);
    const urls = await mediaUrls(near, false);
    if (!current()) return;
    if (urls.get(row.id)) img.src = urls.get(row.id);
    else error.hidden = false;
    near.slice(1).forEach((m) => { if (urls.get(m.id)) new Image().src = urls.get(m.id); });
  } catch (err) {
    console.error(err);
    if (current()) error.hidden = false;
  }
}

/* Il giorno sull'orologio di chi guarda, non quello di Londra */
function localDay(stamp) {
  const date = new Date(stamp);
  return Number.isNaN(date.getTime()) ? '' : isoFromDate(date);
}

function editPhoto(on) {
  const row = viewerRow();
  $('#photo-form').hidden = !on;
  $('#photo-view').hidden = on;
  if (!on || !row) return;
  rememberOpened(row);
  $('#photo-form-phase').innerHTML = '<option value="">Non indicato</option>' + PHOTO_PHASES.map(([key, label]) => '<option value="' + key + '">' + label + '</option>').join('');
  $('#photo-form-phase').value = row.phase;
  $('#photo-form-visit').innerHTML = '<option value="">Nessuno</option>' + interventionsForJob(row.job_id).map((i) => '<option value="' + esc(i.id) + '">' + esc(visitLabel(i)) + '</option>').join('');
  $('#photo-form-visit').value = row.intervention_id || '';
  $('#photo-form-caption').value = row.caption;
  $('#photo-form-caption').focus();
}

async function savePhoto(event) {
  event.preventDefault();
  const row = viewerRow();
  if (!row) return;
  const btn = $('#photo-form button[type="submit"]');
  btn.disabled = true;
  try {
    await Store.saveRow('media', { ...row, phase: $('#photo-form-phase').value, intervention_id: $('#photo-form-visit').value || null, caption: $('#photo-form-caption').value, fromWindow: true });
    renderGallery();
    if (viewer.id === row.id) showPhoto();
    toast('Foto aggiornata.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
}

async function deletePhoto() {
  const row = viewerRow();
  if (!row || !await askConfirm({ title: 'Eliminare la foto?', message: 'L’operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })) return;
  try {
    await Store.deleteMedia(row.id);
    const at = viewer.ids.indexOf(row.id);
    viewer.ids = viewer.ids.filter((id) => id !== row.id);
    if (viewer.id === row.id) {
      viewer.id = viewer.ids[Math.min(at, viewer.ids.length - 1)] || '';
    }
    renderGallery();
    if (!$('#photo-modal').hidden) showPhoto();
    toast('Foto eliminata.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  }
}

/* Le foto di un lavoro appena eliminato. Restituisce quante non si sono tolte. */
async function deletePhotosOf(rows) {
  let left = 0;
  for (const row of rows) {
    try {
      await Store.deleteMedia(row.id);
    } catch (err) {
      console.error(err);
      left += 1;
    }
  }
  return left;
}

/* ---------- Condivisione ----------
   Il telefono apre la condivisione solo subito dopo un tocco: se scaricare le
   foto ha richiesto troppo, restano pronte per il tocco successivo. */
let shareReady = { key: '', files: [] };
let shareBusy = false;

async function sharePhotos(rows) {
  if (!rows.length || shareBusy) return false;
  shareBusy = true;
  try {
    const key = rows.map((m) => m.id).join();
    if (shareReady.key !== key) {
      const files = [];
      for (const [i, row] of rows.entries()) {
        files.push(new File([await Store.downloadMedia(row.storage_path)], 'foto-' + (i + 1) + '.' + MEDIA_ENDINGS[row.mime], { type: row.mime }));
      }
      shareReady = { key, files };
    }
    const files = shareReady.files;
    if (!navigator.canShare || !navigator.canShare({ files })) {
      files.forEach((file) => downloadFile(file.name, file, file.type));
      toast('Qui non c’è la condivisione: ho scaricato ' + (files.length === 1 ? 'la foto' : 'le foto') + '.', 'success');
      return true;
    }
    await navigator.share({ files });
    return true;
  } catch (err) {
    if (err && err.name === 'AbortError') return false;
    if (err && err.name === 'NotAllowedError') {
      toast('Foto pronte: tocca di nuovo Condividi.', 'info');
      return false;
    }
    console.error(err);
    toast(friendlyError(err), 'error');
    return false;
  } finally {
    shareBusy = false;
  }
}

/* ---------- Comandi ---------- */
async function handlePhotoAction(action, id) {
  if (action === 'photo-add') { $('#job-photo-file').click(); return; }
  if (action === 'photo-shoot') { $('#job-photo-camera').click(); return; }
  if (action === 'photo-retry') { await retryPhotos(gallery.jobId); return; }
  if (action === 'photo-drop') { dropFailedPhotos(gallery.jobId); return; }
  if (action === 'photo-visit') { gallery.visit = id; renderGallery(); return; }
  if (action === 'photo-pick') {
    gallery.picking = !gallery.picking;
    gallery.picked = new Set();
    renderGallery();
    return;
  }
  if (action === 'photo-open') {
    if (!gallery.picking) { openPhoto(id); return; }
    if (!gallery.picked.delete(id)) gallery.picked.add(id);
    renderGallery();
    const tile = $('#job-gallery [data-action="photo-open"][data-id="' + id + '"]');
    if (tile) tile.focus({ preventScroll: true });
    return;
  }
  if (action === 'photo-share-picked') {
    if (await sharePhotos(jobPhotos(gallery.jobId).filter((m) => gallery.picked.has(m.id)))) {
      gallery.picking = false;
      gallery.picked = new Set();
      renderGallery();
    }
    return;
  }
  if (action === 'photo-share') { await sharePhotos([viewerRow()].filter(Boolean)); return; }
  if (action === 'photo-edit') { editPhoto(true); return; }
  if (action === 'photo-edit-cancel') { editPhoto(false); return; }
  if (action === 'photo-delete') { await deletePhoto(); return; }
  if (action === 'photo-move') movePhoto(Number(id));
}

function bindGallery() {
  ['#job-photo-file', '#job-photo-camera'].forEach((selector) => {
    $(selector).addEventListener('change', (event) => {
      const picked = Array.from(event.target.files || []);
      event.target.value = '';
      addJobPhotos($('#job-id').value, picked);
    });
  });
  $('#photo-form').addEventListener('submit', savePhoto);
  document.addEventListener('keydown', (event) => {
    if ($('#photo-modal').hidden || !$('#confirm-modal').hidden) return;
    if (event.key === 'ArrowLeft') movePhoto(-1);
    if (event.key === 'ArrowRight') movePhoto(1);
  });
  const stage = $('#photo-stage');
  let start = null;
  stage.addEventListener('touchstart', (event) => {
    start = event.touches.length === 1 ? [event.touches[0].clientX, event.touches[0].clientY] : null;
  }, { passive: true });
  stage.addEventListener('touchend', (event) => {
    if (!start || event.touches.length) return;
    const x = event.changedTouches[0].clientX - start[0];
    const y = event.changedTouches[0].clientY - start[1];
    start = null;
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) movePhoto(x < 0 ? 1 : -1);
  });
  /* Chiudendo iDesk adesso le foto in coda si perderebbero */
  window.addEventListener('beforeunload', (event) => {
    if (waitingPhotos()) event.preventDefault();
  });
}
