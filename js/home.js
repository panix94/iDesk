/* ============================================================
   iDesk — Home "Oggi"
   ------------------------------------------------------------
   La schermata principale: data, intervento di adesso, cosa viene
   dopo, cose da sistemare, soldi del mese e lavori aperti.
   Sta qui, in un file suo, per tenere js/render.js più leggero.
   ============================================================ */

'use strict';

/* Preventivi inviati da più di 7 giorni senza risposta e senza una versione nuova. */
function staleQuotes() {
  return state.quotes
    .filter((q) => q.status === 'Inviato' && daysSinceISO(q.date) >= 7 && !quoteAfter(q))
    .map((q) => ({ q, days: daysSinceISO(q.date) }))
    .sort((a, b) => b.days - a.days);
}

/* Interventi di oggi, in ordine d'ora (quelli senza ora in fondo). */
function todayInterventions() {
  const today = todayISO();
  return state.interventions
    .filter((i) => String(i.date || '').slice(0, 10) === today && i.status !== 'Annullato')
    .slice()
    .sort((a, b) => (interventionStart(a) || '99:99').localeCompare(interventionStart(b) || '99:99') ||
      String(a.title || '').localeCompare(String(b.title || ''), 'it'));
}

/* Interventi in un certo punto (vedi interventionPhase), dal più vecchio al più
   lontano. Quelli di un lavoro chiuso non si programmano più. */
function interventionsInPhase(phase) {
  return state.interventions
    .filter((i) => {
      if (!i.date || interventionPhase(i) !== phase) return false;
      /* Il lavoro si cerca solo quando serve: con migliaia di righe è lento */
      const job = phase === 'Da programmare' ? jobById(i.job_id) : null;
      return !(job && job.status === 'Completato');
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) ||
      (interventionStart(a) || '99:99').localeCompare(interventionStart(b) || '99:99'));
}

const HOME_OTHER_MAX = 3;

/* Il giorno senza l'anno, se è quello in corso */
function shortDate(date) { return fmtDate(date).replace(' ' + new Date().getFullYear(), ''); }

/* Elenco breve: toccando una riga si apre l'intervento */
function renderOtherInterventions(selector, title, list) {
  const box = $(selector);
  if (!box) return;
  box.hidden = !list.length;
  if (!list.length) { box.innerHTML = ''; return; }
  /* Quelli da programmare non stanno in agenda: qui si vedono tutti, 50 alla volta */
  const unplanned = selector === '#today-unplanned';
  const visible = unplanned ? listPage('unplanned', '', list) : list.slice(0, HOME_OTHER_MAX);
  const more = unplanned ? 0 : list.length - visible.length;
  box.innerHTML = '<h4 class="other-title">' + esc(title) + '</h4>' +
    visible.map((i) => {
      const job = jobById(i.job_id);
      const when = shortDate(i.date);
      return '<button type="button" class="other-row" data-action="edit-intervention" data-id="' + esc(i.id) + '">' +
        '<span class="other-main">' +
          '<span class="other-what">' + esc(i.title || (job && job.title) || 'Intervento') + '</span> ' +
          '<span class="other-sub">' + (unplanned ? '' : '<span class="other-when">' + esc(when) + (interventionStart(i) ? ' ' + esc(interventionStart(i)) : '') + '</span> · ') +
            esc(job ? clientName(job.client_id) : 'Lavoro eliminato') + '</span>' +
        '</span>' + ROW_GO +
      '</button>';
    }).join('') +
    (unplanned ? moreRowsButton('unplanned', list, visible) : '') +
    (more > 0 ? '<p class="other-more">' + (more === 1 ? 'E un altro' : 'E altri ' + more) + ' in agenda.</p>' : '');
}

function interventionAddress(job) {
  const apt = job && job.apartment_id ? apartmentById(job.apartment_id) : null;
  if (apt) {
    const line = [apt.address, apt.city, apt.postal_code].filter(Boolean).join(', ');
    if (line) return line;
  }
  const client = job ? clientById(job.client_id) : null;
  return client && client.address ? String(client.address).trim() : '';
}

function interventionPlace(i) {
  const job = jobById(i.job_id);
  const address = interventionAddress(job);
  /* Piano e interno si leggono, ma non vanno nell'indirizzo della mappa */
  const inside = job ? apartmentInside(apartmentById(job.apartment_id)) : '';
  return { job, address, inside, where: job ? [clientName(job.client_id), address, inside].filter(Boolean).join(', ') : 'Lavoro eliminato' };
}

/* Gli interventi iniziano e finiscono guardando l'orologio: ogni minuto, se
   qualcosa è cambiato, si ridisegna la schermata. Mai sotto una finestra aperta. */
let phasesShown = '';

function refreshPhases() {
  if (document.hidden || document.querySelector('.modal-backdrop:not([hidden]), .dragging')) return;
  const phases = todayISO() + state.interventions.map((i) => i.id + interventionPhase(i)).join() + dueNotes().map((n) => n.id).join();
  if (phases === phasesShown) return;
  phasesShown = phases;
  if (['dashboard', 'calendar', 'jobs', 'notes'].includes(state.view)) renderCurrentView();
  else state.dataMutatedAt = Date.now();
}

/* L'intervento da fare adesso: quello iniziato, altrimenti il primo che deve ancora iniziare. */
function currentToday(list) {
  return list.find((i) => interventionPhase(i) === 'In corso') || list.find((i) => interventionPhase(i) === 'Programmato') || null;
}

function mapHref(address) {
  return address ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(address) : '';
}

/* Riquadro scuro in cima a Oggi. */
function todayNowHtml(i) {
  const { job, address, where } = interventionPlace(i);
  /* Chi è sul posto, se c'è, altrimenti il cliente */
  const site = job ? apartmentById(job.apartment_id) : null;
  const onSite = !!(site && site.contact_phone);
  const phone = onSite ? site.contact_phone : clientPrimaryPhone(job ? clientById(job.client_id) : null);
  const started = interventionPhase(i) === 'In corso';
  const start = interventionStart(i);
  const end = hourText(i.end_time);
  const hours = i.all_day ? ', tutto il giorno'
    : (start ? ', ' + (started || end ? 'dalle' : 'ore') + ' <span class="t num">' + esc(start) + '</span>' + (end ? ' alle <span class="num">' + esc(end) + '</span>' : '') : '');
  return '<ul class="agenda"><li class="agenda-now">' +
    '<div class="now-head"><span>' + (started ? 'Adesso' : 'Prossimo di oggi') + hours + '</span>' +
      statusBadge(interventionPhase(i)) + '</div>' +
    '<h3><button type="button" class="agenda-title" data-action="edit-intervention" data-id="' + esc(i.id) + '">' + esc(i.title || (job && job.title) || 'Intervento') + '</button></h3>' +
    '<p class="where">' + esc(where + (i.assigned_to ? ' · Assegnato a ' + i.assigned_to : '')) + '</p>' +
    '<div class="acts">' +
      (address ? '<a class="btn on-dark" href="' + esc(mapHref(address)) + '" target="_blank" rel="noopener">' + ICONS.route + ' Portami lì</a>' : '') +
      (phone ? '<a class="btn on-dark" href="' + esc(phoneHref(phone)) + '">' + ICONS.phone + ' Chiama' + (onSite && site.contact_name ? ' ' + esc(site.contact_name) : '') + '</a>' : '') +
      (started ? '<button type="button" class="btn primary" data-action="edit-intervention" data-id="' + esc(i.id) + '">' + ICONS.check + ' Com’è andata?</button>' : '') +
    '</div></li></ul>';
}

function todayLaterItem(i) {
  const { job, where } = interventionPlace(i);
  return '<li class="row-open"><div class="t num">' + esc(interventionStart(i) || '—') + '</div>' +
    '<button type="button" class="row-title other-main" data-action="edit-intervention" data-id="' + esc(i.id) + '">' +
    '<span class="other-what">' + esc(i.title || (job && job.title) || 'Intervento') + '</span> <span class="other-sub">' + esc([i.all_day ? 'Tutto il giorno' : (hourText(i.end_time) ? 'Fino alle ' + hourText(i.end_time) : ''), where, i.assigned_to ? 'Assegnato a ' + i.assigned_to : ''].filter(Boolean).join(' · ')) + '</span>' +
    (interventionPhase(i) === 'Programmato' ? '' : ' ' + statusBadge(interventionPhase(i))) + '</button>' + ROW_GO + '</li>';
}

function renderTodayAgenda(list) {
  const box = $('#today-agenda');
  if (!box) return;
  const current = currentToday(list);
  /* Tutta la giornata, anche quelli finiti o da confermare (richiesta del 26 dicembre 2026) */
  const later = list.filter((i) => i !== current);
  box.innerHTML = current ? todayNowHtml(current)
    : '<p class="panel agenda-empty">' + (list.length ? (list.every((i) => i.status === 'Completato') ? 'Interventi di oggi finiti.' : 'Per oggi non c’è altro in programma.') : 'Nessun intervento in programma oggi.') + '</p>';
  $('#today-later').innerHTML = agendaPart('Oggi', later);
}

function agendaPart(title, list) {
  return list.length ? '<h4 class="other-title">' + title + '</h4><ul class="agenda">' + list.map(todayLaterItem).join('') + '</ul>' : '';
}

/* Sotto la giornata di oggi, quella di domani; gli altri giorni solo contati */
function renderTomorrow(next) {
  const tomorrow = next.filter((i) => interventionDiffDays(i.date) === 1);
  const more = next.length - tomorrow.length;
  const box = $('#today-next');
  box.hidden = !next.length;
  box.innerHTML = !next.length ? '' : (agendaPart('Domani', tomorrow) || '<h4 class="other-title">Domani</h4><p class="other-more">Nessun intervento.</p>') +
    (more ? '<p class="other-more">' + (more === 1 ? 'Un altro' : 'Altri ' + more) + ' nei giorni dopo.</p>' : '');
}

/* Pannello "Da sollecitare": preventivi inviati da più di 7 giorni. */
function renderQuoteReminders() {
  const box = $('#quote-reminders');
  if (!box) return;
  const stale = staleQuotes();
  if (!stale.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  const visible = listPage('reminders', '', stale);
  box.innerHTML =
    '<h4 class="other-title">Da sollecitare</h4>' +
    visible.map(({ q, days }) => {
      const waHref = quoteWhatsAppHref(q);
      return '<div class="reminder-row row-open">' +
        '<button type="button" class="row-title reminder-main" data-action="edit-quote" data-id="' + esc(q.id) + '">' +
        '<span class="m-name">' + esc(clientName(q.client_id)) + '</span> ' +
        '<span class="m-meta">N. ' + esc(q.number || '—') + ' · ' + esc(shortDate(q.date)) + ' <span class="m-days">' + days + (days === 1 ? ' giorno fa' : ' giorni fa') + '</span></span></button> ' +
        '<span class="m-amt">' + esc(fmtMoney(q.total)) + '</span> ' +
        (waHref ? '<span class="reminder-actions"><a class="btn small wa" href="' + esc(waHref) + '" target="_blank" rel="noopener">' + ICONS.chat + ' Sollecita</a></span>' : '') +
      '</div>';
    }).join('') + moreRowsButton('reminders', stale, visible);
}

/* Soldi: incassi e spese sono del mese; il nastro riguarda invece tutti i
   preventivi accettati (quanto è già stato pagato sul loro totale). */
function renderTodayMoney() {
  const title = $('#today-money-title');
  if (title) {
    const month = new Date().toLocaleDateString('it-IT', { month: 'long' });
    title.textContent = 'Soldi di ' + month;
  }

  const rows = moneyRows();
  const monthRows = rows.filter((r) => moneyPeriodMatch(r.date, 'month'));
  const received = round2(monthRows.filter((r) => r.kind === 'entrata').reduce((sum, r) => sum + r.amount, 0));
  const spent = round2(monthRows.filter((r) => r.kind === 'spesa').reduce((sum, r) => sum + r.amount, 0));
  const accepted = state.quotes.filter((q) => q.status === 'Accettato');
  const acceptedTotal = round2(accepted.reduce((sum, q) => sum + Number(q.total || 0), 0));
  const missing = round2(accepted.reduce((sum, q) => sum + quoteDue(q), 0));
  const acceptedPaid = round2(acceptedTotal - missing);
  let percent = acceptedTotal > 0 ? Math.round((acceptedPaid / acceptedTotal) * 100) : 0;
  if (missing > 0) percent = Math.min(percent, 99); // 100% solo se è pagato tutto

  const setText = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
  setText('#today-received', fmtMoney(received));
  setText('#today-accepted-paid', fmtMoney(acceptedPaid));
  setText('#today-accepted-total', fmtMoney(acceptedTotal));
  setText('#today-missing', fmtMoney(missing));
  setText('#today-percent', percent + '%');
  setText('#today-expenses', fmtMoney(spent));
  const tape = $('#today-tape');
  if (tape) tape.setAttribute('aria-label', 'Preventivi accettati: pagato il ' + percent + ' per cento');
  const fill = $('#today-tape-fill');
  if (fill) fill.style.width = percent + '%';
}

/* Lavori aperti: fino a tre righe, prima quelli in corso. */
function renderTodayJobs() {
  const box = $('#today-jobs');
  if (!box) return;
  const rank = { 'In corso': 0, 'Programmato': 1, 'Da iniziare': 2 };
  /* Una sola passata sugli interventi, non una per ogni confronto */
  const visits = new Map(state.jobs.filter((j) => j.status !== 'Completato').map((j) => [j.id, []]));
  state.interventions.forEach((i) => { if (visits.has(i.job_id)) visits.get(i.job_id).push(i); });
  const open = state.jobs
    .filter((j) => j.status !== 'Completato')
    .map((j) => ({ j, order: rank[jobStatus(j, visits.get(j.id))] }))
    .sort((a, b) => a.order - b.order)
    .slice(0, 3)
    .map((x) => x.j);

  if (!open.length) {
    box.innerHTML = '<p class="mini-empty">Nessun lavoro aperto.</p>';
    return;
  }

  box.innerHTML = open.map((j) => {
    return '<button type="button" class="job other-row" data-action="edit-job" data-id="' + esc(j.id) + '">' +
      '<span class="other-main"><span class="other-what">' + esc(j.title || 'Lavoro') + '</span> ' +
      '<span class="other-sub">' + esc(clientName(j.client_id)) + '</span></span> ' +
      statusBadge(jobStatus(j)) + ROW_GO +
    '</button>';
  }).join('');
}

function todaySummary(interventions, stale, late, unplanned) {
  if (!interventions && !stale && !late && !unplanned) return 'Nessun intervento oggi e nessun preventivo da sollecitare.';
  const parts = [];
  if (interventions) parts.push(interventions + (interventions === 1 ? ' intervento' : ' interventi'));
  if (late) parts.push(late + (late === 1 ? ' intervento da confermare' : ' interventi da confermare'));
  if (unplanned) parts.push(unplanned + (unplanned === 1 ? ' intervento da programmare' : ' interventi da programmare'));
  if (stale) parts.push(stale + (stale === 1 ? ' preventivo da sollecitare' : ' preventivi da sollecitare'));
  const last = parts.pop();
  return 'Oggi hai ' + (parts.length ? parts.join(', ') + ' e ' : '') + last + '.';
}

function renderDashboard() {
  const dateEl = $('#today-date');
  if (dateEl) {
    const line = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    dateEl.textContent = line.charAt(0).toUpperCase() + line.slice(1);
  }

  const todayList = todayInterventions();
  renderTodayAgenda(todayList);
  const late = interventionsInPhase('Da confermare');
  renderOtherInterventions('#today-late', 'Com’è andata?', late);
  const unplanned = interventionsInPhase('Da programmare');
  renderOtherInterventions('#today-unplanned', 'Da programmare', unplanned);
  const next = interventionsInPhase('Programmato').filter((i) => interventionDiffDays(i.date) > 0);
  renderTomorrow(next);
  const stale = staleQuotes();
  renderQuoteReminders();
  $('#today-todo').hidden = !late.length && !unplanned.length && !stale.length;
  $('#today-after').hidden = !next.length && !$('#today-later').innerHTML;
  const helloSub = $('#hello-sub');
  if (helloSub) helloSub.textContent = todaySummary(todayList.filter((i) => interventionPhase(i) !== 'Da confermare').length, stale.length, late.length, unplanned.length);

  renderTodayNotes();
  renderTodayMoney();
  renderTodayJobs();
  renderOnboarding();
}
