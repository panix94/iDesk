/* ============================================================
   iDesk — Home "Oggi"
   ------------------------------------------------------------
   La schermata principale: data e saluto, appuntamenti di oggi,
   preventivi da sollecitare, soldi del mese e lavori aperti.
   Sta qui, in un file suo, per tenere js/render.js più leggero.
   ============================================================ */

'use strict';

/* Preventivi inviati da più di 7 giorni senza risposta. */
function staleQuotes() {
  return state.quotes
    .filter((q) => q.status === 'Inviato' && daysSinceISO(q.date) >= 7)
    .map((q) => ({ q, days: daysSinceISO(q.date) }))
    .sort((a, b) => b.days - a.days);
}

/* Interventi di oggi, in ordine d'ora (quelli senza ora in fondo). */
function todayInterventions() {
  const today = todayISO();
  return state.interventions
    .filter((i) => String(i.date || '').slice(0, 10) === today && i.status !== 'Annullato')
    .slice()
    .sort((a, b) => String(a.time || '99:99').localeCompare(String(b.time || '99:99')) ||
      String(a.title || '').localeCompare(String(b.title || ''), 'it'));
}

/* Interventi ancora da fare in altri giorni: dir -1 = in ritardo, 1 = prossimi.
   Sempre dal più vecchio al più lontano. */
function openInterventions(dir) {
  const today = todayISO();
  return state.interventions
    .filter((i) => {
      const day = String(i.date || '').slice(0, 10);
      return day && (dir < 0 ? day < today : day > today) &&
        i.status !== 'Completato' && i.status !== 'Annullato';
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) ||
      String(a.time || '99:99').localeCompare(String(b.time || '99:99')));
}

const HOME_OTHER_MAX = 4;

/* Elenco breve (in ritardo / prossimi): toccando una riga si apre l'intervento. */
function renderOtherInterventions(selector, title, list) {
  const box = $(selector);
  if (!box) return;
  box.hidden = !list.length;
  if (!list.length) { box.innerHTML = ''; return; }
  const more = list.length - HOME_OTHER_MAX;
  box.innerHTML = '<h4 class="other-title">' + esc(title) + '</h4>' +
    list.slice(0, HOME_OTHER_MAX).map((i) => {
      const job = jobById(i.job_id);
      const when = interventionDiffDays(i.date) === 1 ? 'Domani' : fmtDate(i.date);
      return '<button type="button" class="other-row" data-action="edit-intervention" data-id="' + esc(i.id) + '">' +
        '<span class="other-when">' + esc(when) + (i.time ? ' ' + esc(i.time) : '') + '</span> ' +
        '<span class="other-what">' + esc(i.title || (job && job.title) || 'Intervento') + ' · ' +
          esc(job ? clientName(job.client_id) : 'Lavoro eliminato') + '</span>' +
      '</button>';
    }).join('') +
    (more > 0 ? '<p class="other-more">' + (more === 1 ? 'E un altro' : 'E altri ' + more) + ' nel calendario.</p>' : '');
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

function todayAgendaItem(i) {
  const job = jobById(i.job_id);
  const client = job ? clientById(job.client_id) : null;
  const address = interventionAddress(job);
  const phone = clientPrimaryPhone(client);
  const mapUrl = address
    ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(address)
    : '';
  const where = job
    ? clientName(job.client_id) + (address ? ', ' + address : '')
    : 'Lavoro eliminato';
  const title = i.title || (job && job.title) || 'Intervento';

  return '<li>' +
    '<div class="t num">' + esc(i.time || '—') + '</div>' +
    '<div>' +
      '<h4><button type="button" class="agenda-title" data-action="edit-intervention" data-id="' + esc(i.id) + '">' + esc(title) + '</button> ' +
        statusBadge(i.status) + '</h4>' +
      '<p class="where">' + ICONS.pin + '<span>' + esc(where) + '</span></p>' +
      '<div class="acts">' +
        (mapUrl ? '<a class="btn small soft" href="' + esc(mapUrl) + '" target="_blank" rel="noopener">' + ICONS.route + ' Portami lì</a>' : '') +
        (phone ? '<a class="btn small ghost" href="' + esc(phoneHref(phone)) + '">' + ICONS.phone + ' Chiama</a>' : '') +
        '<button type="button" class="btn small ghost" data-action="toggle-intervention" data-id="' + esc(i.id) + '">' + esc(interventionNextLabel(i.status)) + '</button>' +
      '</div>' +
    '</div>' +
  '</li>';
}

function renderTodayAgenda(list) {
  const box = $('#today-agenda');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<p class="mini-empty">Nessun intervento in programma oggi.</p>';
    return;
  }
  box.innerHTML = '<ul class="agenda">' + list.map(todayAgendaItem).join('') + '</ul>';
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
  box.innerHTML =
    '<div class="panel-top"><h3>Da sollecitare</h3></div>' +
    stale.map(({ q, days }) => {
      const waHref = quoteWhatsAppHref(q);
      return '<div class="reminder-row">' +
        '<span class="m-name">' + esc(clientName(q.client_id)) + '</span> ' +
        '<span class="m-meta">N. ' + esc(q.number || '—') + ' · ' + esc(fmtDate(q.date)) + '<span class="m-days"> · ' + days + (days === 1 ? ' giorno fa' : ' giorni fa') + '</span></span> ' +
        '<span class="m-amt">' + esc(fmtMoney(q.total)) + '</span> ' +
        '<span class="reminder-actions">' +
          (waHref ? '<a class="btn small wa" href="' + esc(waHref) + '" target="_blank" rel="noopener">' + ICONS.chat + ' Sollecita</a>' : '') +
          '<button type="button" class="link-btn" data-action="edit-quote" data-id="' + esc(q.id) + '">Apri</button>' +
        '</span>' +
      '</div>';
    }).join('');
}

/* Soldi: incassi e spese sono del mese; il nastro riguarda invece tutti i
   preventivi accettati (quanto è già stato pagato sul loro totale). */
function renderTodayMoney() {
  const title = $('#today-money-title');
  if (title) {
    const month = new Date().toLocaleDateString('it-IT', { month: 'long' });
    title.textContent = 'Soldi di ' + month;
  }

  const rows = buildMoneyRows();
  const monthRows = rows.filter((r) => moneyPeriodMatch(r.date, 'month'));
  const received = round2(monthRows.filter((r) => r.kind === 'entrata').reduce((sum, r) => sum + r.amount, 0));
  const spent = round2(monthRows.filter((r) => r.kind === 'spesa').reduce((sum, r) => sum + r.amount, 0));
  const accepted = state.quotes.filter((q) => q.status === 'Accettato');
  const acceptedTotal = round2(accepted.reduce((sum, q) => sum + Number(q.total || 0), 0));
  const missing = round2(accepted.reduce((sum, q) => sum + quoteRemaining(q), 0));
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

/* Lavori aperti: fino a tre schede con i passi fatti. */
function renderTodayJobs() {
  const box = $('#today-jobs');
  if (!box) return;
  const rank = { 'In corso': 0, 'Da iniziare': 1 };
  const open = state.jobs
    .filter((j) => j.status !== 'Completato')
    .slice()
    .sort((a, b) => (rank[a.status] ?? 2) - (rank[b.status] ?? 2))
    .slice(0, 3);

  if (!open.length) {
    box.innerHTML = '<p class="mini-empty">Nessun lavoro aperto.</p>';
    return;
  }

  box.innerHTML = open.map((j) => {
    const on = j.status === 'In corso' ? 2 : 1;
    const steps = [0, 1, 2].map((n) => '<i' + (n < on ? ' class="on"' : '') + '></i>').join('');
    return '<article class="job">' +
      '<h4><button type="button" class="job-title-btn" data-action="edit-job" data-id="' + esc(j.id) + '">' + esc(j.title || 'Lavoro') + '</button></h4>' +
      '<p>' + esc(clientName(j.client_id)) + '</p>' +
      '<div class="steps" aria-hidden="true">' + steps + '</div>' +
      '<p class="step-label">' + esc(j.status || 'Da iniziare') + '</p>' +
    '</article>';
  }).join('');
}

function todaySummary(interventions, stale, late) {
  if (!interventions && !stale && !late) return 'Nessun intervento oggi e nessun preventivo da sollecitare.';
  const parts = [];
  if (interventions) parts.push(interventions + (interventions === 1 ? ' intervento' : ' interventi'));
  if (late) parts.push(late + (late === 1 ? ' intervento in ritardo' : ' interventi in ritardo'));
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

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buongiorno' : (hour < 18 ? 'Buon pomeriggio' : 'Buonasera');
  const helloTitle = $('#hello-title');
  if (helloTitle) helloTitle.textContent = greeting + '!';

  const todayList = todayInterventions();
  renderTodayAgenda(todayList);
  const late = openInterventions(-1);
  renderOtherInterventions('#today-late', 'In ritardo', late);
  renderOtherInterventions('#today-next', 'Prossimi interventi', openInterventions(1));
  const stale = staleQuotes();
  renderQuoteReminders();
  const helloSub = $('#hello-sub');
  if (helloSub) helloSub.textContent = todaySummary(todayList.length, stale.length, late.length);

  renderTodayMoney();
  renderTodayJobs();
  renderOnboarding();
}
