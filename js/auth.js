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
  $('#load-failed').hidden = name !== 'load-failed';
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
    el.innerHTML = 'Il database non è configurato. Contatta l’amministratore dell’app.';
    el.hidden = false;
  } else {
    el.hidden = true;
  }
  hideAuthMessages();
  refreshAuthBackupNotice();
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
  if (pass) {
    pass.setAttribute('autocomplete', tab === 'login' ? 'current-password' : 'new-password');
    pass.placeholder = tab === 'login' ? 'La tua password' : 'Almeno ' + PASSWORD_MIN + ' caratteri';
  }
  hideAuthMessages();
}

function authError(msg) {
  const el = $('#auth-error');
  el.textContent = msg;
  el.hidden = false;
  $('#auth-info').hidden = true;
}

/* ---------- Dati non caricati ----------
   Senza i dati l'app non si mostra: sembrerebbe vuota, come se si fosse
   perso tutto, e il prossimo preventivo ripartirebbe da 001 (DAT-8). */
function isNetworkError(err) {
  const msg = String(err && err.message ? err.message : err || '').toLowerCase();
  return !navigator.onLine || /failed to fetch|load failed|network/.test(msg);
}

function showLoadFailed(err) {
  const offline = isNetworkError(err);
  $('#load-failed-title').textContent = offline
    ? 'Sei offline: i tuoi dati sono al sicuro online'
    : 'Non riesco a caricare i tuoi dati';
  $('#load-failed-text').textContent = offline
    ? 'Quando torna la connessione tocca Riprova.'
    : 'I tuoi dati sono al sicuro online. ' + friendlyError(err);
  /* Senza rete uscire non serve: non si potrebbe rientrare */
  $('#btn-load-logout').hidden = offline || !state.user;
  showScreen('load-failed');
}

async function retryLoad() {
  const btn = $('#btn-load-retry');
  btn.disabled = true;
  btn.textContent = 'Attendo…';
  try {
    if (state.user) await enterCloud();
    /* Il browser può credersi senza rete per errore: qui si prova davvero */
    else if (!navigator.onLine) await openSession(true);
    /* La sessione non si è potuta rinnovare: la libreria Supabase non ci
       riprova per un minuto, anche a rete tornata. Ricaricando riparte subito */
    else location.reload();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Riprova';
  }
}

/* ---------- Entrare nell'app ---------- */
async function enterCloud() {
  state.mode = 'cloud';

  const meta = state.user && state.user.user_metadata ? state.user.user_metadata : {};
  /* Finché il logo vero non è letto si tiene quello del dispositivo, se è di questo account */
  let deviceLogo = '';
  try { if (localStorage.getItem(LS.logoOwner) === state.user.id) deviceLogo = safeLogoSrc(loadBusinessProfile().logo); } catch (e) { /* niente */ }
  profileFromMeta(meta);
  state.profile = { ...state.profile, logo: safeLogoSrc((meta.business_profile || {}).logo) || deviceLogo };
  persistBusinessLocal();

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

  /* Se il logo non si legge si entra lo stesso: riprova al prossimo accesso */
  let entered = false;
  const logo = startLogoMove(meta).then(() => {
    if (entered && state.user) { updateModeUI(); renderLogoPreview(); }
  });
  try {
    await Store.loadAll();
  } catch (err) {
    console.error(err);
    showLoadFailed(err);
    return;
  }
  /* Un logo lento non tiene fermi: arriva dopo */
  await Promise.race([logo, new Promise((resolve) => setTimeout(resolve, LOGO_WAIT_MS))]);
  if (!state.user) return;
  entered = true;

  renderAll();
  showScreen('app');
  showView('dashboard');
  updateModeUI();
}

/* Il logo che c'è nel database; null = non ancora letto */
let storedLogo = null;
/* Il logo sta ancora nei dati dell'accesso, come nelle versioni vecchie */
let logoInAccess = false;
/* Aumenta a ogni salvataggio dell'attività: uno spostamento lento non deve
   rimettere i dati di prima */
let profileSaves = 0;
/* Lo spostamento in corso e le sue sole scritture: chi salva aspetta queste */
let logoMove = null;
let logoWrites = Promise.resolve();
const LOGO_WAIT_MS = 2000;
const HEAVY_ACCESS = 8000;

/* L'accesso rilasciato quando il logo era ancora lì dentro resta pesante fino al
   rinnovo, e l'archivio delle foto lo rifiuta: si rinnova subito */
async function renewHeavyAccess() {
  try {
    const { data } = await state.supa.auth.getSession();
    if (!data.session || String(data.session.access_token || '').length <= HEAVY_ACCESS) return;
    const { error } = await state.supa.auth.refreshSession();
    if (error) console.error(error);
  } catch (err) { console.error(err); /* si riprova alla prossima foto o al prossimo ingresso */ }
}

function startLogoMove(meta) {
  const run = moveLogo(meta).catch((err) => console.error(err)).then(() => { if (logoMove === run) logoMove = null; });
  logoMove = run;
  return run;
}

/* Prima di una foto. Se all'ingresso il logo non si è spostato si riprova qui,
   altrimenti anche l'accesso rinnovato sarebbe pesante */
async function lightenAccess() {
  if (logoInAccess) {
    await Promise.race([logoMove || startLogoMove(state.user.user_metadata || {}), new Promise((resolve) => setTimeout(resolve, 10000))]);
  }
  await renewHeavyAccess();
}

function keepLogoOnDevice() {
  persistBusinessLocal();
  try { localStorage.setItem(LS.logoOwner, state.user.id); } catch (e) { /* niente */ }
}

/* Il logo salvato dalle versioni vecchie nei dati dell'accesso: prima si copia
   nella sua tabella, poi si toglie da lì e si rinnova l'accesso. */
async function moveLogo(meta) {
  const auth = state.supa.auth;
  const user = state.user.id;
  const saves = profileSaves;
  /* Nel frattempo ha salvato l'attività, è uscito o è entrato un altro */
  const late = () => profileSaves !== saves || !state.user || state.user.id !== user;
  storedLogo = null;
  logoInAccess = !!(meta.business_profile && meta.business_profile.logo);
  if (logoInAccess) {
    /* Quelli del dispositivo possono essere vecchi: si chiedono al server */
    const { data, error } = await auth.getUser();
    if (error) throw error;
    if (late()) return;
    const fresh = data.user.user_metadata || {};
    if (fresh.business_profile && fresh.business_profile.logo) {
      const writes = (async () => {
        await Store.saveLogo(safeLogoSrc(fresh.business_profile.logo));
        if (late()) return;
        const moved = await auth.updateUser({ data: { business_profile: { ...fresh.business_profile, logo: '' } } });
        if (moved.error) throw moved.error;
      })();
      logoWrites = writes.catch(() => 0);
      await writes;
      if (late()) return;
    }
    logoInAccess = false;
    const shown = state.profile.logo;
    profileFromMeta(fresh);
    state.profile.logo = state.profile.logo || shown;
  }
  const found = safeLogoSrc(await Store.loadLogo());
  if (late()) return;
  storedLogo = found;
  state.profile = { ...(state.profile || emptyBusinessProfile()), logo: found };
  keepLogoOnDevice();
  await renewHeavyAccess();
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
  /* Le foto in coda stanno solo in questa pagina: uscendo si perdono */
  const waiting = waitingPhotos();
  const ok = await askConfirm({
    title: waiting ? 'Uscire senza queste foto?' : 'Vuoi uscire?',
    message: waiting
      ? (waiting === 1 ? 'Una foto non è ancora stata caricata: se esci si perde.' : waiting + ' foto non sono ancora state caricate: se esci si perdono.')
      : 'Potrai rientrare quando vuoi con la tua email e la tua password.',
    confirmLabel: waiting ? 'Esci lo stesso' : 'Esci',
    danger: waiting > 0
  });
  if (!ok) return;

  if (state.mode === 'cloud' && state.supa) {
    try { await state.supa.auth.signOut(); } catch (e) { /* niente: esco comunque */ }
  }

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
  if (state.authTab === 'signup' && password.length < PASSWORD_MIN) {
    authError('La password deve avere almeno ' + PASSWORD_MIN + ' caratteri.');
    return;
  }

  if (!state.supa) {
    const cfg = getConfig();
    if (!cfg) {
      authError('Il collegamento al database non è configurato. Contatta l’amministratore.');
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
  const before = state.profile;
  profileSaves += 1;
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
    const logoBefore = storedLogo;
    /* Non ancora letto: si scrive solo se è cambiato, o se è ancora nell'accesso e lì si toglie */
    const newLogo = storedLogo !== null ? state.profile.logo !== storedLogo
      : logoInAccess || state.profile.logo !== safeLogoSrc((before || {}).logo);
    const { error } = await countWrite(async () => {
      await logoWrites; // altrimenti potrebbe vincere la scrittura vecchia
      if (newLogo) {
        await Store.saveLogo(state.profile.logo);
        storedLogo = state.profile.logo;
      }
      const saved = await state.supa.auth.updateUser({
        data: {
          business_name: state.profile.name,
          business_profile: { ...state.profile, logo: '' }
        }
      });
      if (saved.error && newLogo && logoBefore !== null) {
        await Store.saveLogo(logoBefore);
        storedLogo = logoBefore;
      }
      if (!saved.error) {
        logoInAccess = false;
        keepLogoOnDevice();
        renewHeavyAccess(); // senza aspettare: prima di una foto si controlla di nuovo
      }
      return saved;
    }).catch((err) => ({ error: err }));
    if (error) {
      /* Non salvato: torna il profilo di prima, nel modulo resta ciò che è scritto */
      state.profile = before;
      persistBusinessLocal();
      throw error;
    }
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

function buildBackupJson(profile, data) {
  const asArray = (value) => (Array.isArray(value) ? value : []);
  /* I vecchi dati di prova hanno ancora i pagamenti dentro il preventivo */
  const apart = !!data && Array.isArray(data.payments);
  return {
    app: 'iDesk',
    version: 3,
    exported_at: new Date().toISOString(),
    profile: profile || emptyBusinessProfile(),
    clients: asArray(data && data.clients),
    apartments: asArray(data && data.apartments),
    quotes: asArray(data && data.quotes).map((q) => (apart ? { ...q, payments: undefined } : q)),
    payments: apart ? data.payments : undefined,
    jobs: asArray(data && data.jobs),
    interventions: asArray(data && data.interventions),
    entries: asArray(data && data.entries),
    materials: asArray(data && data.materials),
    materialMovements: asArray(data && data.materialMovements),
    priceItems: asArray(data && data.priceItems),
    media: asArray(data && data.media),
    purchases: asArray(data && data.purchases),
    purchaseLines: asArray(data && data.purchaseLines),
    measures: asArray(data && data.measures),
    notes: asArray(data && data.notes)
  };
}

/* ---------- Avviso per i dati di prova rimasti nel browser ---------- */
function refreshAuthBackupNotice() {
  const box = $('#local-backup-notice');
  if (!box) return;
  const hasData = hasLegacyTrialData();
  box.hidden = !hasData;
  if (!hasData) {
    const done = $('#local-backup-done');
    if (done) done.hidden = true;
  }
}

function downloadLegacyTrialBackup() {
  const data = readLegacyTrialData();
  if (!data || !hasLegacyTrialData()) {
    refreshAuthBackupNotice();
    return;
  }
  const backup = buildBackupJson(loadBusinessProfile(), data);
  downloadFile('idesk-backup-' + todayISO() + '.json', JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
  const done = $('#local-backup-done');
  if (done) done.hidden = false;
}

async function exportData(kind) {
  const today = todayISO();

  if (kind === 'json') {
    let missing = 0;
    let left = 0;
    let media = [];
    if (state.media.length) {
      toast('Preparo il backup con foto e documenti: può servire qualche minuto.', 'info');
      const files = await mediaForBackup(state.media);
      media = files.rows;
      missing = files.failed;
      left = files.left;
    }
    const text = (list) => JSON.stringify(buildBackupJson(state.profile || emptyBusinessProfile(), { ...state, media: list }), null, 2);
    let content;
    try {
      content = text(media);
    } catch (err) {
      /* I dati escono sempre, anche se i file non ci stanno */
      console.error(err);
      left = media.length;
      missing = 0;
      content = text(state.media);
    }
    downloadFile('idesk-backup-' + today + '.json', content, 'application/json;charset=utf-8');
    if (left) toast('Backup scaricato con tutti i dati, ma ' + (left + missing) + ' foto o documenti non ci sono entrati: sono troppi per un file solo.', 'error');
    else if (missing) toast('Backup scaricato, ma ' + missing + ' foto o documenti non ci sono entrati: controlla la rete e riprova.', 'error');
    else toast('Backup scaricato.', 'success');
    return;
  }

  exportCsv(kind);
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
  const purchases = asArray(data.purchases);
  const purchaseLines = asArray(data.purchaseLines);

  const clientMap = new Map();
  const apartmentMap = new Map();
  const quoteMap = new Map();
  const jobMap = new Map();
  const materialMap = new Map();
  const interventionMap = new Map();
  const purchaseMap = new Map();
  const entryMap = new Map();
  const measureMap = new Map();
  const counts = { clients: 0, apartments: 0, quotes: 0, payments: 0, jobs: 0, interventions: 0, entries: 0, materials: 0, movements: 0, priceItems: 0, purchases: 0, measures: 0, notes: 0, media: 0, mediaMissing: 0 };

  /* Un inserimento a gruppi per tabella; "map" collega i vecchi id ai nuovi. */
  const insertAll = async (table, originals, toRecord, map) => {
    const ids = await Store.insertRecords(table, originals.map((row) => ({ ...toRecord(row), is_sample: row.is_sample === true })));
    if (map) originals.forEach((row, i) => map.set(row.id, ids[i]));
    return ids.length;
  };

  counts.clients = await insertAll('clients', clients, (c) => {
    const importedPhones = (Array.isArray(c.phones) ? c.phones.map((p) => String(p || '').trim()).filter(Boolean) : []);
    if (!importedPhones.length && String(c.phone || '').trim()) importedPhones.push(String(c.phone).trim());
    return {
      kind: c.kind,
      vat_number: c.vat_number,
      contact_name: c.contact_name,
      name: String(c.name || '').trim() || 'Cliente importato',
      phones: importedPhones,
      email: c.email,
      address: String(c.address || ''),
      notes: String(c.notes || '')
    };
  }, clientMap);

  counts.apartments = await insertAll('apartments', apartments.filter((a) => clientMap.has(a.client_id)),
    (a) => ({ ...a, client_id: clientMap.get(a.client_id) }), apartmentMap);

  /* Un lavoro ha sempre cliente e appartamento: nei backup vecchi potevano
     mancare. Si prendono dal preventivo del lavoro; se non ci sono nemmeno lì
     se ne crea uno «Da completare» per cliente */
  const homes = new Map();
  const quoteOf = (j) => quotes.find((q) => j.quote_id && q.id === j.quote_id) || {};
  const ownerOf = (id) => (apartments.find((a) => a.id === id && apartmentMap.has(id)) || {}).client_id;
  const homeKey = (j) => [j.client_id, quoteOf(j).client_id, ownerOf(quoteOf(j).apartment_id)].find((id) => clientMap.has(id)) || '';
  const placeOf = (j) => {
    if (apartmentMap.has(j.apartment_id)) return apartmentMap.get(j.apartment_id);
    const other = quoteOf(j).apartment_id;
    return apartmentMap.has(other) && ownerOf(other) === homeKey(j) ? apartmentMap.get(other) : null;
  };
  for (const job of jobs.filter((j) => !placeOf(j))) {
    const key = homeKey(job);
    if (homes.has(key)) continue;
    const mark = { is_sample: jobs.every((j) => placeOf(j) || homeKey(j) !== key || j.is_sample === true) };
    const owner = clientMap.get(key) || (await Store.insertRecords('clients', [{ name: 'Cliente da completare', phones: [], ...mark }]))[0];
    homes.set(key, (await Store.insertRecords('apartments', [{ client_id: owner, label: 'Da completare', ...mark }]))[0]);
  }

  counts.jobs = await insertAll('jobs', jobs, (j) => ({
    apartment_id: placeOf(j) || homes.get(homeKey(j)),
    work_date: String(j.work_date || '').slice(0, 10) || null,
    title: String(j.title || '').trim() || 'Lavoro importato',
    status: ['Da iniziare', 'In corso', 'Completato'].includes(j.status) ? j.status : 'Da iniziare',
    notes: String(j.notes || '')
  }), jobMap);

  /* Dalla versione 3 il lavoro è scritto nel preventivo, prima era il contrario.
     Cliente uguale a quello del lavoro (altrimenti il preventivo resta da solo),
     un solo accettato per lavoro. Fra due lavori vale il più vecchio, come nella
     migrazione. */
  const jobOwner = new Map(state.jobs.map((j) => [j.id, j.client_id]));
  const sameClient = (jobId, q) => !clientMap.has(q.client_id) || jobOwner.get(jobId) === clientMap.get(q.client_id);
  const oldLinks = new Map();
  jobs.slice().sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''))).forEach((j) => {
    if (j.quote_id && !oldLinks.has(j.quote_id) && sameClient(jobMap.get(j.id), quoteOf(j))) oldLinks.set(j.quote_id, j.id);
  });
  const accepted = new Set();
  /* Un numero già usato prende una parte finale: 2026-004 (2) */
  const numbers = new Set(state.quotes.filter((q) => !q.is_sample).map((q) => q.number));
  const freeNumber = (q) => {
    const number = String(q.number || '').trim();
    if (!number || q.is_sample === true) return number;
    let free = number;
    for (let n = 2; numbers.has(free); n += 1) free = number + ' (' + n + ')';
    numbers.add(free);
    return free;
  };
  /* Le versioni prima vanno inserite prima: gli id nuovi si scelgono qui */
  const quoteById = new Map(quotes.map((q) => [q.id, q]));
  const versionDepth = (q) => {
    const seen = new Set([q]);
    for (let row = quoteById.get(q.replaces_id); row && !seen.has(row); row = quoteById.get(row.replaces_id)) seen.add(row);
    return seen.size;
  };
  const inserted = new Map();
  const ordered = quotes.map((q) => ({ q, depth: versionDepth(q) })).sort((a, b) => a.depth - b.depth).map((x) => x.q);
  counts.quotes = await insertAll('quotes', ordered, (q) => {
    const lines = (Array.isArray(q.lines) ? q.lines : []).map((l) => ({
      description: String(l.description || '').trim(),
      qty: Math.max(0, Number(l.qty) || 0),
      price: Math.max(0, Number(l.price) || 0),
      vat: Math.min(100, Math.max(0, Number(l.vat) || 0))
    })).filter((l) => l.description || l.qty > 0 || l.price > 0);
    const totals = calculateTotals(lines);
    let jobId = jobMap.get(q.job_id) || jobMap.get(oldLinks.get(q.id)) || null;
    if (jobId && !sameClient(jobId, q)) jobId = null;
    if (jobId && q.status === 'Accettato') {
      if (accepted.has(jobId)) jobId = null;
      else accepted.add(jobId);
    }
    const newId = uid();
    const clientId = jobOwner.get(jobId) || clientMap.get(q.client_id) || null;
    const before = inserted.get(q.replaces_id);
    const follows = !!before && before.clientId === clientId && !before.followed;
    if (follows) before.followed = true;
    inserted.set(q.id, { newId, clientId, followed: false });
    return {
      newId,
      job_id: jobId,
      replaces_id: follows ? before.newId : null,
      client_id: clientId,
      apartment_id: apartmentMap.get(q.apartment_id) || null,
      number: freeNumber(q),
      date: String(q.date || '').slice(0, 10) || todayISO(),
      status: QUOTE_STATUSES.includes(q.status) ? q.status : 'Bozza',
      lines,
      subtotal: totals.subtotal,
      vat_total: totals.vatTotal,
      total: totals.total,
      notes: String(q.notes || '').trim()
    };
  }, quoteMap);

  /* Nei file vecchi i pagamenti stanno dentro il preventivo */
  const payments = Array.isArray(data.payments) ? data.payments
    : quotes.flatMap((q) => asArray(q.payments).map((p) => ({ ...p, quote_id: q.id, is_sample: q.is_sample })));
  counts.payments = await insertAll('payments', payments.filter((p) => quoteMap.has(p.quote_id) && normalizePayments([p]).length),
    (p) => ({ ...p, quote_id: quoteMap.get(p.quote_id) }));

  counts.interventions = await insertAll('interventions', interventions.filter((i) => jobMap.has(i.job_id)),
    (i) => ({ ...i, job_id: jobMap.get(i.job_id) }), interventionMap);

  counts.materials = await insertAll('materials', materials,
    (m) => ({ ...m, name: String(m.name || '').trim() || 'Materiale importato' }), materialMap);

  /* Le giacenze sono già quelle finali: qui non si ricontano */
  counts.purchases = await insertAll('purchases', purchases, (p) => p, purchaseMap);
  await insertAll('purchase_lines', purchaseLines.filter((l) => purchaseMap.has(l.purchase_id)), (l) => ({
    ...l, purchase_id: purchaseMap.get(l.purchase_id), material_id: materialMap.get(l.material_id) || null, job_id: jobMap.get(l.job_id) || null
  }));

  counts.movements = await insertAll('material_movements', movements.filter((mv) => materialMap.has(mv.material_id)),
    (mv) => ({ ...mv, material_id: materialMap.get(mv.material_id), job_id: jobMap.get(mv.job_id) || null, purchase_id: purchaseMap.get(mv.purchase_id) || null,
      intervention_id: interventionMap.get(mv.intervention_id) || null }));

  counts.entries = await insertAll('entries', entries,
    (e) => ({ ...e, job_id: jobMap.get(e.job_id) || null, quote_id: quoteMap.get(e.quote_id) || null,
      client_id: jobOwner.get(jobMap.get(e.job_id)) || clientMap.get(e.client_id) || null }), entryMap);

  counts.priceItems = await insertAll('price_items', priceItems, (p) => p);

  counts.notes = await insertAll('notes', asArray(data.notes).filter((n) => n && String(n.body || '').trim()), (n) => n);

  counts.measures = await insertAll('measures', asArray(data.measures).filter((m) => apartmentMap.has(m.apartment_id)),
    (m) => ({ ...m, name: String(m.name || '').trim() || 'Misura importata', apartment_id: apartmentMap.get(m.apartment_id) }), measureMap);

  /* Un file che non si carica non ferma gli altri: alla fine si dice quanti mancano */
  for (const item of asArray(data.media)) {
    try {
      await restoreMedia(item, { job_id: jobMap.get(item.job_id) || null, intervention_id: interventionMap.get(item.intervention_id) || null, purchase_id: purchaseMap.get(item.purchase_id) || null, entry_id: entryMap.get(item.entry_id) || null, measure_id: measureMap.get(item.measure_id) || null });
      counts.media += 1;
    } catch (err) {
      console.error(err);
      counts.mediaMissing += 1;
    }
  }

  /* Nei backup vecchi le foto stavano dentro il lavoro */
  for (const job of jobs) {
    for (const photo of normalizePhotos(job.photos)) {
      try {
        await restoreMedia({ file: photo.data_url, caption: photo.caption, taken_at: photo.created_at }, { job_id: jobMap.get(job.id) });
        counts.media += 1;
      } catch (err) {
        console.error(err);
        counts.mediaMissing += 1;
      }
    }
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
    countOf('purchases') + ' acquisti, ' +
    countOf('priceItems') + ' voci di listino, ' +
    countOf('measures') + ' misure, ' +
    countOf('notes') + ' note, ' +
    countOf('media') + ' foto e documenti. ' +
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
    toast('Backup importato: ' + counts.clients + ' clienti, ' + counts.quotes + ' preventivi, ' + counts.jobs + ' lavori, ' + counts.interventions + ' interventi, ' + counts.materials + ' materiali, ' + counts.media + ' foto e documenti aggiunti.', 'success');
    if (counts.mediaMissing) toast(counts.mediaMissing + ' foto o documenti del backup non sono stati aggiunti.', 'error');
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

  if (password.length < PASSWORD_MIN) {
    errorEl.textContent = 'La password deve avere almeno ' + PASSWORD_MIN + ' caratteri.';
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
  const ok = await askConfirm({
    title: 'Eliminare account e dati?',
    message: 'Il tuo account e tutti i dati collegati (clienti, preventivi, lavori) verranno eliminati in modo irreversibile. Ti consigliamo prima di scaricare il backup da “I tuoi dati”. Continuare?',
    confirmLabel: 'Elimina tutto',
    danger: true
  });
  if (!ok) return;

  const supa = ensureSupaClient();
  if (!supa) {
    toast('Non riesco a collegarmi al database. Riprova tra un momento.', 'error');
    return;
  }

  let filesGone = 0;
  try {
    /* Prima i file: il database toglie solo le righe (SIC-10) */
    await Store.deleteAllFiles((count) => { filesGone += count; });
    const { error } = await supa.rpc('delete_my_account');
    if (error) throw error;

    try { await supa.auth.signOut(); } catch (e) { /* la sessione era già dell’utente eliminato */ }

    Object.values(TABLE_STATE).forEach(({ key }) => { state[key] = []; });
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
      toast('La cancellazione automatica non è ancora attiva sul server: ' +
        (filesGone ? 'foto e documenti sono stati eliminati, gli altri dati no' : 'nessun dato è stato toccato') + '. Contatta l’amministratore.', 'error');
    } else if (filesGone) {
      toast('Eliminazione interrotta: ' + filesGone + ' foto o documenti sono già stati eliminati. Controlla la rete, rientra e riprova.', 'error');
    } else {
      toast(friendlyError(err), 'error');
    }
  }
}

/* ---------- Stato grafico della modalità ---------- */
function updateModeUI() {
  const name = (state.profile && state.profile.name) || 'La tua attività';
  $('#side-user-name').textContent = name;
  $('#side-user-name').title = name;
  const logo = safeLogoSrc(state.profile && state.profile.logo);
  $('#side-avatar').innerHTML = logo ? '<img src="' + esc(logo) + '" alt="">' : esc(name[0].toUpperCase());

  const trialPill = $('#trial-pill');
  if (trialPill) {
    const trial = getTrialInfo();
    trialPill.hidden = trial.daysTotal <= 0;
    trialPill.textContent = trial.expired ? 'Prova terminata' : 'Prova: ' + trial.daysLeft + ' giorni';
    trialPill.classList.toggle('warn', trial.expired || trial.daysLeft <= 3);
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
    startServiceWorker().catch((err) => {
      console.warn('Service worker non attivo:', err);
    });
  });
}

/* Se iDesk è già installata guardo subito: register() risponde solo quando lo
   scaricamento in corso è finito, e con un server fermo l'avviso di una
   versione già pronta non comparirebbe. */
async function startServiceWorker() {
  const known = await navigator.serviceWorker.getRegistration();
  const mine = known && known.scope === new URL('./', location.href).href;
  if (mine) watchUpdates(known);
  const registration = await navigator.serviceWorker.register('service-worker.js');
  if (!mine) watchUpdates(registration);
}

/* Dati attività scritti nelle Impostazioni e non ancora salvati */
function businessUnsaved() {
  if (state.view !== 'settings' || $('#app').hidden) return false;
  const p = state.profile || emptyBusinessProfile();
  const saved = { name: p.name, phone: p.phone, address: p.address, vat: p.vatNumber, email: p.email, 'quote-prefix': p.quotePrefix };
  return logoDraft !== undefined || numVal($('#business-default-vat').value) !== (Number.isFinite(Number(p.defaultVat)) ? Number(p.defaultVat) : 22) ||
    Object.entries(saved).some(([field, value]) => $('#business-' + field).value.trim() !== String(value || ''));
}

/* Una versione nuova si scarica da sola in sottofondo; quando è pronta lo dico.
   Alla prima visita non c'è niente da aggiornare (nessun controller). */
function watchUpdates(registration) {
  const button = $('#btn-update');
  const ready = () => {
    if (registration.waiting && navigator.serviceWorker.controller) $('#update-banner').hidden = false;
  };
  const follow = () => {
    if (registration.installing) registration.installing.addEventListener('statechange', ready);
  };
  ready();
  /* Lo scaricamento può essere già partito prima di arrivare qui */
  follow();
  registration.addEventListener('updatefound', follow);

  /* Ricaricare a metà di un salvataggio o di un modulo perderebbe dati:
     in quel caso l'avviso resta e si preme di nuovo dopo. */
  const reload = () => {
    if (!Store.isWriting() && !waitingPhotos() && !businessUnsaved() && !$$('.modal-backdrop').some((m) => !m.hidden)) { location.reload(); return; }
    button.disabled = false;
  };
  button.addEventListener('click', () => {
    if (Store.isWriting()) { toast('Sto ancora salvando: premi Aggiorna tra un momento.', 'info'); return; }
    if (waitingPhotos()) { toast('Ci sono foto non ancora caricate: apri il lavoro e aspetta o tocca Riprova, poi premi Aggiorna.', 'info'); return; }
    if (businessUnsaved()) { toast('Prima salva i dati dell’attività, poi premi Aggiorna.', 'info'); return; }
    button.disabled = true;
    /* Già partita da un'altra finestra: basta ricaricare */
    if (!registration.waiting) { reload(); return; }
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    registration.waiting.postMessage('aggiorna');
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

  const cfg = getConfig();

  if (cfg) {
    if (!window.supabase) {
      showAuth('La libreria Supabase non si è caricata. Controlla la connessione e ricarica la pagina.');
      return;
    }

    try {
      state.supa = window.supabase.createClient(cfg.url, cfg.key);
      watchPasswordRecovery();
      await openSession();
      return;
    } catch (err) {
      console.error(err);
    }
  }

  showAuth();
}

/* Riapre la sessione salvata. Se è scaduta e manca la rete per rinnovarla,
   l'accesso c'è ancora: si avvisa invece di chiedere la password. */
async function openSession(retry) {
  /* Senza rete e già entrato: avviso subito, senza l'attesa dei tentativi */
  if (!retry && !navigator.onLine && Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key))) {
    showLoadFailed(new Error('network'));
    return;
  }
  const { data, error } = await state.supa.auth.getSession();
  if (data && data.session && data.session.user) {
    state.user = data.session.user;
    await enterCloud();
  } else if (error && (isNetworkError(error) || error.name === 'AuthRetryableFetchError')) {
    showLoadFailed(error);
  } else {
    showAuth();
  }
}

