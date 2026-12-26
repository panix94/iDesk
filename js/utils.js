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

const eurFmt = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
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

const dayFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return '—';
  return dayFmt.format(d);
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
const svgWrap = (inner) => '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';

const ICONS = {
  grid: svgWrap('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  users: svgWrap('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  file: svgWrap('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/>'),
  briefcase: svgWrap('<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>'),
  settings: svgWrap('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  logout: svgWrap('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>'),
  plus: svgWrap('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  menu: svgWrap('<path d="M4 7h16M4 12h16M4 17h16"/>'),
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
  note: svgWrap('<path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9z"/><path d="M15 3v6h6"/><path d="M7 13h8"/><path d="M7 17h5"/>'),
  check: svgWrap('<path d="M20 6 9 17l-5-5"/>'),
  clock: svgWrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>'),
  euro: svgWrap('<path d="M4.5 10h9"/><path d="M4.5 14h9"/><path d="M16.5 6.6A7 7 0 1 0 16.5 17.4"/>'),
  chart: svgWrap('<path d="M6 20v-7"/><path d="M12 20V5"/><path d="M18 20v-11"/>'),
  today: svgWrap('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  route: svgWrap('<path d="M3 11 21 3l-8 18-2-8z"/>'),
  calendar: svgWrap('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/>'),
  chevronLeft: svgWrap('<path d="M14 6l-6 6 6 6"/>'),
  chevronRight: svgWrap('<path d="M10 6l6 6-6 6"/>'),
  wrench: svgWrap('<path d="M14.7 6.3a4.5 4.5 0 0 1 5.8-1.2l-3 3 .4 2 2 .4 1.6-1.6a4.5 4.5 0 0 1-6.2 5.5l-7 7a2.1 2.1 0 0 1-3-3l7-7a4.5 4.5 0 0 1 2.4-5.1z"/>'),
  package: svgWrap('<path d="M12 2.5 3.5 7v10L12 21.5 20.5 17V7L12 2.5z"/><path d="M3.5 7 12 11.5 20.5 7"/><path d="M12 11.5V21.5"/>'),
  camera: svgWrap('<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  mail: svgWrap('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>')
};

function hydrateIcons(root = document) {
  $$('[data-icon]', root).forEach((el) => {
    const name = el.getAttribute('data-icon');
    if (ICONS[name]) el.innerHTML = ICONS[name];
  });
}

/* ---------- Memoria del dispositivo ---------- */
const LS = {
  business: 'idesk_business_profile',
  printed: 'idesk_printed',
  logoOwner: 'idesk_logo_owner' // di quale account è il logo tenuto sul dispositivo
};
const LEGACY_TRIAL_KEY = 'idesk_local_data';

/* ---------- Voci del menu ----------
   La barra del telefono ha sempre Oggi, Agenda, + (azioni rapide),
   Lavori e Altro; "Altro" apre le altre voci in questa lista.
   Sul PC il menu laterale resta completo, nello stesso ordine. */
const MENU_ITEMS = [
  { name: 'dashboard', label: 'Oggi', icon: 'today' },
  { name: 'calendar', label: 'Agenda', icon: 'calendar' },
  { name: 'jobs', label: 'Lavori', icon: 'briefcase' },
  { name: 'quotes', label: 'Preventivi', icon: 'file' },
  { name: 'clients', label: 'Clienti', icon: 'users' },
  { name: 'money', label: 'Soldi', icon: 'euro' },
  { name: 'warehouse', label: 'Magazzino', icon: 'package' },
  { name: 'notes', label: 'Note', icon: 'note' },
  { name: 'settings', label: 'Impostazioni', icon: 'settings' }
];

const state = {
  mode: null,          // 'cloud' dopo l'accesso
  supa: null,          // collegamento a Supabase
  user: null,          // utente collegato
  profile: loadBusinessProfile(),
  clients: [],
  quotes: [],
  jobs: [],
  apartments: [],
  entries: [],
  materials: [],
  materialMovements: [],
  payments: [],
  priceItems: [],
  measures: [],
  notes: [],
  interventions: [],
  media: [],
  purchases: [],
  purchaseLines: [],
  calendarDate: todayISO(),
  calendarMode: '',    // al primo disegno: settimana su PC, mese sul telefono
  moneySearch: '',
  moneyKind: 'all',
  moneyPeriod: 'all',
  moneyCategory: 'all',
  view: 'dashboard',
  navHistory: [],
  viewRenderedAt: {},
  dataMutatedAt: 0,
  authTab: 'login',
  quoteFilter: 'all',
  jobFilter: 'all',
  clientSearch: '',
  quoteSearch: '',
  jobSearch: '',
  openClientId: null,
  selectedClientId: null,
  installPrompt: null,
  editingQuote: null,
  trialStartedAt: null,
  sampleBusy: false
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
/* Vale per le password nuove (SIC-10). Chi ne ha una più corta entra lo stesso. */
const PASSWORD_MIN = 8;

/* Vero se Supabase ha rifiutato la nuova password perché uguale alla attuale */
function isSamePasswordError(err) {
  const msg = String(err && err.message ? err.message : err || '').toLowerCase();
  const code = String(err && err.code ? err.code : '').toLowerCase();
  return code === 'new_password_same_as_old' ||
    msg.includes('different from the old') ||
    msg.includes('same as the old') ||
    msg.includes('same password');
}

function friendlyAuthError(err) {
  const msg = String(err && err.message ? err.message : err || '').toLowerCase();
  if (isSamePasswordError(err)) return 'Questa è la password attuale: scegli una password diversa per completare il recupero.';
  if (msg.includes('invalid login credentials')) return 'Email o password non corretti. Riprova.';
  if (msg.includes('email not confirmed')) return 'Devi prima confermare la tua email: controlla la posta e clicca il link ricevuto.';
  if (msg.includes('user already registered')) return 'Questa email è già registrata. Passa alla scheda “Accedi”.';
  if (msg.includes('password should be at least')) return 'La password è troppo corta: servono almeno ' + PASSWORD_MIN + ' caratteri.';
  if (msg.includes('rate limit')) return 'Troppi tentativi in poco tempo. Aspetta qualche minuto e riprova.';
  if (msg.includes('failed to fetch') || msg.includes('network')) return 'Non riesco a collegarmi a Supabase. Controlla internet e l’indirizzo del progetto.';
  return 'Non sono riuscito a completare l’operazione. Controlla i dati e riprova.';
}

/* La riga è cambiata (o sparita) dopo che questo dispositivo l'ha letta:
   non si sovrascrive (DAT-4). Lanciato da Store.writeRow(). */
const CONFLICT_CODE = 'modificato-altrove';
function conflictError() {
  const err = new Error('Modificato su un altro dispositivo: ricarica e riprova');
  err.code = CONFLICT_CODE;
  return err;
}

function friendlyError(err) {
  if (err && err.code === CONFLICT_CODE) return err.message;
  if (err && err.code === '23505' && String(err.message).includes('quotes_one_accepted')) return 'In questo lavoro c’è già un preventivo accettato.';
  if (err && err.code === '23505' && String(err.message).includes('quotes_one_next')) return 'C’è già una versione più nuova: tocca “Aggiorna i dati” per vederla.';
  if (err && err.code === '23505' && String(err.message).includes('quotes_number')) return 'C’è già un preventivo con questo numero: scrivine un altro.';
  if (err && err.code === '23503') return 'Ci sono dati collegati, forse aggiunti da un altro dispositivo: premi “Aggiorna i dati” e riprova.';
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

  const startedRaw = state.trialStartedAt || '';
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

/* ---------- Dati di prova rimasti sul dispositivo ----------
   La Prova locale è stata tolta. Chi l'aveva usata può ancora
   scaricare un backup JSON dalla schermata di accesso e importarlo
   dopo l'accesso. I dati sul dispositivo non vengono cancellati. */
function readLegacyTrialData() {
  try {
    const raw = localStorage.getItem(LEGACY_TRIAL_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d && Array.isArray(d.clients) && Array.isArray(d.quotes) && Array.isArray(d.jobs)) {
      if (!Array.isArray(d.apartments)) d.apartments = [];
      if (!Array.isArray(d.entries)) d.entries = [];
      if (!Array.isArray(d.materials)) d.materials = [];
      if (!Array.isArray(d.materialMovements)) d.materialMovements = [];
      if (!Array.isArray(d.priceItems)) d.priceItems = [];
      if (!Array.isArray(d.interventions)) d.interventions = [];
      return d;
    }
  } catch (e) { /* dati rovinati: nessun avviso */ }
  return null;
}

function hasLegacyTrialData() {
  const d = readLegacyTrialData();
  if (!d) return false;
  return ['clients', 'quotes', 'jobs', 'apartments', 'entries', 'materials', 'materialMovements', 'priceItems', 'interventions']
    .some((key) => d[key].length > 0);
}

/* ---------- Appartamenti: aiuti condivisi ---------- */
/* Le righe di un elenco raggruppate per il valore di una colonna. Si preparano
   una volta e si rifanno solo quando l'elenco cambia: con anni di dati,
   scorrerlo per ogni riga disegnata ferma l'app (PRE-4). Vale perché gli
   elenchi in memoria si sostituiscono, non si modificano sul posto. */
const rowIndexes = new Map();

function rowIndex(key, column, order) {
  const name = key + '.' + column;
  const rows = state[key];
  const known = rowIndexes.get(name);
  if (known && known.rows === rows && known.length === rows.length) return known.groups;
  const groups = new Map();
  (order ? rows.slice().sort(order) : rows).forEach((row) => {
    const group = groups.get(row[column]);
    if (group) group.push(row); else groups.set(row[column], [row]);
  });
  rowIndexes.set(name, { rows, length: rows.length, groups });
  return groups;
}

/* Una copia: chi la riceve può ordinarla */
function rowsOf(key, column, value, order) {
  return (rowIndex(key, column, order).get(value) || []).slice();
}

function rowById(key, id) {
  return (rowIndex(key, 'id').get(id) || [null])[0];
}

/* Un conto lungo che si rifà solo quando cambia uno degli elenchi da cui dipende */
const keptResults = new Map();

function keepResult(name, keys, build) {
  const known = keptResults.get(name);
  if (known && keys.every((key, i) => known.rows[i] === state[key] && known.lengths[i] === state[key].length)) return known.value;
  const value = build();
  keptResults.set(name, { rows: keys.map((key) => state[key]), lengths: keys.map((key) => state[key].length), value });
  return value;
}

function apartmentById(id) {
  if (!id) return null;
  return rowById('apartments', id);
}

function apartmentText(apartment) {
  if (!apartment) return '';
  return [apartment.label, apartment.address, apartment.city, apartment.postal_code]
    .filter(Boolean)
    .join(' ');
}

/* "piano 3, interno 5": facoltativi, e senza ripetere la parola se c'è già */
function apartmentInside(apartment) {
  if (!apartment) return '';
  const floor = String(apartment.floor || '').trim();
  const unit = String(apartment.unit || '').trim();
  return [
    floor && (/piano/i.test(floor) ? floor : 'piano ' + floor),
    unit && (/^int/i.test(unit) ? unit : 'interno ' + unit)
  ].filter(Boolean).join(', ');
}

/* Un cliente è una persona oppure no: azienda, condominio, negozio */
const CLIENT_KINDS = { privato: 'Privato', azienda: 'Azienda o altro' };
const APARTMENT_KINDS = { appartamento: 'Appartamento', negozio: 'Negozio', ufficio: 'Ufficio', struttura: 'Struttura', altro: 'Altro' };

function apartmentName(id) {
  const apartment = apartmentById(id);
  if (!apartment) return '';
  return (apartment.label || '').trim() || apartment.address || 'Appartamento';
}

function fillApartmentSelect(selectEl, clientId, selectedId) {
  if (!selectEl) return;
  selectEl.innerHTML = '';

  if (!clientId) {
    selectEl.innerHTML = '<option value="">Prima scegli il cliente</option>';
    return;
  }

  const list = clientApartments(clientId);
  let html = '<option value="">Nessun appartamento</option>';
  list.forEach((a) => {
    const label = (a.label || '').trim() || a.address || 'Appartamento';
    const extra = a.label && a.address ? ' — ' + a.address : '';
    const inside = apartmentInside(a);
    html += '<option value="' + esc(a.id) + '">' + esc(label + extra + (inside ? ', ' + inside : '')) + '</option>';
  });
  selectEl.innerHTML = html;

  if (selectedId) selectEl.value = selectedId;
}

function clientApartments(clientId) {
  return clientId ? rowsOf('apartments', 'client_id', clientId) : [];
}

function getSelectedApartmentId(clientId, apartmentSelectId) {
  const sel = $(apartmentSelectId);
  if (!sel || !sel.value) return null;

  const apartment = apartmentById(sel.value);
  if (!apartment || apartment.client_id !== clientId) return null;
  return apartment.id;
}

/* ---------- Pagamenti, collegamento preventivo-lavoro e foto ---------- */
const PAYMENT_METHODS = ['Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro'];

function normalizePayments(list) {
  if (!Array.isArray(list)) return [];
  return list.map((p) => ({
    date: String((p && p.date) || '').slice(0, 10) || todayISO(),
    amount: round2(Math.max(0, Number(p && p.amount) || 0)),
    method: PAYMENT_METHODS.includes(p && p.method) ? p.method : 'Bonifico',
    notes: String((p && p.notes) || '').trim().slice(0, 120)
  })).filter((p) => p.amount > 0);
}

/* I pagamenti di un preventivo, dal più vecchio */
function quotePayments(quoteId) {
  return rowsOf('payments', 'quote_id', quoteId, (a, b) =>
    String(a.date).localeCompare(String(b.date)) || String(a.created_at).localeCompare(String(b.created_at)));
}

function quotePaidTotal(quote) {
  return round2(quotePayments(quote && quote.id).reduce((sum, p) => sum + Number(p.amount || 0), 0));
}

function quoteRemaining(quote) {
  return round2(Math.max(0, Number(quote && quote.total || 0) - quotePaidTotal(quote)));
}

function normalizePhotos(list) {
  if (!Array.isArray(list)) return [];
  return list.map((p) => ({
    data_url: String((p && p.data_url) || ''),
    caption: String((p && p.caption) || '').trim().slice(0, 100),
    created_at: String((p && p.created_at) || new Date().toISOString())
  })).filter((p) => p.data_url.startsWith('data:image/')).slice(0, 6);
}

function jobFromQuote(quoteId) {
  const quote = quoteId && rowById('quotes', quoteId);
  return quote ? jobById(quote.job_id) : null;
}

/* I preventivi di un lavoro, dal più vecchio */
function jobQuotes(jobId) {
  return rowsOf('quotes', 'job_id', jobId)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.number).localeCompare(String(b.number), 'it', { numeric: true }));
}

/* ---------- Versioni dei preventivi (deciso il 26 dicembre 2026) ----------
   replaces_id è la versione prima; ogni versione ne ha al massimo una dopo. */
const QUOTE_STATUSES = ['Bozza', 'Inviato', 'Accettato', 'Rifiutato', 'Annullato', 'Sostituito'];
const QUOTE_ENDED = ['Rifiutato', 'Annullato', 'Sostituito'];

function quoteAfter(quote) {
  return (quote && rowsOf('quotes', 'replaces_id', quote.id)[0]) || null;
}

/* Le versioni prima, dalla più vecchia */
function quotesBefore(quote) {
  const list = [];
  let row = quote && quote.replaces_id ? rowById('quotes', quote.replaces_id) : null;
  while (row && row.id !== quote.id && !list.includes(row)) {
    list.unshift(row);
    row = row.replaces_id ? rowById('quotes', row.replaces_id) : null;
  }
  return list;
}

/* Tutte, compresa questa, dalla più vecchia */
function quoteVersions(quote) {
  const list = quotesBefore(quote).concat(quote || []);
  let row = quoteAfter(quote);
  while (row && !list.includes(row)) {
    list.push(row);
    row = quoteAfter(row);
  }
  return list;
}

/* « · versione 2», niente se è la prima */
function quoteVersionText(quote, before = ' · ') {
  const older = quotesBefore(quote).length;
  return older ? before + 'versione ' + (older + 1) : '';
}

/* Negli elenchi si vede solo l'ultima versione. Quella accettata torna a
   vedersi se la nuova è stata rifiutata o annullata: è ancora lei che vale. */
function quoteListed(quote) {
  if (!quoteAfter(quote)) return true;
  return quote.status === 'Accettato' && QUOTE_ENDED.includes(quoteVersions(quote).pop().status);
}

/* Quello che conta: l'accettato, altrimenti l'ultimo ancora valido */
function jobQuote(jobId) {
  const quotes = jobQuotes(jobId);
  return quotes.find((q) => q.status === 'Accettato') || quotes.filter((q) => !QUOTE_ENDED.includes(q.status)).pop() || quotes.pop() || null;
}

/* Pagato sulle altre versioni e, per l'accettato, sugli altri preventivi dello
   stesso lavoro. Quello che manca è già meno. Stessa regola di save_payment. */
function quotePaidElsewhere(quote) {
  if (!quote) return 0;
  const others = new Set(quoteVersions(quote));
  if (quote.job_id && quote.status === 'Accettato') jobQuotes(quote.job_id).forEach((q) => others.add(q));
  return round2([...others].filter((q) => q.id !== quote.id).reduce((sum, q) => sum + quotePaidTotal(q), 0));
}

function quoteDue(quote) {
  return round2(Math.max(0, quoteRemaining(quote) - quotePaidElsewhere(quote)));
}

/* ---------- Soldi (entrate/spese) e magazzino: aiuti condivisi ---------- */
const ENTRY_KINDS = ['entrata', 'spesa'];
const MATERIAL_KINDS = ['acquisto', 'uso', 'rettifica'];

function normalizeEntry(entry) {
  const e = entry || {};
  return {
    kind: ENTRY_KINDS.includes(e.kind) ? e.kind : 'spesa',
    amount: round2(Math.max(0, Number(e.amount) || 0)),
    date: String(e.date || '').slice(0, 10) || todayISO(),
    category: String(e.category || '').trim().slice(0, 60) || 'Varie',
    description: String(e.description || '').trim().slice(0, 160),
    contact_name: String(e.contact_name || '').trim().slice(0, 120),
    method: PAYMENT_METHODS.includes(e.method) ? e.method : 'Bonifico',
    client_id: e.client_id || null,
    job_id: e.job_id || null,
    quote_id: e.quote_id || null,
    notes: String(e.notes || '').trim().slice(0, 200)
  };
}

function jobById(id) {
  if (!id) return null;
  return rowById('jobs', id);
}

function materialById(id) {
  if (!id) return null;
  return rowById('materials', id);
}

function fillJobSelect(selectEl, selectedId, placeholder, jobs = state.jobs) {
  if (!selectEl) return;
  let html = '<option value="">' + esc(placeholder || 'Nessun lavoro collegato') + '</option>';
  jobs.forEach((j) => {
    const label = (j.title || 'Lavoro') + (j.client_id ? ' — ' + clientName(j.client_id) : '');
    html += '<option value="' + esc(j.id) + '">' + esc(label) + '</option>';
  });
  selectEl.innerHTML = html;
  if (selectedId) selectEl.value = selectedId;
  /* Un lavoro che non è nell'elenco: resta la prima voce, non una casella vuota */
  if (selectEl.selectedIndex < 0) selectEl.selectedIndex = 0;
}

function formatQty(value) {
  const n = round2(Number(value) || 0);
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace('.', ',').replace(/0$/, '');
}

function manualEntriesTotal(kind) {
  return round2(state.entries
    .map(normalizeEntry)
    .filter((e) => e.kind === kind)
    .reduce((sum, e) => sum + e.amount, 0));
}

/* Le righe di un acquisto, nel loro ordine */
function purchaseLinesOf(purchaseId) {
  return rowsOf('purchaseLines', 'purchase_id', purchaseId, (a, b) => a.position - b.position);
}

/* I conti di tutti i lavori in una passata sola (PRE-4), per id del lavoro.
   Preventivato e acquisti sono senza IVA (deciso dall'utente il 25 dicembre
   2026); le spese a mano non dicono l'IVA e contano come sono scritte. */
function allJobAccounts() {
  return keepResult('accounts', ['jobs', 'quotes', 'payments', 'purchaseLines', 'materialMovements', 'entries'], buildJobAccounts);
}

function buildJobAccounts() {
  const accounts = new Map(state.jobs.map((j) =>
    [j.id, { quote: null, quoted: 0, bought: 0, materials: 0, expenses: 0, paid: 0, income: 0 }]));
  const add = (jobId, key, amount) => {
    const account = accounts.get(jobId);
    if (account) account[key] += amount;
  };
  state.quotes.forEach((q) => {
    add(q.job_id, 'paid', quotePaidTotal(q));
    if (q.status !== 'Accettato' || !accounts.has(q.job_id)) return;
    accounts.get(q.job_id).quote = q;
    add(q.job_id, 'quoted', Number(q.subtotal || 0));
  });
  state.purchaseLines.forEach((l) => add(l.job_id, 'bought', purchaseLineTotals(l).net));
  state.materialMovements.filter((m) => m.kind === 'uso')
    .forEach((m) => add(m.job_id, 'materials', Math.abs(Number(m.quantity || 0)) * Number(m.unit_cost || 0)));
  state.entries.map(normalizeEntry)
    .forEach((e) => add(e.job_id, e.kind === 'entrata' ? 'income' : 'expenses', e.amount));
  accounts.forEach((a) => {
    ['quoted', 'bought', 'materials', 'expenses', 'paid', 'income'].forEach((key) => { a[key] = round2(a[key]); });
    a.spent = round2(a.bought + a.materials + a.expenses);
    a.received = round2(a.paid + a.income);
    /* Senza un preventivo accettato non c'è un prezzo da cui partire */
    a.margin = a.quote ? round2(a.quoted - a.spent) : null;
    /* Allora si dice quanto resta di quello incassato (richiesta del 26 dicembre 2026) */
    a.left = !a.quote && a.received ? round2(a.received - a.spent) : null;
  });
  return accounts;
}

function purchasesTotal() {
  return round2(state.materialMovements
    .filter((m) => m.kind === 'acquisto' && !m.purchase_id)
    .reduce((sum, m) => sum + Math.abs(Number(m.quantity || 0)) * Number(m.unit_cost || 0), 0));
}

/* ---------- Listino prezzi: aiuti ---------- */
function normalizePriceItem(item) {
  const it = item || {};
  return {
    description: String(it.description || '').trim().slice(0, 160),
    price: round2(Math.max(0, Number(it.price) || 0)),
    vat: [0, 4, 5, 10, 22].includes(Number(it.vat)) ? Number(it.vat) : 22,
    notes: String(it.notes || '').trim().slice(0, 200)
  };
}

function priceItemById(id) {
  if (!id) return null;
  return state.priceItems.find((p) => p.id === id) || null;
}

/* ---------- Interventi programmati: aiuti ---------- */
const INTERVENTION_STATUSES = ['Programmato', 'In corso', 'Completato', 'Annullato'];

/* "09:30:00" (database) o "09:30" (campo ora) -> "09:30"; altro -> "" */
function hourText(value) {
  const match = /^((?:[01]\d|2[0-3]):[0-5]\d)(?::\d\d)?$/.exec(String(value || '').trim());
  return match ? match[1] : '';
}

/* Ora di inizio. I backup vecchi hanno solo time, scritta come testo. */
function interventionStart(i) {
  return hourText(i.start_time === undefined ? i.time : i.start_time);
}

/* Inizio e fine in ore con i decimali (9.5 = 09:30); senza fine dura un'ora.
   null se non ha un'ora di inizio. */
function interventionSpan(i) {
  const hour = (text) => Number(text.slice(0, 2)) + Number(text.slice(3, 5)) / 60;
  const start = interventionStart(i);
  const end = hourText(i.end_time);
  return start ? { at: hour(start), end: end ? hour(end) : hour(start) + 1 } : null;
}

/* Interventi ancora da finire che si accavallano con questo, nello stesso giorno.
   Uno finito o annullato, o senza ora, non si accavalla. */
function interventionOverlaps(item) {
  const open = (i) => i.status !== 'Completato' && i.status !== 'Annullato';
  const span = interventionSpan(item);
  if (!span || !open(item)) return [];
  return state.interventions.filter((i) => {
    if (i.id === item.id || !open(i) || String(i.date || '').slice(0, 10) !== item.date) return false;
    const other = interventionSpan(i);
    return !!other && other.at < span.end && other.end > span.at;
  }).sort((a, b) => interventionStart(a).localeCompare(interventionStart(b)));
}

/* "ven 25 dic 2026" */
function fmtWeekday(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/* Lo stesso intervento in un altro momento, con la stessa durata.
   null se finirebbe dopo mezzanotte. start vuoto: senza ora. */
function movedIntervention(i, date, start) {
  const moved = { ...i, date, start_time: start || null, end_time: null };
  if (i.all_day || !start) return moved;
  const minutes = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
  const end = hourText(i.end_time);
  if (!interventionStart(i) || !end) return moved;
  const last = minutes(start) + minutes(end) - minutes(interventionStart(i));
  if (last >= 24 * 60) return null;
  moved.end_time = String(Math.floor(last / 60)).padStart(2, '0') + ':' + String(last % 60).padStart(2, '0');
  return moved;
}

/* Come si legge l'orario: "09:00–12:30", "09:00", "Tutto il giorno" o "" */
function interventionHours(i) {
  if (i.all_day) return 'Tutto il giorno';
  const end = hourText(i.end_time);
  return interventionStart(i) + (end ? '–' + end : '');
}

function normalizeIntervention(item) {
  const it = item || {};
  const allDay = it.all_day === true;
  const start = allDay ? '' : interventionStart(it);
  const end = hourText(it.end_time);
  return {
    job_id: it.job_id || null,
    title: String(it.title || '').trim().slice(0, 160),
    date: String(it.date || '').slice(0, 10) || todayISO(),
    start_time: start || null,
    end_time: start && end > start ? end : null,
    all_day: allDay,
    assigned_to: String(it.assigned_to || '').trim().slice(0, 80),
    status: INTERVENTION_STATUSES.includes(it.status) ? it.status : 'Programmato',
    notes: String(it.notes || '').trim().slice(0, 200)
  };
}

function interventionsForJob(jobId) {
  if (!jobId) return [];
  return rowsOf('interventions', 'job_id', jobId)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) ||
      interventionStart(a).localeCompare(interventionStart(b)));
}

function nextInterventionForJob(jobId) {
  const today = todayISO();
  const open = interventionsForJob(jobId)
    .filter((i) => i.status !== 'Completato' && i.status !== 'Annullato');
  return open.find((i) => i.date >= today) || open[0] || null;
}

function interventionDiffDays(dateStr) {
  const d = new Date(String(dateStr || '').slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return null;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 86400000);
}

/* L'ora di adesso con i decimali (9.5 = 09:30) */
function hourNow() {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

/* A che punto è un intervento, guardando l'orologio (richiesta del 24 dicembre
   2026): all'ora prevista inizia da solo, dopo la fine aspetta che l'artigiano
   dica com'è andata. Uno annullato torna fra quelli da programmare. Il vecchio
   stato "In corso" del database vale come "Programmato". */
function interventionPhase(i) {
  if (i.status === 'Completato') return 'Completato';
  if (i.status === 'Annullato') return 'Da programmare';
  const diff = interventionDiffDays(i.date);
  if (diff === null || diff > 0) return 'Programmato';
  if (diff < 0) return 'Da confermare';
  if (i.all_day) return 'In corso';
  const span = interventionSpan(i);
  if (!span || hourNow() < span.at) return 'Programmato';
  return hourNow() < span.end ? 'In corso' : 'Da confermare';
}

/* Iniziato e senza ancora un esito */
function interventionStarted(i) {
  return ['In corso', 'Da confermare'].includes(interventionPhase(i));
}

/* Lo stato di un lavoro si capisce dai suoi interventi (richiesta del 24
   dicembre 2026). Solo la chiusura è scelta dall'artigiano, dentro la scheda:
   nel database resta scritta "Completato". Chi ha già gli interventi del
   lavoro li passa, così non si cercano di nuovo. */
function jobStatus(job, own) {
  if (job.status === 'Completato') return 'Chiuso';
  const visits = (own || interventionsForJob(job.id)).filter((i) => i.status !== 'Annullato');
  if (!visits.length) return 'Da iniziare';
  return visits.some((i) => i.status === 'Completato' || interventionStarted(i)) ? 'In corso' : 'Programmato';
}

function isoFromDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* Interventi della settimana (da lunedì) che contiene il giorno, senza gli annullati */
function weekInterventions(dateStr) {
  const monday = new Date(String(dateStr || todayISO()).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(monday.getTime())) return [];
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const from = isoFromDate(monday);
  const to = isoFromDate(sunday);
  const key = (i) => String(i.date).slice(0, 10) + ' ' + interventionStart(i);
  return state.interventions
    .filter((i) => i.date && i.status !== 'Annullato' && String(i.date).slice(0, 10) >= from && String(i.date).slice(0, 10) <= to)
    .sort((a, b) => key(a).localeCompare(key(b)));
}

/* File .ics per il calendario del telefono. Le ore sono in UTC, così valgono
   anche con l'ora legale; senza ora di fine dura un'ora, senza ora di inizio
   occupa tutto il giorno. */
function calendarFile(list) {
  const clean = (text) => String(text || '').replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');
  const utc = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  /* Le righe del formato sono al massimo di 75 byte: il resto va a capo con uno spazio */
  const fold = (line) => {
    const rows = [''];
    let size = 0;
    for (const char of line) {
      const bytes = new TextEncoder().encode(char).length;
      if (size + bytes > 74) { rows.push(' '); size = 1; }
      rows[rows.length - 1] += char;
      size += bytes;
    }
    return rows.join('\r\n');
  };
  const events = list.flatMap((i) => {
    const { job, address, inside } = interventionPlace(i);
    const day = String(i.date).slice(0, 10);
    const start = interventionStart(i);
    const next = new Date(day + 'T00:00:00');
    next.setDate(next.getDate() + 1);
    const from = new Date(day + 'T' + (start || '00:00') + ':00');
    const end = hourText(i.end_time);
    const to = end ? new Date(day + 'T' + end + ':00') : new Date(from.getTime() + 3600000);
    const notes = [job && job.title !== i.title ? 'Lavoro: ' + job.title : '', inside, i.assigned_to ? 'Assegnato a ' + i.assigned_to : '', i.notes].filter(Boolean).join('\n');
    return ['BEGIN:VEVENT', 'UID:' + i.id + '@idesk', 'DTSTAMP:' + utc(new Date()),
      ...(start && !i.all_day ? ['DTSTART:' + utc(from), 'DTEND:' + utc(to)]
        : ['DTSTART;VALUE=DATE:' + day.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + isoFromDate(next).replace(/-/g, '')]),
      'SUMMARY:' + clean((i.title || 'Intervento') + (job && job.client_id ? ' - ' + clientName(job.client_id) : '')),
      ...(address ? ['LOCATION:' + clean(address)] : []), ...(notes ? ['DESCRIPTION:' + clean(notes)] : []), 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//iDesk//Agenda//IT', ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
