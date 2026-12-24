/* ============================================================
   iDesk — Finestre (modali) e moduli
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ============================================================
   FINESTRE (MODALI)
   ============================================================ */

let lastFocused = null;

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  lastFocused = document.activeElement;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  setTimeout(() => {
    const first = modal.querySelector('input:not([type="hidden"]), select, textarea, button');
    if (first) first.focus();
  }, 60);
}

function closeModal(modal) {
  if (!modal) return;
  modal.hidden = true;
  const anyOpen = $$('.modal-backdrop').some((m) => !m.hidden);
  if (!anyOpen) document.body.classList.remove('modal-open');
  if (lastFocused && document.contains(lastFocused)) {
    try { lastFocused.focus(); } catch (e) { /* niente */ }
  }
}

/* ---------- Azioni dentro la finestra ----------
   Le righe degli elenchi si aprono toccandole; stampa, pagamento, duplica
   e le altre azioni stanno qui dentro (.modal-tools in alto, Elimina in
   fondo, .modal-delete). tools: { action, id, icon, label } oppure { href } */
const modalOpenedWith = new Map();

function modalValues(modal) {
  const fields = modal.querySelectorAll('form input:not([type="file"]), form select:not(#quote-price-item), form textarea');
  return JSON.stringify([[...fields].map((el) => (el.type === 'checkbox' ? el.checked : el.value)), modal.id === 'job-modal' ? jobPhotoStaging : null]);
}

function setModalTools(modalId, id, tools) {
  const modal = document.getElementById(modalId);
  const box = modal.querySelector('.modal-tools');
  if (box) {
    box.hidden = !id;
    box.innerHTML = !id ? '' : tools.filter(Boolean).map((t) => (t.href
      ? '<a class="btn ' + (t.icon === 'chat' ? 'wa' : 'ghost') + '" href="' + esc(t.href) + '"' + (t.icon === 'phone' ? '' : ' target="_blank" rel="noopener"') + '>'
      : '<button type="button" class="btn ghost" data-action="' + t.action + '" data-id="' + esc(t.id || id) + '">') +
      ICONS[t.icon] + '<span>' + esc(t.label) + '</span>' + (t.href ? '</a>' : '</button>')).join('');
  }
  const del = modal.querySelector('.modal-delete');
  del.hidden = !id;
  del.dataset.id = id || '';
  modalOpenedWith.set(modalId, modalValues(modal));
}

/* Dopo un'eliminazione. Con la rete lenta, nel frattempo l'utente può aver
   aperto un'altra scheda e scriverci: quella non si tocca, e se la finestra
   è già chiusa non si sposta nemmeno il cursore (lo fa closeModal). */
function closeDeletedCard(modalId, id) {
  const modal = document.getElementById(modalId);
  if (!modal.hidden && modal.querySelector('.modal-delete').dataset.id === id) closeModal(modal);
}

/* Stampa, duplica e le altre usano i dati SALVATI: con modifiche in corso
   uscirebbe un preventivo vecchio, quindi prima si salva. Le azioni che
   portano altrove chiudono la finestra di partenza. */
function readyForTool(tool) {
  const modal = tool.closest('.modal-backdrop');
  /* Aggiungere una foto non usa i dati salvati: si può fare anche a metà modifica */
  if (tool.getAttribute('data-action') === 'job-photo') return true;
  if (modalOpenedWith.get(modal.id) !== modalValues(modal)) {
    toast('Ci sono modifiche non salvate: tocca Salva, poi riapri e riprova.', 'error');
    return false;
  }
  const action = tool.getAttribute('data-action');
  if (action && !['print-quote', 'new-payment', 'close-job', 'reopen-job'].includes(action)) closeModal(modal);
  return true;
}

function askConfirm(options) {
  const opts = options || {};
  return new Promise((resolve) => {
    $('#confirm-title').textContent = opts.title || 'Sei sicuro?';
    $('#confirm-message').textContent = opts.message || '';
    const ok = $('#confirm-ok');
    const cancel = $('#confirm-cancel');
    ok.textContent = opts.confirmLabel || 'Conferma';
    ok.classList.remove('primary', 'danger');
    ok.classList.add(opts.danger ? 'danger' : 'primary');

    const modal = $('#confirm-modal');
    const finish = (result) => {
      ok.onclick = null;
      cancel.onclick = null;
      closeModal(modal);
      resolve(result);
    };

    ok.onclick = () => finish(true);
    cancel.onclick = () => finish(false);
    openModal('confirm-modal');
  });
}

/* ---------- Cliente ---------- */
/* Telefoni multipli: ogni riga ha prefisso separato (+39 predefinito)
   e numero; il salvataggio li unisce in forma internazionale. */
function clientPhoneRowHtml(entry) {
  const parts = splitPhone(entry || '');
  const options = PHONE_PREFIXES.map((p) =>
    '<option value="' + p.code + '"' + (p.code === parts.prefix ? ' selected' : '') + '>' + esc(p.label) + '</option>'
  ).join('') + '<option value=""' + (parts.prefix ? '' : ' selected') + '>Altro prefisso</option>';
  return '<div class="phone-row">' +
    '<select class="phone-prefix" aria-label="Prefisso">' + options + '</select>' +
    '<input class="phone-number" type="tel" inputmode="tel" placeholder="Numero" aria-label="Numero di telefono" value="' + esc(parts.number) + '">' +
    '<button type="button" class="icon-btn danger phone-remove" aria-label="Togli questo telefono">' + ICONS.trash + '</button>' +
  '</div>';
}

function renderClientPhoneRows(phones) {
  const box = $('#client-phones');
  if (!box) return;
  const list = phones && phones.length ? phones : [''];
  box.innerHTML = list.map(clientPhoneRowHtml).join('');
}

function readClientPhones() {
  return $$('#client-phones .phone-row').map((row) =>
    combinePhone(row.querySelector('.phone-prefix').value, row.querySelector('.phone-number').value)
  ).filter(Boolean);
}

function openClientModal(client) {
  rememberOpened(client);
  const form = $('#client-form');
  form.reset();
  $('#client-id').value = client ? client.id : '';
  $('#client-name').value = client ? client.name : '';
  renderClientPhoneRows(client ? clientPhones(client) : []);
  $('#client-email').value = client ? (client.email || '') : '';
  $('#client-address').value = client ? (client.address || '') : '';
  $('#client-notes').value = client ? (client.notes || '') : '';
  $('#client-modal-title').textContent = client ? 'Modifica cliente' : 'Nuovo cliente';
  openModal('client-modal');
}

async function handleClientSubmit(event) {
  event.preventDefault();

  const phones = readClientPhones();
  const email = $('#client-email').value.trim();
  const client = {
    id: $('#client-id').value || null,
    name: $('#client-name').value.trim(),
    phone: phones[0] || '',
    phones,
    email,
    address: $('#client-address').value.trim(),
    notes: $('#client-notes').value.trim()
  };

  if (!client.name) {
    toast('Scrivi almeno il nome del cliente.', 'error');
    return;
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    toast('L’email non sembra giusta: controlla che ci sia la “@”.', 'error');
    $('#client-email').focus();
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;

  try {
    await Store.saveClient({ ...client, fromWindow: true });
    closeModal($('#client-modal'));
    renderCurrentView();
    toast(client.id ? 'Cliente aggiornato.' : 'Cliente aggiunto.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Preventivo ---------- */
function fillClientSelect(select, selectedId, placeholder) {
  if (!select) return;
  const text = placeholder || 'Scegli un cliente…';
  const options = ['<option value="">' + esc(text) + '</option>'];

  state.clients.forEach((c) => {
    options.push('<option value="' + esc(c.id) + '"' + (c.id === selectedId ? ' selected' : '') + '>' + esc(c.name) + '</option>');
  });

  select.innerHTML = options.join('');
}

function lineTemplate(line) {
  const l = line || {};
  const vatOptions = [0, 4, 5, 10, 22];
  const vat = Number(l.vat);
  const profileVat = state.profile ? Number(state.profile.defaultVat) : 22;
  const fallbackVat = vatOptions.includes(profileVat) ? profileVat : 22;
  const vatValue = vatOptions.includes(vat) ? vat : fallbackVat;
  const qty = l.qty === undefined || l.qty === null ? 1 : l.qty;
  const price = l.price === undefined || l.price === null ? 0 : l.price;

  return '<div class="line-row">' +
    '<input type="text" class="line-desc" placeholder="Descrizione (es. Riparazione porta)" value="' + esc(l.description || '') + '">' +
    '<div class="line-fields">' +
      '<div class="field"><label>Quantità</label>' +
        '<input type="number" class="line-qty" min="0" step="1" inputmode="decimal" value="' + esc(qty) + '"></div>' +
      '<div class="field"><label>Prezzo €</label>' +
        '<input type="number" class="line-price" min="0" step="0.01" inputmode="decimal" value="' + esc(price) + '"></div>' +
      '<div class="field"><label>IVA %</label>' +
        '<select class="line-vat">' + vatOptions.map((v) =>
          '<option value="' + v + '"' + (v === vatValue ? ' selected' : '') + '>' + v + '%</option>'
        ).join('') + '</select></div>' +
      '<button type="button" class="icon-btn danger" data-remove-line aria-label="Rimuovi riga">' + ICONS.trash + '</button>' +
    '</div>' +
    '<p class="line-total">Totale riga: <strong class="line-total-value">0,00 €</strong></p>' +
  '</div>';
}

function addLineRow(line) {
  const box = $('#quote-lines');
  if (!box) return;
  box.insertAdjacentHTML('beforeend', lineTemplate(line));
}

function readQuoteLines() {
  return $$('#quote-lines .line-row').map((row) => ({
    description: row.querySelector('.line-desc').value.trim(),
    qty: Math.max(0, numVal(row.querySelector('.line-qty').value)),
    price: Math.max(0, numVal(row.querySelector('.line-price').value)),
    vat: Math.min(100, Math.max(0, numVal(row.querySelector('.line-vat').value)))
  }));
}

function calculateTotals(lines) {
  let subtotal = 0;
  let vatTotal = 0;

  lines.forEach((line) => {
    const net = round2(line.qty * line.price);
    subtotal = round2(subtotal + net);
    vatTotal = round2(vatTotal + round2(net * line.vat / 100));
  });

  return { subtotal, vatTotal, total: round2(subtotal + vatTotal) };
}

function recalcQuoteTotals() {
  let subtotal = 0;
  let vatTotal = 0;

  $$('#quote-lines .line-row').forEach((row) => {
    const qty = Math.max(0, numVal(row.querySelector('.line-qty').value));
    const price = Math.max(0, numVal(row.querySelector('.line-price').value));
    const vat = Math.min(100, Math.max(0, numVal(row.querySelector('.line-vat').value)));
    const net = round2(qty * price);
    const lineVat = round2(net * vat / 100);

    subtotal = round2(subtotal + net);
    vatTotal = round2(vatTotal + lineVat);

    const label = row.querySelector('.line-total-value');
    if (label) label.textContent = fmtMoney(round2(net + lineVat));
  });

  $('#quote-subtotal').textContent = fmtMoney(subtotal);
  $('#quote-vat').textContent = fmtMoney(vatTotal);
  $('#quote-total').textContent = fmtMoney(round2(subtotal + vatTotal));
}

/* Riempie la finestra. La usa anche refreshOpenCards: la scheda da leggere
   e il modulo che sta sotto devono partire sempre dagli stessi dati. */
function fillQuoteModal(quote) {
  rememberOpened(quote);
  const form = $('#quote-form');
  form.reset();

  $('#quote-id').value = quote ? quote.id : '';
  $('#quote-number').value = quote ? (quote.number || '') : nextQuoteNumber();
  $('#quote-date').value = quote ? (quote.date || todayISO()) : todayISO();
  $('#quote-status').value = quote ? quote.status : 'Bozza';
  $('#quote-notes').value = quote ? (quote.notes || '') : '';
  fillClientSelect($('#quote-client'), quote ? quote.client_id : '', 'Scegli un cliente…');
  fillApartmentSelect($('#quote-apartment'), quote ? quote.client_id : '', quote ? quote.apartment_id : '');
  fillPriceItemSelect();

  const box = $('#quote-lines');
  box.innerHTML = '';
  const lines = quote && Array.isArray(quote.lines) && quote.lines.length ? quote.lines : [{}];
  lines.forEach((line) => addLineRow(line));

  recalcQuoteTotals();
  $('#quote-modal-title').textContent = quote ? 'Preventivo n. ' + (quote.number || '—') : 'Nuovo preventivo';
  const accepted = !!quote && quote.status === 'Accettato';
  const sent = !!quote && quote.status === 'Inviato';
  const waHref = !quote || quote.status === 'Rifiutato' ? '' : (sent ? quoteWhatsAppHref(quote) : quoteSendHref(quote));
  setModalTools('quote-modal', quote ? quote.id : '', [
    { action: 'print-quote', icon: 'print', label: 'Stampa' },
    waHref ? { href: waHref, icon: 'chat', label: sent ? 'Sollecita' : 'Invia' } : null,
    accepted ? { action: 'new-payment', icon: 'euro', label: 'Pagamenti' } : null,
    { action: 'duplicate-quote', icon: 'copy', label: 'Duplica' }
  ]);
  openAsCard('quote-modal', quote && quote.id ? quote : null);
}

function openQuoteModal(quote) {
  fillQuoteModal(quote);
  openModal('quote-modal');
}

async function handleQuoteSubmit(event) {
  event.preventDefault();

  const clientId = $('#quote-client').value;
  if (!clientId) {
    toast('Scegli il cliente del preventivo.', 'error');
    return;
  }

  const lines = readQuoteLines().filter((line) =>
    line.description || line.qty > 0 || line.price > 0
  );

  if (!lines.length) {
    toast('Aggiungi almeno una riga con descrizione e prezzo.', 'error');
    return;
  }

  const existingQuote = $('#quote-id').value
    ? state.quotes.find((q) => q.id === $('#quote-id').value)
    : null;
  const totals = calculateTotals(lines);
  const quote = {
    id: $('#quote-id').value || null,
    client_id: clientId,
    apartment_id: getSelectedApartmentId(clientId, '#quote-apartment'),
    number: $('#quote-number').value.trim() || nextQuoteNumber(),
    date: $('#quote-date').value || todayISO(),
    status: $('#quote-status').value,
    lines,
    subtotal: totals.subtotal,
    vat_total: totals.vatTotal,
    total: totals.total,
    payments: existingQuote ? normalizePayments(existingQuote.payments) : [],
    notes: $('#quote-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;

  try {
    await Store.saveQuote({ ...quote, fromWindow: true });
    closeModal($('#quote-modal'));
    renderCurrentView();
    toast(quote.id ? 'Preventivo aggiornato.' : 'Preventivo creato.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Pagamenti del preventivo ---------- */
let paymentQuoteId = null;

function renderPaymentList(quote) {
  const box = $('#payment-list');
  const summary = $('#payment-summary');
  if (!box || !quote) return;

  const payments = normalizePayments(quote.payments);
  if (summary) {
    summary.textContent = 'Totale preventivo ' + fmtMoney(quote.total) + ' · Pagato ' + fmtMoney(quotePaidTotal(quote)) + ' · Mancano ' + fmtMoney(quoteRemaining(quote)) + '.';
  }
  if (!payments.length) {
    box.innerHTML = '<p class="muted small">Nessun pagamento registrato.</p>';
    return;
  }
  box.innerHTML = payments.map((p, i) =>
    '<div class="payment-row">' +
      '<span><strong>' + esc(fmtMoney(p.amount)) + '</strong> · ' + esc(p.method) +
        '<br><span class="muted small">' + esc(fmtDate(p.date)) + (p.notes ? ' · ' + esc(p.notes) : '') + '</span></span>' +
      '<button type="button" class="icon-btn danger" data-action="delete-payment" data-id="' + esc(quote.id) + '|' + i + '" aria-label="Elimina pagamento">' + ICONS.trash + '</button>' +
    '</div>'
  ).join('');
}

function openPaymentModal(quote) {
  if (!quote) return;
  paymentQuoteId = quote.id;

  const title = $('#payment-title');
  if (title) title.textContent = 'Pagamenti — preventivo n. ' + (quote.number || '—');
  renderPaymentList(quote);

  $('#payment-amount').value = '';
  $('#payment-date').value = todayISO();
  $('#payment-method').value = 'Bonifico';
  $('#payment-notes').value = '';
  const err = $('#payment-error');
  if (err) err.hidden = true;
  const submit = $('#payment-submit');
  if (submit) submit.disabled = false;

  openModal('payment-modal');
}

async function handlePaymentSubmit(event) {
  event.preventDefault();

  const errorEl = $('#payment-error');
  errorEl.hidden = true;

  const quote = state.quotes.find((q) => q.id === paymentQuoteId);
  if (!quote) return;

  const amount = round2(numVal($('#payment-amount').value));
  const remaining = quoteRemaining(quote);
  if (!(amount > 0)) {
    errorEl.textContent = 'Scrivi un importo maggiore di zero.';
    errorEl.hidden = false;
    return;
  }
  if (amount > remaining) {
    errorEl.textContent = 'Puoi registrare al massimo ' + fmtMoney(remaining) + ': è quello che manca al totale.';
    errorEl.hidden = false;
    return;
  }

  const payment = {
    date: $('#payment-date').value || todayISO(),
    amount,
    method: PAYMENT_METHODS.includes($('#payment-method').value) ? $('#payment-method').value : 'Bonifico',
    notes: $('#payment-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.saveQuote({ ...quote, payments: [...normalizePayments(quote.payments), payment] });
    renderCurrentView();
    toast('Pagamento registrato.', 'success');

    const updated = state.quotes.find((q) => q.id === quote.id);
    if (updated) renderPaymentList(updated);
    $('#payment-amount').value = '';
    $('#payment-notes').value = '';
  } catch (err) {
    console.error(err);
    errorEl.textContent = friendlyError(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Lavoro ---------- */
/* ---------- Foto del lavoro ---------- */
let jobPhotoStaging = [];
const MAX_JOB_PHOTOS = 6;

function resizePhotoFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('lettura foto'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('immagine non valida'));
      img.onload = () => {
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function renderJobPhotoStaging() {
  const box = $('#job-photos-preview');
  if (!box) return;
  if (!jobPhotoStaging.length) {
    box.innerHTML = '<p class="muted small">Nessuna foto: aggiungila dal telefono o dal computer.</p>';
    return;
  }
  box.innerHTML = jobPhotoStaging.map((p, i) =>
    '<figure class="job-thumb"><img src="' + esc(p.data_url) + '" alt="' + esc(p.caption || 'Foto del lavoro') + '">' +
    '<button type="button" class="icon-btn danger" data-action="remove-job-photo" data-id="' + i + '" aria-label="Rimuovi foto">' + ICONS.trash + '</button>' +
    (p.caption ? '<figcaption>' + esc(p.caption) + '</figcaption>' : '') +
    '</figure>'
  ).join('');
}

/* Foto ancora in preparazione: Salva le aspetta, altrimenti si perderebbero */
let jobPhotosWork = null;

async function addJobPhotos(files) {
  const work = Promise.all([jobPhotosWork, prepareJobPhotos(files)]);
  jobPhotosWork = work;
  try {
    await work;
  } finally {
    if (jobPhotosWork === work) jobPhotosWork = null;
  }
}

async function prepareJobPhotos(files) {
  const list = Array.from(files || []).filter((f) => f && String(f.type || '').startsWith('image/'));
  if (!list.length) {
    toast('Scegli una o più immagini.', 'error');
    return;
  }
  /* Ridurre una foto richiede tempo: se intanto si apre un altro lavoro, la
     foto non deve finire lì */
  const staging = jobPhotoStaging;
  for (const file of list) {
    if (jobPhotoStaging.length >= MAX_JOB_PHOTOS) {
      toast('Massimo ' + MAX_JOB_PHOTOS + ' foto per lavoro.', 'error');
      break;
    }
    try {
      const dataUrl = await resizePhotoFile(file);
      if (staging !== jobPhotoStaging) {
        toast('Foto non aggiunta: hai aperto un altro lavoro prima che fosse pronta.', 'error');
        return;
      }
      /* Con due scelte di fila il posto può essere finito nel frattempo */
      if (jobPhotoStaging.length >= MAX_JOB_PHOTOS) {
        toast('Massimo ' + MAX_JOB_PHOTOS + ' foto per lavoro.', 'error');
        break;
      }
      jobPhotoStaging.push({ data_url: dataUrl, caption: '', created_at: new Date().toISOString() });
    } catch (err) {
      console.error(err);
      toast("Non sono riuscito a usare una foto: prova un'altra immagine.", 'error');
    }
  }
  renderJobPhotoStaging();
}

/* Collegamento fisso: si sceglie alla creazione, poi si legge soltanto. */
function setLinkLocked(selectId, locked) {
  $('#' + selectId).disabled = locked;
  $('#' + selectId + '-fixed').hidden = !locked;
}

function fillJobModal(job) {
  rememberOpened(job);
  const form = $('#job-form');
  form.reset();

  $('#job-id').value = job ? job.id : '';
  $('#job-title').value = job ? job.title : '';
  $('#job-notes').value = job ? (job.notes || '') : '';
  fillClientSelect($('#job-client'), job ? job.client_id : '', 'Nessun cliente');
  setLinkLocked('job-client', !!job);
  fillApartmentSelect($('#job-apartment'), job ? job.client_id : '', job ? job.apartment_id : '');
  /* Cliente fisso: qui "Prima scegli il cliente" non si potrebbe seguire */
  if (job && !job.client_id) $('#job-apartment').options[0].textContent = 'Nessun cliente collegato';
  renderJobInterventions(job ? job.id : '');
  jobPhotoStaging = job ? normalizePhotos(job.photos).map((p) => ({ ...p })) : [];
  renderJobPhotoStaging();
  const photoInput = $('#job-photo-file');
  if (photoInput) photoInput.value = '';

  $('#job-modal-title').textContent = job ? 'Lavoro' : 'Nuovo lavoro';
  const linkedQuote = job && job.quote_id ? state.quotes.find((q) => q.id === job.quote_id) : null;
  const address = job ? interventionAddress(job) : '';
  const phone = job ? clientPrimaryPhone(clientById(job.client_id)) : '';
  setModalTools('job-modal', job ? job.id : '', [
    address ? { href: mapHref(address), icon: 'route', label: 'Portami lì' } : null,
    phone ? { href: phoneHref(phone), icon: 'phone', label: 'Chiama' } : null,
    { action: 'job-photo', icon: 'camera', label: 'Foto' },
    linkedQuote ? { action: 'edit-quote', id: linkedQuote.id, icon: 'file', label: 'Preventivo' } : null,
    { action: 'duplicate-job', icon: 'copy', label: 'Duplica' }
  ]);
  openAsCard('job-modal', job && job.id ? job : null);
}

function openJobModal(job) {
  fillJobModal(job);
  openModal('job-modal');
}

async function handleJobSubmit(event) {
  event.preventDefault();
  const btn = event.target.querySelector('button[type="submit"]');

  if (jobPhotosWork) {
    const staging = jobPhotoStaging;
    toast('Preparo le foto, poi salvo…');
    btn.disabled = true;
    try {
      while (jobPhotosWork) await jobPhotosWork;
    } finally {
      btn.disabled = false;
    }
    if (staging !== jobPhotoStaging || $('#job-modal').hidden) {
      toast('Lavoro non salvato: hai chiuso la finestra prima che le foto fossero pronte.', 'error');
      return;
    }
  }

  const existingJob = $('#job-id').value
    ? state.jobs.find((j) => j.id === $('#job-id').value)
    : null;
  const job = {
    id: $('#job-id').value || null,
    client_id: $('#job-client').value || null,
    apartment_id: getSelectedApartmentId($('#job-client').value || null, '#job-apartment'),
    title: $('#job-title').value.trim(),
    status: existingJob ? existingJob.status : 'Da iniziare',
    notes: $('#job-notes').value.trim(),
    quote_id: existingJob ? (existingJob.quote_id || null) : null,
    photos: jobPhotoStaging,
    work_date: existingJob ? (existingJob.work_date || null) : null
  };

  if (!job.title) {
    toast('Scrivi il titolo del lavoro.', 'error');
    return;
  }

  btn.disabled = true;

  try {
    await Store.saveJob({ ...job, fromWindow: true });
    closeModal($('#job-modal'));
    renderCurrentView();
    toast(job.id ? 'Lavoro aggiornato.' : 'Lavoro aggiunto.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Listino prezzi ---------- */
let priceItemEditingId = null;

function fillPriceItemSelect() {
  const sel = $('#quote-price-item');
  if (!sel) return;
  if (!state.priceItems.length) {
    sel.innerHTML = '<option value="">Listino vuoto (aggiungi voci in Impostazioni)</option>';
    return;
  }
  sel.innerHTML = '<option value="">Scegli dal listino…</option>' +
    state.priceItems.map((item) => {
      const n = normalizePriceItem(item);
      return '<option value="' + esc(item.id) + '">' + esc(n.description) + ' — ' + esc(fmtMoney(n.price)) + ' (IVA ' + esc(n.vat) + '%)</option>';
    }).join('');
}

function openPriceItemModal(item) {
  rememberOpened(item);
  priceItemEditingId = item ? item.id : null;
  const normalized = item ? normalizePriceItem(item) : null;

  const title = $('#price-item-modal-title');
  if (title) title.textContent = item ? 'Modifica voce di listino' : 'Nuova voce di listino';
  $('#price-item-id').value = item ? item.id : '';
  $('#price-item-description').value = normalized ? normalized.description : '';
  $('#price-item-price').value = normalized ? String(normalized.price) : '';
  $('#price-item-vat').value = normalized ? String(normalized.vat) : '22';
  $('#price-item-notes').value = normalized ? normalized.notes : '';

  const err = $('#price-item-error');
  if (err) err.hidden = true;
  const submit = $('#price-item-submit');
  if (submit) submit.disabled = false;

  setModalTools('price-item-modal', item ? item.id : '', []);
  openModal('price-item-modal');
}

async function handlePriceItemSubmit(event) {
  event.preventDefault();

  const errorEl = $('#price-item-error');
  errorEl.hidden = true;

  const description = $('#price-item-description').value.trim();
  if (!description) {
    errorEl.textContent = 'Scrivi la descrizione della voce.';
    errorEl.hidden = false;
    return;
  }

  const item = {
    id: priceItemEditingId,
    description,
    price: numVal($('#price-item-price').value),
    vat: Number($('#price-item-vat').value),
    notes: $('#price-item-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.savePriceItem({ ...item, fromWindow: true });
    closeModal($('#price-item-modal'));
    renderCurrentView();
    toast(item.id ? 'Voce di listino aggiornata.' : 'Voce aggiunta al listino.', 'success');
  } catch (err) {
    console.error(err);
    errorEl.textContent = storeErrorText(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Soldi: entrate e spese manuali ---------- */
let entryEditingId = null;

function storeErrorText(err) {
  const msg = String(err && err.message ? err.message : '');
  if (msg && msg.length <= 180 && !msg.includes('relation') && !msg.toLowerCase().includes('jwt')) return msg;
  return friendlyError(err);
}

function openEntryModal(entry, presetKind) {
  rememberOpened(entry);
  entryEditingId = entry ? entry.id : null;
  const normalized = entry ? normalizeEntry(entry) : null;

  const title = $('#entry-modal-title');
  if (title) title.textContent = entry ? 'Modifica registrazione' : 'Nuova registrazione';
  $('#entry-id').value = entry ? entry.id : '';
  $('#entry-kind').value = normalized ? normalized.kind : (presetKind === 'spesa' ? 'spesa' : 'entrata');
  $('#entry-amount').value = normalized ? String(normalized.amount) : '';
  $('#entry-date').value = normalized ? normalized.date : todayISO();
  $('#entry-category').value = normalized ? normalized.category : '';
  $('#entry-description').value = normalized ? normalized.description : '';
  $('#entry-contact').value = normalized ? normalized.contact_name : '';
  $('#entry-method').value = normalized ? normalized.method : 'Bonifico';
  $('#entry-notes').value = normalized ? normalized.notes : '';
  fillJobSelect($('#entry-job'), normalized ? normalized.job_id : '', 'Nessun lavoro collegato');

  const err = $('#entry-error');
  if (err) err.hidden = true;
  const submit = $('#entry-submit');
  if (submit) submit.disabled = false;

  setModalTools('entry-modal', entry ? entry.id : '', []);
  openModal('entry-modal');
}

async function handleEntrySubmit(event) {
  event.preventDefault();

  const errorEl = $('#entry-error');
  errorEl.hidden = true;

  const amount = round2(numVal($('#entry-amount').value));
  if (!(amount > 0)) {
    errorEl.textContent = 'Scrivi un importo maggiore di zero.';
    errorEl.hidden = false;
    return;
  }

  const existing = entryEditingId ? state.entries.find((e) => e.id === entryEditingId) : null;
  const entry = {
    id: entryEditingId,
    kind: $('#entry-kind').value,
    amount,
    date: $('#entry-date').value || todayISO(),
    category: $('#entry-category').value.trim() || 'Varie',
    description: $('#entry-description').value.trim(),
    contact_name: $('#entry-contact').value.trim(),
    method: $('#entry-method').value,
    job_id: $('#entry-job').value || null,
    quote_id: existing ? (existing.quote_id || null) : null,
    notes: $('#entry-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.saveEntry({ ...entry, fromWindow: true });
    closeModal($('#entry-modal'));
    renderCurrentView();
    toast(entry.id ? 'Registrazione aggiornata.' : 'Registrazione salvata.', 'success');
  } catch (err) {
    console.error(err);
    errorEl.textContent = storeErrorText(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Magazzino: materiali e movimenti ---------- */
let materialEditingId = null;

function openMaterialModal(material) {
  rememberOpened(material);
  materialEditingId = material ? material.id : null;

  const title = $('#material-modal-title');
  if (title) title.textContent = material ? 'Modifica materiale' : 'Nuovo materiale';
  $('#material-id').value = material ? material.id : '';
  $('#material-name').value = material ? (material.name || '') : '';
  $('#material-unit').value = material ? (material.unit || 'pz') : 'pz';
  $('#material-quantity').value = material ? String(material.quantity ?? '') : '';
  $('#material-cost').value = material ? String(material.unit_cost ?? '') : '';
  $('#material-supplier').value = material ? (material.supplier || '') : '';
  $('#material-reorder').value = material ? String(material.reorder_level ?? '') : '';
  $('#material-notes').value = material ? (material.notes || '') : '';

  const err = $('#material-error');
  if (err) err.hidden = true;
  const submit = $('#material-submit');
  if (submit) submit.disabled = false;

  setModalTools('material-modal', material ? material.id : '', material ? [
    { action: 'new-movement', id: 'acquisto|' + material.id, icon: 'plus', label: 'Compra' },
    { action: 'new-movement', id: 'uso|' + material.id, icon: 'package', label: 'Usa' }
  ] : []);
  openModal('material-modal');
}

async function handleMaterialSubmit(event) {
  event.preventDefault();

  const errorEl = $('#material-error');
  errorEl.hidden = true;

  const name = $('#material-name').value.trim();
  if (!name) {
    errorEl.textContent = 'Scrivi il nome del materiale.';
    errorEl.hidden = false;
    return;
  }

  const material = {
    id: materialEditingId,
    name,
    unit: $('#material-unit').value.trim() || 'pz',
    quantity: numVal($('#material-quantity').value),
    unit_cost: numVal($('#material-cost').value),
    supplier: $('#material-supplier').value.trim(),
    reorder_level: numVal($('#material-reorder').value),
    notes: $('#material-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.saveMaterial({ ...material, fromWindow: true });
    closeModal($('#material-modal'));
    renderCurrentView();
    toast(material.id ? 'Materiale aggiornato.' : 'Materiale aggiunto al magazzino.', 'success');
  } catch (err) {
    console.error(err);
    errorEl.textContent = storeErrorText(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

function fillMaterialSelect(selectEl, selectedId) {
  if (!selectEl) return;
  let html = '<option value="">Scegli un materiale…</option>';
  state.materials.forEach((m) => {
    html += '<option value="' + esc(m.id) + '">' + esc(m.name) + ' — ' + esc(formatQty(m.quantity) + ' ' + (m.unit || 'pz')) + '</option>';
  });
  selectEl.innerHTML = html;
  if (selectedId) selectEl.value = selectedId;
}

function refreshMovementDefaults() {
  const material = materialById($('#movement-material') && $('#movement-material').value);
  if (!material) return;
  const costInput = $('#movement-cost');
  if (costInput && !costInput.value) costInput.value = String(material.unit_cost ?? '');
  const supplierInput = $('#movement-supplier');
  if (supplierInput && !supplierInput.value) supplierInput.value = material.supplier || '';
}

function openMovementModal(kind, materialId) {
  const title = $('#movement-modal-title');
  if (title) title.textContent = 'Movimento di magazzino';
  $('#movement-kind').value = (kind === 'uso' || kind === 'rettifica') ? kind : 'acquisto';
  fillMaterialSelect($('#movement-material'), materialId || '');
  fillJobSelect($('#movement-job'), '', 'Nessun lavoro collegato');
  $('#movement-quantity').value = '';
  $('#movement-cost').value = '';
  $('#movement-date').value = todayISO();
  $('#movement-supplier').value = '';
  $('#movement-notes').value = '';

  const err = $('#movement-error');
  if (err) err.hidden = true;
  const submit = $('#movement-submit');
  if (submit) submit.disabled = false;

  refreshMovementDefaults();
  openModal('movement-modal');
}

async function handleMovementSubmit(event) {
  event.preventDefault();

  const errorEl = $('#movement-error');
  errorEl.hidden = true;

  const materialId = $('#movement-material').value;
  const material = materialById(materialId);
  if (!material) {
    errorEl.textContent = 'Scegli il materiale.';
    errorEl.hidden = false;
    return;
  }

  const kind = $('#movement-kind').value;
  const jobId = $('#movement-job').value || null;
  if (kind === 'uso' && !jobId) {
    errorEl.textContent = 'Per registrare un utilizzo scegli il lavoro a cui hai usato il materiale.';
    errorEl.hidden = false;
    return;
  }

  const quantity = numVal($('#movement-quantity').value);
  const rawCost = $('#movement-cost').value.trim();
  const movement = {
    material_id: materialId,
    job_id: jobId,
    kind,
    quantity,
    unit_cost: rawCost === '' ? Number(material.unit_cost || 0) : numVal(rawCost),
    date: $('#movement-date').value || todayISO(),
    supplier: $('#movement-supplier').value.trim(),
    notes: $('#movement-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.saveMovement(movement);
    closeModal($('#movement-modal'));
    renderCurrentView();
    toast(kind === 'acquisto' ? 'Acquisto registrato: giacenza aggiornata.' : (kind === 'uso' ? 'Utilizzo registrato.' : 'Rettifica registrata.'), 'success');
  } catch (err) {
    console.error(err);
    errorEl.textContent = storeErrorText(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Interventi programmati di un lavoro ---------- */
let interventionEditingId = null;

function renderJobInterventions(jobId) {
  const box = $('#job-interventions-list');
  if (!box) return;

  const addBtn = $('#add-intervention-btn');
  if (addBtn) addBtn.dataset.id = jobId || '';

  if (!jobId) {
    box.innerHTML = '<p class="muted small">Salva prima il lavoro per aggiungere gli interventi collegati.</p>';
    return;
  }

  const list = interventionsForJob(jobId);
  if (!list.length) {
    box.innerHTML = '<p class="muted small">Nessun intervento programmato: aggiungi il primo (sopralluogo, consegna, secondo passaggio…).</p>';
    return;
  }

  box.innerHTML = list.map((i) => {
    return '<div class="payment-row row-open">' +
      '<span class="m-main"><span class="m-name">' + rowTitle(i.title || 'Intervento', 'edit-intervention', i.id) + '</span>' +
      '<span class="m-meta">' + (i.status === 'Annullato' ? 'Senza data' : esc(fmtDate(i.date))) + (i.status !== 'Annullato' && interventionHours(i) ? ' · ' + esc(interventionHours(i)) : '') + (i.assigned_to ? ' · Assegnato a ' + esc(i.assigned_to) : '') + (i.notes ? ' · ' + esc(i.notes) : '') + '</span></span>' +
      statusBadge(interventionPhase(i)) + ROW_GO +
    '</div>';
  }).join('');
}

function openInterventionModal(intervention, preset) {
  rememberOpened(intervention);
  interventionEditingId = intervention ? intervention.id : null;
  const normalized = intervention ? normalizeIntervention(intervention) : null;
  const presetJobId = intervention ? intervention.job_id : ((preset && preset.jobId) || '');
  const presetDate = intervention ? intervention.date : ((preset && preset.date) || todayISO());

  const title = $('#intervention-modal-title');
  if (title) title.textContent = intervention ? 'Modifica intervento' : 'Nuovo intervento';
  $('#intervention-id').value = intervention ? intervention.id : '';
  fillJobSelect($('#intervention-job'), presetJobId || '', 'Scegli il lavoro…');
  setLinkLocked('intervention-job', !!intervention);
  $('#intervention-title').value = normalized ? normalized.title : '';
  $('#intervention-date').value = normalized ? normalized.date : presetDate;
  $('#intervention-time').value = (normalized && normalized.start_time) || '';
  $('#intervention-end').value = (normalized && normalized.end_time) || '';
  $('#intervention-all-day').checked = !!normalized && normalized.all_day;
  $('#intervention-assigned').value = normalized ? normalized.assigned_to : '';
  syncInterventionAllDay();
  renderInterventionOverlap();
  $('#intervention-notes').value = normalized ? normalized.notes : '';

  const err = $('#intervention-error');
  if (err) err.hidden = true;
  const submit = $('#intervention-submit');
  if (submit) submit.disabled = false;

  renderInterventionOutcome(intervention);
  setModalTools('intervention-modal', intervention ? intervention.id : '', [
    intervention && jobById(intervention.job_id) ? { action: 'edit-job', id: intervention.job_id, icon: 'briefcase', label: 'Lavoro' } : null,
    { action: 'move-intervention', icon: 'calendar', label: intervention && intervention.status === 'Annullato' ? 'Programma' : 'Sposta' },
    { action: 'repeat-intervention', icon: 'copy', label: 'Ripeti' },
    intervention && intervention.status !== 'Annullato' ? { action: 'intervention-to-calendar', icon: 'download', label: 'Calendario' } : null
  ]);
  openModal('intervention-modal');
}

/* Com'è andata: completato o saltato. Quello annullato si programma di nuovo. */
function renderInterventionOutcome(intervention) {
  const box = $('#intervention-outcome');
  box.hidden = !intervention;
  if (!intervention) { box.innerHTML = ''; return; }
  const button = (action, label, icon, cls) => '<button type="button" class="btn ' + cls + '" data-action="' + action + '" data-id="' + esc(intervention.id) + '">' + ICONS[icon] + ' ' + label + '</button>';
  const phase = interventionPhase(intervention);
  box.innerHTML = '<p>' + statusBadge(phase) + (interventionStarted(intervention) ? ' <strong>Com’è andata?</strong>' : '') + '</p>' +
    (phase === 'Completato' ? button('undo-intervention', 'Torna indietro', 'clock', 'ghost')
      : phase === 'Da programmare' ? button('move-intervention', 'Scegli il giorno', 'calendar', 'primary')
        : button('complete-intervention', 'Completato', 'check', 'primary') + button('skip-intervention', 'Saltato', 'x', 'ghost'));
}

/* Lo stato con cui si salva: chi cambia data o ora a un intervento annullato
   lo sta programmando di nuovo. */
function interventionStatusToSave() {
  const known = interventionEditingId && state.interventions.find((i) => i.id === interventionEditingId);
  if (!known) return 'Programmato';
  if (known.status !== 'Annullato') return known.status;
  const { date, start_time: start } = normalizeIntervention(known);
  return $('#intervention-date').value === date && ($('#intervention-time').value || null) === start ? 'Annullato' : 'Programmato';
}

/* Con "Tutto il giorno" le ore non servono e non si salvano. Vanno anche
   disattivate: un'ora scritta a metà e nascosta bloccherebbe Salva in silenzio */
function syncInterventionAllDay() {
  const allDay = $('#intervention-all-day').checked;
  $('#intervention-hours').hidden = allDay;
  $('#intervention-time').disabled = allDay;
  $('#intervention-end').disabled = allDay;
}

/* Avviso mentre si scelgono data e ore: si può salvare lo stesso */
function renderInterventionOverlap() {
  const box = $('#intervention-overlap');
  const allDay = $('#intervention-all-day').checked;
  const list = interventionOverlaps({
    id: interventionEditingId,
    date: $('#intervention-date').value,
    start_time: allDay ? '' : $('#intervention-time').value,
    end_time: allDay ? '' : $('#intervention-end').value,
    status: interventionStatusToSave()
  });
  const lines = list.slice(0, 3).map((i) => {
    const job = jobById(i.job_id);
    return interventionHours(i) + ' ' + (i.title || 'Intervento') + (job ? ', ' + clientName(job.client_id) : '') +
      (i.assigned_to ? ', assegnato a ' + i.assigned_to : '');
  });
  if (list.length > 3) lines.push('e altri ' + (list.length - 3));
  box.textContent = list.length ? 'Si accavalla con: ' + lines.join('; ') + '. Puoi salvare lo stesso.' : '';
  box.hidden = !list.length;
}

async function handleInterventionSubmit(event) {
  event.preventDefault();

  const errorEl = $('#intervention-error');
  errorEl.hidden = true;

  const jobId = $('#intervention-job').value;
  if (!jobId) {
    errorEl.textContent = 'Scegli il lavoro a cui collegare l’intervento.';
    errorEl.hidden = false;
    return;
  }
  if (!$('#intervention-date').value) {
    errorEl.textContent = 'Scrivi la data dell’intervento.';
    errorEl.hidden = false;
    return;
  }

  const allDay = $('#intervention-all-day').checked;
  const start = allDay ? '' : $('#intervention-time').value;
  const end = allDay ? '' : $('#intervention-end').value;
  if (end && end <= start || end && !start) {
    errorEl.textContent = start ? 'L’ora di fine deve essere dopo l’inizio.' : 'Scrivi anche l’ora di inizio.';
    errorEl.hidden = false;
    return;
  }

  const job = jobById(jobId);
  const intervention = {
    id: interventionEditingId,
    job_id: jobId,
    title: $('#intervention-title').value.trim() || (job ? job.title : 'Intervento'),
    date: $('#intervention-date').value,
    start_time: start || null,
    end_time: end || null,
    all_day: allDay,
    assigned_to: $('#intervention-assigned').value.trim(),
    status: interventionStatusToSave(),
    notes: $('#intervention-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.saveIntervention({ ...intervention, fromWindow: true });
    closeModal($('#intervention-modal'));
    renderCurrentView();
    const jobIdEl = $('#job-id');
    if (jobIdEl) renderJobInterventions(jobIdEl.value || '');
    toast(intervention.id ? 'Intervento aggiornato.' : 'Intervento programmato.', 'success');
  } catch (err) {
    console.error(err);
    errorEl.textContent = storeErrorText(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Sposta e Ripeti un intervento ---------- */
let movingId = null;
let repeatDates = null; // null = Sposta, elenco = Ripeti
let moveOpening = 0; // cambia a ogni apertura della finestra

const REPEAT_MAX = 30;

function openMoveModal(intervention, repeat) {
  rememberOpened(intervention);
  movingId = intervention.id;
  moveOpening += 1;
  repeatDates = repeat ? [] : null;
  const start = interventionStart(intervention);
  const hours = interventionHours(intervention);
  const unplanned = !repeat && intervention.status === 'Annullato';
  $('#move-title').textContent = repeat ? 'Ripeti nei giorni…' : (unplanned ? 'Programma intervento' : 'Sposta intervento');
  $('#move-what').textContent = (intervention.title || 'Intervento') + (unplanned ? '' : ' · ' + fmtDate(intervention.date) + (hours ? ', ' + hours.replace('Tutto', 'tutto') : ''));
  $('#move-date-label').textContent = repeat ? 'Aggiungi un giorno' : 'Nuova data *';
  $('#move-date').value = repeat || unplanned ? '' : String(intervention.date || '').slice(0, 10);
  $('#move-date').required = !repeat;
  $('#move-time').value = start;
  $('#move-time-field').hidden = repeat || !!intervention.all_day;
  $('#move-time').disabled = repeat || !!intervention.all_day;
  $('#move-days').hidden = !repeat;
  $('#move-add').hidden = !repeat;
  $('#move-error').hidden = true;
  $('#move-submit').disabled = false;
  renderMoveModal();
  openModal('move-modal');
}

function moveIntervention() {
  return state.interventions.find((i) => i.id === movingId) || null;
}

/* Elenco dei giorni scelti (Ripeti) e avviso di sovrapposizione */
function renderMoveModal() {
  const item = moveIntervention();
  if (!item) return;
  if (repeatDates) {
    $('#move-days').innerHTML = repeatDates.map((day) => '<li>' + esc(fmtWeekday(day)) +
      '<button type="button" class="icon-btn" data-remove-day="' + esc(day) + '" aria-label="Togli ' + esc(fmtDate(day)) + '">' + ICONS.x + '</button></li>').join('');
    $('#move-submit').textContent = repeatDates.length ? 'Crea ' + repeatDates.length + (repeatDates.length === 1 ? ' intervento' : ' interventi') : 'Scegli i giorni';
  } else {
    $('#move-submit').textContent = item.status === 'Annullato' ? 'Programma' : 'Sposta';
  }
  const days = repeatDates || [$('#move-date').value];
  const found = days.flatMap((day) => {
    const moved = day && movedIntervention(item, day, repeatDates ? interventionStart(item) : $('#move-time').value);
    if (!moved) return [];
    return interventionOverlaps({ ...moved, id: repeatDates ? null : item.id, status: 'Programmato' })
      .map((other) => (repeatDates ? fmtDate(day) + ' ' : '') + interventionHours(other) + ' ' + (other.title || 'Intervento'));
  });
  const box = $('#move-overlap');
  box.hidden = !found.length;
  box.textContent = found.length ? 'Si accavalla con: ' + found.slice(0, 3).join('; ') + (found.length > 3 ? '; e altri ' + (found.length - 3) : '') + '. Puoi salvare lo stesso.' : '';
}

function moveError(text) {
  $('#move-error').textContent = text;
  $('#move-error').hidden = !text;
}

/* In Ripeti ogni giorno scelto finisce nell'elenco. false = non aggiunto */
function addRepeatDay() {
  const input = $('#move-date');
  const day = input.value;
  const item = moveIntervention();
  if (!repeatDates || !day || !item) return false;
  let problem = '';
  if (day < '2000-01-01') problem = 'Controlla l’anno.';
  else if (day === String(item.date).slice(0, 10)) problem = 'L’intervento è già in questo giorno.';
  else if (repeatDates.length >= REPEAT_MAX && !repeatDates.includes(day)) problem = 'Al massimo ' + REPEAT_MAX + ' giorni per volta.';
  moveError(problem);
  if (problem) return false;
  if (!repeatDates.includes(day)) repeatDates = [...repeatDates, day].sort();
  input.value = '';
  renderMoveModal();
  return true;
}

async function handleMoveSubmit(event) {
  event.preventDefault();
  moveError('');
  const item = moveIntervention();
  if (!item) { moveError('Questo intervento non c’è più.'); return; }
  if (repeatDates) {
    if ($('#move-date').value && !addRepeatDay()) return;
    if (!repeatDates.length) { moveError('Aggiungi almeno un giorno.'); return; }
  } else if (!$('#move-date').value) { moveError('Scrivi la nuova data.'); return; }
  else if ($('#move-date').value < '2000-01-01') { moveError('Controlla l’anno.'); return; }
  else if (interventionStart(item) && !item.all_day && !$('#move-time').value) { moveError('Scrivi il nuovo inizio.'); return; }
  const moved = repeatDates ? null : movedIntervention(item, $('#move-date').value, $('#move-time').value);
  /* Un giorno nuovo vuol dire che è di nuovo in programma; uno completato resta tale */
  if (moved && moved.status !== 'Completato') moved.status = 'Programmato';
  if (!repeatDates && !moved) { moveError('Così finirebbe dopo mezzanotte: scegli un’ora prima.'); return; }

  const count = repeatDates ? repeatDates.length : 0;
  const button = $('#move-submit');
  /* Con la rete lenta la finestra può essere stata chiusa, o riaperta per un altro */
  const opening = moveOpening;
  const stillHere = () => opening === moveOpening && !$('#move-modal').hidden;
  button.disabled = true;
  try {
    if (count) await Store.repeatIntervention(item, repeatDates);
    else await Store.saveIntervention({ ...moved, fromWindow: true });
    if (stillHere()) closeModal($('#move-modal'));
    refreshInterventions();
    toast(count ? (count === 1 ? '1 intervento creato.' : count + ' interventi creati.') : movedText(moved), 'success');
  } catch (err) {
    console.error(err);
    if (stillHere()) moveError(storeErrorText(err)); else toast(storeErrorText(err), 'error');
  } finally {
    if (opening === moveOpening) button.disabled = false;
  }
}

function movedText(i) {
  return 'Spostato a ' + fmtWeekday(i.date) + (i.start_time ? ', ' + interventionHours(i) : '') + '.';
}

/* Dopo un cambio agli interventi: schermata e, se aperta, scheda del lavoro */
function refreshInterventions() {
  renderCurrentView();
  const jobIdEl = $('#job-id');
  if (jobIdEl) renderJobInterventions(jobIdEl.value || '');
}

/* ---------- Appartamenti del cliente ---------- */
let aptSearchResults = [];
let aptSearchTimer = null;

function apartmentBadge(apartment) {
  return apartment && apartment.verified
    ? '<span class="badge badge-green">Verificato online</span>'
    : '<span class="badge badge-gray">Non verificato</span>';
}

function setApartmentStatus(mode) {
  const el = $('#apt-verified-status');
  if (!el) return;

  if (mode === 'verified') {
    el.textContent = '✓ Indirizzo trovato online: verificato.';
    el.className = 'apt-status success';
    el.hidden = false;
  } else if (mode === 'manual') {
    el.textContent = 'Indirizzo inserito a mano: non verificato.';
    el.className = 'apt-status manual';
    el.hidden = false;
  } else {
    el.textContent = '';
    el.className = 'apt-status';
    el.hidden = true;
  }
}

function markApartmentManual() {
  const verified = $('#apt-verified');
  if (verified) verified.value = '0';
  const source = $('#apt-source');
  if (source) source.value = 'manual';
  const lat = $('#apt-lat');
  if (lat) lat.value = '';
  const lng = $('#apt-lng');
  if (lng) lng.value = '';
  setApartmentStatus('manual');
}

function openApartmentModal(apartment, presetClientId) {
  rememberOpened(apartment);
  const form = $('#apartment-form');
  if (!form) return;
  form.reset();
  aptSearchResults = [];

  const suggestions = $('#apt-suggestions');
  if (suggestions) suggestions.innerHTML = '';
  const searchInput = $('#apt-search');
  if (searchInput) searchInput.value = '';

  $('#apartment-id').value = apartment ? apartment.id : '';
  $('#apartment-client-id').value = apartment
    ? apartment.client_id
    : (presetClientId || state.selectedClientId || '');
  $('#apt-label').value = apartment ? (apartment.label || '') : '';
  $('#apt-address').value = apartment ? (apartment.address || '') : '';
  $('#apt-city').value = apartment ? (apartment.city || '') : '';
  $('#apt-postal').value = apartment ? (apartment.postal_code || '') : '';
  $('#apt-notes').value = apartment ? (apartment.notes || '') : '';
  $('#apt-lat').value = apartment && apartment.lat != null ? String(apartment.lat) : '';
  $('#apt-lng').value = apartment && apartment.lng != null ? String(apartment.lng) : '';

  const verified = !!(apartment && apartment.verified);
  $('#apt-verified').value = verified ? '1' : '0';
  $('#apt-source').value = apartment ? (apartment.source || '') : '';
  setApartmentStatus(verified ? 'verified' : (apartment ? 'manual' : 'none'));

  $('#apartment-modal-title').textContent = apartment ? 'Modifica appartamento' : 'Nuovo appartamento';
  setModalTools('apartment-modal', apartment ? apartment.id : '', []);
  openModal('apartment-modal');
}

function applyApartmentResult(result) {
  if (!result) return;

  const addr = result.address || {};
  const street = [addr.road || '', addr.house_number || ''].join(' ').trim();
  const city = addr.city || addr.town || addr.village || addr.municipality || '';
  const postal = addr.postcode || '';

  if (street) {
    $('#apt-address').value = street;
  } else if (result.display_name) {
    $('#apt-address').value = String(result.display_name).split(',').slice(0, 2).join(',').trim();
  }
  if (city) $('#apt-city').value = city;
  if (postal) $('#apt-postal').value = postal;

  $('#apt-lat').value = result.lat != null ? String(result.lat) : '';
  $('#apt-lng').value = result.lon != null ? String(result.lon) : '';
  $('#apt-verified').value = '1';
  $('#apt-source').value = 'online';

  const label = $('#apt-label');
  if (label && !label.value.trim()) {
    label.value = [street, city].filter(Boolean).join(', ');
  }

  setApartmentStatus('verified');
  const suggestions = $('#apt-suggestions');
  if (suggestions) suggestions.innerHTML = '';
  toast('Indirizzo verificato online.', 'success');
}

/* Photon (Komoot) usa gli stessi dati OpenStreetMap ma trova meglio
   anche parole incompiute o senza città (es. “Vico San Donato” ->
   “Vico di San Donato” a Genova). Traduciamo ogni suo risultato
   nella stessa forma dei risultati Nominatim. */
function photonFeatureToResult(feature) {
  if (!feature || !feature.geometry || !Array.isArray(feature.geometry.coordinates)) return null;
  const p = feature.properties || {};
  if (p.countrycode && p.countrycode !== 'IT') return null;

  const road = p.street || p.name || '';
  const parts = [road, p.housenumber || '', p.street ? (p.name || '') : '', p.city || '', p.postcode || '', p.country || '']
    .map((s) => String(s).trim())
    .filter(Boolean);
  const seenParts = new Set();
  const displayName = parts.filter((s) => {
    const key = s.toLowerCase();
    if (seenParts.has(key)) return false;
    seenParts.add(key);
    return true;
  }).join(', ');

  const osmTypes = { N: 'node', W: 'way', R: 'relation' };
  return {
    lat: String(feature.geometry.coordinates[1]),
    lon: String(feature.geometry.coordinates[0]),
    display_name: displayName,
    osm_type: osmTypes[p.osm_type] || '',
    osm_id: p.osm_id || '',
    address: {
      road,
      house_number: p.housenumber || '',
      city: p.city || '',
      postcode: p.postcode || ''
    }
  };
}

function apartmentResultKey(result) {
  return result && result.osm_id ? (result.osm_type || '') + '/' + result.osm_id : '';
}

/* Indirizzi dei motori di ricerca indirizzi: unici punti da toccare
   se un servizio cambia o si aggiunge un terzo motore. */
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api/';

async function fetchApartmentsNominatim(query) {
  const url = NOMINATIM_SEARCH_URL + '?format=jsonv2&addressdetails=1&limit=6&countrycodes=it&accept-language=it&q=' + encodeURIComponent(query);
  const response = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!response.ok) throw new Error('HTTP ' + response.status);

  const data = await response.json();
  const results = (Array.isArray(data) ? data : []).filter((r) =>
    r.class !== 'boundary' && r.category !== 'boundary'
  );
  results.sort((a, b) => {
    const aScore = a.address && a.address.house_number ? 0 : 1;
    const bScore = b.address && b.address.house_number ? 0 : 1;
    return aScore - bScore;
  });
  return results;
}

async function fetchApartmentsPhoton(query) {
  const url = PHOTON_SEARCH_URL + '?q=' + encodeURIComponent(query) + '&limit=6';
  const response = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!response.ok) throw new Error('HTTP ' + response.status);

  const data = await response.json();
  return (data && Array.isArray(data.features) ? data.features : [])
    .map(photonFeatureToResult)
    .filter(Boolean);
}

async function searchApartmentsOnline(queryRaw) {
  const query = String(queryRaw || '').trim();
  const box = $('#apt-suggestions');
  const btn = $('#btn-apt-search');

  if (query.length < 4) {
    if (box) {
      box.innerHTML = '<p class="apt-suggest-msg">Scrivi almeno qualche parola dell’indirizzo (via e numero, meglio con la città).</p>';
    }
    return;
  }

  if (btn) btn.disabled = true;
  if (box) box.innerHTML = '<p class="apt-suggest-msg">Cerco online…</p>';

  try {
    // Due motori gratuiti in parallelo: se uno non risponde, vale l'altro.
    const [nominatim, photon] = await Promise.allSettled([
      fetchApartmentsNominatim(query),
      fetchApartmentsPhoton(query)
    ]);
    if (nominatim.status === 'rejected' && photon.status === 'rejected') {
      throw nominatim.reason || new Error('Ricerca non riuscita');
    }

    const results = nominatim.status === 'fulfilled' ? nominatim.value.slice() : [];
    const seen = new Set(results.map(apartmentResultKey).filter(Boolean));
    if (photon.status === 'fulfilled') {
      photon.value.forEach((r) => {
        const key = apartmentResultKey(r);
        if (key && seen.has(key)) return;
        if (key) seen.add(key);
        results.push(r);
      });
    }
    aptSearchResults = results.slice(0, 8);

    if (!box) return;

    if (!aptSearchResults.length) {
      box.innerHTML = '<p class="apt-suggest-msg">Nessun indirizzo trovato online. Prova a scrivere anche la città (es. “Vico San Donato, Genova”), oppure salva a mano qui sotto (risulterà non verificato).</p>';
      return;
    }

    box.innerHTML = aptSearchResults.map((r, i) => {
      const a = r.address || {};
      const street = [a.road || '', a.house_number || ''].join(' ').trim();
      const title = street || String(r.display_name || '').split(',').slice(0, 2).join(',').trim();
      return '<button type="button" class="apt-result" data-apt-result="' + i + '">' +
        '<strong>' + esc(title) + '</strong>' +
        '<span>' + esc(r.display_name || '') + '</span>' +
      '</button>';
    }).join('');
  } catch (err) {
    console.error(err);
    if (box) {
      box.innerHTML = '<p class="apt-suggest-msg">Ricerca non riuscita (connessione?). Puoi comunque scrivere l’indirizzo a mano qui sotto.</p>';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleApartmentSubmit(event) {
  event.preventDefault();

  const apartment = {
    id: $('#apartment-id').value || null,
    client_id: $('#apartment-client-id').value || state.selectedClientId || null,
    label: $('#apt-label').value,
    address: $('#apt-address').value,
    city: $('#apt-city').value,
    postal_code: $('#apt-postal').value,
    lat: $('#apt-lat').value,
    lng: $('#apt-lng').value,
    verified: $('#apt-verified').value === '1',
    source: $('#apt-source').value || ($('#apt-verified').value === '1' ? 'online' : 'manual'),
    notes: $('#apt-notes').value
  };

  if (!apartment.client_id) {
    toast('Cliente non collegato: riapri la finestra dalla scheda del cliente.', 'error');
    return;
  }
  if (!apartment.address.trim()) {
    toast('Scrivi l’indirizzo dell’appartamento (o cercalo online).', 'error');
    $('#apt-address').focus();
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  try {
    await Store.saveApartment({ ...apartment, fromWindow: true });
    closeModal($('#apartment-modal'));
    renderCurrentView();
    toast(
      apartment.verified
        ? 'Appartamento salvato e verificato online.'
        : 'Appartamento salvato.',
      'success'
    );
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

