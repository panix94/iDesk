/* ============================================================
   iDesk — Logica dell'app
   HTML + CSS + JavaScript semplici, senza installazioni.
   ============================================================ */

'use strict';

/* ---------- Piccoli aiuti ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const eurFmt = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const fmtMoney = (n) => eurFmt.format(Number(n) || 0);
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const numVal = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

const uid = () => (crypto.randomUUID
  ? crypto.randomUUID()
  : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));

const todayISO = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
};

/* Giorni passati da una data (YYYY-MM-DD o ISO); 0 se la data non è valida */
const daysSinceISO = (iso) => {
  if (!iso) return 0;
  const d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return 0;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((today - start) / 86400000));
};

/* ---------- Icone (disegni semplici) ---------- */
const svgWrap = (inner) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';

const ICONS = {
  grid: svgWrap('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  users: svgWrap('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  file: svgWrap('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/>'),
  briefcase: svgWrap('<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>'),
  settings: svgWrap('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  logout: svgWrap('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>'),
  plus: svgWrap('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  search: svgWrap('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
  phone: svgWrap('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'),
  chat: svgWrap('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'),
  pin: svgWrap('<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>'),
  pencil: svgWrap('<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>'),
  trash: svgWrap('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  print: svgWrap('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
  copy: svgWrap('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  x: svgWrap('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  arrowLeft: svgWrap('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
  download: svgWrap('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>'),
  check: svgWrap('<path d="M20 6 9 17l-5-5"/>'),
  clock: svgWrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>'),
  euro: svgWrap('<path d="M14.5 6.5A5.5 5.5 0 1 0 14.5 17.5"/><path d="M4 10h9"/><path d="M4 14h8"/>')
};

function hydrateIcons(root = document) {
  $$('[data-icon]', root).forEach((el) => {
    const name = el.getAttribute('data-icon');
    if (ICONS[name]) el.innerHTML = ICONS[name];
  });
}

/* ---------- Memoria locale ---------- */
const LS = {
  mode: 'idesk_mode',
  local: 'idesk_local_data',
  business: 'idesk_business_profile',
  trial: 'idesk_trial_started',
  printed: 'idesk_printed'
};

const state = {
  mode: null,          // 'local' oppure 'cloud'
  supa: null,          // collegamento a Supabase
  user: null,          // utente collegato
  profile: loadBusinessProfile(),
  clients: [],
  quotes: [],
  jobs: [],
  apartments: [],
  apartmentsUnavailable: false,
  apartmentLinksUnavailable: false,
  view: 'dashboard',
  authTab: 'login',
  quoteFilter: 'all',
  jobFilter: 'all',
  clientSearch: '',
  quoteSearch: '',
  jobSearch: '',
  selectedClientId: null,
  installPrompt: null,
  editingQuote: null,
  trialStartedAt: null
};

/* ---------- Dati dell'attività ---------- */
function emptyBusinessProfile() {
  return {
    name: '',
    phone: '',
    address: '',
    vatNumber: '',
    email: '',
    defaultVat: 22,
    quotePrefix: '',
    logo: ''
  };
}

function loadBusinessProfile() {
  const base = emptyBusinessProfile();

  try {
    const raw = localStorage.getItem(LS.business);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const vat = Number(parsed.defaultVat);
        return {
          ...base,
          ...parsed,
          defaultVat: Number.isFinite(vat) ? vat : 22
        };
      }
    }
  } catch (e) { /* formato vecchio o vuoto: uso i valori di base */ }

  try {
    const legacy = localStorage.getItem('idesk_business_name');
    if (legacy) base.name = legacy;
  } catch (e) { /* niente: resta vuoto */ }

  return base;
}

function persistBusinessLocal() {
  try {
    localStorage.setItem(LS.business, JSON.stringify(state.profile || emptyBusinessProfile()));
  } catch (e) { /* niente: non blocco il salvataggio */ }
}

function profileFromMeta(meta) {
  if (!meta) return;

  if (meta.business_profile && typeof meta.business_profile === 'object') {
    state.profile = { ...emptyBusinessProfile(), ...meta.business_profile };
    persistBusinessLocal();
    return;
  }

  if (meta.business_name) {
    state.profile = { ...(state.profile || emptyBusinessProfile()), name: String(meta.business_name) };
    persistBusinessLocal();
  }
}

/* ---------- Logo dell'attività ---------- */
let logoDraft = undefined; // undefined = nessun cambiamento in attesa

function safeLogoSrc(value) {
  return (typeof value === 'string' && value.startsWith('data:image/')) ? value : '';
}

function effectiveLogoSrc() {
  if (logoDraft !== undefined) return safeLogoSrc(logoDraft);
  return safeLogoSrc(state.profile && state.profile.logo);
}

function renderLogoPreview() {
  const img = $('#business-logo-preview');
  const btn = $('#btn-remove-logo');
  if (!img || !btn) return;

  const src = effectiveLogoSrc();
  if (src) {
    img.src = src;
    img.hidden = false;
    btn.hidden = false;
  } else {
    img.removeAttribute('src');
    img.hidden = true;
    btn.hidden = true;
  }
}

function processLogoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Scegli un file immagine (foto o logo).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('L’immagine è troppo grande (massimo 5 MB). Prova un file più leggero.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Non sono riuscito a leggere l’immagine.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Immagine non leggibile. Prova un altro file.'));
      img.onload = () => {
        const maxW = 480;
        const maxH = 240;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const url = canvas.toDataURL('image/jpeg', 0.85);
        if (url.length > 220000) {
          reject(new Error('Logo troppo pesante dopo la preparazione. Prova un’immagine più semplice.'));
          return;
        }
        resolve(url);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/* ---------- Messaggi a comparsa ---------- */
function toast(message, type = 'info') {
  const box = $('#toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3800);
}

/* ---------- Errori spiegati in parole semplici ---------- */
function friendlyAuthError(err) {
  const msg = String(err && err.message ? err.message : err || '').toLowerCase();
  if (msg.includes('invalid login credentials')) return 'Email o password non corretti. Riprova.';
  if (msg.includes('email not confirmed')) return 'Devi prima confermare la tua email: controlla la posta e clicca il link ricevuto.';
  if (msg.includes('user already registered')) return 'Questa email è già registrata. Passa alla scheda “Accedi”.';
  if (msg.includes('password should be at least')) return 'La password è troppo corta: servono almeno 6 caratteri.';
  if (msg.includes('rate limit')) return 'Troppi tentativi in poco tempo. Aspetta qualche minuto e riprova.';
  if (msg.includes('failed to fetch') || msg.includes('network')) return 'Non riesco a collegarmi a Supabase. Controlla internet e l’indirizzo del progetto.';
  return 'Non sono riuscito a completare l’accesso. Controlla i dati e riprova.';
}

function friendlyError(err) {
  const msg = String(err && err.message ? err.message : err || '').toLowerCase();
  if (msg.includes('relation') && msg.includes('does not exist')) {
    return 'Le tabelle non esistono ancora su Supabase. Incolla il codice SQL fornito nell’SQL Editor.';
  }
  if (msg.includes('row-level security')) {
    return 'Permesso negato da Supabase. Controlla le regole di sicurezza (RLS) create con il codice SQL.';
  }
  if (msg.includes('jwt') || msg.includes('token')) {
    return 'La sessione è scaduta. Esci e accedi di nuovo.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Impossibile collegarsi a internet o a Supabase. Riprova.';
  }
  return 'Qualcosa non ha funzionato. Riprova tra un momento.';
}

/* ---------- Impostazioni del collegamento Supabase ----------
   Il collegamento è FISSO nel file js/config.js.
   Solo chi può modificare i file del progetto (l'amministratore
   su GitHub) può cambiarlo. Gli utenti normali non possono. */
function getConfig() {
  const defaults = window.IDESK_DEFAULTS;
  if (defaults && defaults.supabaseUrl && defaults.supabaseKey) {
    const trialDays = Number(defaults.trialDays);
    return {
      url: String(defaults.supabaseUrl).replace(/\/+$/, ''),
      key: defaults.supabaseKey,
      allowPublicSignup: defaults.allowPublicSignup !== false,
      trialDays: Number.isFinite(trialDays) && trialDays >= 0 ? Math.floor(trialDays) : 30,
      enforceTrial: defaults.enforceTrial === true
    };
  }
  return null;
}

/* ---------- Prova gratuita (30 giorni) ---------- */
function getTrialInfo() {
  const cfg = getConfig();
  const daysTotal = cfg ? cfg.trialDays : 30;

  if (daysTotal <= 0) {
    return { startedAt: null, daysTotal: 0, daysLeft: 0, expired: false, unlimited: true };
  }

  let startedRaw = '';
  if (state.mode === 'local') {
    try { startedRaw = localStorage.getItem(LS.trial) || ''; } catch (e) { startedRaw = ''; }
  } else {
    startedRaw = state.trialStartedAt || '';
  }

  const started = startedRaw ? Date.parse(startedRaw) : NaN;
  if (!Number.isFinite(started)) {
    return { startedAt: null, daysTotal, daysLeft: daysTotal, expired: false };
  }

  const elapsed = Math.floor((Date.now() - started) / 86400000);
  const daysLeft = Math.max(0, daysTotal - elapsed);
  return {
    startedAt: startedRaw,
    daysTotal,
    daysLeft,
    expired: elapsed >= daysTotal
  };
}

/* ---------- Registrazione aperta oppure solo su invito ---------- */
function applySignupVisibility() {
  const cfg = getConfig();
  const allowed = !cfg || cfg.allowPublicSignup !== false;

  $$('[data-auth-tab="signup"]').forEach((btn) => { btn.hidden = !allowed; });

  const note = $('#signup-closed-note');
  if (note) note.hidden = allowed;

  if (!allowed && state.authTab === 'signup') setAuthTab('login');
  return allowed;
}

/* ---------- Dati della prova locale ---------- */
function localData() {
  try {
    const raw = localStorage.getItem(LS.local);
    const d = raw ? JSON.parse(raw) : null;
    if (d && Array.isArray(d.clients) && Array.isArray(d.quotes) && Array.isArray(d.jobs)) {
      if (!Array.isArray(d.apartments)) d.apartments = [];
      return d;
    }
  } catch (e) { /* dati rovinati: riparto da zero */ }
  return { clients: [], quotes: [], jobs: [], apartments: [] };
}

function saveLocalData(d) {
  localStorage.setItem(LS.local, JSON.stringify(d));
}

/* ---------- Appartamenti: aiuti condivisi ---------- */
function apartmentById(id) {
  if (!id) return null;
  return state.apartments.find((a) => a.id === id) || null;
}

function apartmentText(apartment) {
  if (!apartment) return '';
  return [apartment.label, apartment.address, apartment.city, apartment.postal_code]
    .filter(Boolean)
    .join(' ');
}

function apartmentName(id) {
  const apartment = apartmentById(id);
  if (!apartment) return '';
  return (apartment.label || '').trim() || apartment.address || 'Appartamento';
}

function fillApartmentSelect(selectEl, clientId, selectedId) {
  if (!selectEl) return;
  selectEl.innerHTML = '';

  if (state.apartmentLinksUnavailable) {
    selectEl.innerHTML = '<option value="">Collegamento non attivo (attivazione server)</option>';
    selectEl.disabled = true;
    return;
  }

  selectEl.disabled = false;

  if (!clientId) {
    selectEl.innerHTML = '<option value="">Prima scegli il cliente</option>';
    return;
  }

  const list = state.apartments.filter((a) => a.client_id === clientId);
  let html = '<option value="">Nessun appartamento</option>';
  list.forEach((a) => {
    const label = (a.label || '').trim() || a.address || 'Appartamento';
    const extra = a.label && a.address ? ' — ' + a.address : '';
    html += '<option value="' + esc(a.id) + '">' + esc(label + extra) + '</option>';
  });
  selectEl.innerHTML = html;

  if (selectedId) selectEl.value = selectedId;
}

function getSelectedApartmentId(clientId, apartmentSelectId) {
  const sel = $(apartmentSelectId);
  if (!sel || !sel.value) return null;

  const apartment = apartmentById(sel.value);
  if (!apartment || apartment.client_id !== clientId) return null;
  return apartment.id;
}

function isMissingApartmentIdError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.code || '');
  return code === 'PGRST204' || code === '42703' || msg.includes('apartment_id');
}

/* ---------- Magazziniere dei dati (locale o Supabase) ---------- */
const Store = {
  async loadAll() {
    if (state.mode === 'local') {
      const d = localData();
      state.clients = d.clients.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it'));
      state.quotes = d.quotes.slice().sort((a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')) ||
        String(b.created_at || '').localeCompare(String(a.created_at || '')));
      state.jobs = d.jobs.slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
      state.apartments = (d.apartments || []).slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
      state.apartmentsUnavailable = false;
      state.apartmentLinksUnavailable = false;
      return;
    }

    if (!state.supa) throw new Error('Supabase non collegato');

    const [clients, apartmentsRes, quotes, jobs] = await Promise.all([
      state.supa.from('clients').select('*').order('name', { ascending: true }),
      state.supa.from('apartments').select('*').order('created_at', { ascending: false }),
      state.supa.from('quotes').select('*').order('date', { ascending: false }),
      state.supa.from('jobs').select('*').order('created_at', { ascending: false })
    ]);

    if (clients.error) throw clients.error;
    if (quotes.error) throw quotes.error;
    if (jobs.error) throw jobs.error;

    state.clients = clients.data || [];
    state.quotes = quotes.data || [];
    state.jobs = jobs.data || [];

    if (apartmentsRes.error) {
      const msg = String(apartmentsRes.error.message || '').toLowerCase();
      const code = String(apartmentsRes.error.code || '');
      const tableMissing = msg.includes('does not exist') ||
        msg.includes('schema cache') ||
        code === '42P01' || code === 'PGRST205';

      if (!tableMissing) throw apartmentsRes.error;

      state.apartmentsUnavailable = true;
      state.apartments = [];
    } else {
      state.apartmentsUnavailable = false;
      state.apartments = apartmentsRes.data || [];
    }

    try {
      const [quoteLink, jobLink] = await Promise.all([
        state.supa.from('quotes').select('apartment_id').limit(1),
        state.supa.from('jobs').select('apartment_id').limit(1)
      ]);
      state.apartmentLinksUnavailable =
        isMissingApartmentIdError(quoteLink.error) ||
        isMissingApartmentIdError(jobLink.error);
    } catch (e) {
      state.apartmentLinksUnavailable = false;
    }
  },

  async saveClient(client) {
    const payload = {
      name: client.name.trim(),
      phone: (client.phone || '').trim(),
      address: (client.address || '').trim(),
      notes: (client.notes || '').trim()
    };

    if (state.mode === 'local') {
      const d = localData();
      if (client.id) {
        const i = d.clients.findIndex((c) => c.id === client.id);
        if (i === -1) throw new Error('Cliente non trovato');
        d.clients[i] = { ...d.clients[i], ...payload };
      } else {
        d.clients.push({ id: uid(), created_at: new Date().toISOString(), ...payload });
      }
      saveLocalData(d);
    } else {
      if (client.id) {
        const { error } = await state.supa.from('clients').update(payload).eq('id', client.id);
        if (error) throw error;
      } else {
        const { error } = await state.supa.from('clients').insert({ ...payload, user_id: state.user.id });
        if (error) throw error;
      }
    }

    await this.loadAll();
  },

  async deleteClient(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.clients = d.clients.filter((c) => c.id !== id);
      d.quotes = d.quotes.map((q) => (q.client_id === id ? { ...q, client_id: null } : q));
      d.jobs = d.jobs.map((j) => (j.client_id === id ? { ...j, client_id: null } : j));
      d.apartments = (d.apartments || []).filter((a) => a.client_id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('clients').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },

  async saveApartment(apartment) {
    const lat = Number(apartment.lat);
    const lng = Number(apartment.lng);
    const payload = {
      client_id: apartment.client_id,
      label: String(apartment.label || '').trim(),
      address: String(apartment.address || '').trim(),
      city: String(apartment.city || '').trim(),
      postal_code: String(apartment.postal_code || '').trim(),
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      verified: apartment.verified === true,
      source: String(apartment.source || '').trim(),
      notes: String(apartment.notes || '').trim()
    };

    if (state.mode === 'local') {
      const d = localData();
      if (apartment.id) {
        const i = d.apartments.findIndex((a) => a.id === apartment.id);
        if (i === -1) throw new Error('Appartamento non trovato');
        d.apartments[i] = { ...d.apartments[i], ...payload };
      } else {
        d.apartments.push({ id: uid(), created_at: new Date().toISOString(), ...payload });
      }
      saveLocalData(d);
    } else {
      if (apartment.id) {
        const { error } = await state.supa.from('apartments').update(payload).eq('id', apartment.id);
        if (error) throw error;
      } else {
        const { error } = await state.supa.from('apartments').insert({ ...payload, user_id: state.user.id });
        if (error) throw error;
      }
    }

    await this.loadAll();
  },

  async deleteApartment(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.apartments = (d.apartments || []).filter((a) => a.id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('apartments').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },

  async saveQuote(quote) {
    const payload = {
      client_id: quote.client_id || null,
      apartment_id: quote.apartment_id || null,
      number: quote.number,
      date: quote.date,
      status: quote.status,
      lines: quote.lines,
      subtotal: quote.subtotal,
      vat_total: quote.vat_total,
      total: quote.total,
      notes: quote.notes || ''
    };

    if (state.mode === 'local') {
      const d = localData();
      if (quote.id) {
        const i = d.quotes.findIndex((q) => q.id === quote.id);
        if (i === -1) throw new Error('Preventivo non trovato');
        d.quotes[i] = { ...d.quotes[i], ...payload };
      } else {
        d.quotes.push({ id: uid(), created_at: new Date().toISOString(), ...payload });
      }
      saveLocalData(d);
    } else {
      if (state.apartmentLinksUnavailable) delete payload.apartment_id;

      let { error } = quote.id
        ? await state.supa.from('quotes').update(payload).eq('id', quote.id)
        : await state.supa.from('quotes').insert({ ...payload, user_id: state.user.id });

      if (error && isMissingApartmentIdError(error) && 'apartment_id' in payload) {
        delete payload.apartment_id;
        state.apartmentLinksUnavailable = true;
        ({ error } = quote.id
          ? await state.supa.from('quotes').update(payload).eq('id', quote.id)
          : await state.supa.from('quotes').insert({ ...payload, user_id: state.user.id }));
      }
      if (error) throw error;
    }

    await this.loadAll();
  },

  async deleteQuote(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.quotes = d.quotes.filter((q) => q.id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('quotes').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },

  async saveJob(job) {
    const now = new Date().toISOString();
    const payload = {
      client_id: job.client_id || null,
      apartment_id: job.apartment_id || null,
      title: job.title.trim(),
      status: job.status,
      notes: (job.notes || '').trim(),
      updated_at: now
    };

    if (state.mode === 'local') {
      const d = localData();
      if (job.id) {
        const i = d.jobs.findIndex((j) => j.id === job.id);
        if (i === -1) throw new Error('Lavoro non trovato');
        d.jobs[i] = { ...d.jobs[i], ...payload };
      } else {
        d.jobs.push({ id: uid(), created_at: now, ...payload });
      }
      saveLocalData(d);
    } else {
      if (state.apartmentLinksUnavailable) delete payload.apartment_id;

      let { error } = job.id
        ? await state.supa.from('jobs').update(payload).eq('id', job.id)
        : await state.supa.from('jobs').insert({ ...payload, user_id: state.user.id });

      if (error && isMissingApartmentIdError(error) && 'apartment_id' in payload) {
        delete payload.apartment_id;
        state.apartmentLinksUnavailable = true;
        ({ error } = job.id
          ? await state.supa.from('jobs').update(payload).eq('id', job.id)
          : await state.supa.from('jobs').insert({ ...payload, user_id: state.user.id }));
      }
      if (error) throw error;
    }

    await this.loadAll();
  },

  async updateJobStatus(id, status) {
    const now = new Date().toISOString();
    if (state.mode === 'local') {
      const d = localData();
      const job = d.jobs.find((j) => j.id === id);
      if (job) { job.status = status; job.updated_at = now; }
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('jobs').update({ status, updated_at: now }).eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },

  async deleteJob(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.jobs = d.jobs.filter((j) => j.id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('jobs').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  }
};

/* ---------- Passaggio tra le schermate ---------- */
function showScreen(name) {
  $('#splash').hidden = name !== 'splash';
  $('#app').hidden = name !== 'app';
  $('#auth-screen').hidden = name !== 'auth';
  window.scrollTo({ top: 0 });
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
      exported_at: new Date().toISOString(),
      profile: state.profile || emptyBusinessProfile(),
      clients: state.clients,
      quotes: state.quotes,
      jobs: state.jobs
    };
    downloadFile('idesk-backup-' + today + '.json', JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
    toast('Backup scaricato.', 'success');
    return;
  }

  if (kind === 'clients') {
    const csv = toCsv(state.clients, [
      { key: 'name', label: 'Nome' },
      { key: 'phone', label: 'Telefono' },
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
    console.error(err);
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

/* ============================================================
   VISUALIZZAZIONE DELLE SEZIONI
   ============================================================ */

const VIEW_TITLES = {
  dashboard: 'Riepilogo',
  clients: 'Clienti',
  'client-detail': 'Scheda cliente',
  quotes: 'Preventivi',
  jobs: 'Lavori svolti',
  settings: 'Impostazioni'
};

function showView(name) {
  if (!VIEW_TITLES[name]) name = 'dashboard';
  state.view = name;

  $$('.view').forEach((view) => { view.hidden = view.id !== 'view-' + name; });

  $$('.side-nav .nav-item, .bottomnav button').forEach((btn) => {
    const navName = btn.getAttribute('data-nav');
    btn.classList.toggle('active', navName === name || (name === 'client-detail' && navName === 'clients'));
  });

  const title = $('#page-title');
  if (title) title.textContent = VIEW_TITLES[name];

  if (name === 'dashboard') renderDashboard();
  if (name === 'clients') renderClients();
  if (name === 'client-detail') renderClientDetail();
  if (name === 'quotes') renderQuotes();
  if (name === 'jobs') renderJobs();
  if (name === 'settings') { renderSettingsInfo(); fillSettingsForms(); }

  window.scrollTo({ top: 0 });
}

function renderAll() {
  renderDashboard();
  renderClients();
  renderClientDetail();
  renderQuotes();
  renderJobs();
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

function whatsappHref(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '#';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') || digits.startsWith('3')) digits = '39' + digits;
  return 'https://wa.me/' + digits;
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
    stale.map(({ q, days }) =>
      '<button type="button" class="mini-row" data-action="edit-quote" data-id="' + esc(q.id) + '">' +
        '<span class="mini-main">' +
          '<span class="mini-title">' + esc(clientName(q.client_id)) + '</span>' +
          '<span class="mini-sub">N. ' + esc(q.number || '—') + ' · ' + esc(fmtDate(q.date)) + ' · ' + days + (days === 1 ? ' giorno fa' : ' giorni fa') + '</span>' +
        '</span>' +
        '<span class="mini-amount">' + esc(fmtMoney(q.total)) + '</span>' +
      '</button>'
    ).join('');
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
  const revenue = accepted.reduce((sum, q) => sum + Number(q.total || 0), 0);
  const pending = state.quotes.filter((q) => q.status === 'Bozza' || q.status === 'Inviato').length;
  const activeJobs = state.jobs.filter((j) => j.status !== 'Completato').length;

  $('#stat-revenue').textContent = fmtMoney(revenue);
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
      normalizeText(c.phone).includes(query) ||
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
    const phone = (c.phone || '').trim();
    const apartmentCount = state.apartments.filter((a) => a.client_id === c.id).length;
    return '<article class="client-card">' +
      '<div class="client-top">' +
        '<span class="avatar avatar-lg">' + esc(initial) + '</span>' +
        '<div class="client-title">' +
          '<h3>' + esc(c.name) + '</h3>' +
          (phone ? '<p class="muted">' + esc(phone) + '</p>' : '<p class="muted">Nessun telefono</p>') +
        '</div>' +
        '<div class="card-tools">' +
          '<button type="button" class="icon-btn" data-action="edit-client" data-id="' + esc(c.id) + '" aria-label="Modifica cliente">' + ICONS.pencil + '</button>' +
          '<button type="button" class="icon-btn danger" data-action="delete-client" data-id="' + esc(c.id) + '" aria-label="Elimina cliente">' + ICONS.trash + '</button>' +
        '</div>' +
      '</div>' +
      (c.address ? '<p class="client-address">' + ICONS.pin + '<span>' + esc(c.address) + '</span></p>' : '') +
      (apartmentCount ? '<p class="muted">' + apartmentCount + (apartmentCount === 1 ? ' appartamento collegato' : ' appartamenti collegati') + '</p>' : '') +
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
  const phone = (client.phone || '').trim();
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
        (client.address ? '<p>' + ICONS.pin + ' ' + esc(client.address) + '</p>' : '') +
        (phone ? '<p>' + ICONS.phone + ' ' + esc(phone) + '</p>' : '') +
        (client.notes ? '<p>' + esc(client.notes) + '</p>' : '') +
      '</div>' +
      '<div class="detail-actions">' +
        (phone
          ? '<a class="btn ghost" href="' + esc(phoneHref(phone)) + '">' + ICONS.phone + ' Chiama</a>' +
            '<a class="btn wa" href="' + esc(whatsappHref(phone)) + '" target="_blank" rel="noopener">' + ICONS.chat + ' WhatsApp</a>'
          : '') +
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
      '</div>' +
      '<div class="quote-side">' +
        '<p class="quote-total">' + esc(fmtMoney(q.total)) + '</p>' +
        '<div class="quote-actions">' +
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

    return '<article class="job-card">' +
      '<div class="job-head">' +
        '<div>' +
          '<h3>' + esc(j.title) + '</h3>' +
          '<p class="muted">' + esc(clientName(j.client_id)) +
            (apartmentName(j.apartment_id) ? ' · ' + esc(apartmentName(j.apartment_id)) : '') +
            ' · aggiornato ' + esc(fmtDate(j.updated_at || j.created_at)) + '</p>' +
        '</div>' +
        statusBadge(j.status) +
      '</div>' +
      '<div class="progress" aria-hidden="true"><span class="' + progress.cls + '" style="width:' + progress.width + '"></span></div>' +
      (j.notes ? '<p class="job-notes">' + esc(j.notes) + '</p>' : '') +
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
function openClientModal(client) {
  const form = $('#client-form');
  form.reset();
  $('#client-id').value = client ? client.id : '';
  $('#client-name').value = client ? client.name : '';
  $('#client-phone').value = client ? (client.phone || '') : '';
  $('#client-address').value = client ? (client.address || '') : '';
  $('#client-notes').value = client ? (client.notes || '') : '';
  $('#client-modal-title').textContent = client ? 'Modifica cliente' : 'Nuovo cliente';
  openModal('client-modal');
}

async function handleClientSubmit(event) {
  event.preventDefault();

  const client = {
    id: $('#client-id').value || null,
    name: $('#client-name').value.trim(),
    phone: $('#client-phone').value.trim(),
    address: $('#client-address').value.trim(),
    notes: $('#client-notes').value.trim()
  };

  if (!client.name) {
    toast('Scrivi almeno il nome del cliente.', 'error');
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;

  try {
    await Store.saveClient(client);
    closeModal($('#client-modal'));
    renderAll();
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
        '<input type="number" class="line-qty" min="0" step="0.01" inputmode="decimal" value="' + esc(qty) + '"></div>' +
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

function openQuoteModal(quote) {
  const form = $('#quote-form');
  form.reset();

  $('#quote-id').value = quote ? quote.id : '';
  $('#quote-number').value = quote ? (quote.number || '') : nextQuoteNumber();
  $('#quote-date').value = quote ? (quote.date || todayISO()) : todayISO();
  $('#quote-status').value = quote ? quote.status : 'Bozza';
  $('#quote-notes').value = quote ? (quote.notes || '') : '';
  fillClientSelect($('#quote-client'), quote ? quote.client_id : '', 'Scegli un cliente…');
  fillApartmentSelect($('#quote-apartment'), quote ? quote.client_id : '', quote ? quote.apartment_id : '');

  const box = $('#quote-lines');
  box.innerHTML = '';
  const lines = quote && Array.isArray(quote.lines) && quote.lines.length ? quote.lines : [{}];
  lines.forEach((line) => addLineRow(line));

  recalcQuoteTotals();
  $('#quote-modal-title').textContent = quote ? 'Modifica preventivo' : 'Nuovo preventivo';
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
    notes: $('#quote-notes').value.trim()
  };

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;

  try {
    await Store.saveQuote(quote);
    closeModal($('#quote-modal'));
    renderAll();
    toast(quote.id ? 'Preventivo aggiornato.' : 'Preventivo creato.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Lavoro ---------- */
function openJobModal(job) {
  const form = $('#job-form');
  form.reset();

  $('#job-id').value = job ? job.id : '';
  $('#job-title').value = job ? job.title : '';
  $('#job-status').value = job ? job.status : 'Da iniziare';
  $('#job-notes').value = job ? (job.notes || '') : '';
  fillClientSelect($('#job-client'), job ? job.client_id : '', 'Nessun cliente');
  fillApartmentSelect($('#job-apartment'), job ? job.client_id : '', job ? job.apartment_id : '');

  $('#job-modal-title').textContent = job ? 'Modifica lavoro' : 'Nuovo lavoro';
  openModal('job-modal');
}

async function handleJobSubmit(event) {
  event.preventDefault();

  const job = {
    id: $('#job-id').value || null,
    client_id: $('#job-client').value || null,
    apartment_id: getSelectedApartmentId($('#job-client').value || null, '#job-apartment'),
    title: $('#job-title').value.trim(),
    status: $('#job-status').value,
    notes: $('#job-notes').value.trim()
  };

  if (!job.title) {
    toast('Scrivi il titolo del lavoro.', 'error');
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  btn.disabled = true;

  try {
    await Store.saveJob(job);
    closeModal($('#job-modal'));
    renderAll();
    toast(job.id ? 'Lavoro aggiornato.' : 'Lavoro aggiunto.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    btn.disabled = false;
  }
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
  if (state.mode === 'cloud' && state.apartmentsUnavailable) {
    toast('Funzione appartamenti non ancora attiva sul server: nessun dato è stato salvato.', 'error');
    return;
  }

  const btn = event.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  try {
    await Store.saveApartment(apartment);
    closeModal($('#apartment-modal'));
    renderAll();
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

/* ============================================================
   AZIONI DEI PULSANTI
   ============================================================ */

async function handleAction(action, id) {
  if (action === 'new-client') { openClientModal(null); return; }

  if (action === 'open-client') {
    state.selectedClientId = id;
    showView('client-detail');
    return;
  }

  if (action === 'new-quote-for-client') {
    openQuoteModal(null);
    const sel = $('#quote-client');
    if (sel) sel.value = id;
    fillApartmentSelect($('#quote-apartment'), id, '');
    return;
  }

  if (action === 'new-job-for-client') {
    openJobModal(null);
    const sel = $('#job-client');
    if (sel) sel.value = id;
    fillApartmentSelect($('#job-apartment'), id, '');
    return;
  }

  if (action === 'new-apartment-for-client') {
    openApartmentModal(null, id);
    return;
  }

  if (action === 'edit-apartment') {
    openApartmentModal(state.apartments.find((a) => a.id === id) || null, id);
    return;
  }

  if (action === 'delete-apartment') {
    const apartment = state.apartments.find((a) => a.id === id);
    if (!apartment) return;
    const ok = await askConfirm({
      title: 'Eliminare l’appartamento?',
      message: 'Vuoi eliminare “' + (apartment.label || apartment.address || 'Appartamento') + '”? L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteApartment(id);
      renderAll();
      toast('Appartamento eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'edit-client') {
    openClientModal(state.clients.find((c) => c.id === id) || null);
    return;
  }

  if (action === 'delete-client') {
    const client = state.clients.find((c) => c.id === id);
    if (!client) return;
    const ok = await askConfirm({
      title: 'Eliminare il cliente?',
      message: 'Vuoi eliminare “' + client.name + '”? I preventivi e i lavori collegati resteranno, ma senza il nome del cliente.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteClient(id);
      renderAll();
      toast('Cliente eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'new-quote') { openQuoteModal(null); return; }

  if (action === 'edit-quote') {
    openQuoteModal(state.quotes.find((q) => q.id === id) || null);
    return;
  }

  if (action === 'duplicate-quote') {
    const source = state.quotes.find((q) => q.id === id);
    if (!source) return;

    const lines = (Array.isArray(source.lines) ? source.lines : []).map((l) => ({
      description: l.description || '',
      qty: Number(l.qty) || 0,
      price: Number(l.price) || 0,
      vat: Number(l.vat) || 0
    }));
    const totals = calculateTotals(lines);
    const number = nextQuoteNumber();

    const copy = {
      id: null,
      client_id: source.client_id || null,
      apartment_id: source.apartment_id || null,
      number,
      date: todayISO(),
      status: 'Bozza',
      lines,
      subtotal: totals.subtotal,
      vat_total: totals.vatTotal,
      total: totals.total,
      notes: source.notes || ''
    };

    try {
      await Store.saveQuote(copy);
      renderAll();
      toast('Preventivo duplicato: nuova bozza n. ' + number + '.', 'success');

      const saved = state.quotes.find((q) => q.number === number && q.status === 'Bozza');
      if (saved) openQuoteModal(saved);
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'print-quote') { printQuote(id); return; }

  if (action === 'delete-quote') {
    const quote = state.quotes.find((q) => q.id === id);
    if (!quote) return;
    const ok = await askConfirm({
      title: 'Eliminare il preventivo?',
      message: 'Vuoi eliminare il preventivo n. ' + (quote.number || '—') + '? L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteQuote(id);
      renderAll();
      toast('Preventivo eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'new-job') { openJobModal(null); return; }

  if (action === 'edit-job') {
    openJobModal(state.jobs.find((j) => j.id === id) || null);
    return;
  }

  if (action === 'duplicate-job') {
    const source = state.jobs.find((j) => j.id === id);
    if (!source) return;

    // Copia nuova: stesso titolo/cliente/appartamento/note, da ricominciare
    const copy = {
      id: null,
      client_id: source.client_id || null,
      apartment_id: source.apartment_id || null,
      title: source.title || '',
      status: 'Da iniziare',
      notes: source.notes || ''
    };
    const before = new Set(state.jobs.map((j) => j.id));

    try {
      await Store.saveJob(copy);
      renderAll();
      toast('Lavoro duplicato: pronto da modificare.', 'success');

      const saved = state.jobs.find((j) => !before.has(j.id));
      if (saved) openJobModal(saved);
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'delete-job') {
    const job = state.jobs.find((j) => j.id === id);
    if (!job) return;
    const ok = await askConfirm({
      title: 'Eliminare il lavoro?',
      message: 'Vuoi eliminare “' + job.title + '”? L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteJob(id);
      renderAll();
      toast('Lavoro eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'clear-client-search') {
    state.clientSearch = '';
    const input = $('#client-search');
    if (input) input.value = '';
    renderClients();
    return;
  }

  if (action === 'clear-quote-filter') {
    state.quoteFilter = 'all';
    state.quoteSearch = '';
    const input = $('#quote-search');
    if (input) input.value = '';
    renderQuotes();
    return;
  }

  if (action === 'clear-quote-search') {
    state.quoteSearch = '';
    state.quoteFilter = 'all';
    const input = $('#quote-search');
    if (input) input.value = '';
    renderQuotes();
    return;
  }

  if (action === 'clear-job-filter') {
    state.jobFilter = 'all';
    state.jobSearch = '';
    const input = $('#job-search');
    if (input) input.value = '';
    renderJobs();
    return;
  }

  if (action === 'clear-job-search') {
    state.jobSearch = '';
    state.jobFilter = 'all';
    const input = $('#job-search');
    if (input) input.value = '';
    renderJobs();
    return;
  }
}

/* ============================================================
   STAMPA DEL PREVENTIVO (stampa o salva in PDF)
   ============================================================ */

function printQuote(id) {
  const quote = state.quotes.find((q) => q.id === id);
  if (!quote) {
    toast('Preventivo non trovato.', 'error');
    return;
  }

  const client = clientById(quote.client_id);
  const apartment = apartmentById(quote.apartment_id);
  const apartmentBlock = apartment
    ? 'Immobile: ' + [
        (apartment.label || '').trim() || apartment.address || 'Appartamento',
        apartment.address && (apartment.label || '').trim() ? apartment.address : '',
        [apartment.postal_code, apartment.city].filter(Boolean).join(' ')
      ].filter(Boolean).join(' · ')
    : '';
  const lines = Array.isArray(quote.lines) ? quote.lines : [];
  const profile = state.profile || emptyBusinessProfile();
  const business = profile.name || 'La mia attività';
  const contactLines = [];
  if (profile.address) contactLines.push(profile.address);
  if (profile.vatNumber) contactLines.push('P.IVA/C.F. ' + profile.vatNumber);
  if (profile.phone) contactLines.push(profile.phone);
  if (profile.email) contactLines.push(profile.email);
  const contactsHtml = contactLines.length
    ? '<div class="print-contacts">' + contactLines.map((line) => esc(line)).join('<br>') + '</div>'
    : '';
  const logoSrc = safeLogoSrc(profile.logo);
  const logoHtml = logoSrc
    ? '<img class="print-logo" src="' + esc(logoSrc) + '" alt="">'
    : '';

  const rows = lines.map((line) => {
    const qty = numVal(line.qty);
    const price = numVal(line.price);
    const vat = numVal(line.vat);
    const net = round2(qty * price);
    const lineTotal = round2(net + round2(net * vat / 100));

    return '<tr>' +
      '<td>' + esc(line.description || '—') + '</td>' +
      '<td class="num">' + esc(String(qty).replace('.', ',')) + '</td>' +
      '<td class="num">' + esc(fmtMoney(price)) + '</td>' +
      '<td class="num">' + esc(vat) + '%</td>' +
      '<td class="num">' + esc(fmtMoney(lineTotal)) + '</td>' +
    '</tr>';
  }).join('');

  const clientBlock = client
    ? '<strong>' + esc(client.name) + '</strong>' +
      (client.address ? '\n' + esc(client.address) : '') +
      (apartmentBlock ? '\n' + esc(apartmentBlock) : '') +
      (client.phone ? '\n' + esc(client.phone) : '')
    : '<strong>Cliente eliminato</strong>' +
      (apartmentBlock ? '\n' + esc(apartmentBlock) : '');

  $('#print-area').innerHTML =
    '<div class="print-doc">' +
      '<div class="print-head">' +
        '<div>' +
          logoHtml +
          '<div class="print-business">' + esc(business) + '</div>' +
          contactsHtml +
          '<div class="print-meta">Documento generato con iDesk</div>' +
        '</div>' +
        '<div class="print-title">' +
          '<h1>Preventivo</h1>' +
          '<div class="print-meta">N. ' + esc(quote.number || '—') + '<br>' + esc(fmtDate(quote.date)) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="print-parties">' +
        '<div class="print-block"><h4>Cliente</h4><p>' + clientBlock + '</p></div>' +
        '<div class="print-block"><h4>Stato</h4><p>' + esc(quote.status) + '</p></div>' +
      '</div>' +
      '<table class="print-table">' +
        '<thead><tr>' +
          '<th>Descrizione</th><th class="num">Qtà</th><th class="num">Prezzo</th><th class="num">IVA</th><th class="num">Totale riga</th>' +
        '</tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="5">Nessuna riga</td></tr>') + '</tbody>' +
      '</table>' +
      '<div class="print-totals">' +
        '<div class="row"><span>Subtotale</span><span>' + esc(fmtMoney(quote.subtotal)) + '</span></div>' +
        '<div class="row"><span>IVA</span><span>' + esc(fmtMoney(quote.vat_total)) + '</span></div>' +
        '<div class="row grand"><span>Totale</span><span>' + esc(fmtMoney(quote.total)) + '</span></div>' +
      '</div>' +
      (quote.notes ? '<div class="print-notes"><strong>Note:</strong>\n' + esc(quote.notes) + '</div>' : '') +
      '<div class="print-foot">Preventivo generato con iDesk · ' + esc(new Date().toLocaleDateString('it-IT')) + '</div>' +
    '</div>';

  try { localStorage.setItem(LS.printed, '1'); } catch (e) { /* niente */ }
  renderOnboarding();

  setTimeout(() => window.print(), 80);
}

/* ============================================================
   COLLEGAMENTO DEI COMANDI
   ============================================================ */

function onDocumentClick(event) {
  const nav = event.target.closest('[data-nav]');
  if (nav) {
    event.preventDefault();
    showView(nav.getAttribute('data-nav'));
    return;
  }

  const closeBtn = event.target.closest('[data-close]');
  if (closeBtn) {
    closeModal(closeBtn.closest('.modal-backdrop'));
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    event.preventDefault();
    handleAction(actionEl.getAttribute('data-action'), actionEl.getAttribute('data-id'));
    return;
  }

  const filterBtn = event.target.closest('#quote-filters .chip, #job-filters .chip');
  if (filterBtn) {
    const filter = filterBtn.getAttribute('data-filter');
    if (filterBtn.closest('#quote-filters')) {
      state.quoteFilter = filter;
      renderQuotes();
    } else {
      state.jobFilter = filter;
      renderJobs();
    }
    return;
  }

  const aptResult = event.target.closest('[data-apt-result]');
  if (aptResult) {
    applyApartmentResult(aptSearchResults[Number(aptResult.getAttribute('data-apt-result'))]);
    return;
  }

  const removeLine = event.target.closest('[data-remove-line]');
  if (removeLine) {
    const rows = $$('#quote-lines .line-row');
    if (rows.length <= 1) {
      toast('Il preventivo deve avere almeno una riga.', 'error');
      return;
    }
    removeLine.closest('.line-row').remove();
    recalcQuoteTotals();
    return;
  }

  if (event.target.classList.contains('modal-backdrop') && event.target.id !== 'confirm-modal') {
    closeModal(event.target);
  }
}

function onDocumentInput(event) {
  if (event.target.closest('#quote-lines')) recalcQuoteTotals();
}

async function onDocumentChange(event) {
  if (event.target.id === 'quote-client') {
    fillApartmentSelect($('#quote-apartment'), event.target.value, '');
  }
  if (event.target.id === 'job-client') {
    fillApartmentSelect($('#job-apartment'), event.target.value, '');
  }

  if (event.target.closest('#quote-lines')) recalcQuoteTotals();

  const select = event.target.closest('[data-job-status]');
  if (!select) return;

  const id = select.getAttribute('data-id');
  select.disabled = true;

  try {
    await Store.updateJobStatus(id, select.value);
    renderAll();
    toast('Avanzamento aggiornato.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    select.disabled = false;
  }
}

function bindEvents() {
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('input', onDocumentInput);
  document.addEventListener('change', onDocumentChange);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const openModals = $$('.modal-backdrop').filter((m) => !m.hidden);
    const top = openModals[openModals.length - 1];
    if (top && top.id !== 'confirm-modal') closeModal(top);
  });

  $$('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setAuthTab(btn.getAttribute('data-auth-tab')));
  });

  $('#auth-form').addEventListener('submit', handleAuthSubmit);
  $('#btn-local').addEventListener('click', () => enterLocal(true));

  $('#business-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const profile = {
      name: $('#business-name').value,
      phone: $('#business-phone').value,
      address: $('#business-address').value,
      vatNumber: $('#business-vat').value,
      email: $('#business-email').value,
      defaultVat: numVal($('#business-default-vat').value),
      quotePrefix: $('#business-quote-prefix').value,
      logo: effectiveLogoSrc()
    };

    if (!profile.name.trim()) {
      toast('Scrivi almeno il nome dell’attività.', 'error');
      $('#business-name').focus();
      return;
    }

    if (profile.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
      toast('L’email dell’attività non è valida.', 'error');
      return;
    }

    try {
      await saveBusinessProfile(profile);
      logoDraft = undefined;
      renderLogoPreview();
      toast('Dati attività salvati.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
  });

  $$('[data-export]').forEach((btn) => {
    btn.addEventListener('click', () => exportData(btn.getAttribute('data-export')));
  });

  const forgotBtn = $('#btn-forgot');
  if (forgotBtn) {
    forgotBtn.addEventListener('click', () => {
      const emailInput = $('#forgot-email');
      const authEmail = $('#auth-email');
      if (emailInput && authEmail && authEmail.value.trim()) {
        emailInput.value = authEmail.value.trim();
      }
      const errEl = $('#forgot-error');
      const msgEl = $('#forgot-message');
      if (errEl) errEl.hidden = true;
      if (msgEl) msgEl.hidden = true;
      openModal('forgot-modal');
    });
  }

  const forgotForm = $('#forgot-form');
  if (forgotForm) forgotForm.addEventListener('submit', handleForgotSubmit);

  const resetForm = $('#reset-password-form');
  if (resetForm) resetForm.addEventListener('submit', handleResetPasswordSubmit);

  const logoInput = $('#business-logo-file');
  if (logoInput) {
    logoInput.addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        logoDraft = await processLogoFile(file);
        renderLogoPreview();
        toast('Logo pronto: salva i dati attività per confermarlo.', 'success');
      } catch (err) {
        toast((err && err.message) || 'Non sono riuscito a preparare il logo.', 'error');
      }
    });
  }

  const removeLogoBtn = $('#btn-remove-logo');
  if (removeLogoBtn) {
    removeLogoBtn.addEventListener('click', () => {
      logoDraft = '';
      renderLogoPreview();
      toast('Logo rimosso: salva i dati attività per confermare.', 'info');
    });
  }

  const deleteBtn = $('#btn-delete-account');
  if (deleteBtn) deleteBtn.addEventListener('click', deleteAccount);

  $('#btn-logout').addEventListener('click', logout);
  $('#btn-logout-settings').addEventListener('click', logout);

  $('#client-form').addEventListener('submit', handleClientSubmit);

  $('#quote-form').addEventListener('submit', handleQuoteSubmit);
  $('#add-line').addEventListener('click', () => {
    addLineRow({});
    recalcQuoteTotals();
  });

  $('#job-form').addEventListener('submit', handleJobSubmit);

  const search = $('#client-search');
  if (search) {
    search.addEventListener('input', (event) => {
      state.clientSearch = event.target.value;
      renderClients();
    });
  }

  const quoteSearch = $('#quote-search');
  if (quoteSearch) {
    quoteSearch.addEventListener('input', (event) => {
      state.quoteSearch = event.target.value;
      renderQuotes();
    });
  }

  const jobSearch = $('#job-search');
  if (jobSearch) {
    jobSearch.addEventListener('input', (event) => {
      state.jobSearch = event.target.value;
      renderJobs();
    });
  }

  const apartmentForm = $('#apartment-form');
  if (apartmentForm) apartmentForm.addEventListener('submit', handleApartmentSubmit);

  const aptSearchBtn = $('#btn-apt-search');
  if (aptSearchBtn) {
    aptSearchBtn.addEventListener('click', () => {
      const input = $('#apt-search');
      searchApartmentsOnline(input ? input.value : '');
    });
  }

  const aptSearchInput = $('#apt-search');
  if (aptSearchInput) {
    aptSearchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchApartmentsOnline(aptSearchInput.value);
      }
    });
    aptSearchInput.addEventListener('input', () => {
      clearTimeout(aptSearchTimer);
      const query = aptSearchInput.value.trim();
      if (query.length >= 6) {
        aptSearchTimer = setTimeout(() => searchApartmentsOnline(query), 800);
      }
    });
  }

  ['#apt-address', '#apt-city', '#apt-postal'].forEach((sel) => {
    const el = $(sel);
    if (el) {
      el.addEventListener('input', () => {
        const verified = $('#apt-verified');
        if (verified && verified.value === '1') markApartmentManual();
      });
    }
  });
}

/* ---------- Via! ---------- */
boot();
