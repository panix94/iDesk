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
  dashboard: 'Oggi',
  clients: 'Clienti',
  'client-detail': 'Scheda cliente',
  quotes: 'Preventivi',
  jobs: 'Lavori',
  money: 'Soldi',
  warehouse: 'Magazzino',
  notes: 'Note',
  calendar: 'Agenda',
  settings: 'Impostazioni'
};

/* true mentre il tasto indietro (popstate) sta guidando la navigazione:
   in quel caso showView non deve aggiungere la schermata alla pila. */
let handlingBackNavigation = false;

/* Voci fisse della barra del telefono; le altre stanno in "Altro". */
const BOTTOM_BAR_VIEWS = ['dashboard', 'calendar', 'jobs'];

function markActiveNav(name) {
  const mapped = name === 'client-detail' ? 'clients' : name;
  $$('.side-nav .nav-item, .side-settings, .bottomnav button[data-nav], .bottom-sheet button[data-nav]').forEach((btn) => {
    const navName = btn.getAttribute('data-nav');
    btn.classList.toggle('active', navName === name || (name === 'client-detail' && navName === 'clients'));
  });
  const more = $('#more-toggle');
  if (more) more.classList.toggle('active', name !== 'more' && !BOTTOM_BAR_VIEWS.includes(mapped));
}

/* Barra in basso del telefono: Oggi, Agenda, + al centro (azioni rapide),
   Lavori, Altro (apre le altre voci nella tendina). */
function renderBottomMenu() {
  const barBox = $('#bottomnav-items');
  const sheetBox = $('#more-sheet-items');
  if (!barBox || !sheetBox) return;
  const item = (name) => MENU_ITEMS.find((i) => i.name === name);
  const makeBtn = (entry) =>
    '<button type="button" data-nav="' + entry.name + '"><span data-icon="' + entry.icon + '"></span><span>' + esc(entry.label) + '</span></button>';
  const left = BOTTOM_BAR_VIEWS.slice(0, 2).map((n) => makeBtn(item(n))).join('');
  const right = BOTTOM_BAR_VIEWS.slice(2).map((n) => makeBtn(item(n))).join('');
  barBox.innerHTML = left +
    '<button type="button" class="bottom-new" id="quick-open" aria-haspopup="menu" aria-expanded="false" aria-controls="quick-menu" aria-label="Nuovo"><span data-icon="plus"></span></button>' +
    right +
    '<button type="button" class="bottom-more" id="more-toggle" aria-expanded="false" aria-controls="more-sheet" aria-label="Altre voci"><span data-icon="menu"></span><span>Altro</span></button>';
  sheetBox.innerHTML = MENU_ITEMS.filter((i) => !BOTTOM_BAR_VIEWS.includes(i.name)).map(makeBtn).join('');
  hydrateIcons(barBox);
  hydrateIcons(sheetBox);
  if (typeof positionBottomMenu === 'function') positionBottomMenu(false);
}

/* Titolo della schermata; nel Calendario la barra in alto ospita anche
   filtri e periodo. Usata da showView e dal tasto indietro. */
function setPageHeader(name) {
  const title = $('#page-title');
  if (title) title.textContent = VIEW_TITLES[name];
  document.body.classList.toggle('cal-on', name === 'calendar');
  const calTools = $('#cal-tools');
  if (calTools) calTools.hidden = name !== 'calendar';
}

function drawView(name) {
  if (name === 'dashboard') renderDashboard();
  if (name === 'clients') renderClients();
  if (name === 'client-detail') renderClientDetail();
  if (name === 'quotes') renderQuotes();
  if (name === 'jobs') renderJobs();
  if (name === 'money') renderMoney();
  if (name === 'warehouse') renderMaterials();
  if (name === 'notes') renderNotes();
  if (name === 'calendar') renderCalendar();
  if (name === 'settings') { renderPriceItems(); renderSettingsInfo(); }
}

function showView(name, keepHistory) {
  if (!VIEW_TITLES[name]) name = 'dashboard';
  /* Ricorda da dove arrivi, così il tasto indietro può tornarci.
     I moduli salvati non entrano in questa pila (non sono schermate):
     ecco perché indietro non riapre mai un inserimento/modifica. */
  if (!handlingBackNavigation && !keepHistory && state.view && name !== state.view) {
    state.navHistory.push({ view: state.view, scrollY: window.scrollY || 0 });
    if (state.navHistory.length > 50) state.navHistory.shift();
  }
  state.view = name;

  $$('.view').forEach((view) => { view.hidden = view.id !== 'view-' + name; });

  markActiveNav(name);

  setPageHeader(name);

  drawView(name);
  if (name === 'settings') fillSettingsForms();

  state.viewRenderedAt[name] = Date.now();
  window.scrollTo({ top: 0 });
  if (name === 'calendar' && state.calendarMode === 'day') showFirstIntervention();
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
  setPageHeader(name);
  window.scrollTo(0, scrollY || 0);
}

/* Dopo un salvataggio: ridisegna solo la schermata visibile (PRE-1).
   Le altre risultano "vecchie" e si ridisegnano quando si aprono, anche
   col tasto indietro. I moduli delle Impostazioni non si toccano: potrebbero
   contenere testo non ancora salvato. */
function renderCurrentView() {
  const now = Date.now();
  state.dataMutatedAt = now;
  drawView(state.view);
  refreshOpenCards();
  state.viewRenderedAt[state.view] = now;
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
  renderNotes();
  renderCalendar();
  renderPriceItems();
  renderSettingsInfo();
  updateModeUI();
  refreshOpenCards();
}

/* Ricerca mentre si scrive: con molti dati si aspetta una pausa fra le lettere (PRE-5) */
const SEARCH_PAUSE_MS = 150;
const SEARCH_AT_ONCE = 1000;
let searchTimer = 0;

function drawSearch(draw) {
  clearTimeout(searchTimer);
  const rows = Math.max(...['clients', 'quotes', 'jobs', 'entries', 'materialMovements'].map((key) => state[key].length));
  if (rows <= SEARCH_AT_ONCE) draw();
  else searchTimer = setTimeout(draw, SEARCH_PAUSE_MS);
}

function normalizeText(s) {
  const text = String(s || '').toLowerCase();
  /* Senza accenti non c'è niente da togliere: con molte righe si risparmia tempo */
  if (/^[\x00-\x7f]*$/.test(text)) return text;
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function clientById(id) {
  return rowById('clients', id);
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
    'Completato': 'badge-green',
    'Chiuso': 'badge-green',
    'Programmato': 'badge-blue',
    'Da confermare': 'badge-red',
    'Da programmare': 'badge-red'
  };
  return '<span class="badge ' + (classes[status] || 'badge-gray') + '">' + esc(status) + '</span>';
}

/* Riga che si apre toccandola in qualsiasi punto: il pulsante del titolo
   copre tutta la riga (.row-title::after). Le azioni stanno dentro la
   finestra che si apre (setModalTools in js/modals.js). */
function rowTitle(text, action, id) {
  return '<button type="button" class="row-title" data-action="' + action + '" data-id="' + esc(id) + '">' + esc(text) + '</button>';
}
const ROW_GO = '<span class="row-go">' + ICONS.chevronRight + '</span>';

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

/* Il preventivo scritto nel messaggio: WhatsApp non permette di allegare
   un file da un collegamento, quindi le voci stanno nel testo. */
function quoteSendHref(quote) {
  const phone = clientPrimaryPhone(clientById(quote.client_id));
  if (!phone) return '';
  const business = state.profile && state.profile.name ? String(state.profile.name).trim() : '';
  const voices = (Array.isArray(quote.lines) ? quote.lines : []).map((l) => '- ' + (l.description || 'Voce'));
  return whatsappHref(phone, ['Buongiorno ' + clientName(quote.client_id) + ',',
    'ecco il preventivo n. ' + (quote.number || '—') + ' del ' + fmtDate(quote.date) + ':']
    .concat(voices, 'Totale con IVA: ' + fmtMoney(quote.total), 'Resto a disposizione per qualsiasi chiarimento.',
      business ? 'A presto,\n' + business : 'A presto!').join('\n'));
}

function quotePrefix() {
  return String((state.profile && state.profile.quotePrefix) || '').trim().slice(0, 40);
}

/* Il numero da mostrare nel modulo. Quello vero arriva dal database quando si
   salva (Store.nextQuoteNumber) e di solito è lo stesso. */
function nextQuoteNumber() {
  const prefix = quotePrefix();
  const year = new Date().getFullYear();
  let max = 0;

  const candidates = prefix
    ? state.quotes.filter((q) => String(q.number || '').startsWith(prefix))
    : state.quotes;

  candidates.forEach((q) => {
    const m = String(q.number || '').slice(prefix.length).match(/(\d{1,9})\s*$/);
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

/* ---------- Primi passi (checklist in Oggi) ---------- */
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
  /* Account vuoto: la guida viene prima di tutto. Poi lascia il posto agli
     appuntamenti e scende in fondo a Oggi. */
  const board = $('#view-dashboard .home-board');
  if (board) board[accountIsEmpty() ? 'before' : 'after'](box);
  const sampleInvite = accountIsEmpty()
    ? '<div class="sample-invite" id="onboarding-sample">' +
        '<h4>Prova con dati di esempio</h4>' +
        '<p class="muted small">Carica clienti, preventivi, lavori e movimenti inventati per vedere iDesk in funzione. Sono segnati come esempio e puoi eliminarli quando vuoi.</p>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn ghost" data-action="load-sample-data"' + (state.sampleBusy ? ' disabled' : '') + '>Carica dati di esempio</button>' +
          '<button type="button" class="btn ghost danger" data-action="delete-sample-data" disabled>Elimina dati di esempio</button>' +
        '</div>' +
      '</div>'
    : '';
  box.innerHTML =
    '<h3 class="block-title"><span class="block-icon blue" aria-hidden="true">' + ICONS.check + '</span>Per iniziare in 4 passi</h3>' +
    '<p class="muted small">' + steps.filter((s) => s.done).length + ' passi fatti su 4.</p>' +
    '<ul class="onboarding-list">' +
    steps.map((s) =>
      '<li class="' + (s.done ? 'done' : '') + '">' +
        '<span class="onb-icon">' + (s.done ? ICONS.check : '') + '</span>' +
        '<span>' + esc(s.text) + '</span>' +
      '</li>'
    ).join('') +
    '</ul>' +
    sampleInvite;
}

/* La home "Oggi" (dashboard, promemoria, soldi del mese, lavori aperti) è in js/home.js. */

/* ---------- Calendario interventi ---------- */
function interventionsByDate() {
  const map = new Map();
  state.interventions
    .filter((i) => i.status !== 'Annullato')
    .forEach((i) => {
      const key = String(i.date || '').slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(i);
    });
  map.forEach((day) => day.sort((a, b) => interventionStart(a).localeCompare(interventionStart(b)) ||
    String(a.title || '').localeCompare(String(b.title || ''), 'it')));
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

/* Cliente, immobile e indirizzo di un intervento, su una riga */
function interventionPlaceText(i) {
  const { job, address, inside, where } = interventionPlace(i);
  const label = job ? apartmentName(job.apartment_id) : '';
  return label && !where.includes(label) ? [clientName(job.client_id), label, address, inside].filter(Boolean).join(', ') : where;
}

/* Un intervento nella vista Giorno, in elenco o dentro la sua fascia oraria */
function calendarDayRow(i, cls, style) {
  const job = jobById(i.job_id);
  const meta = [interventionHours(i), interventionPhase(i) === 'Programmato' ? '' : interventionPhase(i), interventionPlaceText(i),
    job && job.title !== i.title ? job.title : '', i.assigned_to ? 'Assegnato a ' + i.assigned_to : '', i.notes];
  return '<div class="payment-row cal-day-row ' + cls + '"' + (style || '') + '>' +
    '<button type="button" class="m-main cal-open" data-action="edit-intervention" data-id="' + esc(i.id) + '"><span class="m-name">' + esc(i.title || 'Intervento') + '</span> ' +
    '<span class="m-meta">' + esc(meta.filter(Boolean).join(' · ')) + '</span></button></div>';
}

/* Un'attività è alta quanto dura; senza ora di fine occupa un'ora. Mai meno di
   mezz'ora, altrimenti non si legge. Quelle che si sovrappongono si affiancano,
   in settimana al massimo in tre, nel giorno tutte. */
const WEEK_LANES = 3;

function weekLanes(events, max = WEEK_LANES) {
  const placed = [];
  let group = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map((p) => p.lane + 1));
    group.forEach((p) => { p.lanes = Math.min(lanes, max); });
    const tooMany = lanes > max ? group.filter((p) => p.lane >= max - 1) : [];
    tooMany.forEach((p) => { p.lane = max - 1; p.hidden = true; });
    if (tooMany.length) placed.push({ at: tooMany[0].at, len: 1, lane: max - 1, lanes: max, more: tooMany.length });
    group = [];
  };
  events.forEach((item) => {
    const { at, end } = interventionSpan(item);
    const len = Math.max(0.5, end - at);
    if (at >= groupEnd) close();
    const busy = group.filter((p) => p.at + p.len > at).map((p) => p.lane);
    let lane = 0;
    while (busy.includes(lane)) lane += 1;
    const spot = { item, at, len, lane, lanes: 1 };
    group.push(spot);
    placed.push(spot);
    groupEnd = Math.max(groupEnd, at + len);
  });
  close();
  return placed;
}

/* Colonna con le ore a sinistra, uguale in settimana e nel giorno */
function calendarGutterHtml(start, end) {
  return '<div class="cal-gutter" style="--end:' + end + '">' + Array.from({ length: end - start - 1 }, (_, n) =>
    '<span style="--at:' + (start + n + 1) + '">' + String(start + n + 1).padStart(2, '0') + ':00</span>').join('') + '</div>';
}

/* Dalle 7 alle 20, di più solo se serve */
function calendarHours(spots) {
  return {
    start: Math.floor(Math.min(7, ...spots.map((p) => p.at))),
    end: Math.ceil(Math.max(20, ...spots.map((p) => p.at + p.len)))
  };
}

const spotStyle = (p, start) => ' style="--at:' + (p.at - start) + ';--len:' + p.len + ';--lane:' + p.lane + ';--lanes:' + p.lanes + '"';

let calendarDayShown = '';

/* Vista Giorno: porto in vista il primo intervento, se è più in basso */
function showFirstIntervention() {
  const first = $('#calendar-grid .cal-hours > *');
  if (first && first.getBoundingClientRect().bottom > window.innerHeight - 90) first.scrollIntoView({ block: 'center' });
}

function renderCalendar() {
  const grid = $('#calendar-grid');
  if (!grid) return;

  const mode = ['month', 'week', 'day'].includes(state.calendarMode) ? state.calendarMode
    : (window.matchMedia('(min-width: 960px)').matches ? 'week' : 'month');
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
    return { 'Completato': 'done', 'In corso': 'now', 'Da confermare': 'late' }[interventionPhase(i)] || '';
  };
  /* Un'attività dentro il suo giorno: toccandola si apre la scheda dell'intervento. */
  const evButton = (i) => {
    const job = jobById(i.job_id);
    const title = i.title || 'Intervento';
    const full = (interventionHours(i) ? interventionHours(i) + ' ' : '') + title + (job ? ' · ' + clientName(job.client_id) : '');
    return '<button type="button" class="cal-ev ' + evClass(i) + '" data-action="edit-intervention" data-id="' + esc(i.id) + '" title="' + esc(full) + '" aria-label="' + esc(full) + '">' +
      (interventionStart(i) ? '<span class="cal-time">' + esc(interventionStart(i)) + ' </span>' : '') + esc(title) +
    '</button>';
  };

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
      html += '<div class="cal-day' + (iso === today ? ' today' : '') + '" data-cal-day="' + iso + '">' +
        '<button type="button" class="cal-num" data-cal-day="' + iso + '" aria-label="Apri il giorno ' + esc(fmtDate(iso)) + '">' + day + '</button>' +
        evts.map(evButton).join('') +
      '</div>';
    }
    for (let b = (offset + days) % 7; b > 0 && b < 7; b++) html += '<div class="cal-day blank"></div>';
    grid.className = 'calendar-grid';
    grid.innerHTML = html;
  } else if (mode === 'week') {
    const monday = new Date(safeSel);
    monday.setDate(safeSel.getDate() - ((safeSel.getDay() + 6) % 7));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    /* Titolo corto (sta anche sul telefono): "14 – 20 dic 2026", "28 dic – 3 gen 2027" */
    const from = monday.getMonth() === sunday.getMonth()
      ? String(monday.getDate())
      : fmtDate(isoFromDate(monday)).replace(/ \d{4}$/, '');
    if (titleEl) titleEl.textContent = from + ' – ' + fmtDate(isoFromDate(sunday));
    const labels = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
    const days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const evts = byDate.get(isoFromDate(d)) || [];
      const timed = evts.filter((i) => interventionStart(i));
      return { iso: isoFromDate(d), label: labels[idx] + ' ' + d.getDate(), free: evts.filter((i) => !timed.includes(i)), spots: weekLanes(timed) };
    });
    const { start, end } = calendarHours(days.flatMap((d) => d.spots));
    const spotHtml = (p, iso) => {
      const pos = spotStyle(p, start);
      if (p.more) return '<button type="button" class="cal-ev cal-more"' + pos + ' data-cal-day="' + iso + '" aria-label="Altri ' + p.more + ', apri il giorno">+' + p.more + '</button>';
      const job = jobById(p.item.job_id);
      const hours = interventionHours(p.item);
      const sub = hours + (job ? ', ' + clientName(job.client_id) : '');
      const { address } = interventionPlace(p.item);
      const title = p.item.title || 'Intervento';
      return '<button type="button" class="cal-ev ' + evClass(p.item) + (p.hidden ? ' cal-extra' : '') + (p.len < 0.75 ? ' cal-short' : '') + '"' + pos + ' data-action="edit-intervention" data-id="' + esc(p.item.id) + '" title="' + esc(title + ', ' + hours + ', ' + interventionPlaceText(p.item) + (p.item.assigned_to ? ', assegnato a ' + p.item.assigned_to : '')) + '">' +
        '<b>' + esc(title) + '</b> <small>' + esc(sub) + '</small>' + (address && p.len >= 1.5 ? ' <small>' + esc(address) + '</small>' : '') + '</button>';
    };
    grid.className = 'cal-week';
    grid.innerHTML = calendarGutterHtml(start, end) +
      days.map((d) => '<div class="cal-week-day' + (d.iso === today ? ' today' : '') + '" data-cal-day="' + d.iso + '">' +
        '<div class="cal-week-top"><button type="button" class="cal-week-head" data-cal-day="' + d.iso + '" aria-label="Apri il giorno ' + esc(fmtDate(d.iso)) + '">' + d.label + '</button>' +
          d.free.map(evButton).join('') + '</div>' +
        '<div class="cal-hours" style="--span:' + (end - start) + '">' + d.spots.map((p) => spotHtml(p, d.iso)).join('') + '</div>' +
      '</div>').join('');
  } else {
    const shown = isoFromDate(safeSel);
    if (titleEl) {
      const line = safeSel.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      titleEl.textContent = line.charAt(0).toUpperCase() + line.slice(1);
    }
    grid.className = 'cal-one-day';
    const evts = byDate.get(shown) || [];
    const timed = evts.filter((i) => interventionStart(i));
    const spots = weekLanes(timed, Infinity);
    const { start, end } = calendarHours(spots);
    grid.innerHTML = (evts.length ? '' : '<p class="mini-empty">Nessun intervento in questo giorno.</p>') +
      evts.filter((i) => !timed.includes(i)).map((i) => calendarDayRow(i, 'cal-free ' + evClass(i))).join('') +
      (spots.length ? '<div class="cal-day-hours">' + calendarGutterHtml(start, end) +
        '<div class="cal-hours" style="--span:' + (end - start) + '">' + spots.map((p) => calendarDayRow(p.item,
          evClass(p.item) + (p.len < 1 ? ' cal-short' : ''), spotStyle(p, start))).join('') + '</div></div>' : '') +
      '<button type="button" class="btn ghost" data-action="new-intervention-day" data-id="' + esc(shown) + '">' + ICONS.plus + ' Nuovo intervento</button>';
    /* Solo quando cambio giorno: dopo un salvataggio la pagina resta ferma.
       Entrando in Agenda ci pensa showView. */
    if (calendarDayShown !== shown && !grid.closest('[hidden]')) showFirstIntervention();
    calendarDayShown = shown;
  }
  if (mode !== 'day') calendarDayShown = '';
  $('#cal-export').hidden = mode !== 'week' || !weekInterventions(selected).length;
}

/* ---------- Soldi e magazzino ---------- */
function moneyRows() {
  return keepResult('money', ['entries', 'quotes', 'payments', 'jobs', 'clients', 'purchases', 'purchaseLines', 'materials', 'materialMovements'], buildMoneyRows);
}

function buildMoneyRows() {
  const rows = [];

  state.entries.forEach((e) => {
    const entry = normalizeEntry(e);
    rows.push({
      key: 'manual-' + e.id, source: 'manual', id: e.id, kind: entry.kind,
      amount: entry.amount, date: entry.date, category: entry.category,
      description: entry.description, contact: entry.contact_name, method: entry.method,
      client_id: entry.client_id, job_id: entry.job_id, quote_id: entry.quote_id, notes: entry.notes
    });
  });

  state.quotes.forEach((q) => {
    const linked = jobFromQuote(q.id);
    quotePayments(q.id).forEach((p) => {
      rows.push({
        key: 'quote-' + p.id, source: 'quote', kind: 'entrata',
        amount: Number(p.amount || 0), date: p.date, category: 'Preventivi',
        description: 'Pagamento ' + clientName(q.client_id), number: q.number,
        contact: '', method: p.method,
        job_id: linked ? linked.id : null, quote_id: q.id, notes: p.notes
      });
    });
  });

  state.purchases.forEach((p) => {
    const lines = purchaseLinesOf(p.id);
    const jobs = [...new Set(lines.map((l) => l.job_id).filter(Boolean))];
    rows.push({
      key: 'bill-' + p.id, source: 'bill', id: p.id, kind: 'spesa',
      amount: round2(Number(p.total || 0)), date: p.date, category: 'Acquisti',
      description: 'Acquisto' + (p.supplier ? ' da ' + p.supplier : '') + (p.doc_number ? ' n. ' + p.doc_number : ''),
      contact: lines.map((l) => l.description || (materialById(l.material_id) || {}).name).filter(Boolean).join(', '),
      method: p.method, job_id: jobs.length === 1 ? jobs[0] : null, quote_id: null, notes: p.notes
    });
  });

  /* Quelli arrivati da un acquisto sono già contati lì */
  state.materialMovements.filter((m) => m.kind === 'acquisto' && !m.purchase_id).forEach((m) => {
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

  /* Date scritte tutte come 2026-12-26: il confronto semplice basta ed è veloce */
  const day = (row) => String(row.date || '');
  rows.sort((a, b) => (day(a) === day(b) ? 0 : (day(a) < day(b) ? 1 : -1)));
  return rows;
}

function moneyPeriodMatch(dateStr, period) {
  if (!period || period === 'all') return true;
  if (/^\d{4}-\d\d-\d\d$/.test(dateStr) && (period === 'month' || period === 'year')) {
    return dateStr.startsWith(todayISO().slice(0, period === 'month' ? 7 : 4));
  }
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

  if (!state.materials.length) {
    list.innerHTML = '<p class="mini-empty">Magazzino vuoto.<br>Aggiungi il primo materiale.</p>';
  } else {
    const visible = listPage('materials', '', state.materials);
    list.innerHTML = visible.map((m) => {
      const qty = Number(m.quantity || 0);
      const cost = Number(m.unit_cost || 0);
      const low = Number(m.reorder_level || 0) > 0 && qty <= Number(m.reorder_level || 0);
      return '<div class="payment-row row-open">' +
        '<span class="m-main"><span class="m-name">' + rowTitle(m.name, 'edit-material', m.id) + (low ? ' <span class="chip wait">Sottoscorta</span>' : '') + '</span>' +
        '<span class="m-meta">' + esc(formatQty(qty) + ' ' + (m.unit || 'pz')) + ' in magazzino · ' + esc(fmtMoney(cost)) + ' cad. · Valore ' + esc(fmtMoney(round2(qty * cost))) + (m.supplier ? ' · ' + esc(m.supplier) : '') + '</span></span>' +
        ROW_GO +
      '</div>';
    }).join('') + moreRowsButton('materials', state.materials, visible);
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

/* Le liste lunghe mostrano 50 righe alla volta, con "Mostra altri" (PRE-2) */
const LIST_PAGE = 50;
const LONG_LISTS = {
  money: { draw: () => renderMoney(), row: '#money-list .money-row' },
  clients: { draw: () => renderClients(), row: '#clients-list .c-item' },
  quotes: { draw: () => renderQuotes(), row: '#quotes-list .quote-card' },
  jobs: { draw: () => renderJobs(), row: '#jobs-list .job-card' },
  unplanned: { draw: () => renderDashboard(), row: '#today-unplanned .other-row' },
  materials: { draw: () => renderMaterials(), row: '#materials-list .payment-row' },
  notes: { draw: () => renderNotes(), row: '#notes-list .note-card' },
  prices: { draw: () => renderPriceItems(), row: '#price-items-list .payment-row' },
  reminders: { draw: () => renderQuoteReminders(), row: '#quote-reminders .reminder-row' }
};
const listPages = {};

/* Le righe da mostrare. Cambiando filtro si riparte dalle prime 50; reach è la
   posizione di una riga che si deve vedere comunque. */
function listPage(name, filter, rows, reach = -1) {
  if (!listPages[name] || listPages[name].filter !== filter) listPages[name] = { filter, shown: LIST_PAGE };
  const page = listPages[name];
  while (page.shown <= reach) page.shown += LIST_PAGE;
  return rows.slice(0, page.shown);
}

function moreRowsButton(name, rows, visible) {
  return rows.length > visible.length
    ? '<button type="button" class="btn ghost" data-action="more-' + name + '">Mostra altri (' + (rows.length - visible.length) + ')</button>' : '';
}

function showMoreRows(name) {
  const { draw, row } = LONG_LISTS[name];
  const from = listPages[name].shown;
  listPages[name].shown += LIST_PAGE;
  draw();
  const next = $$(row)[from];
  const target = next && next.querySelector('button, a');
  if (target) target.focus({ preventScroll: true });
}

function moneyMonthHead(month, totals) {
  const date = new Date(month + '-01T00:00:00');
  const name = Number.isNaN(date.getTime()) ? 'Senza data' : date.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  return '<div class="money-month"><h3>' + esc(name.charAt(0).toUpperCase() + name.slice(1)) + '</h3>' +
    '<p class="row-sub">Entrate ' + esc(fmtMoney(totals.entrata)) + ' · Spese ' + esc(fmtMoney(totals.spesa)) +
    ' · Netto ' + esc(fmtMoney(round2(totals.entrata - totals.spesa))) + '</p></div>';
}

function renderMoney() {
  const list = $('#money-list');
  if (!list) return;

  $$('#money-kind-filters .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-money-kind') === state.moneyKind);
  });

  const allRows = moneyRows();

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
    if (state.moneyKind === 'acquisti' ? r.source !== 'bill' : state.moneyKind !== 'all' && r.kind !== state.moneyKind) return false;
    if (state.moneyCategory !== 'all' && r.category !== state.moneyCategory) return false;
    if (!moneyPeriodMatch(r.date, state.moneyPeriod)) return false;
    if (!query) return true;
    const job = jobById(r.job_id);
    return normalizeText([r.description, r.number, r.category, r.contact, r.method, r.notes, job ? job.title : '', r.client_id ? clientName(r.client_id) : ''].join(' ')).includes(query);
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

  /* Totali di ogni mese su tutte le righe filtrate, anche quelle non ancora mostrate */
  const months = new Map();
  filtered.forEach((r) => {
    const key = String(r.date || '').slice(0, 7);
    if (!months.has(key)) months.set(key, { entrata: 0, spesa: 0 });
    months.get(key)[r.kind] += r.amount;
  });
  const visible = listPage('money', [state.moneyKind, state.moneyCategory, state.moneyPeriod, query].join('|'), filtered);

  list.innerHTML = visible.map((r, i) => {
    const month = String(r.date || '').slice(0, 7);
    const monthHead = i && String(visible[i - 1].date || '').slice(0, 7) === month ? '' : moneyMonthHead(month, months.get(month));
    const job = jobById(r.job_id);
    const sign = r.kind === 'entrata' ? '+' : '−';
    /* Un acquisto di materiale non si modifica da qui: la riga non si apre */
    const title = r.description || r.category || 'Movimento';
    const opens = r.source === 'manual' ? ['edit-entry', r.id] : (r.source === 'quote' ? ['edit-quote', r.quote_id] : (r.source === 'bill' ? ['edit-purchase', r.id] : null));
    return monthHead + '<div class="payment-row money-row ' + (r.kind === 'entrata' ? 'in' : 'out') + (opens ? ' row-open' : '') + '">' +
      '<span class="m-main"><span class="m-name">' + (opens ? rowTitle(title, opens[0], opens[1]) : esc(title)) + '</span> ' +
      '<span class="m-meta">' + esc(fmtDate(r.date)) + ' · ' + esc(r.category) + (r.source === 'purchase' ? ' · Acquisto materiale' : '') + (r.contact ? ' · ' + esc(r.contact) : '') + (r.method ? ' · ' + esc(r.method) : '') + (r.client_id && clientName(r.client_id) !== r.contact ? ' · ' + esc(clientName(r.client_id)) : '') + (job ? ' · ' + esc(job.title) : '') + (r.notes ? ' · ' + esc(r.notes) : '') + '</span></span> ' +
      '<span class="m-amt">' + esc(sign + ' ' + fmtMoney(r.amount)) + '</span>' +
      (opens ? ROW_GO : '<span class="row-go"></span>') +
    '</div>';
  }).join('') + moreRowsButton('money', filtered, visible);
}

/* ---------- Clienti ---------- */
/* Conteggi di preventivi e lavori collegati, usati dalla rubrica (etichetta)
   e dalla scheda (nota "non eliminabile" e regola di eliminazione). In rubrica
   (withState false) un preventivo diventato lavoro conta solo come lavoro;
   per eliminare il cliente contano tutti. withJob sono i preventivi già
   diventati lavoro: la rubrica li prepara una volta per tutti i clienti. */
function clientLinkParts(clientId, withState, withJob = quotesWithJob()) {
  const jobs = rowsOf('jobs', 'client_id', clientId).length;
  const quotes = rowsOf('quotes', 'client_id', clientId).filter((q) => withState || !withJob.has(q.id)).length;
  const parts = [];
  const stateWord = (n) => (withState ? (n === 1 ? ' collegato' : ' collegati') : '');
  if (quotes > 0) parts.push(quotes + (quotes === 1 ? ' preventivo' : ' preventivi') + stateWord(quotes));
  if (jobs > 0) parts.push(jobs + (jobs === 1 ? ' lavoro' : ' lavori') + stateWord(jobs));
  return { jobs, quotes, blocked: jobs > 0 || quotes > 0, parts };
}

function quotesWithJob() {
  return new Set(state.quotes.filter((q) => q.job_id).map((q) => q.id));
}

/* Una riga della rubrica: toccandola si apre (o richiude) il riquadro
   con Chiama, WhatsApp e Apri la scheda. */
function clientBookItem(client, index, withJob) {
  const isOpen = state.openClientId === client.id;
  const phones = clientPhones(client);
  const phone = phones[0] || '';
  const sub = (client.kind === 'azienda' ? CLIENT_KINDS.azienda + ' · ' : '') + (phone || String(client.address || '').trim() || String(client.email || '').trim() || 'Nessun recapito');
  const links = clientLinkParts(client.id, false, withJob);
  const initial = (client.name || '?').trim().charAt(0).toUpperCase() || '?';
  const actsId = 'client-acts-' + index;
  let actions = '';
  if (isOpen) {
    const phoneActions = phone
      ? '<a class="btn ghost" href="' + esc(phoneHref(phone)) + '">' + ICONS.phone + ' Chiama</a>' +
        '<a class="btn wa" href="' + esc(whatsappHref(phone)) + '" target="_blank" rel="noopener">' + ICONS.chat + ' WhatsApp</a>'
      : '<p class="c-no-phone">Nessun telefono in scheda. Aggiungilo con Modifica.</p>';
    actions = '<div class="c-open-acts" id="' + actsId + '">' +
      phoneActions +
      '<button type="button" class="btn soft wide" data-action="open-client" data-id="' + esc(client.id) + '">Apri la scheda</button>' +
    '</div>';
  }
  return '<li class="c-item' + (isOpen ? ' open' : '') + '">' +
    '<button type="button" class="c-row" data-action="toggle-client" data-id="' + esc(client.id) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '"' + (isOpen ? ' aria-controls="' + actsId + '"' : '') + '>' +
      '<span class="c-av">' + esc(initial) + '</span>' +
      '<span class="c-main">' +
        '<span class="c-name">' + esc(client.name || 'Senza nome') + '</span>' +
        '<span class="c-sub">' + esc(sub) + '</span>' +
      '</span>' +
      (phone && client.address ? '<span class="c-addr">' + esc(client.address) + '</span>' : '') +
      (links.parts.length ? '<span class="c-tag">' + links.parts.map((part) => '<span>' + esc(part) + '</span>').join('') + '</span>' : '') +
    '</button>' +
    actions +
  '</li>';
}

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
      normalizeText(c.contact_name).includes(query) ||
      normalizeText(c.vat_number).includes(query) ||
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

  /* Un solo campo nome: la lettera e l'ordine seguono l'inizio del nome
     (senza distinguere accenti e maiuscole), senza indovinare il cognome. */
  const items = filtered.map((client) => {
    const sortKey = normalizeText(client.name || '').trim();
    const first = sortKey.charAt(0);
    return {
      client,
      sortKey,
      letter: /^[a-z]/.test(first) ? first.toUpperCase() : '#'
    };
  }).sort((a, b) =>
    a.sortKey.localeCompare(b.sortKey, 'it') ||
    String(a.client.name || '').localeCompare(String(b.client.name || ''), 'it')
  );

  let html = '';
  let letter = '';
  const withJob = quotesWithJob();
  const visible = listPage('clients', query, items, items.findIndex((item) => item.client.id === state.openClientId));
  visible.forEach((item, index) => {
    if (item.letter !== letter) {
      if (letter) html += '</ul>';
      letter = item.letter;
      html += '<h3 class="letter">' + esc(letter) + '</h3><ul class="c-list">';
    }
    html += clientBookItem(item.client, index, withJob);
  });
  if (letter) html += '</ul>';
  list.innerHTML = html + moreRowsButton('clients', items, visible);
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
    ? quotes.filter(quoteListed).map((q) =>
      '<button type="button" class="mini-row" data-action="edit-quote" data-id="' + esc(q.id) + '">' +
        '<span class="mini-main">' +
          '<span class="mini-title">Preventivo n. ' + esc(q.number || '—') + quoteVersionText(q) + '</span>' +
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
        statusBadge(jobStatus(j)) +
      '</button>'
    ).join('')
    : '<p class="mini-empty">Nessun lavoro per questo cliente.</p>';

  const apartments = state.apartments.filter((a) => a.client_id === client.id);
  const apartmentRows = apartments.length
    ? apartments.map((a) => {
      const titleLine = (a.label || '').trim() || a.address || 'Appartamento';
      const subParts = [a.kind === 'appartamento' ? '' : APARTMENT_KINDS[a.kind], a.address, a.city, a.postal_code, apartmentInside(a)].filter(Boolean).join(', ');
      const contact = [a.contact_name, a.contact_phone].filter(Boolean).join(', ');
      return '<div class="apt-row row-open">' +
        '<div>' +
          rowTitle(titleLine, 'edit-apartment', a.id) +
          (subParts && subParts !== titleLine ? '<p class="muted">' + esc(subParts) + '</p>' : '') +
          (contact ? '<p class="muted">Sul posto: ' + esc(contact) + '</p>' : '') +
          (a.notes ? '<p class="muted">' + esc(a.notes) + '</p>' : '') +
        '</div>' +
        ROW_GO +
      '</div>';
    }).join('')
    : '<p class="mini-empty">Nessun appartamento: aggiungi il primo indirizzo.</p>';

  const apartmentsPanel = '<section class="panel detail-block">' +
        '<div class="panel-head"><h3>Appartamenti (' + apartments.length + ')</h3>' +
        '<button type="button" class="btn small ghost" data-action="new-apartment-for-client" data-id="' + esc(client.id) + '">Nuovo appartamento</button></div>' +
        apartmentRows +
      '</section>';

  const deleteLinks = clientLinkParts(client.id, true);
  const deleteNote = deleteLinks.blocked
    ? 'Non eliminabile: ha ' + esc(deleteLinks.parts.join(' e ')) + '. Prima elimina lavori e preventivi collegati, poi potrai eliminarlo.'
    : 'L’operazione non si può annullare. Un cliente si può eliminare solo se non ha lavori o preventivi collegati.';
  const deletePanel =
    '<section class="panel panel-danger detail-danger">' +
      '<div class="panel-head"><h3>Eliminazione</h3></div>' +
      '<p class="detail-danger-text' + (deleteLinks.blocked ? ' is-blocked' : '') + '">' + deleteNote + '</p>' +
      '<div class="btn-row">' +
        '<button type="button" class="btn ghost danger' + (deleteLinks.blocked ? ' is-blocked' : '') + '" data-action="delete-client" data-id="' + esc(client.id) + '"' +
          (deleteLinks.blocked ? ' aria-label="Elimina cliente (non eliminabile: ha lavori o preventivi collegati)" title="Cliente con lavori o preventivi collegati: non eliminabile"' : '') +
        '>' + ICONS.trash + ' Elimina cliente</button>' +
      '</div>' +
    '</section>';

  box.innerHTML =
    '<section class="panel">' +
      '<div class="detail-head-name">' +
        '<span class="avatar avatar-lg">' + esc(initial) + '</span>' +
        '<div>' +
          '<h3 style="margin:0">' + esc(client.name) + '</h3>' +
          '<p class="muted" style="margin:2px 0 0">' +
            (CLIENT_KINDS[client.kind] || CLIENT_KINDS.privato) + ' · ' +
            quotes.length + (quotes.length === 1 ? ' preventivo' : ' preventivi') +
            ' · accettati ' + esc(fmtMoney(acceptedTotal)) +
            ' · ' + openingJobs + (openingJobs === 1 ? ' lavoro aperto' : ' lavori aperti') +
          '</p>' +
        '</div>' +
      '</div>' +
      '<div class="detail-meta">' +
        (client.kind === 'azienda' && client.vat_number ? '<p>Partita IVA ' + esc(client.vat_number) + '</p>' : '') +
        (client.kind === 'azienda' && client.contact_name ? '<p>Persona di riferimento: ' + esc(client.contact_name) + '</p>' : '') +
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
    '</div>' +
    deletePanel;
}

/* ---------- Preventivi ---------- */
function renderQuotes() {
  const list = $('#quotes-list');
  if (!list) return;

  $$('#quote-filters .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-filter') === state.quoteFilter);
  });

  const query = normalizeText(state.quoteSearch);
  const listed = state.quotes.filter(quoteListed);
  const byStatus = state.quoteFilter === 'all'
    ? listed
    : listed.filter((q) => q.status === state.quoteFilter);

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
      ? filtered.length + ' di ' + listed.length
      : listed.length + (listed.length === 1 ? ' preventivo' : ' preventivi');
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

  const visible = listPage('quotes', state.quoteFilter + '|' + query, filtered);
  list.innerHTML = visible.map((q) => {
    const righe = Array.isArray(q.lines) ? q.lines.length : 0;
    const paid = quotePaidTotal(q) + quotePaidElsewhere(q);
    const remaining = quoteDue(q);
    const accepted = q.status === 'Accettato';
    const apartment = apartmentName(q.apartment_id);
    return '<article class="quote-card row-open">' +
      '<div class="row-main">' +
        rowTitle(clientName(q.client_id), 'edit-quote', q.id) +
        '<p class="row-sub">N. ' + esc(q.number || '—') + quoteVersionText(q) + (apartment ? ' · ' + esc(apartment) : '') + ' · ' + righe + (righe === 1 ? ' riga' : ' righe') + '</p>' +
      '</div>' +
      '<p class="row-date">' + esc(fmtDate(q.date)) + '</p>' +
      '<div class="row-status">' + statusBadge(q.status) + '</div>' +
      '<div class="row-money">' +
        '<p class="quote-total">' + esc(fmtMoney(q.total)) + '</p>' +
        (accepted
          ? '<p class="row-sub">' + (remaining <= 0 && paid > 0 ? 'Pagato tutto' : 'Mancano ' + esc(fmtMoney(remaining))) + '</p>'
          : '') +
      '</div>' +
      ROW_GO +
    '</article>';
  }).join('') + moreRowsButton('quotes', filtered, visible);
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
    : state.jobs.filter((j) => jobStatus(j) === state.jobFilter);

  const filtered = query
    ? byStatus.filter((j) =>
      normalizeText([j.title, jobStatus(j), j.notes, clientName(j.client_id), apartmentText(apartmentById(j.apartment_id))].join(' ')).includes(query))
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

  const accounts = allJobAccounts();
  const visible = listPage('jobs', state.jobFilter + '|' + query, filtered);
  list.innerHTML = visible.map((j) => {
    const linkedQuote = jobQuote(j.id);
    const account = accounts.get(j.id);
    const moneyLine = [
      account.quote ? 'Preventivato ' + fmtMoney(account.quoted) + ' senza IVA' : '',
      account.spent ? 'Speso ' + fmtMoney(account.spent) : '',
      account.received ? 'Incassato ' + fmtMoney(account.received) : '',
      account.quote ? 'Margine ' + fmtMoney(account.margin) : '',
      account.left !== null ? 'Ti restano ' + fmtMoney(account.left) : ''
    ].filter(Boolean).join(' · ');
    const allIntervs = interventionsForJob(j.id);
    const doneIntervs = allIntervs.filter((i) => i.status === 'Completato').length;
    const nextInterv = nextInterventionForJob(j.id);
    const workDiff = nextInterv ? interventionDiffDays(nextInterv.date) : null;

    const apartment = apartmentName(j.apartment_id);
    let when = '<span class="row-sub">Nessun intervento</span>';
    if (nextInterv) {
      when = '<span>' + esc(fmtDate(nextInterv.date)) + (interventionHours(nextInterv) ? ' ' + esc(interventionHours(nextInterv)) : '') + '</span>' +
        (workDiff < 0 ? ' <span class="chip late">Da confermare</span>'
          : (workDiff === 0 ? ' <span class="chip ok">Oggi</span>' : ' <span class="row-sub">Prossimo intervento</span>'));
    } else if (allIntervs.length) {
      when = '<span class="row-sub">Interventi completati: ' + doneIntervs + ' su ' + allIntervs.length + '</span>';
    }

    return '<article class="job-card row-open">' +
      '<div class="row-main">' +
        rowTitle(j.title, 'edit-job', j.id) +
        '<p class="row-sub">' + esc(clientName(j.client_id)) +
          (apartment ? ' · ' + esc(apartment) : '') +
          (linkedQuote ? ' · da preventivo n. ' + esc(linkedQuote.number || '—') : '') +
          ' · aggiornato ' + esc(fmtDate(j.updated_at || j.created_at)) + '</p>' +
        (j.notes ? '<p class="job-notes">' + esc(j.notes) + '</p>' : '') +
        (moneyLine ? '<p class="row-sub">' + esc(moneyLine) + '</p>' : '') +
      '</div>' +
      '<p class="row-when">' + when + '</p>' +
      '<div class="row-status">' + statusBadge(jobStatus(j)) + '</div>' +
      ROW_GO +
    '</article>';
  }).join('') + moreRowsButton('jobs', filtered, visible);
}

/* ---------- Impostazioni ---------- */
function renderPriceItems() {
  const list = $('#price-items-list');
  if (!list) return;

  if (!state.priceItems.length) {
    list.innerHTML = '<p class="mini-empty">Listino vuoto.<br>Aggiungi la prima voce con “Nuova voce”.</p>';
    return;
  }
  const visible = listPage('prices', '', state.priceItems);
  list.innerHTML = visible.map((item) => {
    const normalized = normalizePriceItem(item);
    return '<div class="payment-row row-open">' +
      '<span class="m-main"><span class="m-name">' + rowTitle(item.description || 'Voce di listino', 'edit-price-item', item.id) + '</span>' +
      '<span class="m-meta">' + esc(fmtMoney(normalized.price)) + ' cad. · IVA ' + esc(normalized.vat) + '%' + (normalized.notes ? ' · ' + esc(normalized.notes) : '') + '</span></span>' +
      ROW_GO +
    '</div>';
  }).join('') + moreRowsButton('prices', state.priceItems, visible);
}

function renderSettingsInfo() {
  const box = $('#connection-info');
  if (!box) return;

  const account = state.user && state.user.email ? state.user.email : '—';
  const trial = getTrialInfo();
  const planLabel = trial.daysTotal <= 0
    ? 'Gratuito (nessuna scadenza)'
    : (trial.expired
      ? 'Prova gratuita terminata'
      : 'Prova gratuita · ' + trial.daysLeft + ' giorni rimasti su ' + trial.daysTotal);

  box.innerHTML =
    '<div class="connection-line"><span>Modalità</span><strong>Supabase (online)</strong></div>' +
    '<div class="connection-line"><span>Piano</span><strong>' + esc(planLabel) + '</strong></div>' +
    '<div class="connection-line"><span>Account</span><strong>' + esc(account) + '</strong></div>' +
    '<div class="connection-line"><span>Dove sono i dati</span><strong>Sincronizzati online</strong></div>' +
    '<div class="connection-line"><span>Database</span><strong>' + (getConfig() ? 'Collegato' : 'Non configurato') + '</strong></div>';

  renderSampleDataPanel();
}

function renderSampleDataPanel() {
  const status = $('#sample-data-status');
  const loadBtn = $('#btn-load-sample');
  const deleteBtn = $('#btn-delete-sample');
  if (!status && !loadBtn && !deleteBtn) return;

  const summary = sampleDataSummary();
  const hasSamples = summary.total > 0;
  const busy = state.sampleBusy === true;

  if (status) {
    status.textContent = hasSamples
      ? 'Dati di esempio presenti: ' + summary.clients + ' clienti, ' + summary.apartments + ' appartamenti, ' +
        summary.quotes + ' preventivi, ' + summary.jobs + ' lavori e altro ancora.'
      : 'Nessun dato di esempio nell’account.';
    status.classList.toggle('has-data', hasSamples);
  }
  if (loadBtn) loadBtn.disabled = busy || hasSamples;
  if (deleteBtn) deleteBtn.disabled = busy || !hasSamples;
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

  const delBtn = $('#btn-delete-account');
  const delDesc = $('#delete-account-desc');
  if (delBtn && delDesc) {
    delBtn.textContent = 'Elimina il mio account';
    delDesc.textContent = 'Elimina il tuo account e tutti i dati collegati. Scarica prima il backup da “I tuoi dati”: l’operazione è irreversibile.';
  }
}

