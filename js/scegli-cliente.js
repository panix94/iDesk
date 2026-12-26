/* ============================================================
   iDesk — Scelta del cliente con la ricerca
   ------------------------------------------------------------
   Richiesta dell'utente del 26 dicembre 2026: niente elenco unico, e una
   ricerca in tutti i moduli. La <select> resta nel modulo, nascosta, e tiene
   il valore: chi salva legge sempre quella. Qui sopra c'è quello che si vede.
   ============================================================ */

'use strict';

const PICK_MAX = 6;

/* Dove il cliente si può anche non dire: le due scelte, separate */
const PICK_CHOICES = {
  'income-client': ['Un cliente', 'Nessun cliente'],
  'expense-client': ['Un cliente', 'La mia attività'],
  'movement-client': ['Un cliente', 'Nessuno in particolare'],
  'intervention-client': ['Un cliente', 'Tutti i clienti']
};

const pickBox = (select) => $('#' + select.id + '-pick');

function buildClientPick(select) {
  const box = document.createElement('div');
  box.id = select.id + '-pick';
  box.className = 'client-pick';
  select.classList.add('pick-source');
  select.tabIndex = -1;
  select.after(box);
  const label = select.closest('.field').querySelector('label');
  label.htmlFor = select.id + '-search';
  box.addEventListener('input', () => renderPickResults(select));
  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.target.type !== 'search') return;
    /* Invio sceglie il primo trovato, non manda avanti il modulo */
    event.preventDefault();
    const first = box.querySelector('[data-pick-client]');
    if (first && event.target.value.trim()) first.click();
  });
  box.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || select.disabled) return;
    const error = select.closest('form').querySelector('.form-error');
    if (error) error.hidden = true;
    if (button.dataset.pickClient) pickClient(select, button.dataset.pickClient);
    else if (button.dataset.pickMode === 'none') pickClient(select, '');
    else {
      select.dataset.pick = 'search';
      renderClientPick(select);
      box.querySelector('[type="search"]').focus();
    }
  });
}

function pickClient(select, id) {
  const changed = select.value !== id;
  /* Arrivato con «Aggiorna i dati» a modulo già aperto */
  if (id && ![...select.options].some((o) => o.value === id)) select.add(new Option(clientName(id), id));
  select.value = id;
  select.dataset.pick = id ? 'client' : 'none';
  if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
  renderClientPick(select);
  const next = pickBox(select).querySelector('button');
  if (next) next.focus();
}

/* mode: 'client' = si vede il cliente scelto, 'search' = si cerca, 'none' = nessun cliente */
function renderClientPick(select) {
  if (!pickBox(select)) buildClientPick(select);
  const box = pickBox(select);
  const client = clientById(select.value);
  const choices = PICK_CHOICES[select.id];
  let mode = select.dataset.pick;
  if (mode === 'none' && (client || !choices)) mode = client ? 'client' : 'search';
  if (mode === 'client' && !client) mode = 'search';
  if (select.disabled) mode = 'client';
  select.dataset.pick = mode;
  box.innerHTML = (choices && !select.disabled ? '<div class="pick-modes" role="group" aria-label="Per chi">' +
      choices.map((label, i) => '<button type="button" data-pick-mode="' + (i ? 'none' : 'client') + '" aria-pressed="' + ((mode === 'none') === (i === 1)) + '">' + esc(label) + '</button>').join('') + '</div>' : '') +
    (mode === 'client' ? '<div class="pick-chosen"><p><span class="view-name">' + esc(client ? client.name : 'Nessun cliente') + '</span> <span class="row-sub">' + esc(client ? pickDetail(client) : '') + '</span></p>' +
      (select.disabled ? '' : '<button type="button" class="btn small ghost" data-pick-mode="client">Cambia</button>') + '</div>' : '') +
    (mode === 'search' && client ? '<p class="row-sub">Adesso: ' + esc(client.name) + '</p>' : '') +
    (mode === 'search' ? '<input type="search" id="' + select.id + '-search" autocomplete="off" placeholder="Nome, telefono o indirizzo…">' +
      '<div class="pick-results" aria-live="polite"></div>' : '');
  if (mode === 'search') renderPickResults(select);
}

function pickDetail(client) {
  return [client.kind === 'azienda' ? CLIENT_KINDS.azienda : '', clientPrimaryPhone(client), client.address].filter(Boolean).join(' · ');
}

/* Gli ultimi con un preventivo, un lavoro o appena aggiunti */
function recentClients() {
  const last = new Map(state.clients.map((c) => [c.id, String(c.created_at || '')]));
  [state.quotes, state.jobs].forEach((rows) => rows.forEach((row) => {
    const when = String(row.created_at || '');
    if (last.has(row.client_id) && when > last.get(row.client_id)) last.set(row.client_id, when);
  }));
  return state.clients.slice().sort((a, b) => last.get(b.id).localeCompare(last.get(a.id)) || a.name.localeCompare(b.name, 'it'));
}

/* Ogni parola scritta deve trovarsi nel cliente o in un suo appartamento.
   Prima chi comincia così, poi chi ha il nome che corrisponde, poi gli altri. */
function findClients(query) {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  const digits = /^[\d\s+()./-]+$/.test(query) ? query.replace(/\D/g, '') : '';
  const homes = new Map();
  state.apartments.forEach((a) => homes.set(a.client_id, (homes.get(a.client_id) || '') + ' ' + apartmentText(a)));
  const found = [];
  state.clients.forEach((c) => {
    const name = normalizeText(c.name);
    const all = name + ' ' + normalizeText([clientPhones(c).join(' '), query.includes('@') ? c.email : String(c.email || '').split('@')[0], c.address, c.contact_name, c.vat_number, homes.get(c.id)].filter(Boolean).join(' '));
    const byPhone = digits.length > 2 && clientPhones(c).some((phone) => phone.replace(/\D/g, '').includes(digits));
    if (!byPhone && !words.every((word) => all.includes(word))) return;
    found.push({ c, rank: name.startsWith(words[0]) ? 0 : (words.every((word) => name.includes(word)) ? 1 : 2) });
  });
  return found.sort((a, b) => a.rank - b.rank || a.c.name.localeCompare(b.c.name, 'it')).map((f) => f.c);
}

function renderPickResults(select) {
  const box = pickBox(select);
  const query = box.querySelector('[type="search"]').value.trim();
  const list = query ? findClients(query) : recentClients();
  const more = list.length - PICK_MAX;
  box.querySelector('.pick-results').innerHTML = !state.clients.length ? '<p class="row-sub">Non hai ancora clienti in rubrica.</p>'
    : (!list.length ? '<p class="row-sub">Nessun cliente trovato con «' + esc(query) + '».</p>'
      : (query ? '' : '<p class="row-sub">Ultimi usati</p>') + list.slice(0, PICK_MAX).map((c) =>
        '<button type="button" class="search-hit" data-pick-client="' + esc(c.id) + '"><span class="view-name">' + esc(c.name) + '</span> <span class="row-sub">' + esc(pickDetail(c)) + '</span></button>').join('') +
        (more > 0 ? '<p class="row-sub">' + (more === 1 ? 'E un altro' : 'E altri ' + more) + (query ? ': scrivi qualche lettera in più.' : ': cercali per nome.') + '</p>' : ''));
}

/* Ha scritto un nome senza toccare il risultato: resterebbe il cliente di prima.
   Vale per Avanti e per Salva. */
function clientSearchError(box) {
  const typed = box && box.querySelector('.client-pick [type="search"]');
  return typed && typed.value.trim() ? 'Tocca il cliente giusto nell’elenco, oppure cancella quello che hai scritto nella ricerca.' : '';
}

/* Ha toccato «Un cliente» senza dire quale */
function clientPickError(step) {
  const select = step && step.querySelector('select.pick-source');
  if (clientSearchError(step)) return clientSearchError(step);
  const choices = select && PICK_CHOICES[select.id];
  return choices && !select.value && select.dataset.pick !== 'none' ? 'Scegli il cliente dall’elenco, oppure tocca «' + choices[1] + '».' : '';
}

/* Il modulo cambia card, o qualcuno ha scritto il valore: si ridisegna */
function refreshClientPicks(form) {
  form.querySelectorAll('select.pick-source').forEach((select) => {
    if (select.value) select.dataset.pick = 'client';
    renderClientPick(select);
  });
}
