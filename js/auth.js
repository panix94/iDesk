/* ============================================================
   iDesk — Passaggio schermate, ingresso, accessi e avvio
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ---------- Passaggio tra le schermate ---------- */
function showScreen(name) {
  $('#splash').hidden = name !== 'splash';
  $('#app').hidden = name !== 'app';
  $('#auth-screen').hidden = name !== 'auth';
  window.scrollTo({ top: 0 });
  /* La barra del telefono si misura solo a schermata visibile */
  if (name === 'app' && typeof positionBottomMenu === 'function') {
    requestAnimationFrame(() => positionBottomMenu(false));
  }
}

function hideAuthMessages() {
  $('#auth-error').hidden = true;
  $('#auth-info').hidden = true;
}

function showAuth(notice = '') {
  showScreen('auth');
  const el = $('#auth-notice');
  if (notice) {
    el.innerHTML = notice;
    el.hidden = false;
  } else if (!getConfig()) {
    el.innerHTML = 'Il database non è configurato. Contatta l’amministratore dell’app oppure usa la <strong>Prova locale</strong>.';
    el.hidden = false;
  } else {
    el.hidden = true;
  }
  hideAuthMessages();
  const pass = $('#auth-password');
  if (pass) pass.value = '';
  setAuthTab('login');
  applySignupVisibility();
}

function setAuthTab(tab) {
  state.authTab = tab;
  $$('[data-auth-tab]').forEach((b) => {
    const on = b.getAttribute('data-auth-tab') === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const submit = $('#auth-submit');
  if (submit) submit.textContent = tab === 'login' ? 'Accedi' : 'Crea account';
  const pass = $('#auth-password');
  if (pass) pass.setAttribute('autocomplete', tab === 'login' ? 'current-password' : 'new-password');
  hideAuthMessages();
}

function authError(msg) {
  const el = $('#auth-error');
  el.textContent = msg;
  el.hidden = false;
  $('#auth-info').hidden = true;
}

/* ---------- Entrare nell'app ---------- */
async function enterLocal(showMessage = true) {
  state.mode = 'local';
  state.user = null;
  state.supa = null;
  state.profile = loadBusinessProfile();
  try {
    if (!localStorage.getItem(LS.trial)) {
      localStorage.setItem(LS.trial, new Date().toISOString());
    }
  } catch (e) { /* niente: la prova locale funziona comunque */ }
  localStorage.setItem(LS.mode, 'local');

  try {
    await Store.loadAll();
  } catch (err) {
    console.error(err);
  }

  renderAll();
  showScreen('app');
  showView('dashboard');
  updateModeUI();

  if (showMessage) toast('Prova locale attiva: i dati restano su questo dispositivo.', 'success');
}

async function enterCloud() {
  state.mode = 'cloud';
  localStorage.removeItem(LS.mode);

  const meta = state.user && state.user.user_metadata ? state.user.user_metadata : {};
  profileFromMeta(meta);

  if (meta.trial_started_at) {
    state.trialStartedAt = String(meta.trial_started_at);
  } else {
    state.trialStartedAt = new Date().toISOString();
    if (state.supa) {
      try {
        await state.supa.auth.updateUser({ data: { trial_started_at: state.trialStartedAt } });
      } catch (e) { /* non blocco l'ingresso per un dettaglio */ }
    }
  }

  const cfgNow = getConfig();
  if (cfgNow && cfgNow.enforceTrial && getTrialInfo().expired) {
    try { await state.supa.auth.signOut(); } catch (e) { /* esco comunque */ }
    state.mode = null;
    state.user = null;
    showAuth('Il periodo di prova gratuito è terminato. Contatta l’assistenza per continuare a usare iDesk.');
    return;
  }

  try {
    await Store.loadAll();
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  }

  renderAll();
  showScreen('app');
  showView('dashboard');
  updateModeUI();
}

async function loadAndRender() {
  try {
    await Store.loadAll();
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  }
  renderAll();
}

/* ---------- Uscire ---------- */
async function logout() {
  const ok = await askConfirm({
    title: 'Vuoi uscire?',
    message: 'Potrai rientrare quando vuoi con la tua email e la tua password.',
    confirmLabel: 'Esci',
    danger: false
  });
  if (!ok) return;

  if (state.mode === 'cloud' && state.supa) {
    try { await state.supa.auth.signOut(); } catch (e) { /* niente: esco comunque */ }
  }

  localStorage.removeItem(LS.mode);
  state.mode = null;
  state.user = null;
  state.clients = [];
  state.quotes = [];
  state.jobs = [];
  state.apartments = [];
  showAuth();
}

/* ---------- Accesso con email e password ---------- */
async function handleAuthSubmit(event) {
  event.preventDefault();
  hideAuthMessages();

  const email = $('#auth-email').value.trim();
  const password = $('#auth-password').value;

  if (!email || !password) { authError('Scrivi la tua email e la tua password.'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { authError('Scrivi un indirizzo email valido, per esempio nome@esempio.it.'); return; }
  if (password.length < 6) { authError('La password deve avere almeno 6 caratteri.'); return; }

  if (!state.supa) {
    const cfg = getConfig();
    if (!cfg) {
      authError('Il collegamento al database non è configurato. Contatta l’amministratore oppure usa la Prova locale.');
      return;
    }
    if (!window.supabase) {
      authError('La libreria Supabase non si è caricata. Controlla la connessione e ricarica la pagina.');
      return;
    }
    try {
      state.supa = window.supabase.createClient(cfg.url, cfg.key);
      watchPasswordRecovery();
    } catch (err) {
      console.error(err);
      authError('Non riesco a collegarmi al database. Controlla la connessione e ricarica la pagina.');
      return;
    }
  }

  const btn = $('#auth-submit');
  btn.disabled = true;
  btn.textContent = 'Attendo…';

  try {
    if (state.authTab === 'login') {
      const { data, error } = await state.supa.auth.signInWithPassword({ email, password });
      if (error) throw error;
      state.user = data.user;
      $('#auth-password').value = '';
      await enterCloud();
    } else {
      const { data, error } = await state.supa.auth.signUp({ email, password });
      if (error) throw error;

      if (data.session) {
        state.user = data.user;
        $('#auth-password').value = '';
        await enterCloud();
      } else {
        $('#auth-password').value = '';
        $('#auth-info').textContent = 'Account creato! Controlla la tua email e clicca il link di conferma, poi torna qui ad accedere.';
        $('#auth-info').hidden = false;
        setAuthTab('login');
        $('#auth-info').hidden = false;
      }
    }
  } catch (err) {
    authError(friendlyAuthError(err));
  } finally {
    btn.disabled = false;
    btn.textContent = state.authTab === 'login' ? 'Accedi' : 'Crea account';
  }
}

/* ---------- Dati dell'attività ---------- */
async function saveBusinessProfile(profile) {
  const incoming = profile || {};
  const vat = Number(incoming.defaultVat);
  state.profile = {
    ...emptyBusinessProfile(),
    name: String(incoming.name || '').trim(),
    phone: String(incoming.phone || '').trim(),
    address: String(incoming.address || '').trim(),
    vatNumber: String(incoming.vatNumber || '').trim(),
    email: String(incoming.email || '').trim(),
    defaultVat: Number.isFinite(vat) ? vat : 22,
    quotePrefix: String(incoming.quotePrefix || '').trim(),
    logo: safeLogoSrc(incoming.logo || '')
  };
  persistBusinessLocal();

  if (state.mode === 'cloud' && state.supa) {
    const { error } = await state.supa.auth.updateUser({
      data: {
        business_name: state.profile.name,
        business_profile: state.profile
      }
    });
    if (error) throw error;
  }

  renderDashboard();
  fillSettingsForms();
}

/* Vecchio nome usato in precedenza: resta come scorciatoia. */
async function saveBusinessName(name) {
  return saveBusinessProfile({
    ...(state.profile || emptyBusinessProfile()),
    name: String(name || '').trim()
  });
}

/* ---------- Esportazione dei dati (backup) ---------- */
function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}

function toCsv(rows, headers) {
  const lines = [headers.map((h) => csvCell(h.label)).join(';')];
  rows.forEach((row) => {
    lines.push(headers.map((h) => csvCell(row[h.key])).join(';'));
  });
  return '\ufeff' + lines.join('\r\n');
}

function exportData(kind) {
  const today = todayISO();

  if (kind === 'json') {
    const backup = {
      app: 'iDesk',
      version: 2,
      exported_at: new Date().toISOString(),
      profile: state.profile || emptyBusinessProfile(),
      clients: state.clients,
      apartments: state.apartments,
      quotes: state.quotes,
      jobs: state.jobs,
      interventions: state.interventions,
      entries: state.entries,
      materials: state.materials,
      materialMovements: state.materialMovements,
      priceItems: state.priceItems
    };
    downloadFile('idesk-backup-' + today + '.json', JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
    toast('Backup scaricato.', 'success');
    return;
  }

  if (kind === 'clients') {
    const rows = state.clients.map((c) => ({ ...c, telefoni: clientPhones(c).join(' | ') }));
    const csv = toCsv(rows, [
      { key: 'name', label: 'Nome' },
      { key: 'phone', label: 'Telefono' },
      { key: 'telefoni', label: 'Telefoni (tutti)' },
      { key: 'email', label: 'Email' },
      { key: 'address', label: 'Indirizzo' },
      { key: 'notes', label: 'Note' },
      { key: 'created_at', label: 'Creato il' }
    ]);
    downloadFile('idesk-clienti-' + today + '.csv', csv, 'text/csv;charset=utf-8');
    toast('File clienti scaricato.', 'success');
    return;
  }

  if (kind === 'quotes') {
    const rows = state.quotes.map((q) => ({
      ...q,
      cliente: clientName(q.client_id),
      righe: (Array.isArray(q.lines) ? q.lines : [])
        .map((l) => [l.description || '', l.qty, l.price, l.vat].join(' x '))
        .join(' | ')
    }));
    const csv = toCsv(rows, [
      { key: 'number', label: 'Numero' },
      { key: 'date', label: 'Data' },
      { key: 'cliente', label: 'Cliente' },
      { key: 'status', label: 'Stato' },
      { key: 'subtotal', label: 'Subtotale' },
      { key: 'vat_total', label: 'IVA' },
      { key: 'total', label: 'Totale' },
      { key: 'notes', label: 'Note' },
      { key: 'righe', label: 'Righe' }
    ]);
    downloadFile('idesk-preventivi-' + today + '.csv', csv, 'text/csv;charset=utf-8');
    toast('File preventivi scaricato.', 'success');
    return;
  }

  if (kind === 'jobs') {
    const rows = state.jobs.map((j) => ({ ...j, cliente: clientName(j.client_id) }));
    const csv = toCsv(rows, [
      { key: 'title', label: 'Titolo' },
      { key: 'cliente', label: 'Cliente' },
      { key: 'status', label: 'Stato' },
      { key: 'notes', label: 'Note' },
      { key: 'created_at', label: 'Creato il' },
      { key: 'updated_at', label: 'Aggiornato il' }
    ]);
    downloadFile('idesk-lavori-' + today + '.csv', csv, 'text/csv;charset=utf-8');
    toast('File lavori scaricato.', 'success');
  }
}


/* ---------- Importazione di un backup (ripristino) ---------- */
async function importBackupData(data) {
  const asArray = (v) => (Array.isArray(v) ? v : []);
  const clients = asArray(data.clients);
  const apartments = asArray(data.apartments);
  const quotes = asArray(data.quotes);
  const jobs = asArray(data.jobs);
  const interventions = asArray(data.interventions);
  const entries = asArray(data.entries);
  const materials = asArray(data.materials);
  const movements = asArray(data.materialMovements);
  const priceItems = asArray(data.priceItems);

  const clientMap = new Map();
  const apartmentMap = new Map();
  const quoteMap = new Map();
  const jobMap = new Map();
  const materialMap = new Map();
  const counts = { clients: 0, apartments: 0, quotes: 0, jobs: 0, interventions: 0, entries: 0, materials: 0, movements: 0, priceItems: 0 };

  for (const c of clients) {
    const beforeIds = new Set(state.clients.map((x) => x.id));
    const importedPhones = (Array.isArray(c.phones) ? c.phones.map((p) => String(p || '').trim()).filter(Boolean) : []);
    if (!importedPhones.length && String(c.phone || '').trim()) importedPhones.push(String(c.phone).trim());
    await Store.saveClient({
      id: null,
      name: String(c.name || '').trim() || 'Cliente importato',
      phone: importedPhones[0] || '',
      phones: importedPhones,
      email: String(c.email || '').trim(),
      address: String(c.address || '').trim(),
      notes: String(c.notes || '').trim()
    });
    const created = state.clients.find((x) => !beforeIds.has(x.id));
    if (created) { clientMap.set(c.id, created.id); counts.clients++; }
  }

  for (const a of apartments) {
    const newClientId = clientMap.get(a.client_id);
    if (!newClientId) continue;
    const beforeIds = new Set(state.apartments.map((x) => x.id));
    await Store.saveApartment({
      id: null,
      client_id: newClientId,
      label: String(a.label || '').trim(),
      address: String(a.address || '').trim(),
      city: String(a.city || '').trim(),
      postal_code: String(a.postal_code || '').trim(),
      lat: a.lat, lng: a.lng,
      verified: a.verified === true,
      source: String(a.source || '').trim(),
      notes: String(a.notes || '').trim()
    });
    const created = state.apartments.find((x) => !beforeIds.has(x.id));
    if (created) { apartmentMap.set(a.id, created.id); counts.apartments++; }
  }

  for (const q of quotes) {
    const lines = (Array.isArray(q.lines) ? q.lines : []).map((l) => ({
      description: String(l.description || '').trim(),
      qty: Math.max(0, Number(l.qty) || 0),
      price: Math.max(0, Number(l.price) || 0),
      vat: Math.min(100, Math.max(0, Number(l.vat) || 0))
    })).filter((l) => l.description || l.qty > 0 || l.price > 0);
    const totals = calculateTotals(lines);
    const beforeIds = new Set(state.quotes.map((x) => x.id));
    await Store.saveQuote({
      id: null,
      client_id: clientMap.get(q.client_id) || null,
      apartment_id: apartmentMap.get(q.apartment_id) || null,
      number: String(q.number || '').trim(),
      date: String(q.date || '').slice(0, 10) || todayISO(),
      status: ['Bozza', 'Inviato', 'Accettato', 'Rifiutato'].includes(q.status) ? q.status : 'Bozza',
      lines,
      subtotal: totals.subtotal,
      vat_total: totals.vatTotal,
      total: totals.total,
      payments: normalizePayments(q.payments),
      notes: String(q.notes || '').trim()
    });
    const created = state.quotes.find((x) => !beforeIds.has(x.id));
    if (created) { quoteMap.set(q.id, created.id); counts.quotes++; }
  }

  for (const j of jobs) {
    const beforeIds = new Set(state.jobs.map((x) => x.id));
    await Store.saveJob({
      id: null,
      client_id: clientMap.get(j.client_id) || null,
      apartment_id: apartmentMap.get(j.apartment_id) || null,
      quote_id: quoteMap.get(j.quote_id) || null,
      photos: normalizePhotos(j.photos),
      work_date: String(j.work_date || '').slice(0, 10) || null,
      title: String(j.title || '').trim() || 'Lavoro importato',
      status: ['Da iniziare', 'In corso', 'Completato'].includes(j.status) ? j.status : 'Da iniziare',
      notes: String(j.notes || '').trim()
    });
    const created = state.jobs.find((x) => !beforeIds.has(x.id));
    if (created) { jobMap.set(j.id, created.id); counts.jobs++; }
  }

  for (const i of interventions) {
    const newJobId = jobMap.get(i.job_id);
    if (!newJobId) continue;
    await Store.insertInterventionRecord({
      ...normalizeIntervention(i),
      job_id: newJobId
    });
    counts.interventions++;
  }

  for (const m of materials) {
    const beforeIds = new Set(state.materials.map((x) => x.id));
    await Store.saveMaterial({
      id: null,
      name: String(m.name || '').trim() || 'Materiale importato',
      unit: String(m.unit || 'pz').trim() || 'pz',
      quantity: Number(m.quantity) || 0,
      unit_cost: Number(m.unit_cost) || 0,
      supplier: String(m.supplier || '').trim(),
      reorder_level: Number(m.reorder_level) || 0,
      notes: String(m.notes || '').trim()
    });
    const created = state.materials.find((x) => !beforeIds.has(x.id));
    if (created) { materialMap.set(m.id, created.id); counts.materials++; }
  }

  for (const mv of movements) {
    const newMaterialId = materialMap.get(mv.material_id);
    if (!newMaterialId) continue;
    await Store.insertMovementRecord({
      material_id: newMaterialId,
      job_id: jobMap.get(mv.job_id) || null,
      kind: mv.kind,
      quantity: Number(mv.quantity) || 0,
      unit_cost: Number(mv.unit_cost) || 0,
      date: String(mv.date || '').slice(0, 10) || todayISO(),
      supplier: String(mv.supplier || '').trim(),
      notes: String(mv.notes || '').trim()
    });
    counts.movements++;
  }

  for (const e of entries) {
    const normalized = normalizeEntry(e);
    await Store.saveEntry({
      ...normalized,
      id: null,
      job_id: jobMap.get(normalized.job_id) || null,
      quote_id: quoteMap.get(normalized.quote_id) || null
    });
    counts.entries++;
  }

  for (const p of priceItems) {
    await Store.savePriceItem({ ...normalizePriceItem(p), id: null });
    counts.priceItems++;
  }

  if (data.profile && (data.profile.name || data.profile.vatNumber)) {
    await saveBusinessProfile(data.profile);
  }

  return counts;
}

async function handleImportBackupFile(file) {
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (err) {
    toast('Il file non è un backup leggibile: scegli il file JSON scaricato da iDesk.', 'error');
    return;
  }
  if (!data || data.app !== 'iDesk') {
    toast('Questo file non è un backup di iDesk.', 'error');
    return;
  }

  const countOf = (key) => (Array.isArray(data[key]) ? data[key].length : 0);
  const summary =
    countOf('clients') + ' clienti, ' +
    countOf('quotes') + ' preventivi, ' +
    countOf('jobs') + ' lavori, ' +
    countOf('interventions') + ' interventi, ' +
    countOf('materials') + ' materiali, ' +
    countOf('entries') + ' registrazioni soldi, ' +
    countOf('priceItems') + ' voci di listino. ' +
    'I dati saranno aggiunti a quelli che hai già (niente viene cancellato) e i collegamenti saranno ricostruiti. ' +
    'I dati attività del file sostituiranno quelli attuali. Continuare?';

  const ok = await askConfirm({
    title: 'Importare il backup?',
    message: summary,
    confirmLabel: 'Importa',
    danger: false
  });
  if (!ok) return;

  try {
    const counts = await importBackupData(data);
    renderAll();
    toast('Backup importato: ' + counts.clients + ' clienti, ' + counts.quotes + ' preventivi, ' + counts.jobs + ' lavori, ' + counts.interventions + ' interventi, ' + counts.materials + ' materiali aggiunti.', 'success');
  } catch (err) {
    console.error(err);
    toast('Importazione non riuscita: ' + (err.message || 'riprova con un altro file.'), 'error');
  }
}

/* ---------- Recupero password ---------- */
function ensureSupaClient() {
  if (state.supa) return state.supa;

  const cfg = getConfig();
  if (!cfg || !window.supabase) return null;

  state.supa = window.supabase.createClient(cfg.url, cfg.key);
  watchPasswordRecovery();
  return state.supa;
}

function watchPasswordRecovery() {
  if (!state.supa || state._recoveryWatching) return;
  state._recoveryWatching = true;

  try {
    state.supa.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        openModal('reset-password-modal');
      }
    });
  } catch (e) {
    state._recoveryWatching = false;
  }
}

async function handleForgotSubmit(event) {
  event.preventDefault();

  const errorEl = $('#forgot-error');
  const messageEl = $('#forgot-message');
  errorEl.hidden = true;
  messageEl.hidden = true;

  const email = $('#forgot-email').value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errorEl.textContent = 'Scrivi un indirizzo email valido, per esempio nome@esempio.it.';
    errorEl.hidden = false;
    return;
  }

  const supa = ensureSupaClient();
  if (!supa) {
    errorEl.textContent = 'Non riesco a collegarmi al database. Controlla la connessione e ricarica la pagina.';
    errorEl.hidden = false;
    return;
  }

  const btn = $('#forgot-submit');
  btn.disabled = true;
  btn.textContent = 'Invio…';

  try {
    const redirectTo = window.location.href.split('#')[0];
    const { error } = await supa.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;

    messageEl.textContent = 'Se l’email è registrata, ti abbiamo inviato un link per scegliere una nuova password. Controlla anche la cartella spam.';
    messageEl.hidden = false;
  } catch (err) {
    console.error(err);
    errorEl.textContent = friendlyAuthError(err);
    errorEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Invia link';
  }
}

async function handleResetPasswordSubmit(event) {
  event.preventDefault();

  const errorEl = $('#reset-password-error');
  errorEl.hidden = true;

  const password = $('#reset-password').value;
  const confirm = $('#reset-password-confirm').value;

  if (password.length < 6) {
    errorEl.textContent = 'La password deve avere almeno 6 caratteri.';
    errorEl.hidden = false;
    return;
  }
  if (password !== confirm) {
    errorEl.textContent = 'Le due password non coincidono.';
    errorEl.hidden = false;
    return;
  }

  const supa = ensureSupaClient();
  if (!supa) {
    errorEl.textContent = 'Non riesco a collegarmi al database. Controlla la connessione e ricarica la pagina.';
    errorEl.hidden = false;
    return;
  }

  const btn = $('#reset-password-submit');
  btn.disabled = true;
  btn.textContent = 'Salvataggio…';

  try {
    const { error } = await supa.auth.updateUser({ password });
    if (error) throw error;

    closeModal($('#reset-password-modal'));
    $('#reset-password').value = '';
    $('#reset-password-confirm').value = '';
    toast('Password aggiornata. Ora puoi accedere con la nuova password.', 'success');

    const { data } = await supa.auth.getSession();
    if (data && data.session && data.session.user) {
      state.user = data.session.user;
      await enterCloud();
    } else {
      showAuth();
    }
  } catch (err) {
    // Stessa password dell'attuale: rifiuto previsto, non un errore di sistema
    if (!isSamePasswordError(err)) console.error(err);
    errorEl.textContent = friendlyAuthError(err);
    errorEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salva password';
  }
}

/* ---------- Eliminare account e dati ---------- */
async function deleteAccount() {
  const isLocal = state.mode === 'local';

  const ok = await askConfirm({
    title: isLocal ? 'Cancella i dati di prova?' : 'Eliminare account e dati?',
    message: isLocal
      ? 'Tutti i clienti, i preventivi e i lavori di prova salvati su questo dispositivo verranno cancellati. Operazione irreversibile.'
      : 'Il tuo account e tutti i dati collegati (clienti, preventivi, lavori) verranno eliminati in modo irreversibile. Ti consigliamo prima di scaricare il backup da “I tuoi dati”. Continuare?',
    confirmLabel: isLocal ? 'Cancella tutto' : 'Elimina tutto',
    danger: true
  });
  if (!ok) return;

  if (isLocal) {
    try {
      localStorage.removeItem(LS.local);
      localStorage.removeItem(LS.business);
      localStorage.removeItem('idesk_business_name');
      localStorage.removeItem(LS.mode);
    } catch (e) { /* niente: ho comunque lo stato in memoria */ }

    state.clients = [];
    state.quotes = [];
    state.jobs = [];
  state.apartments = [];
    state.profile = emptyBusinessProfile();
    logoDraft = undefined;
    state.mode = null;
    state.user = null;
    showAuth();
    toast('Dati di prova cancellati.', 'success');
    return;
  }

  const supa = ensureSupaClient();
  if (!supa) {
    toast('Non riesco a collegarmi al database. Riprova tra un momento.', 'error');
    return;
  }

  try {
    const { error } = await supa.rpc('delete_my_account');
    if (error) throw error;

    try { await supa.auth.signOut(); } catch (e) { /* la sessione era già dell’utente eliminato */ }

    state.clients = [];
    state.quotes = [];
    state.jobs = [];
  state.apartments = [];
    state.profile = emptyBusinessProfile();
    logoDraft = undefined;
    state.mode = null;
    state.user = null;
    showAuth();
    toast('Account eliminato.', 'success');
  } catch (err) {
    console.error(err);
    const msg = String((err && err.message) || '').toLowerCase();
    if (msg.includes('function') || msg.includes('schema') || msg.includes('does not exist') || msg.includes('404') || msg.includes('could not find')) {
      toast('La cancellazione automatica non è ancora attiva sul server: nessun dato è stato toccato. Contatta l’amministratore.', 'error');
    } else {
      toast(friendlyError(err), 'error');
    }
  }
}

/* ---------- Stato grafico della modalità ---------- */
function updateModeUI() {
  const isLocal = state.mode === 'local';
  $('#mode-pill').hidden = !isLocal;
  $('#side-mode').textContent = isLocal ? 'Dati su questo dispositivo' : 'Dati sincronizzati online';

  const name = state.user && state.user.email ? state.user.email : 'Prova locale';
  $('#side-user-name').textContent = name;
  $('#side-user-name').title = name;
  $('#side-avatar').textContent = (name[0] || 'i').toUpperCase();

  const trialPill = $('#trial-pill');
  if (trialPill) {
    if (isLocal) {
      trialPill.hidden = true;
    } else {
      const trial = getTrialInfo();
      trialPill.hidden = trial.daysTotal <= 0;
      trialPill.textContent = trial.expired ? 'Prova terminata' : 'Prova: ' + trial.daysLeft + ' giorni';
      trialPill.classList.toggle('warn', trial.expired || trial.daysLeft <= 3);
    }
  }
}

/* ---------- Installazione come app ---------- */
function setupInstallPrompt() {
  const btn = $('#btn-install');
  if (!btn) return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.installPrompt = event;
    btn.hidden = false;
  });

  btn.addEventListener('click', async () => {
    if (!state.installPrompt) return;
    state.installPrompt.prompt();
    try { await state.installPrompt.userChoice; } catch (e) { /* ignorato */ }
    state.installPrompt = null;
    btn.hidden = true;
  });

  window.addEventListener('appinstalled', () => {
    state.installPrompt = null;
    btn.hidden = true;
    toast('iDesk installata! La trovi tra le tue app.', 'success');
  });
}

/* ---------- Service worker (per installare l'app) ---------- */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!location.protocol.startsWith('http')) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js').catch((err) => {
      console.warn('Service worker non attivo:', err);
    });
  });
}

/* ---------- Avvio ---------- */
async function boot() {
  hydrateIcons();
  renderBottomMenu();
  registerServiceWorker();
  setupInstallPrompt();
  bindEvents();
  applySignupVisibility();

  const localMode = localStorage.getItem(LS.mode) === 'local';
  const cfg = getConfig();

  if (localMode) {
    await enterLocal(false);
    return;
  }

  if (cfg) {
    if (!window.supabase) {
      showAuth('La libreria Supabase non si è caricata. Controlla la connessione e ricarica la pagina, oppure usa la Prova locale.');
      return;
    }

    try {
      state.supa = window.supabase.createClient(cfg.url, cfg.key);
      watchPasswordRecovery();
      const { data } = await state.supa.auth.getSession();
      if (data && data.session && data.session.user) {
        state.user = data.session.user;
        await enterCloud();
        return;
      }
    } catch (err) {
      console.error(err);
    }
  }

  showAuth();
}

