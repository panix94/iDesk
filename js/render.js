/* ============================================================
   iDesk — Visualizzazione delle sezioni (rendering)
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ============================================================
   VISUALIZZAZIONE DELLE SEZIONI
   ============================================================ */

const VIEW_TITLES = {
  dashboard: 'Riepilogo',
  clients: 'Clienti',
  'client-detail': 'Scheda cliente',
  quotes: 'Preventivi',
  jobs: 'Lavori svolti',
  money: 'Soldi',
  warehouse: 'Magazzino',
  calendar: 'Calendario',
  settings: 'Impostazioni'
};

/* true mentre il tasto indietro (popstate) sta guidando la navigazione:
   in quel caso showView non deve aggiungere la schermata alla pila. */
let handlingBackNavigation = false;

function markActiveNav(name) {
  $$('.side-nav .nav-item, .bottomnav button[data-nav], .bottom-sheet button[data-nav]').forEach((btn) => {
    const navName = btn.getAttribute('data-nav');
    btn.classList.toggle('active', navName === name || (name === 'client-detail' && navName === 'clients'));
  });
}

/* Barra in basso del telefono: 3 voci scelte più Impostazioni, sempre per
   ultima a destra; le altre categorie stanno nella tendina che si apre
   tirando su la barra (linguetta "Altro").
   Il pulsante tondo delle azioni rapide si può nascondere dalle Impostazioni. */
function renderBottomMenu() {
  const barBox = $('#bottomnav-items');
  const sheetBox = $('#more-sheet-items');
  if (!barBox || !sheetBox) return;
  const chosen = state.menuSettings.bar.filter((n) => n !== 'settings' && MENU_ITEMS.some((i) => i.name === n)).slice(0, MENU_BAR_MAX);
  const inBar = [...chosen, 'settings'];
  const makeBtn = (item) =>
    '<button type="button" data-nav="' + item.name + '"><span data-icon="' + item.icon + '"></span><span>' + esc(item.label) + '</span></button>';
  barBox.innerHTML = MENU_ITEMS.filter((i) => inBar.includes(i.name)).map(makeBtn).join('');
  sheetBox.innerHTML = MENU_ITEMS.filter((i) => !inBar.includes(i.name)).map(makeBtn).join('');
  hydrateIcons(barBox);
  hydrateIcons(sheetBox);
  const nav = $('.bottomnav');
  if (nav) nav.style.gridTemplateColumns = 'repeat(' + Math.max(1, inBar.length) + ', 1fr)';
  const wrap = $('#quick-wrap');
  if (wrap) wrap.hidden = !state.menuSettings.quick;
  if (typeof positionBottomMenu === 'function') positionBottomMenu(false);
}

function showView(name) {
  if (!VIEW_TITLES[name]) name = 'dashboard';
  /* Ricorda da dove arrivi, così il tasto indietro può tornarci.
     I moduli salvati non entrano in questa pila (non sono schermate):
     ecco perché indietro non riapre mai un inserimento/modifica. */
  if (!handlingBackNavigation && state.view && name !== state.view) {
    state.navHistory.push({ view: state.view, scrollY: window.scrollY || 0 });
    if (state.navHistory.length > 50) state.navHistory.shift();
  }
  state.view = name;

  $$('.view').forEach((view) => { view.hidden = view.id !== 'view-' + name; });

  markActiveNav(name);

  const title = $('#page-title');
  if (title) title.textContent = VIEW_TITLES[name];

  if (name === 'dashboard') renderDashboard();
  if (name === 'clients') renderClients();
  if (name === 'client-detail') renderClientDetail();
  if (name === 'quotes') renderQuotes();
  if (name === 'jobs') renderJobs();
  if (name === 'money') renderMoney();
  if (name === 'warehouse') renderMaterials();
  if (name === 'calendar') renderCalendar();
  if (name === 'settings') { renderSettingsInfo(); fillSettingsForms(); }

  state.viewRenderedAt[name] = Date.now();
  window.scrollTo({ top: 0 });
}

/* Indietro, in versione leggera: mostra la schermata com'era (con la sua
   posizione di scorrimento), senza ridisegnarla e senza animazione.
   Usata dal tasto indietro quando i dati non sono cambiati nel frattempo. */
function revealViewOnly(name, scrollY) {
  state.view = name;
  $$('.view').forEach((view) => { view.hidden = view.id !== 'view-' + name; });
  const el = document.getElementById('view-' + name);
  if (el) {
    el.classList.add('no-anim');
    setTimeout(() => el.classList.remove('no-anim'), 300);
  }
  markActiveNav(name);
  const title = $('#page-title');
  if (title) title.textContent = VIEW_TITLES[name];
  window.scrollTo(0, scrollY || 0);
}

function renderAll() {
  const now = Date.now();
  state.dataMutatedAt = now;
  Object.keys(VIEW_TITLES).forEach((v) => { state.viewRenderedAt[v] = now; });
  renderDashboard();
  renderClients();
  renderClientDetail();
  renderQuotes();
  renderJobs();
  renderMoney();
  renderMaterials();
  renderCalendar();
  renderPriceItems();
  renderSettingsInfo();
  updateModeUI();
}

function normalizeText(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function clientById(id) {
  return state.clients.find((c) => c.id === id) || null;
}

function clientName(id) {
  if (!id) return 'Senza cliente';
  const c = clientById(id);
  return c ? c.name : 'Cliente eliminato';
}

function statusBadge(status) {
  const classes = {
    'Bozza': 'badge-gray',
    'Inviato': 'badge-blue',
    'Accettato': 'badge-green',
    'Rifiutato': 'badge-red',
    'Da iniziare': 'badge-gray',
    'In corso': 'badge-amber',
    'Completato': 'badge-green'
  };
  return '<span class="badge ' + (classes[status] || 'badge-gray') + '">' + esc(status) + '</span>';
}

function phoneHref(phone) {
  const clean = String(phone || '').replace(/[^\d+]/g, '');
  return 'tel:' + clean;
}

/* Telefoni del cliente: prefisso scelto a parte dall'utente (+39 di
   partenza), numero salvato in forma internazionale ("+39 333 ...").
   Il vecchio campo singolo resta il primo numero (compatibilità). */
const PHONE_PREFIXES = [
  { code: '+39', label: '+39' },
  { code: '+378', label: '+378' },
  { code: '+41', label: '+41' },
  { code: '+43', label: '+43' },
  { code: '+33', label: '+33' },
  { code: '+49', label: '+49' },
  { code: '+34', label: '+34' },
  { code: '+352', label: '+352' }
];

function splitPhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return { prefix: '+39', number: '' };
  if (raw.startsWith('+')) {
    const digits = raw.slice(1);
    const match = [...PHONE_PREFIXES].sort((a, b) => b.code.length - a.code.length)
      .find((p) => digits.startsWith(p.code.slice(1)));
    if (match) {
      return { prefix: match.code, number: digits.slice(match.code.length - 1).trim() };
    }
    return { prefix: '', number: raw };
  }
  return { prefix: '+39', number: raw };
}

function combinePhone(prefix, number) {
  const num = String(number || '').trim();
  if (!num) return '';
  if (num.startsWith('+') || num.startsWith('00')) return num;
  const pre = String(prefix || '').trim();
  return pre ? pre + ' ' + num : num;
}

function clientPhones(client) {
  if (!client) return [];
  const list = Array.isArray(client.phones) ? client.phones.map((p) => String(p || '').trim()).filter(Boolean) : [];
  if (list.length) return list;
  const single = String(client.phone || '').trim();
  return single ? [single] : [];
}

function clientPrimaryPhone(client) {
  return clientPhones(client)[0] || '';
}

function whatsappHref(phone, text) {
  const raw = String(phone || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '#';
  if (raw.startsWith('+')) {
    /* Già internazionale (es. "+39 333..."): il prefisso c'è già, non aggiungerlo */
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') || digits.startsWith('3')) {
    digits = '39' + digits;
  }
  const base = 'https://wa.me/' + digits;
  return text ? base + '?text=' + encodeURIComponent(text) : base;
}

function quoteReminderMessage(quote) {
  const business = state.profile && state.profile.name ? String(state.profile.name).trim() : '';
  const lines = [
    'Buongiorno ' + clientName(quote.client_id) + ',',
    'le ricordo il preventivo n. ' + (quote.number || '—') + ' del ' + fmtDate(quote.date) + ' (totale ' + fmtMoney(quote.total) + ').',
    'Resto a disposizione per qualsiasi chiarimento.',
    business ? 'A presto,\n' + business : 'A presto!'
  ];
  return lines.join('\n');
}

function quoteWhatsAppHref(quote) {
  const client = clientById(quote.client_id);
  const phone = clientPrimaryPhone(client);
  if (!client || !phone) return '';
  return whatsappHref(phone, quoteReminderMessage(quote));
}

function nextQuoteNumber() {
  const prefix = (state.profile && state.profile.quotePrefix)
    ? String(state.profile.quotePrefix).trim()
    : '';
  const year = new Date().getFullYear();
  let max = 0;

  const candidates = prefix
    ? state.quotes.filter((q) => String(q.number || '').startsWith(prefix))
    : state.quotes;

  candidates.forEach((q) => {
    const m = String(q.number || '').match(/(\d+)\s*$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });

  if (prefix) return prefix + String(max + 1).padStart(3, '0');
  return year + '-' + String(max + 1).padStart(3, '0');
}

function emptyState(title, text, actionLabel, actionName) {
  return '<div class="empty">' +
    '<h3>' + esc(title) + '</h3>' +
    '<p>' + esc(text) + '</p>' +
    (actionLabel && actionName
      ? '<button type="button" class="btn primary" data-action="' + actionName + '">' + esc(actionLabel) + '</button>'
      : '') +
    '</div>';
}

/* ---------- Primi passi (checklist nel Riepilogo) ---------- */
function renderOnboarding() {
  const box = $('#onboarding-box');
  if (!box) return;

  const p = state.profile || emptyBusinessProfile();
  let printed = false;
  try { printed = localStorage.getItem(LS.printed) === '1'; } catch (e) { printed = false; }

  const steps = [
    { done: !!(p.name && p.vatNumber), text: 'Completa i dati della tua attività (nome, P.IVA e logo)' },
    { done: state.clients.length > 0, text: 'Aggiungi il primo cliente' },
    { done: state.quotes.length > 0, text: 'Crea il primo preventivo' },
    { done: printed, text: 'Prova a stampare o salvare un preventivo in PDF' }
  ];

  if (steps.every((s) => s.done)) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }

  box.hidden = false;
  box.innerHTML =
    '<h3>Per iniziare in 4 passi</h3>' +
    '<p class="muted small">Manca poco: segna in ordine questi quattro punti e iDesk è pronto.</p>' +
    '<ul class="onboarding-list">' +
    steps.map((s) =>
      '<li class="' + (s.done ? 'done' : '') + '">' +
        '<span class="onb-icon">' + (s.done ? '✓' : '○') + '</span>' +
        '<span>' + esc(s.text) + '</span>' +
      '</li>'
    ).join('') +
    '</ul>';
}

/* ---------- Promemoria preventivi senza risposta ---------- */
function renderQuoteReminders() {
  const box = $('#quote-reminders');
  if (!box) return;

  // Per ora i giorni si contano dalla data del preventivo (non esiste
  // una data di invio salvata): serve solo a ricordare chi sollecitare.
  const stale = state.quotes
    .filter((q) => q.status === 'Inviato' && daysSinceISO(q.date) >= 7)
    .map((q) => ({ q, days: daysSinceISO(q.date) }))
    .sort((a, b) => b.days - a.days);

  if (!stale.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }

  box.hidden = false;
  box.innerHTML =
    '<h3>Preventivi in attesa di risposta</h3>' +
    '<p class="reminder-sub">Inviati da più di 7 giorni: vale la pena richiamare il cliente.</p>' +
    stale.map(({ q, days }) => {
      const waHref = quoteWhatsAppHref(q);
      return '<div class="reminder-row">' +
        '<span class="m-main"><span class="m-name">' + esc(clientName(q.client_id)) + '</span> ' +
        '<span class="m-meta">N. ' + esc(q.number || '—') + ' · ' + esc(fmtDate(q.date)) + ' · ' + days + (days === 1 ? ' giorno fa' : ' giorni fa') + '</span></span>' +
        '<span class="m-amt">' + esc(fmtMoney(q.total)) + '</span>' +
        '<span class="reminder-actions">' +
          (waHref ? '<a class="btn small wa" href="' + esc(waHref) + '" target="_blank" rel="noopener">' + ICONS.chat + ' Sollecita</a>' : '') +
          '<button type="button" class="link-btn" data-action="edit-quote" data-id="' + esc(q.id) + '">Apri</button>' +
        '</span>' +
      '</div>';
    }).join('');
}

/* ---------- Riepilogo ---------- */
function renderDashboard() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buongiorno' : (hour < 18 ? 'Buon pomeriggio' : 'Buonasera');
  $('#hello-title').textContent = greeting + '!';

  const today = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const businessName = state.profile && state.profile.name ? state.profile.name : '';
  const sub = businessName
    ? 'Ecco come sta andando ' + businessName + '. Oggi è ' + today + '.'
    : 'Ecco come sta andando il tuo lavoro. Oggi è ' + today + '.';
  $('#hello-sub').textContent = sub;

  const accepted = state.quotes.filter((q) => q.status === 'Accettato');
  const revenue = round2(accepted.reduce((sum, q) => sum + quotePaidTotal(q), 0) + manualEntriesTotal('entrata'));
  const toCollect = accepted.reduce((sum, q) => sum + quoteRemaining(q), 0);
  const expenses = round2(manualEntriesTotal('spesa') + purchasesTotal());
  const netMoney = round2(revenue - expenses);
  const pending = state.quotes.filter((q) => q.status === 'Bozza' || q.status === 'Inviato').length;
  const activeJobs = state.jobs.filter((j) => j.status !== 'Completato').length;

  $('#stat-revenue').textContent = fmtMoney(revenue);
  const revenueHint = $('#stat-revenue-hint');
  if (revenueHint) revenueHint.textContent = 'Pagamenti e altre entrate';
  const collectEl = $('#stat-collect');
  if (collectEl) collectEl.textContent = fmtMoney(toCollect);
  const expensesEl = $('#stat-expenses');
  if (expensesEl) expensesEl.textContent = fmtMoney(expenses);
  const netEl = $('#stat-net');
  if (netEl) netEl.textContent = fmtMoney(netMoney);
  $('#stat-pending').textContent = String(pending);
  $('#stat-jobs').textContent = String(activeJobs);
  renderOnboarding();
  renderQuoteReminders();

  const latestQuotes = state.quotes.slice(0, 4);
  const quotesBox = $('#dash-quotes');
  if (!latestQuotes.length) {
    quotesBox.innerHTML = '<p class="mini-empty">Nessun preventivo ancora.<br>Creane uno con “Nuovo preventivo”.</p>';
  } else {
    quotesBox.innerHTML = latestQuotes.map((q) => {
      return '<button type="button" class="mini-row" data-action="edit-quote" data-id="' + esc(q.id) + '">' +
        '<span class="mini-main">' +
          '<span class="mini-title">' + esc(clientName(q.client_id)) + '</span>' +
          '<span class="mini-sub">N. ' + esc(q.number || '—') + ' · ' + esc(fmtDate(q.date)) + '</span>' +
        '</span>' +
        statusBadge(q.status) +
        '<span class="mini-amount">' + esc(fmtMoney(q.total)) + '</span>' +
      '</button>';
    }).join('');
  }

  const active = state.jobs.filter((j) => j.status !== 'Completato').slice(0, 4);
  const jobsBox = $('#dash-jobs');
  if (!active.length) {
    jobsBox.innerHTML = '<p class="mini-empty">Nessun lavoro in corso.<br>Quando inizi un lavoro, lo trovi qui.</p>';
  } else {
    jobsBox.innerHTML = active.map((j) => {
      return '<button type="button" class="mini-row" data-action="edit-job" data-id="' + esc(j.id) + '">' +
        '<span class="mini-main">' +
          '<span class="mini-title">' + esc(j.title) + '</span>' +
          '<span class="mini-sub">' + esc(clientName(j.client_id)) + '</span>' +
        '</span>' +
        statusBadge(j.status) +
      '</button>';
    }).join('');
  }

  const upcoming = state.interventions
    .filter((i) => i.status !== 'Completato' && i.status !== 'Annullato')
    .map((i) => ({ intervention: i, job: jobById(i.job_id), diff: interventionDiffDays(i.date) }))
    .filter((x) => x.job && x.diff !== null)
    .sort((a, b) => a.diff - b.diff || String(a.intervention.time || '').localeCompare(String(b.intervention.time || '')))
    .slice(0, 5);
  const datePanel = $('#dash-date-panel');
  const dateBox = $('#dash-date-list');
  if (datePanel && dateBox) {
    datePanel.hidden = !upcoming.length;
    if (upcoming.length) {
      dateBox.innerHTML = upcoming.map(({ intervention, job, diff }) => {
        const when = diff < 0 ? 'Scaduto il ' + fmtDate(intervention.date) : (diff === 0 ? 'Oggi' : (diff === 1 ? 'Domani' : fmtDate(intervention.date)));
        return '<button type="button" class="mini-row" data-action="edit-intervention" data-id="' + esc(intervention.id) + '">' +
          '<span class="mini-main">' +
            '<span class="mini-title">' + esc(intervention.title || job.title) + '</span>' +
            '<span class="mini-sub">' + esc(job.title) + ' · ' + esc(clientName(job.client_id)) + ' · ' + esc(when) + (intervention.time ? ' ' + esc(intervention.time) : '') + '</span>' +
          '</span>' +
          '<span class="chip ' + (intervention.status === 'In corso' ? 'wait' : '') + '">' + esc(intervention.status) + '</span>' +
        '</button>';
      }).join('');
    }
  }
}

/* ---------- Calendario interventi ---------- */
function interventionsByDate() {
  const map = new Map();
  state.interventions
    .filter((i) => i.status !== 'Annullato')
    .slice()
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')) ||
      String(a.title || '').localeCompare(String(b.title || ''), 'it'))
    .forEach((i) => {
      const key = String(i.date || '').slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(i);
    });
  return map;
}

function shiftCalendarDate(dateStr, mode, dir) {
  const base = new Date(String(dateStr || '').slice(0, 10) + 'T00:00:00');
  const start = Number.isNaN(base.getTime()) ? new Date() : base;
  if (mode === 'week') {
    start.setDate(start.getDate() + dir * 7);
    return isoFromDate(start);
  }
  if (mode === 'day') {
    start.setDate(start.getDate() + dir);
    return isoFromDate(start);
  }
  const day = start.getDate();
  const target = new Date(start.getFullYear(), start.getMonth() + dir, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return isoFromDate(target);
}

function calendarDayListHtml(dateStr) {
  const list = interventionsByDate().get(dateStr) || [];
  if (!list.length) return '<p class="mini-empty">Nessun intervento in questo giorno.</p>';
  return list.map((i) => {
    const job = jobById(i.job_id);
    const chipCls = i.status === 'Completato' ? 'ok' : (i.status === 'In corso' ? 'wait' : '');
    return '<div class="payment-row cal-day-row">' +
      '<span class="m-main"><span class="m-name">' + esc(i.title || 'Intervento') + '</span> ' +
      '<span class="m-meta">' + esc(job ? job.title : 'Lavoro eliminato') + (job && job.client_id ? ' · ' + esc(clientName(job.client_id)) : '') + (i.time ? ' · ' + esc(i.time) : '') + (i.notes ? ' · ' + esc(i.notes) : '') + '</span></span>' +
      '<span class="chip ' + chipCls + '">' + esc(i.status) + '</span>' +
      '<span class="card-tools">' +
        '<button type="button" class="btn small ghost" data-action="toggle-intervention" data-id="' + esc(i.id) + '">' + esc(interventionNextLabel(i.status)) + '</button>' +
        '<button type="button" class="icon-btn" data-action="edit-intervention" data-id="' + esc(i.id) + '" aria-label="Modifica intervento">' + ICONS.pencil + '</button>' +
        (job ? '<button type="button" class="link-btn" data-action="edit-job" data-id="' + esc(job.id) + '">Lavoro</button>' : '') +
      '</span>' +
    '</div>';
  }).join('');
}

function renderCalendar() {
  const grid = $('#calendar-grid');
  if (!grid) return;

  const mode = ['month', 'week', 'day'].includes(state.calendarMode) ? state.calendarMode : 'month';
  state.calendarMode = mode;
  const selected = String(state.calendarDate || todayISO()).slice(0, 10);
  const sel = new Date(selected + 'T00:00:00');
  const safeSel = Number.isNaN(sel.getTime()) ? new Date() : sel;
  const today = todayISO();
  const byDate = interventionsByDate();
  const monthNames = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const titleEl = $('#cal-title');

  $$('#cal-mode-filters .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-cal-mode-btn') === mode);
  });

  const evClass = (i) => {
    if (i.status === 'Completato') return 'done';
    const diff = interventionDiffDays(i.date);
    return diff !== null && diff < 0 ? 'late' : '';
  };
  const evText = (i) => esc((i.time ? i.time + ' ' : '') + (i.title || 'Intervento'));

  if (mode === 'month') {
    const y = safeSel.getFullYear();
    const m = safeSel.getMonth();
    if (titleEl) titleEl.textContent = monthNames[m].charAt(0).toUpperCase() + monthNames[m].slice(1) + ' ' + y;
    const offset = (new Date(y, m, 1).getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    let html = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
      .map((d) => '<div class="cal-head">' + d + '</div>').join('');
    for (let b = 0; b < offset; b++) html += '<div class="cal-day blank"></div>';
    for (let day = 1; day <= days; day++) {
      const iso = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const evts = byDate.get(iso) || [];
      html += '<button type="button" class="cal-day' + (iso === today ? ' today' : '') + (iso === selected ? ' selected' : '') + '" data-cal-day="' + iso + '">' +
        '<span class="cal-num">' + day + '</span>' +
        evts.slice(0, 2).map((i) => '<span class="cal-ev ' + evClass(i) + '">' + evText(i) + '</span>').join('') +
        (evts.length > 2 ? '<span class="cal-more">+' + (evts.length - 2) + ' altri</span>' : '') +
      '</button>';
    }
    grid.className = 'calendar-grid';
    grid.innerHTML = html;
  } else if (mode === 'week') {
    const monday = new Date(safeSel);
    monday.setDate(safeSel.getDate() - ((safeSel.getDay() + 6) % 7));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    if (titleEl) titleEl.textContent = fmtDate(isoFromDate(monday)) + ' – ' + fmtDate(isoFromDate(sunday));
    const labels = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
    grid.className = 'cal-week';
    grid.innerHTML = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const iso = isoFromDate(d);
      const evts = byDate.get(iso) || [];
      return '<div class="cal-week-day' + (iso === today ? ' today' : '') + (iso === selected ? ' selected' : '') + '">' +
        '<div class="cal-week-head">' + labels[idx] + ' ' + d.getDate() + '</div>' +
        (evts.length
          ? evts.map((i) => '<button type="button" class="cal-ev-btn ' + evClass(i) + '" data-cal-day="' + iso + '" data-cal-mode="day">' + evText(i) + '</button>').join('')
          : '<span class="muted small">—</span>') +
      '</div>';
    }).join('');
  } else {
    if (titleEl) titleEl.textContent = fmtDate(selected);
    grid.className = '';
    grid.innerHTML = '<h4 class="m-title" style="margin-top:0">' + esc(fmtDate(selected)) + '</h4>' + calendarDayListHtml(selected);
  }

  const detail = $('#cal-day-detail');
  if (detail) {
    if (mode === 'day') {
      detail.hidden = true;
      detail.innerHTML = '';
    } else {
      detail.hidden = false;
      detail.innerHTML =
        '<div class="panel-head"><h3>' + esc(fmtDate(selected)) + '</h3>' +
        '<button type="button" class="btn small ghost" data-action="new-intervention-day" data-id="' + esc(selected) + '">Nuovo intervento</button></div>' +
        calendarDayListHtml(selected);
    }
  }
}

/* ---------- Soldi e magazzino ---------- */
function buildMoneyRows() {
  const rows = [];

  state.entries.forEach((e) => {
    const entry = normalizeEntry(e);
    rows.push({
      key: 'manual-' + e.id, source: 'manual', id: e.id, kind: entry.kind,
      amount: entry.amount, date: entry.date, category: entry.category,
      description: entry.description, contact: entry.contact_name, method: entry.method,
      job_id: entry.job_id, quote_id: entry.quote_id, notes: entry.notes
    });
  });

  state.quotes.forEach((q) => {
    const linked = jobFromQuote(q.id);
    normalizePayments(q.payments).forEach((p, i) => {
      rows.push({
        key: 'quote-' + q.id + '-' + i, source: 'quote', kind: 'entrata',
        amount: p.amount, date: p.date, category: 'Preventivi',
        description: 'Pagamento preventivo n. ' + (q.number || '—'),
        contact: clientName(q.client_id), method: p.method,
        job_id: linked ? linked.id : null, quote_id: q.id, notes: p.notes
      });
    });
  });

  state.materialMovements.filter((m) => m.kind === 'acquisto').forEach((m) => {
    const material = materialById(m.material_id);
    const amount = round2(Math.abs(Number(m.quantity || 0)) * Number(m.unit_cost || 0));
    if (!(amount > 0)) return;
    rows.push({
      key: 'purchase-' + m.id, source: 'purchase', kind: 'spesa', amount,
      date: m.date, category: 'Materiali',
      description: formatQty(m.quantity) + ' ' + (material ? (material.unit || 'pz') : '') + ' · ' + (material ? material.name : 'Materiale'),
      contact: m.supplier || (material ? material.supplier : ''), method: '',
      job_id: m.job_id || null, quote_id: null, notes: m.notes || ''
    });
  });

  rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return rows;
}

function moneyPeriodMatch(dateStr, period) {
  if (!period || period === 'all') return true;
  const d = new Date(String(dateStr || '').length === 10 ? dateStr + 'T00:00:00' : dateStr);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  if (period === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (period === 'year') return d.getFullYear() === now.getFullYear();
  if (period === 'last30') return daysSinceISO(dateStr) <= 30;
  return true;
}

function renderMaterials() {
  const list = $('#materials-list');
  const movementsBox = $('#movements-list');
  if (!list) return;

  if (state.materialsUnavailable) {
    list.innerHTML = '<p class="mini-empty">Magazzino non ancora attivo sul server.<br>Ricarica più tardi.</p>';
    if (movementsBox) movementsBox.innerHTML = '';
    return;
  }

  if (!state.materials.length) {
    list.innerHTML = '<p class="mini-empty">Magazzino vuoto.<br>Aggiungi il primo materiale.</p>';
  } else {
    list.innerHTML = state.materials.map((m) => {
      const qty = Number(m.quantity || 0);
      const cost = Number(m.unit_cost || 0);
      const low = Number(m.reorder_level || 0) > 0 && qty <= Number(m.reorder_level || 0);
      return '<div class="payment-row">' +
        '<span class="m-main"><span class="m-name">' + esc(m.name) + (low ? ' <span class="chip wait">Sottoscorta</span>' : '') + '</span>' +
        '<span class="m-meta">' + esc(formatQty(qty) + ' ' + (m.unit || 'pz')) + ' in magazzino · ' + esc(fmtMoney(cost)) + ' cad. · Valore ' + esc(fmtMoney(round2(qty * cost))) + (m.supplier ? ' · ' + esc(m.supplier) : '') + '</span></span>' +
        '<span class="card-tools">' +
          '<button type="button" class="btn small ghost" data-action="new-movement" data-id="acquisto|' + esc(m.id) + '">Compra</button>' +
          '<button type="button" class="btn small ghost" data-action="new-movement" data-id="uso|' + esc(m.id) + '">Usa</button>' +
          '<button type="button" class="icon-btn" data-action="edit-material" data-id="' + esc(m.id) + '" aria-label="Modifica materiale">' + ICONS.pencil + '</button>' +
          '<button type="button" class="icon-btn danger" data-action="delete-material" data-id="' + esc(m.id) + '" aria-label="Elimina materiale">' + ICONS.trash + '</button>' +
        '</span>' +
      '</div>';
    }).join('');
  }

  const setWh = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
  setWh('#wh-value', fmtMoney(round2(state.materials.reduce((sum, m) => sum + Number(m.quantity || 0) * Number(m.unit_cost || 0), 0))));
  setWh('#wh-count', String(state.materials.length));
  setWh('#wh-low', String(state.materials.filter((m) => Number(m.reorder_level || 0) > 0 && Number(m.quantity || 0) <= Number(m.reorder_level || 0)).length));

  if (movementsBox) {
    const recent = state.materialMovements.slice(0, 8);
    movementsBox.innerHTML = recent.length ? recent.map((m) => {
      const material = materialById(m.material_id);
      const job = jobById(m.job_id);
      const label = m.kind === 'acquisto' ? 'Acquisto' : (m.kind === 'uso' ? 'Utilizzo' : 'Rettifica');
      const delta = m.kind === 'uso' || Number(m.quantity || 0) < 0 ? '−' : '+';
      return '<div class="payment-row"><span class="m-main"><span class="m-name">' + esc(label + ' · ' + (material ? material.name : 'Materiale eliminato')) + '</span>' +
        '<span class="m-meta">' + esc(fmtDate(m.date)) + ' · ' + esc(delta + formatQty(Math.abs(Number(m.quantity || 0)))) + ' ' + (material ? esc(material.unit || 'pz') : '') + (job ? ' · ' + esc(job.title) : '') + (m.supplier ? ' · ' + esc(m.supplier) : '') + '</span></span>' +
        '<span class="m-amt">' + esc(fmtMoney(Math.abs(Number(m.quantity || 0)) * Number(m.unit_cost || 0))) + '</span></div>';
    }).join('') : '<p class="mini-empty">Nessun movimento ancora.</p>';
  }
}

function renderMoney() {
  const list = $('#money-list');
  if (!list) return;

  $$('#money-kind-filters .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-money-kind') === state.moneyKind);
  });

  const allRows = buildMoneyRows();

  const catSel = $('#money-category');
  if (catSel) {
    const categories = [...new Set(allRows.map((r) => r.category).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'it'));
    if (state.moneyCategory !== 'all' && !categories.includes(state.moneyCategory)) state.moneyCategory = 'all';
    catSel.innerHTML = '<option value="all">Tutte le categorie</option>' +
      categories.map((c) => '<option value="' + esc(c) + '"' + (c === state.moneyCategory ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  }

  const query = normalizeText(state.moneySearch);
  const filtered = allRows.filter((r) => {
    if (state.moneyKind !== 'all' && r.kind !== state.moneyKind) return false;
    if (state.moneyCategory !== 'all' && r.category !== state.moneyCategory) return false;
    if (!moneyPeriodMatch(r.date, state.moneyPeriod)) return false;
    if (!query) return true;
    const job = jobById(r.job_id);
    return normalizeText([r.description, r.category, r.contact, r.method, r.notes, job ? job.title : ''].join(' ')).includes(query);
  });

  const totIn = round2(filtered.filter((r) => r.kind === 'entrata').reduce((sum, r) => sum + r.amount, 0));
  const totOut = round2(filtered.filter((r) => r.kind === 'spesa').reduce((sum, r) => sum + r.amount, 0));
  const setMoney = (sel, value) => { const el = $(sel); if (el) el.textContent = fmtMoney(value); };
  setMoney('#money-in', totIn);
  setMoney('#money-out', totOut);
  setMoney('#money-net', round2(totIn - totOut));

  if (!filtered.length) {
    list.innerHTML = emptyState(
      'Nessun movimento con questi filtri',
      'Allarga periodo o categoria, oppure registra una nuova entrata o spesa.',
      'Nuova entrata',
      'new-entry'
    );
    return;
  }

  list.innerHTML = filtered.map((r) => {
    const job = jobById(r.job_id);
    const sign = r.kind === 'entrata' ? '+' : '−';
    const sourceLabel = r.source === 'quote' ? 'Preventivo' : (r.source === 'purchase' ? 'Acquisto materiale' : 'Registrazione');
    return '<div class="payment-row">' +
      '<span class="m-main"><span class="m-name">' + esc(sign + ' ' + fmtMoney(r.amount)) + (r.description ? ' · ' + esc(r.description) : '') + '</span>' +
      '<span class="m-meta">' + esc(fmtDate(r.date)) + ' · ' + esc(r.category) + (r.contact ? ' · ' + esc(r.contact) : '') + (r.method ? ' · ' + esc(r.method) : '') + (job ? ' · ' + esc(job.title) : '') + (r.notes ? ' · ' + esc(r.notes) : '') + '</span></span>' +
      '<span class="chip ' + (r.kind === 'entrata' ? 'ok' : 'plain') + '">' + esc(sourceLabel) + '</span>' +
      (r.source === 'manual'
        ? '<span class="card-tools"><button type="button" class="icon-btn" data-action="edit-entry" data-id="' + esc(r.id) + '" aria-label="Modifica registrazione">' + ICONS.pencil + '</button><button type="button" class="icon-btn danger" data-action="delete-entry" data-id="' + esc(r.id) + '" aria-label="Elimina registrazione">' + ICONS.trash + '</button></span>'
        : (r.source === 'quote'
          ? '<button type="button" class="link-btn" data-action="edit-quote" data-id="' + esc(r.quote_id) + '">Preventivo</button>'
          : '')) +
    '</div>';
  }).join('');
}

/* ---------- Clienti ---------- */
function renderClients() {
  const list = $('#clients-list');
  const count = $('#client-count');
  if (!list || !count) return;

  const query = normalizeText(state.clientSearch);
  const filtered = state.clients.filter((c) => {
    if (!query) return true;
    return normalizeText(c.name).includes(query) ||
      normalizeText(clientPhones(c).join(' ')).includes(query) ||
      normalizeText(c.email).includes(query) ||
      normalizeText(c.address).includes(query) ||
      normalizeText(c.notes).includes(query);
  });

  const total = state.clients.length;
  count.textContent = query
    ? filtered.length + ' di ' + total + ' clienti'
    : total + (total === 1 ? ' cliente' : ' clienti');

  if (!total) {
    list.innerHTML = emptyState(
      'Nessun cliente ancora',
      'Aggiungi il primo cliente: potrai chiamarlo, scrivergli su WhatsApp e collegarci preventivi e lavori.',
      'Aggiungi il primo cliente',
      'new-client'
    );
    return;
  }

  if (!filtered.length) {
    list.innerHTML = emptyState(
      'Nessun cliente trovato',
      'Prova a cercare con un altro nome, numero o indirizzo.',
      'Cancella la ricerca',
      'clear-client-search'
    );
    return;
  }

  list.innerHTML = filtered.map((c) => {
    const initial = (c.name || '?').trim().charAt(0).toUpperCase();
    const phones = clientPhones(c);
    const phone = phones[0] || '';
    const email = String(c.email || '').trim();
    const apartmentCount = state.apartments.filter((a) => a.client_id === c.id).length;
    const linkedJobs = state.jobs.filter((j) => j.client_id === c.id).length;
    const linkedQuotes = state.quotes.filter((q) => q.client_id === c.id).length;
    const deleteBlocked = linkedJobs > 0 || linkedQuotes > 0;
    const linkedParts = [];
    if (linkedJobs > 0) linkedParts.push(linkedJobs + (linkedJobs === 1 ? ' lavoro collegato' : ' lavori collegati'));
    if (linkedQuotes > 0) linkedParts.push(linkedQuotes + (linkedQuotes === 1 ? ' preventivo collegato' : ' preventivi collegati'));
    return '<article class="client-card">' +
      '<div class="client-top">' +
        '<span class="avatar avatar-lg">' + esc(initial) + '</span>' +
        '<div class="client-title">' +
          '<h3>' + esc(c.name) + '</h3>' +
          (phone ? '<p class="muted">' + esc(phone) + '</p>' : '<p class="muted">Nessun telefono</p>') +
        '</div>' +
        '<div class="card-tools">' +
          '<button type="button" class="icon-btn" data-action="edit-client" data-id="' + esc(c.id) + '" aria-label="Modifica cliente">' + ICONS.pencil + '</button>' +
          '<button type="button" class="icon-btn danger' + (deleteBlocked ? ' is-blocked' : '') + '" data-action="delete-client" data-id="' + esc(c.id) + '" aria-label="' + (deleteBlocked ? 'Non eliminabile: cliente con lavori o preventivi collegati' : 'Elimina cliente') + '"' + (deleteBlocked ? ' title="Cliente con lavori o preventivi collegati: non eliminabile"' : '') + '>' + ICONS.trash + '</button>' +
        '</div>' +
      '</div>' +
      (c.address ? '<p class="client-address">' + ICONS.pin + '<span>' + esc(c.address) + '</span></p>' : '') +
      (email ? '<p class="client-contact-line">' + ICONS.mail + '<a href="mailto:' + esc(email) + '">' + esc(email) + '</a></p>' : '') +
      (phones.length > 1 ? '<p class="muted">+' + (phones.length - 1) + ' altr' + (phones.length - 1 === 1 ? 'o telefono' : 'i telefoni') + ' nella scheda</p>' : '') +
      (apartmentCount ? '<p class="muted">' + apartmentCount + (apartmentCount === 1 ? ' appartamento collegato' : ' appartamenti collegati') + '</p>' : '') +
      (deleteBlocked ? '<p class="muted client-linked">' + esc(linkedParts.join(' · ')) + ' — non eliminabile</p>' : '') +
      (c.notes ? '<p class="client-notes">' + esc(c.notes) + '</p>' : '') +
      '<div class="client-actions">' +
        '<button type="button" class="btn small primary" data-action="open-client" data-id="' + esc(c.id) + '">Vedi scheda</button>' +
        (phone
          ? '<a class="btn small ghost" href="' + esc(phoneHref(phone)) + '">' + ICONS.phone + ' Chiama</a>' +
            '<a class="btn small wa" href="' + esc(whatsappHref(phone)) + '" target="_blank" rel="noopener">' + ICONS.chat + ' WhatsApp</a>'
          : '') +
      '</div>' +
    '</article>';
  }).join('');
}

/* ---------- Scheda cliente ---------- */
function renderClientDetail() {
  const box = $('#client-detail-content');
  if (!box) return;

  const client = clientById(state.selectedClientId);
  if (!client) {
    box.innerHTML = state.selectedClientId
      ? '<section class="panel"><h3>Cliente non trovato</h3><p class="muted">Potrebbe essere stato eliminato.</p><div class="btn-row"><button type="button" class="btn ghost" data-nav="clients">Torna ai clienti</button></div></section>'
      : '';
    return;
  }

  const quotes = state.quotes.filter((q) => q.client_id === client.id);
  const jobs = state.jobs.filter((j) => j.client_id === client.id);
  const acceptedTotal = quotes
    .filter((q) => q.status === 'Accettato')
    .reduce((sum, q) => sum + Number(q.total || 0), 0);
  const openingJobs = jobs.filter((j) => j.status !== 'Completato').length;
  const phones = clientPhones(client);
  const email = String(client.email || '').trim();
  const initial = (client.name || '?').trim().charAt(0).toUpperCase();

  const quoteRows = quotes.length
    ? quotes.map((q) =>
      '<button type="button" class="mini-row" data-action="edit-quote" data-id="' + esc(q.id) + '">' +
        '<span class="mini-main">' +
          '<span class="mini-title">Preventivo n. ' + esc(q.number || '—') + '</span>' +
          '<span class="mini-sub">' + esc(fmtDate(q.date)) + (apartmentName(q.apartment_id) ? ' · ' + esc(apartmentName(q.apartment_id)) : '') + '</span>' +
        '</span>' +
        statusBadge(q.status) +
        '<span class="mini-amount">' + esc(fmtMoney(q.total)) + '</span>' +
      '</button>'
    ).join('')
    : '<p class="mini-empty">Nessun preventivo per questo cliente.</p>';

  const jobRows = jobs.length
    ? jobs.map((j) =>
      '<button type="button" class="mini-row" data-action="edit-job" data-id="' + esc(j.id) + '">' +
        '<span class="mini-main">' +
          '<span class="mini-title">' + esc(j.title) + '</span>' +
          '<span class="mini-sub">Aggiornato ' + esc(fmtDate(j.updated_at || j.created_at)) + (apartmentName(j.apartment_id) ? ' · ' + esc(apartmentName(j.apartment_id)) : '') + '</span>' +
        '</span>' +
        statusBadge(j.status) +
      '</button>'
    ).join('')
    : '<p class="mini-empty">Nessun lavoro per questo cliente.</p>';

  const apartments = state.apartments.filter((a) => a.client_id === client.id);
  const apartmentRows = apartments.length
    ? apartments.map((a) => {
      const titleLine = (a.label || '').trim() || a.address || 'Appartamento';
      const subParts = [a.address, a.city, a.postal_code].filter(Boolean).join(', ');
      return '<div class="apt-row">' +
        '<div>' +
          '<strong>' + esc(titleLine) + '</strong>' +
          (subParts && subParts !== titleLine ? '<p class="muted">' + esc(subParts) + '</p>' : '') +
          (a.notes ? '<p class="muted">' + esc(a.notes) + '</p>' : '') +
          '<div class="apt-badges">' + apartmentBadge(a) +
            (a.lat != null && a.lng != null
              ? '<span class="badge badge-gray">' + esc(a.lat) + ', ' + esc(a.lng) + '</span>'
              : '') +
          '</div>' +
        '</div>' +
        '<div class="card-tools">' +
          '<button type="button" class="icon-btn" data-action="edit-apartment" data-id="' + esc(a.id) + '" aria-label="Modifica appartamento">' + ICONS.pencil + '</button>' +
          '<button type="button" class="icon-btn danger" data-action="delete-apartment" data-id="' + esc(a.id) + '" aria-label="Elimina appartamento">' + ICONS.trash + '</button>' +
        '</div>' +
      '</div>';
    }).join('')
    : '<p class="mini-empty">Nessun appartamento: aggiungi il primo indirizzo, cercandolo online.</p>';

  const apartmentsPanel = state.apartmentsUnavailable
    ? '<section class="panel" style="margin-top:16px">' +
        '<div class="panel-head"><h3>Appartamenti</h3></div>' +
        '<p class="muted">Funzione non ancora attiva sul server: è un’attivazione gratuita da una sola volta (guida amministratore). Gli altri dati continuano a funzionare.</p>' +
      '</section>'
    : '<section class="panel" style="margin-top:16px">' +
        '<div class="panel-head"><h3>Appartamenti (' + apartments.length + ')</h3>' +
        '<button type="button" class="btn small primary" data-action="new-apartment-for-client" data-id="' + esc(client.id) + '">Nuovo appartamento</button></div>' +
        apartmentRows +
      '</section>';

  box.innerHTML =
    '<section class="panel">' +
      '<div class="detail-head-name">' +
        '<span class="avatar avatar-lg">' + esc(initial) + '</span>' +
        '<div>' +
          '<h3 style="margin:0">' + esc(client.name) + '</h3>' +
          '<p class="muted" style="margin:2px 0 0">' +
            quotes.length + (quotes.length === 1 ? ' preventivo' : ' preventivi') +
            ' · accettati ' + esc(fmtMoney(acceptedTotal)) +
            ' · ' + openingJobs + (openingJobs === 1 ? ' lavoro aperto' : ' lavori aperti') +
          '</p>' +
        '</div>' +
      '</div>' +
      '<div class="detail-meta">' +
        (client.address ? '<p class="detail-meta-line">' + ICONS.pin + '<span>' + esc(client.address) + '</span></p>' : '') +
        phones.map((p) =>
          '<div class="detail-phone-row">' +
            '<span class="detail-phone-num">' + ICONS.phone + '<span>' + esc(p) + '</span></span>' +
            '<span class="detail-phone-actions">' +
              '<a class="btn small ghost" href="' + esc(phoneHref(p)) + '">' + ICONS.phone + ' Chiama</a>' +
              '<a class="btn small wa" href="' + esc(whatsappHref(p)) + '" target="_blank" rel="noopener">' + ICONS.chat + ' WhatsApp</a>' +
            '</span>' +
          '</div>'
        ).join('') +
        (email ? '<p class="detail-meta-line">' + ICONS.mail + '<a href="mailto:' + esc(email) + '">' + esc(email) + '</a></p>' : '') +
        (client.notes ? '<p>' + esc(client.notes) + '</p>' : '') +
      '</div>' +
      '<div class="detail-actions">' +
        '<button type="button" class="btn ghost" data-action="edit-client" data-id="' + esc(client.id) + '">' + ICONS.pencil + ' Modifica</button>' +
        '<button type="button" class="btn primary" data-action="new-quote-for-client" data-id="' + esc(client.id) + '">Nuovo preventivo</button>' +
        '<button type="button" class="btn ghost" data-action="new-job-for-client" data-id="' + esc(client.id) + '">Nuovo lavoro</button>' +
      '</div>' +
    '</section>' +
    apartmentsPanel +
    '<div class="detail-grid">' +
      '<section class="panel">' +
        '<div class="panel-head"><h3>Preventivi</h3></div>' +
        '<div class="mini-list">' + quoteRows + '</div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel-head"><h3>Lavori</h3></div>' +
        '<div class="mini-list">' + jobRows + '</div>' +
      '</section>' +
    '</div>';
}

/* ---------- Preventivi ---------- */
function renderQuotes() {
  const list = $('#quotes-list');
  if (!list) return;

  $$('#quote-filters .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-filter') === state.quoteFilter);
  });

  const query = normalizeText(state.quoteSearch);
  const byStatus = state.quoteFilter === 'all'
    ? state.quotes
    : state.quotes.filter((q) => q.status === state.quoteFilter);

  const filtered = query
    ? byStatus.filter((q) => {
      const linesText = (Array.isArray(q.lines) ? q.lines : [])
        .map((l) => l.description || '')
        .join(' ');
      return normalizeText([q.number, q.status, q.notes, clientName(q.client_id), apartmentText(apartmentById(q.apartment_id)), linesText].join(' ')).includes(query);
    })
    : byStatus;

  const countEl = $('#quote-count');
  if (countEl) {
    countEl.textContent = (query || state.quoteFilter !== 'all')
      ? filtered.length + ' di ' + state.quotes.length
      : state.quotes.length + (state.quotes.length === 1 ? ' preventivo' : ' preventivi');
  }

  if (!state.quotes.length) {
    list.innerHTML = emptyState(
      'Nessun preventivo ancora',
      'Crea il tuo primo preventivo: scegli il cliente, aggiungi le righe e i totali si calcolano da soli.',
      'Crea il primo preventivo',
      'new-quote'
    );
    return;
  }

  if (!filtered.length) {
    list.innerHTML = query
      ? emptyState(
        'Nessun preventivo trovato',
        'Prova a cercare con un altro numero, nome cliente o parola delle righe.',
        'Mostra tutti i preventivi',
        'clear-quote-search'
      )
      : emptyState(
        'Nessun preventivo in questo stato',
        'Cambia filtro qui sopra per vedere gli altri preventivi.',
        'Mostra tutti',
        'clear-quote-filter'
      );
    return;
  }

  list.innerHTML = filtered.map((q) => {
    const righe = Array.isArray(q.lines) ? q.lines.length : 0;
    const paid = quotePaidTotal(q);
    const remaining = quoteRemaining(q);
    const linkedJob = q.status === 'Accettato' ? jobFromQuote(q.id) : null;
    return '<article class="quote-card">' +
      '<div class="quote-main">' +
        '<div class="quote-top">' +
          '<span class="quote-number">Preventivo n. ' + esc(q.number || '—') + '</span>' +
          statusBadge(q.status) +
        '</div>' +
        '<p class="quote-client"><strong>Cliente:</strong> ' + esc(clientName(q.client_id)) +
          (apartmentName(q.apartment_id) ? '<br><strong>Appartamento:</strong> ' + esc(apartmentName(q.apartment_id)) : '') +
        '</p>' +
        '<p class="quote-sub">' + esc(fmtDate(q.date)) + ' · ' + righe + (righe === 1 ? ' riga' : ' righe') + '</p>' +
        (q.status === 'Accettato'
          ? '<p class="quote-sub">' + (remaining <= 0 && paid > 0 ? 'Pagato tutto' : 'Pagato ' + esc(fmtMoney(paid)) + ' · Mancano ' + esc(fmtMoney(remaining))) + '</p>'
          : '') +
      '</div>' +
      '<div class="quote-side">' +
        '<p class="quote-total">' + esc(fmtMoney(q.total)) + '</p>' +
        '<div class="quote-actions">' +
          (linkedJob
            ? '<button type="button" class="icon-btn" data-action="edit-job" data-id="' + esc(linkedJob.id) + '" aria-label="Apri il lavoro collegato" title="Lavoro collegato: aprilo">' + ICONS.briefcase + '</button>'
            : (q.status === 'Accettato' && !state.quoteJobLinkUnavailable
              ? '<button type="button" class="icon-btn" data-action="create-job-from-quote" data-id="' + esc(q.id) + '" aria-label="Crea il lavoro dal preventivo" title="Crea il lavoro dal preventivo">' + ICONS.briefcase + '</button>'
              : '')) +
          (q.status === 'Accettato' && remaining > 0 && !state.paymentsUnavailable
            ? '<button type="button" class="icon-btn" data-action="new-payment" data-id="' + esc(q.id) + '" aria-label="Registra un pagamento" title="Registra un pagamento">' + ICONS.euro + '</button>'
            : '') +
          (q.status === 'Inviato' && quoteWhatsAppHref(q)
            ? '<a class="btn small wa" href="' + esc(quoteWhatsAppHref(q)) + '" target="_blank" rel="noopener">' + ICONS.chat + ' Sollecito</a>'
            : '') +
          '<button type="button" class="btn small ghost" data-action="print-quote" data-id="' + esc(q.id) + '">' + ICONS.print + ' Stampa / PDF</button>' +
          '<button type="button" class="icon-btn" data-action="duplicate-quote" data-id="' + esc(q.id) + '" aria-label="Duplica preventivo" title="Duplica preventivo">' + ICONS.copy + '</button>' +
          '<button type="button" class="icon-btn" data-action="edit-quote" data-id="' + esc(q.id) + '" aria-label="Modifica preventivo">' + ICONS.pencil + '</button>' +
          '<button type="button" class="icon-btn danger" data-action="delete-quote" data-id="' + esc(q.id) + '" aria-label="Elimina preventivo">' + ICONS.trash + '</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }).join('');
}

/* ---------- Lavori ---------- */
function renderJobs() {
  const list = $('#jobs-list');
  if (!list) return;

  $$('#job-filters .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-filter') === state.jobFilter);
  });

  const query = normalizeText(state.jobSearch);
  const byStatus = state.jobFilter === 'all'
    ? state.jobs
    : state.jobs.filter((j) => j.status === state.jobFilter);

  const filtered = query
    ? byStatus.filter((j) =>
      normalizeText([j.title, j.status, j.notes, clientName(j.client_id), apartmentText(apartmentById(j.apartment_id))].join(' ')).includes(query))
    : byStatus;

  const countEl = $('#job-count');
  if (countEl) {
    countEl.textContent = (query || state.jobFilter !== 'all')
      ? filtered.length + ' di ' + state.jobs.length
      : state.jobs.length + (state.jobs.length === 1 ? ' lavoro' : ' lavori');
  }

  if (!state.jobs.length) {
    list.innerHTML = emptyState(
      'Nessun lavoro ancora',
      'Aggiungi un lavoro per tenere traccia dell’avanzamento, del cliente e delle note.',
      'Aggiungi il primo lavoro',
      'new-job'
    );
    return;
  }

  if (!filtered.length) {
    list.innerHTML = query
      ? emptyState(
        'Nessun lavoro trovato',
        'Prova a cercare con un altro titolo, cliente o stato.',
        'Mostra tutti i lavori',
        'clear-job-search'
      )
      : emptyState(
        'Nessun lavoro in questo stato',
        'Cambia filtro qui sopra per vedere gli altri lavori.',
        'Mostra tutti',
        'clear-job-filter'
      );
    return;
  }

  list.innerHTML = filtered.map((j) => {
    const progress = j.status === 'Completato'
      ? { width: '100%', cls: 'p-green' }
      : (j.status === 'In corso'
        ? { width: '55%', cls: 'p-amber' }
        : { width: '15%', cls: 'p-gray' });
    const linkedQuote = j.quote_id ? state.quotes.find((q) => q.id === j.quote_id) : null;
    const photos = normalizePhotos(j.photos);
    const matCost = jobMaterialCost(j.id);
    const linkedExp = jobLinkedExpenses(j.id);
    const moneyLine = [
      matCost > 0 ? 'Materiali usati: ' + fmtMoney(matCost) : '',
      linkedExp > 0 ? 'Spese collegate: ' + fmtMoney(linkedExp) : ''
    ].filter(Boolean).join(' · ');
    const allIntervs = interventionsForJob(j.id);
    const doneIntervs = allIntervs.filter((i) => i.status === 'Completato').length;
    const nextInterv = nextInterventionForJob(j.id);
    const workDiff = nextInterv ? interventionDiffDays(nextInterv.date) : null;

    return '<article class="job-card">' +
      '<div class="job-head">' +
        '<div>' +
          '<h3>' + esc(j.title) + '</h3>' +
          '<p class="muted">' + esc(clientName(j.client_id)) +
            (apartmentName(j.apartment_id) ? ' · ' + esc(apartmentName(j.apartment_id)) : '') +
            (linkedQuote ? ' · da preventivo n. ' + esc(linkedQuote.number || '—') : '') +
            (nextInterv
              ? ' · prossimo intervento ' + esc(fmtDate(nextInterv.date)) + (nextInterv.time ? ' ' + esc(nextInterv.time) : '')
              : (allIntervs.length ? ' · ' + doneIntervs + '/' + allIntervs.length + ' interventi completati' : '')) +
            ' · aggiornato ' + esc(fmtDate(j.updated_at || j.created_at)) + '</p>' +
        '</div>' +
        statusBadge(j.status) +
        (workDiff !== null && j.status !== 'Completato'
          ? (workDiff < 0 ? '<span class="chip wait">Scaduto</span>' : (workDiff === 0 ? '<span class="chip ok">Oggi</span>' : ''))
          : (allIntervs.length && doneIntervs === allIntervs.length ? '<span class="chip ok">Interventi completati</span>' : '')) +
      '</div>' +
      '<div class="progress" aria-hidden="true"><span class="' + progress.cls + '" style="width:' + progress.width + '"></span></div>' +
      (j.notes ? '<p class="job-notes">' + esc(j.notes) + '</p>' : '') +
      (moneyLine ? '<p class="quote-sub">' + esc(moneyLine) + '</p>' : '') +
      (photos.length
        ? '<div class="job-photos">' + photos.slice(0, 3).map((p) => '<img src="' + esc(p.data_url) + '" alt="' + esc(p.caption || 'Foto del lavoro') + '">').join('') + (photos.length > 3 ? '<span class="job-photos-more">+' + (photos.length - 3) + '</span>' : '') + '</div>'
        : '') +
      '<div class="job-foot">' +
        '<label class="inline-select">Avanzamento' +
          '<select data-job-status data-id="' + esc(j.id) + '">' +
            ['Da iniziare', 'In corso', 'Completato'].map((s) =>
              '<option value="' + s + '"' + (j.status === s ? ' selected' : '') + '>' + s + '</option>'
            ).join('') +
          '</select>' +
        '</label>' +
        '<div class="card-tools">' +
          '<button type="button" class="icon-btn" data-action="edit-job" data-id="' + esc(j.id) + '" aria-label="Modifica lavoro">' + ICONS.pencil + '</button>' +
          '<button type="button" class="icon-btn" data-action="duplicate-job" data-id="' + esc(j.id) + '" aria-label="Duplica lavoro" title="Duplica lavoro">' + ICONS.copy + '</button>' +
          '<button type="button" class="icon-btn danger" data-action="delete-job" data-id="' + esc(j.id) + '" aria-label="Elimina lavoro">' + ICONS.trash + '</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }).join('');
}

/* ---------- Impostazioni ---------- */
function renderPriceItems() {
  const list = $('#price-items-list');
  if (!list) return;

  if (state.priceItemsUnavailable) {
    list.innerHTML = '<p class="mini-empty">Listino non ancora attivo sul server.<br>Ricarica più tardi.</p>';
    return;
  }
  if (!state.priceItems.length) {
    list.innerHTML = '<p class="mini-empty">Listino vuoto.<br>Aggiungi la prima voce con “Nuova voce”.</p>';
    return;
  }
  list.innerHTML = state.priceItems.map((item) => {
    const normalized = normalizePriceItem(item);
    return '<div class="payment-row">' +
      '<span class="m-main"><span class="m-name">' + esc(item.description || 'Voce di listino') + '</span>' +
      '<span class="m-meta">' + esc(fmtMoney(normalized.price)) + ' cad. · IVA ' + esc(normalized.vat) + '%' + (normalized.notes ? ' · ' + esc(normalized.notes) : '') + '</span></span>' +
      '<span class="card-tools">' +
        '<button type="button" class="icon-btn" data-action="edit-price-item" data-id="' + esc(item.id) + '" aria-label="Modifica voce di listino">' + ICONS.pencil + '</button>' +
        '<button type="button" class="icon-btn danger" data-action="delete-price-item" data-id="' + esc(item.id) + '" aria-label="Elimina voce di listino">' + ICONS.trash + '</button>' +
      '</span>' +
    '</div>';
  }).join('');
}

function renderSettingsInfo() {
  const box = $('#connection-info');
  if (!box) return;

  const isLocal = state.mode === 'local';
  const modeLabel = isLocal ? 'Prova locale' : 'Supabase (online)';
  const account = state.user && state.user.email ? state.user.email : (isLocal ? 'Nessun account (prova)' : '—');

  let planLabel;
  if (isLocal) {
    planLabel = 'Prova locale (senza account)';
  } else {
    const trial = getTrialInfo();
    planLabel = trial.daysTotal <= 0
      ? 'Gratuito (nessuna scadenza)'
      : (trial.expired
        ? 'Prova gratuita terminata'
        : 'Prova gratuita · ' + trial.daysLeft + ' giorni rimasti su ' + trial.daysTotal);
  }

  box.innerHTML =
    '<div class="connection-line"><span>Modalità</span><strong>' + esc(modeLabel) + '</strong></div>' +
    '<div class="connection-line"><span>Piano</span><strong>' + esc(planLabel) + '</strong></div>' +
    '<div class="connection-line"><span>Account</span><strong>' + esc(account) + '</strong></div>' +
    '<div class="connection-line"><span>Dove sono i dati</span><strong>' + (isLocal ? 'Solo su questo dispositivo' : 'Sincronizzati online') + '</strong></div>' +
    '<div class="connection-line"><span>Database</span><strong>' + (getConfig() ? 'Collegato' : 'Non configurato') + '</strong></div>';
}

function fillSettingsForms() {
  const p = state.profile || emptyBusinessProfile();

  const setValue = (selector, value) => {
    const el = $(selector);
    if (el && document.activeElement !== el) el.value = value || '';
  };

  setValue('#business-name', p.name);
  setValue('#business-phone', p.phone);
  setValue('#business-address', p.address);
  setValue('#business-vat', p.vatNumber);
  setValue('#business-email', p.email);
  setValue('#business-quote-prefix', p.quotePrefix);

  const vatEl = $('#business-default-vat');
  if (vatEl && document.activeElement !== vatEl) {
    const vatNum = Number(p.defaultVat);
    vatEl.value = String(Number.isFinite(vatNum) ? vatNum : 22);
  }

  renderLogoPreview();

  /* Aspetto (tema) scelto su questo dispositivo */
  const themeChoice = loadThemeChoice();
  $$('input[name="theme-choice"]').forEach((r) => { r.checked = r.value === themeChoice; });

  /* Scelte del menu del telefono (Impostazioni) */
  const menuSettings = state.menuSettings || loadMenuSettings();
  $$('[data-menu-bar]').forEach((cb) => {
    cb.checked = menuSettings.bar.includes(cb.getAttribute('data-menu-bar'));
  });
  const quickToggle = $('#menu-quick-toggle');
  if (quickToggle) quickToggle.checked = menuSettings.quick !== false;
  const countEl = $('#menu-bar-count');
  if (countEl) countEl.textContent = menuSettings.bar.length + ' di ' + MENU_BAR_MAX + ' voci tue in barra + Impostazioni sempre presente';

  const delBtn = $('#btn-delete-account');
  const delDesc = $('#delete-account-desc');
  if (delBtn && delDesc) {
    if (state.mode === 'local') {
      delBtn.textContent = 'Cancella i dati di prova';
      delDesc.textContent = 'Cancella clienti, preventivi e lavori di prova salvati su questo dispositivo. L’operazione è irreversibile.';
    } else {
      delBtn.textContent = 'Elimina il mio account';
      delDesc.textContent = 'Elimina il tuo account e tutti i dati collegati. Scarica prima il backup da “I tuoi dati”: l’operazione è irreversibile.';
    }
  }
}

