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
  raiseModal(modal);
  /* Com'era il modulo appena aperto: serve a sapere se ci si è scritto */
  if (modal.hidden) modalOpenedWith.set(id, modalValues(modal));
  modal.hidden = false;
  document.body.classList.add('modal-open');
  setTimeout(() => {
    /* Sulla ricerca del cliente si aprirebbe subito la tastiera: si parte dal titolo */
    const pick = modal.querySelector('form:not(.reading) .step:not([hidden]) .client-pick');
    const first = pick ? pick.closest('.step').querySelector('h3') : modal.querySelector('input:not([type="hidden"]), select, textarea, button');
    if (first) first.focus();
  }, 60);
}

/* L'ultima finestra aperta sta sopra le altre: è quella che si vede e la prima
   che il tasto indietro chiude */
function raiseModal(modal) {
  if (modal.nextElementSibling) modal.parentNode.appendChild(modal);
}

/* Chiude come la X. Se nel modulo c'è qualcosa di scritto e non salvato prima
   chiede conferma (richiesta del 25 dicembre 2026). I salvataggi riusciti
   chiamano invece closeModal. */
let leavingModal = null;

async function leaveModal(modal) {
  if (!modal || leavingModal) return;
  if (hasUnsaved(modal)) {
    leavingModal = modal;
    const ok = await askConfirm({ title: 'Uscire senza salvare?', message: 'Quello che hai scritto andrà perso.', confirmLabel: 'Esci senza salvare', cancelLabel: 'Resta qui', danger: true });
    leavingModal = null;
    if (!ok) return;
  }
  if (!modal.hidden) closeModal(modal);
}

function hasUnsaved(modal) {
  if (modal.id === 'search-modal' || !modal.querySelector('form')) return false;
  return modalOpenedWith.get(modal.id) !== modalValues(modal) || (attachments.has(modal.id) && attachments.get(modal.id).files.length > 0);
}

function closeModal(modal) {
  if (!modal) return;
  modal.hidden = true;
  /* Intanto il salvataggio è riuscito: la domanda non serve più */
  if (leavingModal === modal && $('#confirm-cancel').onclick) $('#confirm-cancel').onclick();
  if (modal.querySelector('.apt-suggestions')) stopAddressSearch();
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
  const fields = modal.querySelectorAll('form input:not([type="file"]):not([type="search"]), form select:not(#quote-price-item), form textarea');
  return JSON.stringify([...fields].map((el) => (el.type === 'checkbox' ? el.checked : el.value)));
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
  if (modalOpenedWith.get(modal.id) !== modalValues(modal)) {
    toast('Ci sono modifiche non salvate: tocca Salva, poi riapri e riprova.', 'error');
    return false;
  }
  const action = tool.getAttribute('data-action');
  if (action && !['print-quote', 'print-job', 'print-job-costs', 'new-payment', 'job-expense', 'job-payment', 'use-material', 'close-job', 'reopen-job'].includes(action)) closeModal(modal);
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
    cancel.textContent = opts.cancelLabel || 'Annulla';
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
/* Gli stessi messaggi andando avanti e salvando */
function clientHomeError() {
  return !$('#client-id').value && $('#client-home').checked && !joinClientAddress(readAddress('client'))
    ? 'Scrivi l’indirizzo, oppure togli la spunta dell’appartamento.' : '';
}

STEP_FORMS['client-form'] = {
  about: (step) => (step > 1 ? $('#client-name').value.trim() : ''),
  check: (step) => (step === 1 && !$('#client-name').value.trim() ? 'Scrivi almeno il nome del cliente.'
    : (step === 2 ? clientHomeError() || (addressProblem('client') || [])[1] || '' : ''))
};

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

/* Privato o no: cambiano solo le parole del modulo */
function setClientKind(kind) {
  const company = kind === 'azienda';
  $('#client-kind').value = company ? 'azienda' : 'privato';
  $$('#client-kinds button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.clientKind === $('#client-kind').value)));
  $('#client-name-label').textContent = company ? 'Nome o ragione sociale *' : 'Nome e cognome *';
  $('#client-name').placeholder = company ? 'Es. Condominio Le Querce' : 'Es. Mario Rossi';
  $('#client-name').autocomplete = company ? 'organization' : 'name';
  $('#client-company').hidden = !company;
  $('#client-where').textContent = company ? 'Dove si trova?' : 'Dove abita?';
}

function openClientModal(client) {
  rememberOpened(client);
  stopAddressSearch();
  const form = $('#client-form');
  form.reset();
  $('#client-id').value = client ? client.id : '';
  setClientKind(client ? client.kind : 'privato');
  $('#client-name').value = client ? client.name : '';
  $('#client-vat').value = client ? (client.vat_number || '') : '';
  $('#client-contact').value = client ? (client.contact_name || '') : '';
  renderClientPhoneRows(client ? clientPhones(client) : []);
  $('#client-email').value = client ? (client.email || '') : '';
  openAddress('client', splitClientAddress(client && client.address));
  $('#client-notes').value = client ? (client.notes || '') : '';
  $('#client-home-field').hidden = !!client;
  $('#client-home-inside').hidden = true;
  $('#client-modal-title').textContent = client ? 'Modifica cliente' : 'Nuovo cliente';
  form.querySelector('.form-error').hidden = true;
  showStep(form, 1, !!client);
  openModal('client-modal');
}

async function handleClientSubmit(event) {
  event.preventDefault();

  const phones = readClientPhones();
  const email = $('#client-email').value.trim();
  const where = readAddress('client');
  const opened = clientById($('#client-id').value);
  const client = {
    id: $('#client-id').value || null,
    kind: $('#client-kind').value,
    vat_number: $('#client-vat').value.trim(),
    contact_name: $('#client-contact').value.trim(),
    name: $('#client-name').value.trim(),
    phone: phones[0] || '',
    phones,
    email,
    address: addressUnchanged('client') && opened ? (opened.address || '') : joinClientAddress(where),
    notes: $('#client-notes').value.trim()
  };

  if (!client.name) {
    toast('Scrivi almeno il nome del cliente.', 'error');
    showField('#client-name');
    return;
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    toast('L’email non sembra giusta: controlla che ci sia la “@”.', 'error');
    showField('#client-email');
    return;
  }

  if (clientHomeError()) {
    toast(clientHomeError(), 'error');
    showField('#client-address');
    return;
  }

  if (!(await checkAddress('client'))) return;

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;

  try {
    const home = !client.id && client.address && $('#client-home').checked
      ? { address: joinRoad(where), city: where.city, postal_code: where.postal, source: addressFromList('client') ? 'online' : 'manual',
        floor: $('#client-floor').value, unit: $('#client-unit').value } : null;
    const saved = await Store.saveClient({ ...client, fromWindow: true });
    closeModal($('#client-modal'));
    if (home) {
      try {
        await Store.saveApartment({ ...home, client_id: saved.id });
      } catch (err) {
        /* Il cliente c'è già: si riprova solo l'appartamento, senza riscriverlo */
        console.error(err);
        renderCurrentView();
        /* Intanto si sta già scrivendo altro: niente finestre sopra */
        if (document.querySelector('.modal-backdrop:not([hidden])')) {
          toast('Cliente aggiunto, ma l’appartamento no: aggiungilo dalla sua scheda.', 'error');
          return;
        }
        openApartmentModal(null, saved.id);
        /* Già scelto o confermato: non si chiede due volte */
        writeAddress('apt', where);
        addressPicks.apt = where;
        $('#apt-floor').value = home.floor;
        $('#apt-unit').value = home.unit;
        toast('Cliente aggiunto, ma l’appartamento no: controlla e premi Salva.', 'error');
        return;
      }
    }
    renderCurrentView();
    toast(client.id ? 'Cliente aggiornato.' : (home ? 'Cliente e appartamento aggiunti.' : 'Cliente aggiunto.'), 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Preventivo ---------- */
/* none = si parte da «nessun cliente», dove si può (js/scegli-cliente.js) */
function fillClientSelect(select, selectedId, placeholder, none) {
  if (!select) return;
  const text = placeholder || 'Scegli un cliente…';
  const options = ['<option value="">' + esc(text) + '</option>'];

  state.clients.forEach((c) => {
    options.push('<option value="' + esc(c.id) + '"' + (c.id === selectedId ? ' selected' : '') + '>' + esc(c.name) + '</option>');
  });

  select.innerHTML = options.join('');
  select.dataset.pick = select.value ? 'client' : (none ? 'none' : 'search');
  renderClientPick(select);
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

function filledQuoteLines() {
  return readQuoteLines().filter((line) => line.description || line.qty > 0 || line.price > 0);
}

STEP_FORMS['quote-form'] = {
  about: (step) => [step > 1 && $('#quote-client').value ? clientName($('#quote-client').value) : '', step > 2 ? apartmentName($('#quote-apartment').value) : ''].filter(Boolean).join(' · '),
  skip: (step) => step === 2 && !clientApartments($('#quote-client').value).length,
  check: (step) => (step === 1 && !$('#quote-client').value ? 'Scegli il cliente del preventivo.'
    : (step === 3 && !filledQuoteLines().length ? 'Aggiungi almeno una riga con descrizione e prezzo.' : ''))
};

/* Si salta quello che si sa già: il cliente, o anche il lavoro */
function startNewQuote() {
  const client = $('#quote-client').value;
  startSteps($('#quote-form'), !client ? 1 : ($('#quote-job-id').value || !clientApartments(client).length ? 3 : 2), false);
}

/* Riempie la finestra. La usa anche refreshOpenCards: la scheda da leggere
   e il modulo che sta sotto devono partire sempre dagli stessi dati. */
/* Cambia a ogni apertura: un salvataggio lento non tocca il modulo aperto dopo */
let quoteOpening = 0;

function fillQuoteModal(quote) {
  quoteOpening += 1;
  rememberOpened(quote);
  const form = $('#quote-form');
  form.reset();

  $('#quote-id').value = quote ? quote.id : '';
  $('#quote-job-id').value = quote ? (quote.job_id || '') : '';
  $('#quote-client').disabled = !!(quote && (quote.job_id || quoteVersions(quote).length > 1));
  $('#quote-number').value = quote ? (quote.number || '') : nextQuoteNumber();
  $('#quote-number').dataset.shown = quote ? '' : $('#quote-number').value;
  $('#quote-number').dataset.given = '';
  $('#quote-date').value = quote ? (quote.date || todayISO()) : todayISO();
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
  /* Una bozza si manda con «Invia», in fondo alla scheda */
  const waHref = sent ? (quoteAfter(quote) ? '' : quoteWhatsAppHref(quote)) : (accepted ? quoteSendHref(quote) : '');
  setModalTools('quote-modal', quote ? quote.id : '', [
    { action: 'print-quote', icon: 'print', label: 'Stampa' },
    waHref ? { href: waHref, icon: 'chat', label: sent ? 'Sollecita' : 'Rimanda' } : null,
    accepted ? { action: 'new-payment', icon: 'euro', label: 'Pagamenti' } : null,
    { action: 'duplicate-quote', icon: 'copy', label: 'Duplica' }
  ]);
  openAsCard('quote-modal', quote && quote.id ? quote : null);
  form.querySelector('.form-error').hidden = true;
  showStep(form, quote ? 3 : 1, !!quote);
}

function openQuoteModal(quote) {
  /* Da una versione all'altra: si riparte come da una finestra chiusa */
  closeModal($('#quote-modal'));
  fillQuoteModal(quote);
  openModal('quote-modal');
}

async function handleQuoteSubmit(event) {
  event.preventDefault();

  const clientId = $('#quote-client').value;
  if (!clientId) {
    toast('Scegli il cliente del preventivo.', 'error');
    showField('#quote-client');
    return;
  }

  const lines = filledQuoteLines();

  if (!lines.length) {
    toast('Aggiungi almeno una riga con descrizione e prezzo.', 'error');
    showField('#add-line');
    return;
  }

  const existingQuote = $('#quote-id').value
    ? state.quotes.find((q) => q.id === $('#quote-id').value)
    : null;
  const totals = calculateTotals(lines);
  const quote = {
    id: $('#quote-id').value || null,
    client_id: clientId,
    job_id: $('#quote-job-id').value || null,
    apartment_id: getSelectedApartmentId(clientId, '#quote-apartment'),
    number: $('#quote-number').value.trim(),
    date: $('#quote-date').value || todayISO(),
    status: existingQuote ? existingQuote.status : 'Bozza',
    lines,
    subtotal: totals.subtotal,
    vat_total: totals.vatTotal,
    total: totals.total,
    notes: $('#quote-notes').value.trim()
  };

  const field = $('#quote-number');
  const automatic = !quote.number || quote.number === field.dataset.shown;
  if (!automatic && state.quotes.some((q) => q.id !== quote.id && !q.is_sample && q.number === quote.number)) {
    toast('C’è già un preventivo n. ' + quote.number + ': scrivi un altro numero.', 'error');
    showField('#quote-number');
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  const opening = quoteOpening;

  try {
    /* Se poi il salvataggio non riesce, riprovando si usa lo stesso numero */
    if (automatic) {
      quote.number = field.dataset.given || await Store.nextQuoteNumber();
      if (opening === quoteOpening) field.dataset.given = quote.number;
    }
    await Store.saveQuote({ ...quote, fromWindow: true });
    if (opening === quoteOpening) closeModal($('#quote-modal'));
    renderCurrentView();
    toast(quote.id ? 'Preventivo aggiornato.' : 'Preventivo n. ' + quote.number + ' creato.', 'success');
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

  const payments = quotePayments(quote.id);
  if (summary) {
    summary.textContent = 'Totale preventivo ' + fmtMoney(quote.total) + ' · Pagato ' + fmtMoney(quotePaidTotal(quote)) + (quotePaidElsewhere(quote) ? ' · ' + fmtMoney(quotePaidElsewhere(quote)) + ' su ' + (quoteVersions(quote).length > 1 ? 'altre versioni o ' : '') + 'altri preventivi del lavoro' : '') +
      ' · Mancano ' + fmtMoney(quoteDue(quote)) + '.';
  }
  if (!payments.length) {
    box.innerHTML = '<p class="muted small">Nessun pagamento registrato.</p>';
    return;
  }
  box.innerHTML = payments.map((p) =>
    '<div class="payment-row">' +
      '<span><strong>' + esc(fmtMoney(p.amount)) + '</strong> · ' + esc(p.method) +
        '<br><span class="muted small">' + esc(fmtDate(p.date)) + (p.notes ? ' · ' + esc(p.notes) : '') + '</span></span>' +
      '<button type="button" class="icon-btn danger" data-action="delete-payment" data-id="' + esc(p.id) + '" aria-label="Elimina pagamento">' + ICONS.trash + '</button>' +
    '</div>'
  ).join('');
}

/* Riprovando dopo un errore di rete il pagamento resta lo stesso */
let paymentId = '';

/* draft = quello già scritto nel modulo delle entrate */
function openPaymentModal(quote, draft) {
  if (!quote) return;
  paymentQuoteId = quote.id;
  paymentId = uid();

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
  if (!draft) return;
  $('#payment-amount').value = draft.amount;
  $('#payment-date').value = draft.date || todayISO();
  $('#payment-method').value = draft.method;
  $('#payment-notes').value = draft.notes;
}

async function handlePaymentSubmit(event) {
  event.preventDefault();

  const errorEl = $('#payment-error');
  errorEl.hidden = true;

  const quote = state.quotes.find((q) => q.id === paymentQuoteId);
  if (!quote) return;

  const amount = round2(numVal($('#payment-amount').value));
  const remaining = quoteDue(quote);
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

  /* Il database taglierebbe il resto senza dirlo */
  if ($('#payment-notes').value.trim().length > 120) {
    errorEl.textContent = 'La nota è troppo lunga: al massimo 120 caratteri.';
    errorEl.hidden = false;
    return;
  }

  const payment = {
    id: paymentId,
    quote_id: quote.id,
    date: $('#payment-date').value || todayISO(),
    amount,
    method: PAYMENT_METHODS.includes($('#payment-method').value) ? $('#payment-method').value : 'Bonifico',
    notes: $('#payment-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await Store.savePayment(payment);
    renderCurrentView();
    toast('Pagamento registrato.', 'success');
    /* Con la rete lenta può essersi aperto un altro preventivo */
    if (paymentId !== payment.id) return;
    paymentId = uid();
    renderPaymentList(quote);
    $('#payment-amount').value = '';
    $('#payment-notes').value = '';
    /* È salvato: chiudendo non c'è più niente da perdere */
    modalOpenedWith.set('payment-modal', modalValues($('#payment-modal')));
  } catch (err) {
    console.error(err);
    if (paymentId !== payment.id) { toast(saveErrorText(err), 'error'); return; }
    /* Era già arrivato con altri dati: il prossimo è un pagamento nuovo */
    if (state.payments.some((p) => p.id === payment.id)) paymentId = uid();
    renderPaymentList(quote);
    errorEl.textContent = saveErrorText(err);
    errorEl.hidden = false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Lavoro ---------- */
/* Collegamento fisso: si sceglie alla creazione, poi si legge soltanto. */
function setLinkLocked(selectId, locked) {
  $('#' + selectId).disabled = locked;
  $('#' + selectId + '-fixed').hidden = !locked;
}

STEP_FORMS['job-form'] = {
  about: (step) => [step > 1 && $('#job-client').value ? clientName($('#job-client').value) : '', step > 2 ? apartmentName($('#job-apartment').value) : ''].filter(Boolean).join(' · '),
  /* Un appartamento solo è già scelto; modificando lo si può comunque guardare */
  skip: (step) => step === 2 && (!$('#job-client').value || (!$('#job-id').value && clientApartments($('#job-client').value).length === 1)),
  check: (step) => {
    const client = $('#job-client').value;
    if (step === 1 && !client && !$('#job-id').value) return 'Scegli il cliente del lavoro.';
    return step === 2 ? jobApartmentError(client, $('#job-apartment').value) : '';
  }
};

/* Un vecchio lavoro senza cliente non può avere un appartamento */
function jobApartmentError(clientId, apartmentId) {
  if (!clientId || apartmentId) return '';
  return clientApartments(clientId).length ? 'Scegli l’appartamento del lavoro.' : 'Aggiungi l’appartamento del cliente, poi salva il lavoro.';
}

function startNewJob() {
  const client = $('#job-client').value;
  startSteps($('#job-form'), !client ? 1 : ($('#job-apartment').value ? 3 : 2), false);
}

let jobOpening = 0; // cambia a ogni apertura del modulo del lavoro

function fillJobModal(job) {
  jobOpening += 1;
  rememberOpened(job);
  const form = $('#job-form');
  form.reset();

  $('#job-id').value = job ? job.id : '';
  $('#job-title').value = job ? job.title : '';
  $('#job-notes').value = job ? (job.notes || '') : '';
  $('#job-quote-id').value = '';
  fillClientSelect($('#job-client'), job ? job.client_id : '', 'Scegli il cliente…');
  /* Collegamento fisso: del lavoro già creato si legge solo il nome */
  showJobClient(job);
  fillJobApartment(job ? job.client_id : '', job ? job.apartment_id : '');
  renderJobInterventions(job ? job.id : '');
  /* Gli interventi si aggiungono dalla scheda, quando il lavoro c'è */
  $('#job-interventions-field').hidden = !job;

  $('#job-modal-title').textContent = job ? 'Lavoro' : 'Nuovo lavoro';
  const linkedQuote = job ? jobQuote(job.id) : null;
  const address = job ? interventionAddress(job) : '';
  setModalTools('job-modal', job ? job.id : '', [
    address ? { href: mapHref(address), icon: 'route', label: 'Portami lì' } : null,
    { action: 'job-expense', icon: 'package', label: 'Spesa' },
    { action: 'job-payment', icon: 'euro', label: 'Pagamento' },
    { action: 'use-material', id: job ? job.id : '', icon: 'wrench', label: 'Materiale' },
    linkedQuote ? { action: 'edit-quote', id: linkedQuote.id, icon: 'file', label: 'Preventivo' } : null,
    { action: 'duplicate-job', icon: 'copy', label: 'Duplica' }
  ]);
  openAsCard('job-modal', job && job.id ? job : null);
  form.querySelector('.form-error').hidden = true;
  showStep(form, job ? 3 : 1, !!job);
}

/* Lavoro nuovo già scritto a cui manca solo l'appartamento (o il cliente) */
function openPrefilledJob(from) {
  openJobModal(null);
  $('#job-title').value = from.title;
  $('#job-notes').value = from.notes || '';
  $('#job-quote-id').value = from.quote_id || '';
  if (!clientById(from.client_id)) return;
  $('#job-client').value = from.client_id;
  if (from.quote_id) showJobClient(from);
  fillJobApartment(from.client_id, '');
  startNewJob();
}

/* Con un lavoro (o un preventivo) il cliente è già deciso: solo il nome */
function showJobClient(linked) {
  $('#job-client-field').hidden = !!linked;
  $('#job-client-line').hidden = !linked;
  $('#job-client-line').innerHTML = linked ? jobClientLine(linked) : '';
}

/* L'appartamento del lavoro c'è sempre. Se il cliente ne ha uno solo si legge
   il nome; l'elenco compare quando c'è da scegliere. */
function fillJobApartment(clientId, selectedId) {
  const list = clientApartments(clientId);
  const only = list.length === 1 && (!selectedId || selectedId === list[0].id) ? list[0] : null;
  const select = $('#job-apartment');
  fillApartmentSelect(select, clientId, only ? only.id : selectedId);
  select.options[0].textContent = 'Scegli l’appartamento…';
  select.hidden = !list.length || !!only;
  $('#job-apartment-field').hidden = !clientId;
  $('#job-apartment-name').textContent = only ? [apartmentName(only.id), apartmentInside(only)].filter(Boolean).join(', ') : (list.length ? '' : 'Questo cliente non ha ancora un appartamento.');
  $('#job-apartment-new').hidden = list.length > 0;
  $('#job-apartment-new').dataset.id = clientId || '';
}

function openJobModal(job) {
  fillJobModal(job);
  openModal('job-modal');
}

async function handleJobSubmit(event) {
  event.preventDefault();
  const btn = event.target.querySelector('button[type="submit"]');

  const existingJob = $('#job-id').value
    ? state.jobs.find((j) => j.id === $('#job-id').value)
    : null;
  const clientId = existingJob ? existingJob.client_id : ($('#job-client').value || null);
  const job = {
    id: $('#job-id').value || null,
    client_id: clientId,
    apartment_id: getSelectedApartmentId(clientId, '#job-apartment'),
    title: $('#job-title').value.trim(),
    status: existingJob ? existingJob.status : 'Da iniziare',
    notes: $('#job-notes').value.trim(),
    work_date: existingJob ? (existingJob.work_date || null) : null
  };

  if (!job.title) {
    toast('Scrivi il titolo del lavoro.', 'error');
    showField('#job-title');
    return;
  }
  if (!existingJob && !job.client_id) {
    toast('Scegli il cliente del lavoro.', 'error');
    showField('#job-client');
    return;
  }
  if (jobApartmentError(job.client_id, job.apartment_id)) {
    toast(jobApartmentError(job.client_id, job.apartment_id), 'error');
    showField('#job-apartment');
    return;
  }
  const fromQuote = existingJob ? '' : $('#job-quote-id').value;
  if (jobFromQuote(fromQuote)) {
    toast('Questo preventivo ha già il suo lavoro.', 'error');
    return;
  }

  btn.disabled = true;

  try {
    if (fromQuote) await Store.createJobFromQuote(fromQuote, job);
    else await Store.saveJob({ ...job, fromWindow: true });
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

STEP_FORMS['price-item-form'] = {
  about: (step) => (step > 1 ? $('#price-item-description').value.trim() : ''),
  check: () => ($('#price-item-description').value.trim() ? '' : 'Scrivi la descrizione della voce.')
};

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
  showStep($('#price-item-form'), 1, !!item);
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
    showField('#price-item-description');
    return;
  }
  /* Un prezzo scritto male verrebbe letto come zero */
  if (!$('#price-item-price').checkValidity()) {
    errorEl.textContent = 'Controlla il prezzo: solo numeri, con al massimo due decimali.';
    errorEl.hidden = false;
    showField('#price-item-price');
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

function storeErrorText(err) {
  const msg = String(err && err.message ? err.message : '');
  if (msg && msg.length <= 180 && !msg.includes('relation') && !msg.toLowerCase().includes('jwt')) return msg;
  return friendlyError(err);
}

/* ---------- Magazzino: materiali e movimenti ---------- */
let materialEditingId = null;

STEP_FORMS['material-form'] = {
  about: (step) => (step > 1 ? $('#material-name').value.trim() : ''),
  check: () => ($('#material-name').value.trim() ? '' : 'Scrivi il nome del materiale.')
};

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
  showStep($('#material-form'), 1, !!material);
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
    showField('#material-name');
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

/* I lavori del cliente scelto; senza cliente ci sono tutti */
function fillJobsOf(prefix, selectedId, placeholder) {
  const client = $('#' + prefix + '-client').value;
  const select = $('#' + prefix + '-job');
  fillJobSelect(select, selectedId, placeholder, client ? rowsOf('jobs', 'client_id', client) : state.jobs);
}

function movementJobError() {
  return $('#movement-kind').value === 'uso' && !$('#movement-job').value ? 'Per registrare un utilizzo scegli il lavoro a cui hai usato il materiale.' : '';
}

STEP_FORMS['movement-form'] = {
  about: (step) => {
    const material = step > 1 && materialById($('#movement-material').value);
    const job = step > 3 && jobById($('#movement-job').value);
    return [material ? material.name : '', job ? job.title || 'Lavoro' : ''].filter(Boolean).join(' · ');
  },
  /* Il lavoro è obbligatorio solo per un utilizzo */
  skip: (step) => (movementLink && (step === 2 || step === 3)) || $('#movement-kind').value !== 'uso' && ((step === 2 && !state.jobs.length) || (step === 3 && (!$('#movement-client').value || $('#movement-job').options.length < 2))),
  check: (step) => (step === 1 && !materialById($('#movement-material').value) ? 'Scegli il materiale.' : (step === 3 ? movementJobError() : ''))
};

/* Riprovando dopo un errore di rete il movimento resta lo stesso */
let movementId = '';
/* Aperto da un lavoro o da un intervento: { job, visit }, già decisi */
let movementLink = null;

function openMovementModal(kind, materialId, link) {
  movementId = uid();
  movementLink = link || null;
  const title = $('#movement-modal-title');
  if (title) title.textContent = link ? 'Materiale usato' : 'Movimento di magazzino';
  $('#movement-kind-field').hidden = !!link;
  $('#movement-form .step h3').textContent = link ? 'Che cosa hai usato?' : 'Che cosa è successo?';
  $('#movement-kind').value = (kind === 'uso' || kind === 'rettifica') ? kind : 'acquisto';
  fillMaterialSelect($('#movement-material'), materialId || '');
  fillClientSelect($('#movement-client'), link ? link.job.client_id : '', 'Nessuno in particolare', !link);
  fillJobsOf('movement', link ? link.job.id : '', 'Nessun lavoro collegato');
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
  showStep($('#movement-form'), kind && materialId ? 2 : 1, false);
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
    showField('#movement-material');
    return;
  }

  const kind = $('#movement-kind').value;
  const jobId = $('#movement-job').value || null;
  if (movementJobError()) {
    errorEl.textContent = movementJobError();
    errorEl.hidden = false;
    showField('#movement-job');
    return;
  }

  const quantity = numVal($('#movement-quantity').value);
  const rawCost = $('#movement-cost').value.trim();
  /* Come negli acquisti: 0,035 diventerebbe 0,04 senza dirlo */
  if ([quantity, numVal(rawCost)].some((n) => round2(n) !== n)) {
    errorEl.textContent = 'Quantità e costo possono avere al massimo due decimali. Per prezzi più piccoli conta le confezioni invece dei pezzi.';
    errorEl.hidden = false;
    showField('#movement-quantity');
    return;
  }
  const movement = {
    id: movementId,
    material_id: materialId,
    job_id: jobId,
    intervention_id: movementLink && movementLink.visit ? movementLink.visit.id : null,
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
    renderInterventionMaterials();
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

STEP_FORMS['intervention-form'] = {
  about: (step) => {
    const job = step > 2 && jobById($('#intervention-job').value);
    const client = job ? job.client_id : (step > 1 ? $('#intervention-client').value : '');
    return [client ? clientName(client) : '', job ? job.title || 'Lavoro' : ''].filter(Boolean).join(' · ');
  },
  check: (step) => {
    if (step === 2 && !$('#intervention-job').value) {
      return $('#intervention-job').options.length > 1 ? 'Scegli il lavoro a cui collegare l’intervento.' : 'Questo cliente non ha ancora un lavoro: crea prima il lavoro.';
    }
    return '';
  }
};

/* Un'ora scritta a metà risulta vuota: va detto, altrimenti si perde */
function interventionWhenError() {
  const time = $('#intervention-time');
  const end = $('#intervention-end');
  if (!$('#intervention-date').value) return 'Scrivi la data dell’intervento.';
  if ($('#intervention-all-day').checked) return '';
  if (time.validity.badInput || end.validity.badInput) return 'Completa l’ora, oppure cancellala.';
  if (!end.value) return '';
  if (!time.value) return 'Scrivi anche l’ora di inizio.';
  return end.value <= time.value ? 'L’ora di fine deve essere dopo l’inizio.' : '';
}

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
  fillInterventionModal(intervention, preset);
  openModal('intervention-modal');
}

/* Come per il lavoro: la usa anche refreshOpenCards */
function fillInterventionModal(intervention, preset) {
  rememberOpened(intervention);
  interventionEditingId = intervention ? intervention.id : null;
  const normalized = intervention ? normalizeIntervention(intervention) : null;
  const presetJobId = intervention ? intervention.job_id : ((preset && preset.jobId) || '');
  const presetDate = intervention ? intervention.date : ((preset && preset.date) || todayISO());

  const title = $('#intervention-modal-title');
  if (title) title.textContent = intervention ? 'Modifica intervento' : 'Nuovo intervento';
  $('#intervention-id').value = intervention ? intervention.id : '';
  const presetJob = jobById(presetJobId);
  fillClientSelect($('#intervention-client'), presetJob ? presetJob.client_id : '', 'Tutti i clienti');
  $('#intervention-client').disabled = !!intervention;
  fillJobsOf('intervention', presetJobId || '', 'Scegli il lavoro…');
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
  renderInterventionMaterials();
  setModalTools('intervention-modal', intervention ? intervention.id : '', [
    intervention && jobById(intervention.job_id) ? { action: 'edit-job', id: intervention.job_id, icon: 'briefcase', label: 'Lavoro' } : null,
    { action: 'move-intervention', icon: 'calendar', label: intervention && intervention.status === 'Annullato' ? 'Programma' : 'Sposta' },
    { action: 'repeat-intervention', icon: 'copy', label: 'Ripeti' },
    intervention && jobById(intervention.job_id) ? { action: 'use-material', icon: 'wrench', label: 'Materiale' } : null,
    intervention && intervention.status !== 'Annullato' ? { action: 'intervention-to-calendar', icon: 'download', label: 'Calendario' } : null
  ]);
  openAsCard('intervention-modal', intervention && intervention.id ? intervention : null);
  showStep($('#intervention-form'), presetJob ? 3 : 1, !!intervention);
}

/* Il materiale preso dal magazzino per questo intervento */
function renderInterventionMaterials() {
  const used = !interventionEditingId ? [] : state.materialMovements.filter((m) => m.kind === 'uso' && m.intervention_id === interventionEditingId);
  const box = $('#intervention-materials');
  box.hidden = !used.length;
  box.textContent = 'Materiale usato: ' + used.map((m) => {
    const material = materialById(m.material_id);
    return material ? material.name + ' (' + formatQty(m.quantity) + ' ' + (material.unit || 'pz') + ')' : 'materiale eliminato';
  }).join(', ');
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

  /* Collegamento fisso: modificando vale il lavoro che ha già */
  const known = interventionEditingId && state.interventions.find((i) => i.id === interventionEditingId);
  const jobId = known ? known.job_id : $('#intervention-job').value;
  if (!jobId) {
    errorEl.textContent = 'Scegli il lavoro a cui collegare l’intervento.';
    errorEl.hidden = false;
    showField('#intervention-job');
    return;
  }
  if (interventionWhenError()) {
    errorEl.textContent = interventionWhenError();
    errorEl.hidden = false;
    showField($('#intervention-date').value ? '#intervention-time' : '#intervention-date');
    return;
  }

  const allDay = $('#intervention-all-day').checked;
  const start = allDay ? '' : $('#intervention-time').value;
  const end = allDay ? '' : $('#intervention-end').value;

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

STEP_FORMS['apartment-form'] = {
  about: (step) => [clientById($('#apartment-client-id').value) ? clientName($('#apartment-client-id').value) : '', step > 1 ? joinRoad(readAddress('apt')) : ''].filter(Boolean).join(' · '),
  check: (step) => (step !== 1 ? '' : (!readAddress('apt').address ? 'Scrivi la via e toccala nell’elenco.' : (addressProblem('apt') || [])[1] || ''))
};

function openApartmentModal(apartment, presetClientId) {
  fillApartmentModal(apartment, presetClientId);
  openModal('apartment-modal');
}

function fillApartmentModal(apartment, presetClientId) {
  rememberOpened(apartment);
  const form = $('#apartment-form');
  if (!form) return;
  form.reset();
  stopAddressSearch();

  $('#apartment-id').value = apartment ? apartment.id : '';
  $('#apartment-client-id').value = apartment
    ? apartment.client_id
    : (presetClientId || state.selectedClientId || '');
  $('#apt-label').value = apartment ? (apartment.label || '') : '';
  openAddress('apt', apartment ? { ...splitRoad(apartment.address), city: apartment.city, postal: apartment.postal_code } : {});
  $('#apt-floor').value = apartment ? (apartment.floor || '') : '';
  $('#apt-unit').value = apartment ? (apartment.unit || '') : '';
  $('#apt-kind').value = apartment ? apartment.kind : 'appartamento';
  $('#apt-contact').value = apartment ? apartment.contact_name : '';
  $('#apt-contact-phone').value = apartment ? apartment.contact_phone : '';
  $('#apt-notes').value = apartment ? (apartment.notes || '') : '';
  $('#apartment-modal-title').textContent = apartment ? 'Modifica appartamento' : 'Nuovo appartamento';
  const address = apartment ? [apartment.address, apartment.city, apartment.postal_code].filter(Boolean).join(', ') : '';
  setModalTools('apartment-modal', apartment ? apartment.id : '', [
    address ? { href: mapHref(address), icon: 'route', label: 'Portami lì' } : null,
    { action: 'new-job-for-apartment', icon: 'briefcase', label: 'Nuovo lavoro' }
  ]);
  openAsCard('apartment-modal', apartment && apartment.id ? apartment : null);
  form.querySelector('.form-error').hidden = true;
  showStep(form, 1, !!apartment);
}

async function handleApartmentSubmit(event) {
  event.preventDefault();

  const where = readAddress('apt');
  const opened = addressUnchanged('apt') ? apartmentById($('#apartment-id').value) : null;
  const apartment = {
    id: $('#apartment-id').value || null,
    client_id: $('#apartment-client-id').value || state.selectedClientId || null,
    label: $('#apt-label').value,
    ...(opened
      ? { address: opened.address, city: opened.city, postal_code: opened.postal_code, lat: opened.lat, lng: opened.lng, verified: opened.verified, source: opened.source }
      : { address: joinRoad(where), city: where.city, postal_code: where.postal, source: addressFromList('apt') ? 'online' : 'manual' }),
    floor: $('#apt-floor').value,
    unit: $('#apt-unit').value,
    kind: $('#apt-kind').value,
    contact_name: $('#apt-contact').value,
    contact_phone: $('#apt-contact-phone').value,
    notes: $('#apt-notes').value
  };

  if (!apartment.client_id) {
    toast('Cliente non collegato: riapri la finestra dalla scheda del cliente.', 'error');
    return;
  }
  if (!apartment.address) {
    toast('Scrivi la via e toccala nell’elenco.', 'error');
    showField('#apt-address');
    return;
  }
  if (!(await checkAddress('apt'))) return;

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  const opening = jobOpening;

  try {
    const added = await Store.saveApartment({ ...apartment, fromWindow: true });
    closeModal($('#apartment-modal'));
    renderCurrentView();
    /* Aggiunto mentre si scrive un lavoro: è già scelto, ma solo in quel lavoro */
    if (!apartment.id && opening === jobOpening && !$('#job-modal').hidden && $('#job-client').value === added.client_id) fillJobApartment(added.client_id, added.id);
    toast('Appartamento salvato.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

