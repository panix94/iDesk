/* ============================================================
   iDesk — Schede da leggere e ricerca
   ------------------------------------------------------------
   Toccando un preventivo o un lavoro si apre prima la scheda da
   leggere (totale, passi, soldi, azioni); "Modifica" mostra il
   modulo, che sta nella stessa finestra. Qui c'è anche "Cerca",
   la ricerca unica fra clienti, preventivi e lavori.
   ============================================================ */

'use strict';

/* ---------- Pezzi comuni ---------- */
function viewCard(title, body) {
  return '<section class="view-card">' + (title ? '<h3>' + esc(title) + '</h3>' : '') + body + '</section>';
}

function viewRow(title, sub, value) {
  return '<div class="view-row"><div><p class="view-name">' + esc(title) + '</p>' +
    (sub ? '<p class="row-sub">' + esc(sub) + '</p>' : '') + '</div>' +
    '<p class="view-value">' + esc(value) + '</p></div>';
}

function viewButton(action, id, icon, label, cls) {
  return '<button type="button" class="btn ' + cls + '" data-action="' + action + '" data-id="' + esc(id) + '">' +
    ICONS[icon] + '<span>' + esc(label) + '</span></button>';
}

function fillCard(modal, title, sub, top, body, actions) {
  modal.querySelector('.modal-head h2').innerHTML = esc(title) + ' <small>' + esc(sub) + '</small>';
  modal.querySelector('.view-top').innerHTML = top;
  modal.querySelector('.view-body').innerHTML = body;
  modal.querySelector('.view-actions').innerHTML = actions;
}

/* ---------- Preventivo ---------- */
function quotePaidLine(quote) {
  if (quote.status !== 'Accettato') return '';
  const remaining = quoteDue(quote);
  const paid = quotePaidTotal(quote);
  const elsewhere = quotePaidElsewhere(quote);
  if (remaining > 0 || paid + elsewhere <= 0) {
    return '<p class="view-paid">Mancano ' + esc(fmtMoney(remaining)) + (paid > 0 ? ', già pagati ' + esc(fmtMoney(paid)) : '') +
      (elsewhere > 0 ? ', ' + esc(fmtMoney(elsewhere)) + ' pagati su ' + (quoteVersions(quote).length > 1 ? 'altre versioni o ' : '') + 'altri preventivi del lavoro' : '') + '</p>';
  }
  const last = quotePayments(quote.id).map((p) => String(p.date || '')).sort().pop();
  return '<p class="view-paid done">' + ICONS.check + 'Pagato tutto' + (last ? ' il ' + esc(fmtDate(last)) : '') + '</p>';
}

/* Le altre versioni dello stesso preventivo */
function quoteVersionsCard(quote) {
  const versions = quoteVersions(quote);
  if (versions.length < 2) return '';
  return viewCard('Altre versioni', versions.map((q, i) => (q.id === quote.id ? ''
    : openRow('edit-quote', q.id, 'Versione ' + (i + 1) + ', n. ' + (q.number || '—'), fmtMoney(q.total) + ', ' + q.status.toLowerCase()))).join(''));
}

function fillQuoteCard(quote) {
  const lines = Array.isArray(quote.lines) ? quote.lines : [];
  const apartment = apartmentName(quote.apartment_id);
  const job = jobFromQuote(quote.id);
  const next = quoteAfter(quote);
  const open = quote.status === 'Inviato' || quote.status === 'Accettato';
  const top = viewCard('', '<div class="view-total-head"><span>Totale con IVA</span>' + statusBadge(quote.status) + '</div>' +
    '<p class="view-total">' + esc(fmtMoney(quote.total)) + '</p>' + quotePaidLine(quote) +
    (open ? '<div class="step-tools quote-tools">' + (next ? '' : viewButton('quote-revise', quote.id, 'pencil', 'Il cliente chiede modifiche', 'small ghost')) +
      viewButton('quote-cancel', quote.id, 'x', 'Annulla preventivo', 'small ghost') + '</div>' : '')) + quoteVersionsCard(quote);
  const body = viewCard('Cosa comprende', lines.map((line) => {
    const net = round2(Number(line.qty || 0) * Number(line.price || 0));
    const vat = Number(line.vat || 0);
    return viewRow(line.description || 'Voce', formatQty(line.qty || 0) + ' × ' + fmtMoney(line.price) + ', IVA ' + formatQty(vat) + '%',
      fmtMoney(round2(net + round2(net * vat / 100))));
  }).join('')) +
    (apartment ? viewCard('Dove', '<p class="view-text">' + esc(apartment) + '</p>') : '') +
    (job && quote.status !== 'Accettato' ? viewCard('Lavoro', viewButton('edit-job', job.id, 'briefcase', job.title, 'small ghost')) : '') +
    (quote.notes ? viewCard('Note per il cliente', '<p class="view-text">' + esc(quote.notes) + '</p>') : '');
  const main = quote.status === 'Bozza' ? viewButton('quote-send', quote.id, 'chat', 'Invia', 'primary')
    : quote.status === 'Inviato' ? viewButton('quote-refuse', quote.id, 'x', 'Rifiutato', 'ghost') + viewButton('quote-accept', quote.id, 'check', 'Accettato', 'primary')
    : quote.status !== 'Accettato' ? (next ? '' : viewButton('quote-reopen', quote.id, 'clock', 'Riapri', 'primary'))
    : (job ? viewButton('edit-job', job.id, 'briefcase', 'Apri il lavoro', 'primary')
      : viewButton('create-job-from-quote', quote.id, 'briefcase', 'Trasforma in lavoro', 'primary'));
  fillCard($('#quote-modal'), clientName(quote.client_id), 'Preventivo n. ' + (quote.number || '—') + quoteVersionText(quote, ', ') + ', ' + fmtDate(quote.date),
    top, body, viewButton('edit-card', 'quote-modal', 'pencil', 'Modifica', main ? 'ghost' : 'primary') + main);
}

/* ---------- Lavoro ---------- */
function jobStep(cls, title, when, id, action = 'edit-intervention') {
  return '<li class="' + cls + '"><span class="step-dot">' + (cls === 'done' ? ICONS.check : '') + '</span>' +
    (id ? '<button type="button" class="step-open" data-action="' + action + '" data-id="' + esc(id) + '">' : '<span class="step-open">') +
    '<span class="view-name">' + esc(title) + '</span> <span class="row-sub">' + esc(when) + '</span>' + (id ? '</button>' : '</span>') + '</li>';
}

function jobStepsHtml(job, next) {
  const steps = jobQuotes(job.id).filter((q) => q.status !== 'Sostituito' || !quoteAfter(q)).map((q) => jobStep(q.status === 'Accettato' ? 'done' : '', 'Preventivo n. ' + (q.number || '—') + quoteVersionText(q, ', '), fmtMoney(q.total) + ', ' + q.status.toLowerCase(), q.id, 'edit-quote'));
  interventionsForJob(job.id).forEach((i) => {
    const cls = i.status === 'Completato' ? 'done' : (next && next.id === i.id ? 'now' : '');
    const when = (interventionDiffDays(i.date) === 0 ? 'oggi' : fmtDate(i.date)) + (interventionHours(i) ? ', ' + interventionHours(i).replace('Tutto', 'tutto') : '') +
      (interventionPhase(i) === 'Da confermare' ? ', da confermare' : '');
    steps.push(jobStep(cls, i.title || 'Intervento', i.status === 'Annullato' ? 'da programmare' : when, i.id));
  });
  return (steps.length ? '<ol class="view-steps">' + steps.join('') + '</ol>' : '<p class="view-text">Nessun intervento programmato.</p>') +
    '<div class="step-tools">' + viewButton('new-intervention', job.id, 'plus', 'Nuovo intervento', 'small ghost') +
    viewButton('new-quote-for-job', job.id, 'file', 'Nuovo preventivo', 'small ghost') + '</div>';
}

/* Il cliente del lavoro: nome e, se ha un telefono, Chiama e WhatsApp */
function jobClientLine(job) {
  return personLine('Cliente', clientName(job.client_id), clientPrimaryPhone(clientById(job.client_id)));
}

/* Il referente sul posto, se c'è */
function siteContactLine(apartment) {
  if (!apartment || !(apartment.contact_name || apartment.contact_phone)) return '';
  return personLine('Sul posto', apartment.contact_name || apartment.contact_phone, apartment.contact_phone);
}

function personLine(role, name, phone) {
  return '<div class="client-line"><p><span class="row-sub">' + role + '</span> <strong>' + esc(name) + '</strong></p>' +
    (phone ? '<a class="btn ghost" href="' + esc(phoneHref(phone)) + '" aria-label="Chiama">' + ICONS.phone + '</a>' +
      '<a class="btn wa" href="' + esc(whatsappHref(phone)) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ICONS.chat + '</a>' : '') + '</div>';
}

/* L'intervento da portare avanti: quello iniziato, altrimenti il prossimo. */
function currentIntervention(jobId) {
  return interventionsForJob(jobId).find((i) => interventionPhase(i) === 'In corso') || nextInterventionForJob(jobId);
}

/* I conti del lavoro (passo 4.6) */
function jobMoneyRows(job) {
  const a = allJobAccounts().get(job.id);
  if (!a) return '';
  const spent = [
    a.bought ? 'Acquisti ' + fmtMoney(a.bought) + ' senza IVA' : '',
    a.materials ? 'materiali ' + fmtMoney(a.materials) : '',
    a.expenses ? 'altre spese ' + fmtMoney(a.expenses) : ''
  ].filter(Boolean).join(', ');
  return (a.quote ? viewRow('Preventivato', 'Senza IVA', fmtMoney(a.quoted)) : '') +
    (a.spent || a.quote ? viewRow('Speso', spent.charAt(0).toUpperCase() + spent.slice(1), fmtMoney(a.spent)) : '') +
    (a.quote ? viewRow('Margine', 'Preventivato meno speso', fmtMoney(a.margin)) : '') +
    (a.received || a.quote ? viewRow('Incassato', !a.paid ? '' : a.income ? 'Dai preventivi ' + fmtMoney(a.paid) + ' con IVA, altro ' + fmtMoney(a.income) : 'Con IVA', fmtMoney(a.received)) : '') +
    (a.left !== null ? viewRow('Ti restano', 'Incassato meno speso', fmtMoney(a.left)) : '') +
    (quotePaidElsewhere(a.quote) ? viewRow('Già pagato su altri preventivi', 'Tolto da quello che manca', fmtMoney(quotePaidElsewhere(a.quote))) : '') +
    (a.quote ? viewRow('Ancora da incassare', 'su ' + fmtMoney(a.quote.total), fmtMoney(quoteDue(a.quote))) : '');
}

function fillJobCard(job) {
  const next = currentIntervention(job.id);
  const apartment = apartmentById(job.apartment_id);
  const address = interventionAddress(job);
  const money = jobMoneyRows(job);
  const body = viewCard('A che punto siamo', '<p class="view-status">' + statusBadge(jobStatus(job)) + '</p>' + jobStepsHtml(job, next)) +
    (money ? viewCard('Soldi del lavoro', money) : '') +
    (apartment ? viewCard(apartment.notes ? 'Come si entra' : 'Dove', (apartment.notes ? '<p class="view-text">' + esc(apartment.notes) + '</p>' : '') +
      viewButton('edit-apartment', apartment.id, 'briefcase', 'Lavori in questo appartamento', 'small ghost')) : '') +
    (job.notes ? viewCard('Note', '<p class="view-text">' + esc(job.notes) + '</p>') : '') +
    (apartment ? measuresCard(apartment.id) : '') +
    viewCard('Foto', '<div id="job-gallery"></div>') +
    viewCard('Rapporto da stampare o in PDF', '<div class="step-tools">' + viewButton('print-job', job.id, 'print', 'Per il cliente, senza costi', 'small ghost') +
      viewButton('print-job-costs', job.id, 'print', 'Per te, con i costi', 'small ghost') + '</div>');
  fillCard($('#job-modal'), job.title || 'Lavoro', [apartment && apartmentName(apartment.id) !== apartment.address ? apartmentName(apartment.id) : '', address, apartmentInside(apartment)].filter(Boolean).join(', ') || 'Senza appartamento',
    viewCard('', jobClientLine(job) + siteContactLine(apartment)), body, viewButton('edit-card', 'job-modal', 'pencil', 'Modifica', 'primary') +
    (job.status === 'Completato' ? viewButton('reopen-job', job.id, 'briefcase', 'Riapri lavoro', 'ghost')
      : viewButton('close-job', job.id, 'check', 'Concludi lavoro', 'ghost')));
  openGallery(job.id);
}

/* ---------- Appartamento: come si entra e i suoi lavori ---------- */
function openRow(action, id, title, sub) {
  return '<button type="button" class="search-hit" data-action="' + action + '" data-id="' + esc(id) + '">' +
    '<span class="view-name">' + esc(title) + '</span> <span class="row-sub">' + esc(sub) + '</span></button>';
}

function fillApartmentCard(apartment) {
  const jobs = state.jobs.filter((j) => j.apartment_id === apartment.id);
  const quotes = state.quotes.filter((q) => q.apartment_id === apartment.id && !q.job_id && quoteListed(q));
  const name = apartmentName(apartment.id);
  const body = (apartment.notes ? viewCard('Come si entra', '<p class="view-text">' + esc(apartment.notes) + '</p>') : '') +
    viewCard('Lavori', jobs.map((j) => openRow('edit-job', j.id, j.title || 'Lavoro', jobStatus(j))).join('') || '<p class="view-text">Nessun lavoro qui.</p>') +
    measuresCard(apartment.id) +
    (quotes.length ? viewCard('Preventivi senza lavoro', quotes.map((q) => openRow('edit-quote', q.id, 'N. ' + (q.number || '—'), fmtMoney(q.total) + ', ' + q.status.toLowerCase())).join('')) : '');
  fillCard($('#apartment-modal'), name, [apartment.kind === 'appartamento' ? '' : APARTMENT_KINDS[apartment.kind],
    name === apartment.address ? '' : apartment.address, apartment.city, apartment.postal_code, apartmentInside(apartment)].filter(Boolean).join(', '),
    viewCard('', jobClientLine(apartment) + siteContactLine(apartment)), body, viewButton('edit-card', 'apartment-modal', 'pencil', 'Modifica', 'primary'));
}

/* ---------- Intervento ---------- */
function fillInterventionCard(intervention) {
  const i = normalizeIntervention(intervention);
  const job = jobById(intervention.job_id);
  const apartment = job && apartmentById(job.apartment_id);
  const address = [interventionAddress(job), apartmentInside(apartment)].filter(Boolean).join(', ');
  const when = i.status === 'Annullato' ? 'Senza data' : [fmtDate(i.date), interventionHours(i)].filter(Boolean).join(', ');
  const body = viewCard('Quando', '<p class="view-text">' + esc(when) + '</p>' +
      (i.assigned_to ? '<p class="view-text">Assegnato a ' + esc(i.assigned_to) + '</p>' : '')) +
    (address ? viewCard('Dove', '<p class="view-text">' + esc(address) + '</p>') : '') +
    (i.notes ? viewCard('Nota', '<p class="view-text">' + esc(i.notes) + '</p>') : '');
  fillCard($('#intervention-modal'), i.title || 'Intervento', job ? job.title || 'Lavoro' : 'Senza lavoro',
    job ? viewCard('', jobClientLine(job) + siteContactLine(apartment)) : '', body,
    viewButton('edit-card', 'intervention-modal', 'pencil', 'Modifica', 'primary'));
}

/* ---------- Passaggio fra scheda e modulo ---------- */
function openAsCard(modalId, record) {
  $('#' + modalId + ' form').classList.toggle('reading', !!record);
  if (!record) return;
  if (modalId === 'quote-modal') fillQuoteCard(record);
  else if (modalId === 'apartment-modal') fillApartmentCard(record);
  else if (modalId === 'intervention-modal') fillInterventionCard(record);
  else fillJobCard(record);
}

function editCard(modalId) {
  const modal = document.getElementById(modalId);
  modal.querySelector('form').classList.remove('reading');
  modal.querySelector('.modal-head h2').textContent = modalId === 'quote-modal'
    ? 'Preventivo n. ' + ($('#quote-number').value || '—') : { 'job-modal': 'Modifica lavoro', 'intervention-modal': 'Modifica intervento' }[modalId] || 'Modifica appartamento';
  modal.querySelector('.modal').scrollTop = 0;
}

/* Dopo un pagamento, un intervento o "Aggiorna i dati" la scheda aperta mostra
   i dati nuovi. Finché si legge si riempie da capo anche il modulo nascosto:
   altrimenti Modifica partirebbe dai dati vecchi e Salva li riscriverebbe. Un
   modulo già in modifica non si tocca. */
function refreshOpenCards() {
  [['quote-modal', '#quote-id', state.quotes, fillQuoteModal], ['job-modal', '#job-id', state.jobs, fillJobModal],
    ['apartment-modal', '#apartment-id', state.apartments, fillApartmentModal], ['intervention-modal', '#intervention-id', state.interventions, fillInterventionModal]]
    .forEach(([modalId, idField, rows, fill]) => {
      const modal = document.getElementById(modalId);
      if (modal.hidden) return;
      const record = rows.find((r) => r.id === $(idField).value);
      if (!record) return;
      if (modal.querySelector('form').classList.contains('reading')) {
        /* Se nel modulo c'è già qualcosa di scritto non si butta via */
        const from = lastFocused && modal.contains(lastFocused) ? lastFocused.getAttribute('data-action') : '';
        if (modalOpenedWith.get(modalId) === modalValues(modal)) fill(record);
        else openAsCard(modalId, record);
        /* I pulsanti sono stati ridisegnati: chiudendo la finestra sopra (per
           esempio Pagamenti) il cursore torna su quello equivalente */
        if (from && !document.contains(lastFocused)) {
          lastFocused = modal.querySelector('[data-action="' + from + '"]') || modal.querySelector('[data-close]');
        }
      }
    });
}

/* ---------- Cerca ---------- */
const SEARCH_MAX = 6;

function searchGroup(title, rows, action, label) {
  if (!rows.length) return '';
  return '<h3>' + esc(title) + '</h3>' + rows.slice(0, SEARCH_MAX).map((r) => {
    const [name, sub] = label(r);
    return openRow(action, r.id, name, sub);
  }).join('') + (rows.length > SEARCH_MAX ? '<p class="row-sub">E altri ' + (rows.length - SEARCH_MAX) + ': scrivi qualche lettera in più.</p>' : '');
}

function renderSearch() {
  const query = normalizeText($('#search-text').value);
  const box = $('#search-results');
  if (!query) {
    box.innerHTML = '<p class="view-text">Scrivi un nome, un indirizzo, un numero di preventivo, un telefono o un lavoro.</p>';
    return;
  }
  const has = (parts) => normalizeText(parts.join(' ')).includes(query);
  const html = searchGroup('Clienti', state.clients.filter((c) => has([c.name, c.email, c.address, c.contact_name, c.vat_number].concat(clientPhones(c)))),
    'open-client', (c) => [c.name, clientPrimaryPhone(c) || c.address || '']) +
    searchGroup('Appartamenti', state.apartments.filter((a) => has([apartmentText(a), a.contact_name, a.contact_phone])),
      'edit-apartment', (a) => [apartmentName(a.id), clientName(a.client_id)]) +
    searchGroup('Preventivi', state.quotes.filter((q) => has([q.number, clientName(q.client_id), q.notes]
      .concat((Array.isArray(q.lines) ? q.lines : []).map((l) => l.description)))),
    'edit-quote', (q) => [clientName(q.client_id), 'N. ' + (q.number || '—') + ', ' + fmtMoney(q.total) + ', ' + q.status]) +
    searchGroup('Lavori', state.jobs.filter((j) => has([j.title, j.notes, clientName(j.client_id), apartmentText(apartmentById(j.apartment_id))])),
      'edit-job', (j) => [j.title || 'Lavoro', clientName(j.client_id) + ', ' + jobStatus(j)]);
  box.innerHTML = html || '<p class="view-text">Non ho trovato niente.</p>';
}

function openSearch() {
  $('#search-text').value = '';
  renderSearch();
  openModal('search-modal');
  $('#search-text').focus();
}
