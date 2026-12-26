#!/usr/bin/env node
/* ============================================================
   iDesk — Smoke test
   ------------------------------------------------------------
   Verifica i flussi principali in un browser Chrome headless.
   Non installa dipendenze: usa Node 22+ e Chrome.

   Uso:
     1. python -m http.server 8765
     2. Chrome con --remote-debugging-port=9222
     3. node tests/smoke.mjs
   ============================================================ */

import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const BASE_URL = process.env.IDESK_URL || 'http://127.0.0.1:8765/';
const CDP_URL = (process.env.IDESK_CDP || 'http://127.0.0.1:9222').replace(/\/+$/, '');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let ws = null;
let messageId = 0;
const pending = new Map();
const runtimeErrors = [];
const results = [];
const secretValues = new Set();

/* Email, password e chiavi della parte cloud non devono mai comparire
   nei messaggi stampati a schermo o nei dettagli dei controlli. */
function redact(text) {
  let out = String(text == null ? '' : text);
  for (const value of secretValues) {
    if (value && value.length >= 6) out = out.split(value).join('***');
  }
  return out;
}

function check(name, ok, detail = '') {
  const passed = !!ok;
  const safeDetail = redact(detail);
  results.push({ name, passed, detail: safeDetail });
  console.log(`${passed ? 'OK  ' : 'FAIL'} ${name}${safeDetail ? ' - ' + safeDetail : ''}`);
}

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++messageId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });

  if (result.exceptionDetails) {
    const description = result.exceptionDetails.exception && result.exceptionDetails.exception.description;
    console.error('\n--- Errore durante una verifica ---');
    console.error('Espressione:', redact(String(expression).slice(0, 300)));
    if (description) console.error(redact(description));
    if (result.exceptionDetails.stackTrace) {
      console.error(redact(JSON.stringify(result.exceptionDetails.stackTrace).slice(0, 1500)));
    }
    throw new Error(redact(description || result.exceptionDetails.text || 'Errore JavaScript nella pagina'));
  }

  return result.result.value;
}

async function connect() {
  let list;
  try {
    const response = await fetch(`${CDP_URL}/json/list`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    list = await response.json();
  } catch (err) {
    throw new Error(
      `Chrome non raggiungibile su ${CDP_URL}. Avvialo con --remote-debugging-port=9222. (${err.message})`
    );
  }

  const page = list.find((target) => target.type === 'page');
  if (!page) throw new Error('Nessuna scheda Chrome trovata. Apri about:blank.');

  ws = new WebSocket(page.webSocketDebuggerUrl);

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);

    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
      return;
    }

    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails || {};
      const thrown = details.exception || {};
      runtimeErrors.push(thrown.description || details.text || 'Eccezione');
    }

    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      const text = (message.params.args || [])
        .map((arg) => arg.value || arg.description || '')
        .join(' ');
      runtimeErrors.push(text || 'console.error');
    }
  };

  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('Connessione CDP fallita'));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  /* Salva come fa l'artigiano: Avanti di card in card, poi Salva. Se una card
     si ferma perché manca qualcosa, ci si ferma lì */
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__save = (selector) => {
    const form = document.querySelector(selector);
    while (form.querySelector('[type="submit"]').hidden) {
      const step = form.dataset.step;
      form.querySelector('[data-step-next]').click();
      if (form.dataset.step === step) return;
    }
    form.requestSubmit();
  };` });
}

/* Apre o ricarica la pagina e aspetta che l'app sia davvero pronta: la
   libreria Supabase arriva dalla rete, quindi un tempo fisso non basta. */
async function openPage(method, params) {
  await evaluate('window.__paginaVecchia = true');
  await send(method, params);
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    let ready = false;
    try {
      const r = await send('Runtime.evaluate', {
        returnByValue: true,
        expression: `!window.__paginaVecchia && document.readyState === 'complete' && typeof closeModal === 'function' &&
          (!document.querySelector('#auth-screen').hidden || !document.querySelector('#app').hidden)`
      });
      ready = !!(r.result && r.result.value === true);
    } catch (err) { /* pagina in cambio: si riprova */ }
    if (ready) { await sleep(500); return; }
    await sleep(100);
  }
  throw new Error('La pagina non è pronta dopo 30 secondi: controlla rete e server locale.');
}

/* Aspetta finche' l'espressione nella pagina diventa vera e ne restituisce il valore. */
async function waitForValue(expression, timeoutMs = 20000, intervalMs = 200) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const value = await evaluate(expression);
      if (value) return value;
    } catch (err) { /* pagina in cambio: si riprova */ }
    await sleep(intervalMs);
  }
  return null;
}

/* Legge le due variabili della parte cloud. Senza variabili si salta;
   con un indirizzo del database vero il test si ferma prima di ogni accesso. */
function readCloudConfig() {
  const url = String(process.env.IDESK_TEST_URL || '').trim().replace(/\/+$/, '');
  const key = String(process.env.IDESK_TEST_KEY || '').trim();
  if (!url && !key) return { mode: 'skip' };
  if (!url || !key) return { mode: 'invalid', reason: 'servono sia IDESK_TEST_URL sia IDESK_TEST_KEY' };
  if (/brnmxombgeaxcdtubfcr/i.test(url)) {
    return { mode: 'invalid', reason: 'IDESK_TEST_URL punta al database vero: mi fermo' };
  }
  const match = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/i.exec(url);
  if (!match) return { mode: 'invalid', reason: "IDESK_TEST_URL non e' l'indirizzo di un progetto Supabase" };
  if (looksLikeServiceRole(key)) {
    return { mode: 'invalid', reason: 'IDESK_TEST_KEY sembra la chiave segreta service_role: mi fermo' };
  }
  return { mode: 'ok', url, key, ref: match[1].toLowerCase() };
}

function looksLikeServiceRole(key) {
  if (/service_role/i.test(key)) return true;
  const parts = String(key || '').split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (payload && payload.role === 'service_role') return true;
    } catch (err) { /* non e' un JWT leggibile: basta il controllo sul testo */ }
  }
  return false;
}

/* Parte cloud: gira solo sul database di prova, con due utenti finti
   creati al momento. I loro dati non vengono mai stampati. */
async function cloudPart() {
  const config = readCloudConfig();
  if (config.mode === 'skip') {
    console.log('\nParte cloud saltata: IDESK_TEST_URL e IDESK_TEST_KEY non sono impostate.');
    return;
  }
  if (config.mode === 'invalid') {
    check('Parte cloud: configurazione del progetto di prova', false, config.reason);
    return;
  }

  secretValues.add(config.url);
  secretValues.add(config.key);
  const creds = {
    a: {
      emailLocal: 'idesk-smoke-a-' + randomBytes(6).toString('hex'),
      password: randomBytes(18).toString('base64url')
    },
    b: {
      emailLocal: 'idesk-smoke-b-' + randomBytes(6).toString('hex'),
      password: randomBytes(18).toString('base64url')
    }
  };
  secretValues.add(creds.a.password);
  secretValues.add(creds.b.password);

  const fakeDomains = ['example.com', 'example.org', 'example.net', 'idesk-prova.example'];

  const registerUser = async (key) => {
    let lastError = '';
    for (const domain of fakeDomains) {
      const email = creds[key].emailLocal + '@' + domain;
      secretValues.add(email);
      await evaluate(`(() => {
        window.__ideskCloud.creds.${key}.email = ${JSON.stringify(email)};
        window.__ideskCloud.creds.${key}.attempts.push(${JSON.stringify(email)});
        window.__ideskCloudSave();
        return true;
      })()`);

      const ready = await waitForValue(`(() => {
        if (document.querySelector('#auth-screen').hidden) return null;
        const tab = document.querySelector('[data-auth-tab="signup"]');
        if (!tab || tab.hidden) return null;
        return true;
      })()`, 15000);
      if (!ready) return { ok: false, error: 'schermata di registrazione non disponibile' };

      await evaluate(`(() => {
        document.querySelector('[data-auth-tab="signup"]').click();
        document.querySelector('#auth-email').value = window.__ideskCloud.creds.${key}.email;
        document.querySelector('#auth-password').value = window.__ideskCloud.creds.${key}.password;
        document.querySelector('#auth-form').requestSubmit();
        return true;
      })()`);

      const outcome = await waitForValue(`(() => {
        if (!document.querySelector('#app').hidden && state.mode === 'cloud' && state.user) {
          return { ok: state.user.email === window.__ideskCloud.creds.${key}.email };
        }
        const err = document.querySelector('#auth-error');
        if (err && !err.hidden && err.textContent.trim()) {
          return { ok: false, error: err.textContent.trim().slice(0, 160) };
        }
        return null;
      })()`, 30000);
      if (!outcome) return { ok: false, error: 'nessuna risposta da Supabase' };
      if (outcome.ok) return { ok: true };

      lastError = outcome.error || 'errore sconosciuto';
      if (/troppi tentativi|collegarmi|password/i.test(lastError)) return { ok: false, error: lastError };
      /* Dominio finto rifiutato da Supabase: si prova il successivo. */
      await sleep(400);
    }
    return { ok: false, error: lastError || 'Supabase ha rifiutato le email finte' };
  };

  const logoutUser = async () => {
    await evaluate(`(() => {
      showView('dashboard');
      document.querySelector('#btn-logout').click();
      return true;
    })()`);
    const opened = await waitForValue(`!document.querySelector('#confirm-modal').hidden`, 5000);
    if (!opened) return false;
    await evaluate(`document.querySelector('#confirm-ok').click(); true`);
    return !!(await waitForValue(`!document.querySelector('#auth-screen').hidden && state.mode === null`, 15000));
  };

  const loginUser = async (key) => {
    await evaluate(`(() => {
      document.querySelector('[data-auth-tab="login"]').click();
      document.querySelector('#auth-email').value = window.__ideskCloud.creds.${key}.email;
      document.querySelector('#auth-password').value = window.__ideskCloud.creds.${key}.password;
      document.querySelector('#auth-form').requestSubmit();
      return true;
    })()`);
    const outcome = await waitForValue(`(() => {
      if (!document.querySelector('#app').hidden && state.mode === 'cloud' && state.user) {
        return { ok: state.user.email === window.__ideskCloud.creds.${key}.email };
      }
      const err = document.querySelector('#auth-error');
      if (err && !err.hidden && err.textContent.trim()) {
        return { ok: false, error: err.textContent.trim().slice(0, 160) };
      }
      return null;
    })()`, 30000);
    if (!outcome) return { ok: false, error: 'nessuna risposta da Supabase' };
    return outcome;
  };

  const createSampleData = async () => {
    // Cliente
    await evaluate(`document.querySelector('[data-action="new-client"]').click(); true`);
    if (!(await waitForValue(`!document.querySelector('#client-modal').hidden`, 5000))) {
      check('Parte cloud: cliente salvato nel database di prova', false, 'modulo cliente non aperto');
      throw new Error('modulo cliente non aperto');
    }
    await evaluate(`(() => {
      document.querySelector('#client-name').value = 'Cliente Prova Cloud A';
      writeAddress('client', { address: 'Via Prova', number: '1', city: 'Milano', postal: '20121' });
      document.querySelector('#client-notes').value = 'Dati inventati per il test automatico';
      __save('#client-form');
      document.querySelector('#confirm-ok').click();
      return true;
    })()`);
    const clientSaved = !!(await waitForValue(`state.clients.length === 1 &&
      state.clients[0].name === 'Cliente Prova Cloud A' && state.clients[0].user_id === state.user.id`, 20000));
    check('Parte cloud: cliente salvato nel database di prova', clientSaved);
    if (!clientSaved) throw new Error('cliente non salvato nel database di prova');

    // Preventivo: 2 x 100 + IVA 22% = 244
    await evaluate(`document.querySelector('[data-action="new-quote"]').click(); true`);
    if (!(await waitForValue(`!document.querySelector('#quote-modal').hidden`, 5000))) {
      check('Parte cloud: preventivo salvato nel database di prova', false, 'modulo preventivo non aperto');
      throw new Error('modulo preventivo non aperto');
    }
    await evaluate(`(() => {
      const select = document.querySelector('#quote-client');
      select.value = state.clients[0].id;
      const row = document.querySelector('#quote-lines .line-row');
      row.querySelector('.line-desc').value = 'Riparazione porta';
      const qty = row.querySelector('.line-qty');
      qty.value = '2';
      qty.dispatchEvent(new Event('input', { bubbles: true }));
      const price = row.querySelector('.line-price');
      price.value = '100';
      price.dispatchEvent(new Event('input', { bubbles: true }));
      const vat = row.querySelector('.line-vat');
      vat.value = '22';
      vat.dispatchEvent(new Event('change', { bubbles: true }));
      __save('#quote-form');
      return true;
    })()`);
    const quoteSaved = !!(await waitForValue(`state.quotes.length === 1 &&
      Number(state.quotes[0].total) === 244 && state.quotes[0].client_id === state.clients[0].id`, 20000));
    check('Parte cloud: preventivo salvato nel database di prova', quoteSaved);
    if (!quoteSaved) throw new Error('preventivo non salvato nel database di prova');

    // Lavoro
    await evaluate(`document.querySelector('[data-action="new-job"]').click(); true`);
    if (!(await waitForValue(`!document.querySelector('#job-modal').hidden`, 5000))) {
      check('Parte cloud: lavoro salvato nel database di prova', false, 'modulo lavoro non aperto');
      throw new Error('modulo lavoro non aperto');
    }
    await evaluate(`(async () => {
      await Store.saveApartment({ client_id: state.clients[0].id, address: 'Via Cloud 1' });
      document.querySelector('#job-title').value = 'Lavoro Prova Cloud A';
      const select = document.querySelector('#job-client');
      select.value = state.clients[0].id;
      fillJobApartment(select.value, '');
      __save('#job-form');
      return true;
    })()`);
    const jobSaved = !!(await waitForValue(`state.jobs.length === 1 &&
      state.jobs[0].title === 'Lavoro Prova Cloud A' && state.jobs[0].client_id === state.clients[0].id &&
      state.jobs[0].apartment_id === state.apartments[0].id`, 20000));
    check('Parte cloud: lavoro salvato nel database di prova', jobSaved);
    if (!jobSaved) throw new Error('lavoro non salvato nel database di prova');

    // Intervento collegato al lavoro
    await evaluate(`showView('jobs'); true`);
    await sleep(300);
    const editOpened = await evaluate(`(() => {
      const btn = document.querySelector('#jobs-list [data-action="edit-job"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!editOpened || !(await waitForValue(`!document.querySelector('#job-modal').hidden`, 5000))) {
      check('Parte cloud: intervento salvato nel database di prova', false, 'modulo lavoro non aperto');
      throw new Error('modulo lavoro non aperto');
    }
    await evaluate(`document.querySelector('#add-intervention-btn').click(); true`);
    if (!(await waitForValue(`!document.querySelector('#intervention-modal').hidden &&
      document.querySelector('#intervention-job').value === state.jobs[0].id`, 5000))) {
      check('Parte cloud: intervento salvato nel database di prova', false, 'modulo intervento non aperto');
      throw new Error('modulo intervento non aperto');
    }
    await evaluate(`(() => {
      document.querySelector('#intervention-title').value = 'Sopralluogo Prova Cloud A';
      document.querySelector('#intervention-date').value = todayISO();
      document.querySelector('#intervention-time').value = '09:30';
      __save('#intervention-form');
      return true;
    })()`);
    const interventionSaved = !!(await waitForValue(`state.interventions.length === 1 &&
      state.interventions[0].title === 'Sopralluogo Prova Cloud A' &&
      state.interventions[0].time === '09:30' && state.interventions[0].job_id === state.jobs[0].id`, 20000));
    check('Parte cloud: intervento salvato nel database di prova', interventionSaved);
    if (!interventionSaved) throw new Error('intervento non salvato nel database di prova');
  };

  const cleanupUsers = async () => evaluate(`(async () => {
    const cloud = window.__ideskCloud;
    const makeClient = () => window.supabase.createClient(cloud.url, cloud.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
      }
    });
    const out = {};
    for (const key of ['a', 'b']) {
      const user = cloud.creds[key];
      const problems = [];
      for (const email of user.attempts) {
        const client = makeClient();
        try {
          const signIn = await client.auth.signInWithPassword({ email, password: user.password });
          if (!signIn.error) {
            const deleted = await client.rpc('delete_my_account');
            if (deleted.error) problems.push('cancellazione non riuscita');
            try { await client.auth.signOut(); } catch (err) { /* niente */ }
          } else {
            const msg = String(signIn.error.message || '').toLowerCase();
            if (!msg.includes('invalid login credentials')) problems.push('accesso non riuscito');
          }
        } catch (err) {
          problems.push('errore di rete');
        }
        const checkClient = makeClient();
        try {
          const again = await checkClient.auth.signInWithPassword({ email, password: user.password });
          if (again.data && again.data.session) {
            problems.push('account ancora presente');
            try { await checkClient.auth.signOut(); } catch (err) { /* niente */ }
          } else {
            const msg = String((again.error && again.error.message) || '').toLowerCase();
            if (!msg.includes('invalid login credentials')) problems.push('verifica non riuscita');
          }
        } catch (err) {
          problems.push('verifica di rete non riuscita');
        }
      }
      out[key] = { attempts: user.attempts.length, problems };
    }
    return out;
  })()`);

  const injection = `(() => {
    const initial = ${JSON.stringify({
      url: config.url,
      key: config.key,
      creds: {
        a: { password: creds.a.password },
        b: { password: creds.b.password }
      }
    })};
    /* Gli indirizzi gia' provati restano salvati anche dopo le ricariche,
       cosi' alla fine la pulizia sa quali account eliminare. */
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('idesk_smoke_cloud_state') || 'null'); } catch (err) { saved = null; }
    const cloud = {
      url: initial.url,
      key: initial.key,
      creds: {
        a: {
          email: (saved && saved.a && saved.a.email) || '',
          password: initial.creds.a.password,
          attempts: (saved && saved.a && Array.isArray(saved.a.attempts)) ? saved.a.attempts : []
        },
        b: {
          email: (saved && saved.b && saved.b.email) || '',
          password: initial.creds.b.password,
          attempts: (saved && saved.b && Array.isArray(saved.b.attempts)) ? saved.b.attempts : []
        }
      }
    };
    window.__ideskCloud = cloud;
    window.__ideskCloudSave = () => {
      try {
        localStorage.setItem('idesk_smoke_cloud_state', JSON.stringify({
          a: { email: cloud.creds.a.email, attempts: cloud.creds.a.attempts },
          b: { email: cloud.creds.b.email, attempts: cloud.creds.b.attempts }
        }));
      } catch (err) { /* niente */ }
    };
    let current;
    Object.defineProperty(window, 'IDESK_DEFAULTS', {
      configurable: true,
      enumerable: true,
      get() { return current; },
      set(value) {
        current = Object.assign({}, value, { supabaseUrl: cloud.url, supabaseKey: cloud.key });
      }
    });
  })();`;

  let scriptId = null;
  try {
    const injected = await send('Page.addScriptToEvaluateOnNewDocument', { source: injection });
    scriptId = injected.identifier;
    /* La pagina ammette solo il database vero: per usare quello di prova la
       protezione si sospende qui, solo in questo browser. */
    await send('Page.setBypassCSP', { enabled: true });
    await evaluate('localStorage.clear()');
    await openPage('Page.reload', { ignoreCache: true });

    const configCloud = await evaluate(`(() => {
      const cfgNow = getConfig();
      return {
        url: !!cfgNow && cfgNow.url === window.__ideskCloud.url,
        key: !!cfgNow && cfgNow.key === window.__ideskCloud.key,
        real: !!cfgNow && cfgNow.url.includes('brnmxombgeaxcdtubfcr')
      };
    })()`);
    check('Parte cloud: il browser usa il database di prova', configCloud.url && configCloud.key && !configCloud.real);
    if (!(configCloud.url && configCloud.key && !configCloud.real)) {
      throw new Error('sostituzione dei valori di prova non riuscita');
    }

    const regA = await registerUser('a');
    check('Parte cloud: utente A registrato', regA.ok, regA.ok ? '' : regA.error);
    if (!regA.ok) throw new Error('registrazione utente A non riuscita');

    const loggedOutA = await logoutUser();
    const loggedInA = loggedOutA ? await loginUser('a') : null;
    const accessOk = !!(loggedOutA && loggedInA && loggedInA.ok);
    check('Parte cloud: utente A esce e rientra con email e password', accessOk,
      accessOk ? '' : (!loggedOutA ? 'uscita non riuscita' : (loggedInA && loggedInA.error) || 'accesso non riuscito'));
    if (!accessOk) throw new Error('nuovo accesso utente A non riuscito');

    // Passo 0.3 in cloud: carica e poi elimina i dati di esempio
    await evaluate(`showView('settings')`);
    await sleep(400);
    await evaluate(`document.querySelector('#btn-load-sample').click()`);
    const sampleCloudLoaded = !!(await waitForValue(`state.sampleBusy === false && sampleDataCount() === 134`, 40000));
    const sampleCloudCounts = sampleCloudLoaded ? await evaluate(`({
      clients: state.clients.filter((c) => c.is_sample === true).length,
      apartments: state.apartments.filter((a) => a.is_sample === true).length,
      quotes: state.quotes.filter((q) => q.is_sample === true).length,
      jobs: state.jobs.filter((j) => j.is_sample === true).length,
      interventions: state.interventions.filter((i) => i.is_sample === true).length,
      entries: state.entries.filter((e) => e.is_sample === true).length,
      materials: state.materials.filter((m) => m.is_sample === true).length,
      movements: state.materialMovements.filter((mv) => mv.is_sample === true).length,
      prices: state.priceItems.filter((p) => p.is_sample === true).length,
      purchases: state.purchases.filter((p) => p.is_sample === true).length,
      photos: state.media.filter((m) => m.is_sample === true).length,
      all: SAMPLE_TABLE_KEYS.every((key) => state[key].length > 0 && state[key].every((r) => r.is_sample === true))
    })`) : null;
    const sampleCloudOk = !!(sampleCloudCounts && sampleCloudCounts.clients === 8 &&
      sampleCloudCounts.apartments === 11 && sampleCloudCounts.quotes === 12 && sampleCloudCounts.jobs === 9 &&
      sampleCloudCounts.interventions === 26 && sampleCloudCounts.entries === 13 && sampleCloudCounts.materials === 8 &&
      sampleCloudCounts.movements === 18 && sampleCloudCounts.prices === 8 && sampleCloudCounts.purchases === 5 && sampleCloudCounts.photos === 8 && sampleCloudCounts.all);
    check('Parte cloud: dati di esempio caricati con is_sample', sampleCloudOk,
      sampleCloudCounts ? JSON.stringify(sampleCloudCounts) : 'caricamento non riuscito');
    if (!sampleCloudOk) throw new Error('dati di esempio non caricati nel database di prova');

    await evaluate(`showView('settings')`);
    await sleep(300);
    const deleteBtnReady = await evaluate(`(() => {
      const btn = document.querySelector('#btn-delete-sample');
      if (!btn || btn.disabled) return false;
      btn.click();
      return true;
    })()`);
    const confirmOpen = deleteBtnReady ? !!(await waitForValue(`!document.querySelector('#confirm-modal').hidden`, 5000)) : false;
    if (confirmOpen) await evaluate(`document.querySelector('#confirm-ok').click()`);
    const sampleCloudDeleted = confirmOpen && !!(await waitForValue(`state.sampleBusy === false && sampleDataCount() === 0 &&
      state.clients.length === 0 && state.quotes.length === 0 && state.jobs.length === 0`, 40000));
    const directAfterDelete = sampleCloudDeleted ? await evaluate(`(async () => {
      const tables = ['clients', 'apartments', 'quotes', 'jobs', 'interventions', 'entries', 'materials', 'material_movements', 'price_items', 'purchases', 'purchase_lines', 'media'];
      let total = 0;
      for (const table of tables) {
        const { data, error } = await state.supa.from(table).select('id').limit(1);
        if (error) return -1;
        total += Array.isArray(data) ? data.length : 0;
      }
      return total;
    })()`) : -2;
    check('Parte cloud: dati di esempio eliminati senza residui', sampleCloudDeleted && directAfterDelete === 0,
      'righe residue: ' + directAfterDelete);
    if (!(sampleCloudDeleted && directAfterDelete === 0)) throw new Error('dati di esempio non eliminati dal database di prova');
    await evaluate(`showView('dashboard')`);
    await sleep(200);

    await createSampleData();

    await openPage('Page.reload', { ignoreCache: true });
    const appReload = !!(await waitForValue(`!document.querySelector('#app').hidden &&
      state.mode === 'cloud' && !!state.user`, 30000));
    const reread = appReload ? await evaluate(`(() => {
      const client = state.clients.find((c) => c.name === 'Cliente Prova Cloud A');
      const quote = state.quotes.find((q) => Number(q.total) === 244);
      const job = state.jobs.find((j) => j.title === 'Lavoro Prova Cloud A');
      const interv = state.interventions.find((i) => i.title === 'Sopralluogo Prova Cloud A');
      return {
        app: !document.querySelector('#app').hidden && state.mode === 'cloud' && !!state.user,
        client: !!client && client.user_id === state.user.id,
        quote: !!quote && !!client && quote.client_id === client.id &&
          Number(quote.subtotal) === 200 && Number(quote.vat_total) === 44,
        job: !!job && !!client && job.client_id === client.id,
        intervention: !!interv && !!job && interv.job_id === job.id && interv.time === '09:30'
      };
    })()`) : { app: false, client: false, quote: false, job: false, intervention: false };

    check('Parte cloud: cliente riletto dopo ricarica', reread.app && reread.client);
    check('Parte cloud: preventivo riletto dopo ricarica', reread.app && reread.quote);
    check('Parte cloud: lavoro riletto dopo ricarica', reread.app && reread.job);
    check('Parte cloud: intervento riletto dopo ricarica', reread.app && reread.intervention);
    if (!(reread.app && reread.client && reread.quote && reread.job && reread.intervention)) {
      throw new Error('dati non riletti dopo la ricarica');
    }

    // Passi 4.1-4.4: acquisto vero, tutto o niente, e giacenza
    const cloudBuy = await evaluate(`(async () => {
      const out = {};
      try {
        await Store.saveMaterial({ name: 'Prova acquisti', quantity: 5 });
        const m = state.materials.find((x) => x.name === 'Prova acquisti');
        const qty = () => Number(materialById(m.id).quantity);
        const job = state.jobs[0];
        const line = (destination, quantity, unit_cost, extra) => ({ description: 'x', destination, quantity, unit_cost, vat: 22, material_id: null, job_id: null, ...extra });
        const p = { id: uid(), isNew: true, supplier: 'Prova', date: todayISO(), method: 'Carta', doc_number: '', notes: '',
          lines: [line('magazzino', 3, 2.5, { material_id: m.id }), line('lavoro', 1, 10.05, { job_id: job.id })] };
        await Store.savePurchase(p);
        out.salvato = qty() === 8 && Number(state.purchases[0].total) === 21.41 && allJobAccounts().get(job.id).bought === 10.05;
        const refused = (work) => work.then(() => false, () => true);
        out.meta = await refused(Store.savePurchase({ ...p, id: uid(), lines: [p.lines[0], line('lavoro', 1, 1, { job_id: uid() })] }));
        await Store.saveMovement({ material_id: m.id, job_id: job.id, kind: 'uso', quantity: 7 });
        out.usato = await refused(Store.deletePurchase(p.id));
        await Store.loadAll();
        out.niente = state.purchases.length === 1 && state.purchaseLines.length === 2 && qty() === 1;
        rememberOpened(state.purchases[0]);
        await Store.saveMovement({ material_id: m.id, kind: 'rettifica', quantity: 9 });
        await Store.savePurchase({ ...p, isNew: false, lines: [p.lines[1]] });
        out.modificato = qty() === 7 && state.purchaseLines.length === 1;
        await Store.deletePurchase(p.id);
        await Store.deleteMaterial(m.id);
        await Store.loadAll();
        out.pulito = !state.purchases.length && !state.purchaseLines.length && !state.materialMovements.length;
      } catch (err) { out.errore = String(err && err.message || err); }
      return out;
    })()`);
    check('Parte cloud: acquisto, magazzino e lavoro insieme oppure niente',
      !cloudBuy.errore && ['salvato', 'meta', 'usato', 'niente', 'modificato', 'pulito'].every((key) => cloudBuy[key] === true), JSON.stringify(cloudBuy));

    // Passo 0.6a: updated_at lo scrive il database (DT-12)
    const stamps = await evaluate(`(async () => {
      const db = state.supa;
      const step = async (query) => { const { data, error } = await query; if (error) throw error; return data; };
      const client = state.clients.find((c) => c.name === 'Cliente Prova Cloud A');
      const change = (notes) => step(db.from('clients').update({ notes, updated_at: '2001-01-01T00:00:00Z' })
        .eq('id', client.id).select('updated_at').single());
      const first = (await change('Prima modifica')).updated_at;
      const second = (await change('Seconda modifica')).updated_at;
      const temp = await step(db.from('clients').insert({ name: 'Cliente da eliminare', user_id: state.user.id }).select().single());
      const quote = await step(db.from('quotes').insert({ number: 'T-06A', client_id: temp.id, user_id: state.user.id }).select().single());
      await step(db.from('clients').delete().eq('id', temp.id));
      const orphan = await step(db.from('quotes').select('client_id, updated_at').eq('id', quote.id).single());
      await step(db.from('quotes').delete().eq('id', quote.id));
      return {
        read: client.updated_at, first, second,
        growing: Date.parse(client.updated_at) < Date.parse(first) && first < second,
        unlinked: orphan.client_id === null,
        untouched: orphan.updated_at === quote.updated_at
      };
    })()`);
    const altrove = await evaluate(`(async () => {
      const id = state.clients.find((c) => c.name === 'Cliente Prova Cloud A').id;
      const mine = () => state.clients.find((c) => c.id === id);
      const attempt = async (notes) => { try { await Store.saveClient({ ...mine(), notes }); return ''; } catch (err) { return friendlyError(err); } };
      const stale = await attempt('Sovrascritta');
      const { data } = await state.supa.from('clients').select('notes').eq('id', id).single();
      await Store.loadAll();
      return { stale, kept: data.notes === 'Seconda modifica', one: await attempt('Uno'), two: await attempt('Due'), notes: mine().notes };
    })()`);
    check('Parte cloud: modificato altrove non si sovrascrive, due salvataggi di fila riescono',
      /Modificato su un altro dispositivo/.test(altrove.stale) && altrove.kept && altrove.one === '' && altrove.two === '' && altrove.notes === 'Due',
      JSON.stringify(altrove));
    check('Parte cloud: ogni modifica aggiorna updated_at, scritto dal database', stamps.growing, JSON.stringify(stamps));
    check("Parte cloud: un'eliminazione collegata non cambia updated_at", stamps.unlinked && stamps.untouched, JSON.stringify(stamps));

    // Passo 2.1a: orari veri; la vecchia ora scritta come testo resta uguale
    const hours = await evaluate(`(async () => {
      const table = () => state.supa.from('interventions');
      const step = async (query) => { const { data, error } = await query; if (error) throw error; return data; };
      const base = { job_id: state.jobs[0].id, user_id: state.user.id, title: 'Prova orari', date: todayISO() };
      const refused = async (row) => !!(await table().insert({ ...base, ...row })).error;
      const old = await step(table().insert({ ...base, time: '08:15' }).select().single());
      const change = (row) => step(table().update(row).eq('id', old.id).select().single());
      const next = await change({ start_time: '10:00', end_time: '12:30', assigned_to: 'Luca' });
      const moved = await change({ time: '13:00' });
      const whole = await change({ start_time: null, end_time: null, all_day: true });
      const bad = [await refused({ start_time: '10:00', end_time: '09:00' }), await refused({ end_time: '09:00' }),
        await refused({ start_time: '10:00', all_day: true }), await refused({ start_time: '24:00' })];
      await step(table().delete().eq('title', 'Prova orari'));
      return {
        old: old.start_time, next: [next.time, next.end_time, next.assigned_to].join(' '),
        moved: [moved.start_time, moved.end_time].join(' '), whole: whole.all_day && whole.time === '', bad
      };
    })()`);
    check('Parte cloud: orari veri degli interventi, uguali alla vecchia ora e senza valori impossibili',
      hours.old === '08:15:00' && hours.next === '10:00 12:30:00 Luca' && hours.moved === '13:00:00 ' && hours.whole && hours.bad.every(Boolean),
      JSON.stringify(hours));

    const loggedOutAgain = await logoutUser();
    if (!loggedOutAgain) throw new Error('uscita utente A prima dell utente B non riuscita');
    const regB = await registerUser('b');
    check('Parte cloud: utente B registrato', regB.ok, regB.ok ? '' : regB.error);
    if (!regB.ok) throw new Error('registrazione utente B non riuscita');

    const viewB = await waitForValue(`(() => {
      if (document.querySelector('#app').hidden || state.mode !== 'cloud' || !state.user) return null;
      if (state.user.email !== window.__ideskCloud.creds.b.email) return null;
      return {
        clients: state.clients.length,
        quotes: state.quotes.length,
        jobs: state.jobs.length,
        interventions: state.interventions.length
      };
    })()`, 20000);
    const directB = viewB ? await evaluate(`(async () => {
      const tables = ['clients', 'quotes', 'jobs', 'interventions'];
      const counts = {};
      for (const table of tables) {
        const { data, error } = await state.supa.from(table).select('id').limit(5);
        counts[table] = error ? -1 : (Array.isArray(data) ? data.length : -1);
      }
      return counts;
    })()`) : null;
    const emptyForB = !!(viewB && directB &&
      viewB.clients === 0 && viewB.quotes === 0 && viewB.jobs === 0 && viewB.interventions === 0 &&
      directB.clients === 0 && directB.quotes === 0 && directB.jobs === 0 && directB.interventions === 0);
    check("Parte cloud: l'utente B non vede i dati di A", emptyForB,
      emptyForB ? '' : JSON.stringify({ stato: viewB, tabelle: directB }));

    // Passo 0.7a: archivio privato. A carica un file, B non lo legge, non lo
    // elenca e non lo cancella; alla fine A lo toglie.
    const files = await evaluate(`(async () => {
      const cloud = window.__ideskCloud;
      const clientA = window.supabase.createClient(cloud.url, cloud.key, { auth: {
        persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
        storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } } });
      const signed = await clientA.auth.signInWithPassword({ email: cloud.creds.a.email, password: cloud.creds.a.password });
      if (signed.error) return { accesso: false };
      const idA = signed.data.user.id;
      const path = idA + '/jobs/prova/foto.png';
      const boxA = clientA.storage.from('idesk-files');
      const boxB = state.supa.storage.from('idesk-files');
      const image = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
      const row = { storage_path: path, mime: 'image/png', size: 4 };
      const out = {};
      const tried = [path, idA + '/jobs/prova/altro.png', idA + '/jobs/prova/pagina.html'];
      /* Un indirizzo diverso ogni volta: altrimenti Chrome ridà a B la copia di A */
      let nonce = 0;
      const opens = async (box) => !!(await box.download(path, { cacheNonce: 'n' + (nonce += 1) })).data;
      const listed = (box) => box.list(idA + '/jobs/prova');
      try {
        out.carica = !(await boxA.upload(path, image)).error;
        out.elenca = !(await clientA.from('media').insert({ ...row, user_id: idA })).error;
        out.apre = await opens(boxA);
        out.firma = !!((await boxA.createSignedUrl(path, 60)).data || {}).signedUrl;
        out.vede = ((await listed(boxA)).data || []).length === 1;
        out.bNonApre = !(await opens(boxB));
        out.bNonFirma = !((await boxB.createSignedUrl(path, 60)).data || {}).signedUrl;
        const seenByB = await listed(boxB);
        out.bNonElenca = !seenByB.error && seenByB.data.length === 0;
        await boxB.remove([path]);
        out.bNonCancella = await opens(boxA);
        out.bNonCarica = !!(await boxB.upload(tried[1], image)).error;
        out.bNonVedeRighe = ((await state.supa.from('media').select('id')).data || [0]).length === 0;
        out.bNonScrive = !!(await state.supa.from('media').insert({ ...row, storage_path: path + '2', user_id: idA })).error;
        out.pubblicoChiuso = !(await fetch(boxA.getPublicUrl(path).data.publicUrl)).ok;
        out.tipoVietato = !!(await boxA.upload(tried[2], new Blob(['x'], { type: 'text/html' }))).error;
      } finally {
        const removed = await boxA.remove(tried);
        out.pulito = !removed.error && removed.data.some((file) => file.name === path);
        await clientA.auth.signOut();
      }
      return out;
    })()`);
    check("Parte cloud: archivio privato, l'utente B non legge, non elenca e non cancella il file di A",
      Object.keys(files).length === 15 && Object.values(files).every(Boolean), JSON.stringify(files));

    // Passo 0.7b: le funzioni dell'app sull'archivio vero, con l'utente B
    const appFiles = await evaluate(`(async () => {
      const out = {};
      const c = document.createElement('canvas');
      c.width = 2000; c.height = 1000;
      const photo = await new Promise((r) => c.toBlob(r, 'image/png'));
      const row = await uploadMedia(photo, { caption: 'Prova' });
      await uploadMedia(photo, {});
      const small = (await mediaUrls([row], true)).get(row.id);
      const img = new Image();
      out.mostra = await new Promise((r) => { img.onload = () => r(img.naturalWidth === 320); img.onerror = () => r(false); img.src = small; });
      const backup = await mediaForBackup([row]);
      out.scarica = backup.failed === 0 && dataUrlToBlob(backup.rows[0].file).size === row.size;
      await Store.deleteMedia(row.id);
      out.elimina = (await state.supa.from('media').select('id')).data.length === 1 && !(await mediaUrls([{ id: 'z', storage_path: row.storage_path, thumb_path: '' }])).size;
      out.tutti = await Store.deleteAllFiles() === 2 && await Store.deleteAllFiles() === 0;
      return out;
    })()`);
    check("Parte cloud: foto caricata, mostrata, scaricata ed eliminata dall'app", Object.values(appFiles).every(Boolean), JSON.stringify(appFiles));

    // La causa delle foto non caricate: un logo nei dati dell'accesso rende la richiesta troppo grande
    const bigLogo = await evaluate(`(async () => {
      const out = {};
      try {
        const c = document.createElement('canvas');
        c.width = 60; c.height = 60;
        const photo = await new Promise((r) => c.toBlob(r, 'image/png'));
        const logo = 'data:image/jpeg;base64,' + 'A'.repeat(30000);
        const auth = state.supa.auth;
        await auth.updateUser({ data: { business_profile: { ...emptyBusinessProfile(), name: 'Con logo', logo } } });
        await auth.refreshSession();
        out.primaRifiutata = await uploadMedia(photo, {}).then(() => false, (err) => /400/.test(String(err.message) + err.status));
        await moveLogo((await auth.getUser()).data.user.user_metadata);
        out.logoSalvo = state.profile.logo === logo && await Store.loadLogo() === logo && state.profile.name === 'Con logo';
        const row = await uploadMedia(photo, {});
        out.poiCaricata = !!row.id;
        await Store.deleteMedia(row.id);
        await saveBusinessProfile({ ...state.profile, logo: '' });
        out.pulito = await Store.loadLogo() === '';
      } catch (err) { out.errore = String(err && err.message || err); }
      return out;
    })()`);
    check('Parte cloud: con un logo grande la foto era rifiutata, spostato il logo si carica',
      Object.values(bigLogo).every((v) => v === true), JSON.stringify(bigLogo));

    // Foto dentro un lavoro e un intervento, dal pulsante della scheda (segnalazione del 26 dicembre 2026)
    const jobPhoto = await evaluate(`(async () => {
      const out = {};
      try {
        const client = await Store.saveRow('clients', { name: 'Foto Cloud', phones: [] });
        const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Foto 1' });
        const job = await Store.saveRow('jobs', { title: 'Foto cloud', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
        const visit = await Store.saveRow('interventions', { job_id: job.id, title: 'Visita', date: todayISO() });
        openJobModal(jobById(job.id));
        const c = document.createElement('canvas');
        c.width = 3000; c.height = 2000;
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg'));
        const pick = new DataTransfer();
        pick.items.add(new File([blob], 'IMG 01.jpg', { type: 'image/jpeg', lastModified: Date.now() }));
        const input = document.querySelector('#job-photo-file');
        input.files = pick.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        for (let i = 0; i < 100 && (photoQueueRunning || !jobPhotos(job.id).length) && !photoQueue.some((p) => p.failed); i += 1) await new Promise((r) => setTimeout(r, 200));
        out.motivo = photoQueue.map((p) => p.why).join() || true;
        const row = jobPhotos(job.id)[0];
        out.salvata = !!row && row.intervention_id === visit.id && row.width === 1600;
        out.pulito = await Store.deleteAllFiles() === 2;
        closeModal(document.querySelector('#job-modal'));
      } catch (err) { out.errore = String(err && err.message || err); }
      return out;
    })()`);
    check('Parte cloud: foto aggiunta dalla scheda del lavoro', !jobPhoto.errore && jobPhoto.motivo === true && jobPhoto.salvata && jobPhoto.pulito, JSON.stringify(jobPhoto));
  } catch (err) {
    check('Parte cloud: esecuzione senza errori', false, redact(err && err.message ? err.message : String(err)));
  } finally {
    let cleanup = null;
    try {
      cleanup = await cleanupUsers();
    } catch (err) {
      cleanup = { error: redact(err && err.message ? err.message : String(err)) };
    }
    const cleanupError = cleanup && cleanup.error ? cleanup.error : '';
    for (const key of ['a', 'b']) {
      const label = key === 'a' ? 'A' : 'B';
      const info = cleanup && cleanup[key] ? cleanup[key] : null;
      const problems = info && Array.isArray(info.problems) ? [...new Set(info.problems)] : ['pulizia non eseguita'];
      if (cleanupError && !problems.includes(cleanupError)) problems.push(cleanupError);
      const ok = problems.length === 0;
      const attempts = info ? info.attempts : 0;
      check(`Parte cloud: nessun utente finto ${label} rimasto nel database di prova`, ok,
        ok ? (attempts ? 'tentativi: ' + attempts : 'nessun account creato') : problems.join('; ').slice(0, 200));
    }
    if (scriptId) {
      try { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId }); } catch (err) { /* niente */ }
    }
    try { await evaluate('localStorage.clear()'); } catch (err) { /* niente */ }
  }
}

/* Client Supabase finto per il test principale: i dati restano nel browser
   (localStorage) e l'app usa lo stesso percorso cloud vero (accesso, Store,
   letture e scritture). La parte cloud vera resta separata in cloudPart(). */
let fakeSupabaseScriptId = null;

function fakeSupabaseBootstrap() {
  'use strict';
  const KEY = 'idesk_fake_supabase_v1';
  const TABLES = ['clients', 'apartments', 'quotes', 'jobs', 'entries', 'materials', 'material_movements', 'price_items', 'interventions', 'media', 'purchases', 'purchase_lines', 'payments', 'business_logos', 'measures', 'notes'];

  const emptyDb = () => {
    const tables = {};
    TABLES.forEach((name) => { tables[name] = []; });
    return { seq: 1, session: null, users: {}, tables };
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const db = JSON.parse(raw);
        if (db && typeof db === 'object' && db.users && db.tables) {
          TABLES.forEach((name) => { if (!Array.isArray(db.tables[name])) db.tables[name] = []; });
          if (!db.seq) db.seq = 1;
          return db;
        }
      }
    } catch (err) { /* dati non leggibili: parto da vuoto */ }
    return emptyDb();
  };

  const save = (db) => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (err) { /* niente */ }
  };

  /* Come il trigger set_updated_at(): l'ora la scrive il database, con i
     microsecondi e sempre crescente. L'app non deve riformattarla. */
  const NO_STAMP = ['material_movements', 'purchase_lines'];
  const stamp = (db) => {
    db.clock = Math.max(Date.now(), (db.clock || 0) + 1);
    return new Date(db.clock).toISOString().replace('Z', '456+00:00');
  };

  const nextId = (db) => {
    const n = db.seq++;
    return '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  };

  /* Come i collegamenti di supabase/schema.sql: [tabella, colonna, effetto] */
  const LINKS = {
    clients: [['apartments', 'client_id', 'cascade'], ['quotes', 'client_id', 'null'], ['entries', 'client_id', 'null'], ['jobs', 'client_id', 'block']],
    apartments: [['quotes', 'apartment_id', 'null'], ['jobs', 'apartment_id', 'block'], ['measures', 'apartment_id', 'cascade']],
    measures: [['media', 'measure_id', 'null']],
    quotes: [['quotes', 'replaces_id', 'null'], ['entries', 'quote_id', 'null'], ['payments', 'quote_id', 'cascade']],
    entries: [['media', 'entry_id', 'null']],
    jobs: [['interventions', 'job_id', 'cascade'], ['quotes', 'job_id', 'null'], ['material_movements', 'job_id', 'null'], ['entries', 'job_id', 'null'], ['media', 'job_id', 'null'], ['purchase_lines', 'job_id', 'null']],
    interventions: [['media', 'intervention_id', 'null'], ['material_movements', 'intervention_id', 'null']],
    materials: [['material_movements', 'material_id', 'cascade'], ['purchase_lines', 'material_id', 'null']],
    purchases: [['purchase_lines', 'purchase_id', 'cascade'], ['media', 'purchase_id', 'null']]
  };
  const removeRow = (db, table, id) => {
    db.tables[table] = db.tables[table].filter((row) => row.id !== id);
    (LINKS[table] || []).forEach(([child, col, effect]) => {
      db.tables[child].filter((row) => row[col] === id).forEach((row) => {
        if (effect === 'cascade') removeRow(db, child, row.id);
        else if (effect === 'null') row[col] = null;
      });
    });
  };

  /* Come i trigger jobs_set_client e keep_link */
  const badLink = (db, table, row, old) => {
    if (table === 'jobs') {
      const home = db.tables.apartments.find((a) => a.id === row.apartment_id && a.user_id === row.user_id);
      if (!home) return { code: '23503', message: 'L\'appartamento del lavoro non c\'è' };
      if (old && home.client_id !== old.client_id) return { code: '23514', message: 'Il cliente di un lavoro non si cambia' };
      row.client_id = home.client_id;
    }
    if (table === 'quotes' && row.job_id) {
      if (!db.tables.jobs.some((j) => j.id === row.job_id && j.client_id === row.client_id && j.user_id === row.user_id)) return { code: '23514', message: 'Il lavoro del preventivo non c\'è o ha un altro cliente' };
      if (row.status === 'Accettato' && db.tables.quotes.some((q) => q.id !== row.id && q.job_id === row.job_id && q.status === 'Accettato')) return { code: '23505', message: 'duplicate key value violates unique constraint "quotes_one_accepted_idx"' };
    }
    if (table === 'quotes' && row.replaces_id && !old) {
      if (!db.tables.quotes.some((q) => q.id === row.replaces_id && q.client_id === row.client_id && q.user_id === row.user_id)) return { code: '23514', message: 'Le versioni di un preventivo hanno lo stesso cliente' };
      if (db.tables.quotes.some((q) => q.id !== row.id && q.replaces_id === row.replaces_id)) return { code: '23505', message: 'duplicate key value violates unique constraint "quotes_one_next_idx"' };
    }
    if (table === 'quotes' && row.number && !row.is_sample && db.tables.quotes.some((q) => q.id !== row.id && q.user_id === row.user_id && !q.is_sample && q.number === row.number)) {
      return { code: '23505', message: 'duplicate key value violates unique constraint "quotes_number_idx"' };
    }
    if (old && table === 'quotes' && old.job_id && row.job_id !== old.job_id) return { code: '23514', message: 'Il lavoro di un preventivo non si cambia' };
    const fixed = { apartments: 'client_id', interventions: 'job_id', measures: 'apartment_id' }[table];
    if (table === 'measures' && !db.tables.apartments.some((a) => a.id === row.apartment_id && a.user_id === row.user_id)) return { code: '42501', message: 'new row violates row-level security policy' };
    return old && fixed && row[fixed] !== old[fixed] ? { code: '23514', message: 'Questo collegamento non si cambia' } : null;
  };

  /* Come quote_versions: tutte le versioni di un preventivo */
  const versionsOf = (db, quote) => {
    const list = [quote];
    for (let i = 0; i < list.length; i += 1) {
      db.tables.quotes.filter((q) => (q.id === list[i].replaces_id || q.replaces_id === list[i].id) && !list.includes(q)).forEach((q) => list.push(q));
    }
    return list;
  };

  const publicUser = (user) => (user
    ? { id: user.id, email: user.email, user_metadata: JSON.parse(JSON.stringify(user.user_metadata || {})) }
    : null);

  const currentUser = (db) => (db.session && db.users[db.session] ? db.users[db.session] : null);

  const makeClient = () => {
    const auth = {
      async getSession() {
        const db = load();
        const user = currentUser(db);
        return {
          data: { session: user ? { access_token: 'fake-token', user: publicUser(user) } : null },
          error: null
        };
      },
      async signInWithPassword({ email, password }) {
        const db = load();
        const key = String(email || '').trim().toLowerCase();
        const user = db.users[key];
        if (!user || user.password !== password) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        db.session = key;
        save(db);
        return {
          data: { user: publicUser(user), session: { access_token: 'fake-token', user: publicUser(user) } },
          error: null
        };
      },
      async signUp({ email, password }) {
        const db = load();
        const key = String(email || '').trim().toLowerCase();
        if (db.users[key]) {
          return { data: { user: null, session: null }, error: { message: 'User already registered' } };
        }
        const user = {
          id: nextId(db),
          email: key,
          password,
          user_metadata: {},
          created_at: new Date().toISOString()
        };
        db.users[key] = user;
        db.session = key;
        save(db);
        return {
          data: { user: publicUser(user), session: { access_token: 'fake-token', user: publicUser(user) } },
          error: null
        };
      },
      async signOut() {
        const db = load();
        db.session = null;
        save(db);
        return { error: null };
      },
      async updateUser(attrs) {
        const db = load();
        const user = currentUser(db);
        if (!user) return { data: { user: null }, error: { message: 'No session' } };
        if (attrs && typeof attrs.password === 'string') {
          if (attrs.password === user.password) {
            return {
              data: { user: null },
              error: { message: 'New password should be different from the old password.', code: 'new_password_same_as_old' }
            };
          }
          user.password = attrs.password;
        }
        if (attrs && attrs.data && typeof attrs.data === 'object') {
          user.user_metadata = Object.assign({}, user.user_metadata || {}, attrs.data);
        }
        save(db);
        return { data: { user: publicUser(user) }, error: null };
      },
      async getUser() {
        const user = currentUser(load());
        return user ? { data: { user: publicUser(user) }, error: null } : { data: { user: null }, error: { message: 'No session' } };
      },
      async refreshSession() {
        window.__fakeRefresh = (window.__fakeRefresh || 0) + 1;
        return { data: {}, error: null };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      }
    };

    const rpc = async (name, args) => {
      const db = load();
      const user = currentUser(db);
      if (!user) return { data: null, error: { message: 'Not authenticated' } };
      if (name === 'delete_my_account') {
        TABLES.forEach((table) => {
          db.tables[table] = db.tables[table].filter((row) => row.user_id !== user.id);
        });
        delete db.users[db.session];
        db.session = null;
        save(db);
        return { data: null, error: null };
      }
      if (name === 'save_payment') {
        (window.__fakeCalls = window.__fakeCalls || []).push('rpc ' + name);
        const fail = window.__fakeFail;
        const lost = { data: null, error: { message: 'TypeError: Failed to fetch' } };
        if (fail && fail.op === 'rpc') return lost;
        const d = args.p_data;
        const quote = db.tables.quotes.find((q) => q.id === d.quote_id && q.user_id === user.id);
        if (!quote) return { data: null, error: { code: '23503', message: 'Il preventivo non c\'è più' } };
        let row = db.tables.payments.find((p) => p.id === d.id);
        if (!row) {
          const paid = (test) => db.tables.payments.filter((p) => test(db.tables.quotes.find((q) => q.id === p.quote_id))).reduce((sum, p) => sum + Number(p.amount), 0);
          const family = versionsOf(db, quote);
          const due = Math.max(0, Number(quote.total) - paid((q) => family.includes(q) || (quote.status === 'Accettato' && !!quote.job_id && q.job_id === quote.job_id)));
          if (d.amount > due + 0.001) return { data: null, error: { code: 'ID422', message: 'Più di quanto manca' } };
          row = { ...d, user_id: user.id, job_id: quote.job_id || null, is_sample: quote.is_sample === true, created_at: new Date().toISOString(), updated_at: stamp(db) };
          db.tables.payments.push(row);
          save(db);
        }
        return fail && fail.op === 'answer' ? lost : { data: JSON.parse(JSON.stringify(row)), error: null };
      }
      if (name === 'next_quote_number') {
        const fail = window.__fakeFail;
        if (fail && fail.op === 'rpc') return { data: null, error: { message: 'Failed to fetch' } };
        const series = String(args.p_prefix || '').trim();
        const head = series || new Date().getFullYear() + '-';
        const mine = db.tables.quotes.filter((q) => q.user_id === user.id && q.number.startsWith(series));
        db.counters = db.counters || {};
        const key = user.id + '|' + series;
        let n = Math.max(db.counters[key] || 0, ...mine.map((q) => Number((/(\d{1,9})\s*$/.exec(q.number.slice(series.length)) || [])[1]) || 0)) + 1;
        const text = () => head + String(n).padStart(3, '0');
        while (mine.some((q) => q.number === text())) n += 1;
        db.counters[key] = n;
        save(db);
        return { data: text(), error: null };
      }
      if (name === 'create_job_from_quote') {
        (window.__fakeCalls = window.__fakeCalls || []).push('rpc ' + name);
        const fail = window.__fakeFail;
        if (fail && fail.op === 'rpc') return { data: null, error: { message: 'Failed to fetch' } };
        const quote = db.tables.quotes.find((q) => q.id === args.p_quote && q.user_id === user.id);
        if (!quote) return { data: null, error: { code: '23503', message: 'Il preventivo non c\'è più' } };
        let job = db.tables.jobs.find((j) => j.id === quote.job_id);
        if (!job) {
          if (quote.status !== 'Accettato') return { data: null, error: { code: '23514', message: 'Il preventivo non è accettato' } };
          job = { id: nextId(db), user_id: user.id, client_id: null, apartment_id: args.p_apartment, title: args.p_title, notes: args.p_notes, status: 'Da iniziare', work_date: null,
            is_sample: quote.is_sample === true, created_at: new Date().toISOString(), updated_at: stamp(db) };
          const wrong = badLink(db, 'jobs', job, null);
          if (wrong || job.client_id !== quote.client_id) return { data: null, error: wrong || { code: '23514', message: 'altro cliente' } };
          db.tables.jobs.push(job);
          versionsOf(db, quote).filter((q) => !q.job_id).forEach((q) => { q.job_id = job.id; q.updated_at = stamp(db); });
          save(db);
        }
        return { data: JSON.parse(JSON.stringify({ job, quote, quotes: versionsOf(db, quote) })), error: null };
      }
      /* Come set_quote_status: lo stato e quello delle versioni prima, insieme */
      if (name === 'set_quote_status') {
        (window.__fakeCalls = window.__fakeCalls || []).push('rpc ' + name);
        const fail = window.__fakeFail;
        if (fail && fail.op === 'rpc') return { data: null, error: { message: 'TypeError: Failed to fetch' } };
        const quote = db.tables.quotes.find((q) => q.id === args.p_quote && q.user_id === user.id);
        if (!quote || quote.updated_at !== args.p_version) return { data: null, error: { code: 'ID409', message: 'Il preventivo è cambiato' } };
        const from = { Inviato: ['Bozza', 'Rifiutato', 'Annullato', 'Sostituito'], Accettato: ['Inviato'], Rifiutato: ['Inviato'], Annullato: ['Inviato', 'Accettato'] }[args.p_status] || [];
        if (!from.includes(quote.status)) return { data: null, error: { code: '23514', message: 'Passaggio non possibile' } };
        if (args.p_status === 'Inviato' && quote.status !== 'Bozza' && db.tables.quotes.some((q) => q.replaces_id === quote.id)) return { data: null, error: { code: 'ID409', message: 'C\'è una versione più nuova' } };
        const family = versionsOf(db, quote);
        const older = [];
        for (let row = quote; row; row = db.tables.quotes.find((q) => q.id === row.replaces_id)) if (row !== quote) older.push(row);
        const replaced = older.filter((q) => (q.status === 'Inviato' && ['Inviato', 'Accettato'].includes(args.p_status)) || (q.status === 'Accettato' && args.p_status === 'Accettato'));
        const wrong = badLink(db, 'quotes', { ...quote, status: args.p_status, job_id: replaced.some((q) => q.status === 'Accettato') ? null : quote.job_id, replaces_id: null }, null);
        if (wrong) return { data: null, error: wrong };
        replaced.forEach((q) => { q.status = 'Sostituito'; q.updated_at = stamp(db); });
        quote.status = args.p_status;
        quote.updated_at = stamp(db);
        save(db);
        return { data: JSON.parse(JSON.stringify(family)), error: null };
      }
      /* Come save_movement, save_purchase e delete_purchase: si scrive solo alla
         fine, quindi un errore non lascia niente a metà */
      if (['save_movement', 'save_purchase', 'delete_purchase'].includes(name)) {
        const fail = window.__fakeFail;
        const lost = { data: null, error: { message: 'TypeError: Failed to fetch' } };
        if (fail && fail.op === 'rpc') return lost;
        const no = (code, message) => ({ data: null, error: { code, message } });
        const copy = (value) => JSON.parse(JSON.stringify(value));
        const money = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
        const t = db.tables;
        const mine = (table, id) => t[table].find((row) => row.id === id && row.user_id === user.id);
        const row = (values) => ({ id: nextId(db), user_id: user.id, is_sample: false, created_at: new Date().toISOString(), ...values });
        const add = (material, quantity) => { material.quantity = money(Number(material.quantity) + quantity); material.updated_at = stamp(db); };
        if (name === 'save_movement') {
          const d = args.p_data;
          const material = mine('materials', d.material_id);
          if (!material) return no('23503', 'Il materiale non c\'è più');
          let movement = mine('material_movements', d.id);
          if (!movement) {
            add(material, d.kind === 'uso' ? -d.quantity : d.quantity);
            if (material.quantity < 0) return no('ID422', 'Disponibilità insufficiente');
            if (d.intervention_id && (mine('interventions', d.intervention_id) || {}).job_id !== d.job_id) return no('23503', 'L\'intervento non c\'è più');
            if (d.kind === 'acquisto') material.unit_cost = d.unit_cost;
            movement = row({ ...d, purchase_id: null });
            t.material_movements.push(movement);
            save(db);
          }
          return fail && fail.op === 'answer' ? lost : { data: copy({ movement, material }), error: null };
        }
        const pid = name === 'save_purchase' ? args.p_data.id : args.p_id;
        const old = mine('purchases', pid);
        const touched = new Set();
        const undo = () => {
          t.material_movements.filter((m) => m.purchase_id === pid).forEach((m) => { touched.add(m.material_id); add(mine('materials', m.material_id), -m.quantity); });
          t.material_movements = t.material_movements.filter((m) => m.purchase_id !== pid);
          t.purchase_lines = t.purchase_lines.filter((l) => l.purchase_id !== pid);
        };
        const answer = () => {
          save(db);
          return fail && fail.op === 'answer' ? lost : { data: copy({ purchase: mine('purchases', pid) || null, lines: t.purchase_lines.filter((l) => l.purchase_id === pid),
            movements: t.material_movements.filter((m) => m.purchase_id === pid), materials: t.materials.filter((m) => touched.has(m.id)) }), error: null };
        };
        if (name === 'delete_purchase') {
          undo();
          if ([...touched].some((id) => mine('materials', id).quantity < 0)) return no('ID422', 'già usato');
          removeRow(db, 'purchases', pid);
          return answer();
        }
        const d = args.p_data;
        if (!d.updated_at && old) return answer();
        if (d.updated_at && (!old || old.updated_at !== d.updated_at)) return no('ID409', 'Acquisto modificato');
        undo();
        let net = 0;
        let vat = 0;
        for (const [i, l] of d.lines.entries()) {
          if (l.destination === 'magazzino' && !mine('materials', l.material_id)) return no('23503', 'Il materiale di una riga non c\'è più');
          if (l.destination === 'lavoro' && !mine('jobs', l.job_id)) return no('23503', 'Il lavoro di una riga non c\'è più');
          t.purchase_lines.push(row({ ...l, purchase_id: pid, position: i + 1, is_sample: !!(old && old.is_sample) }));
          if (l.destination === 'magazzino') {
            touched.add(l.material_id);
            add(mine('materials', l.material_id), l.quantity);
            mine('materials', l.material_id).unit_cost = l.unit_cost;
            t.material_movements.push(row({ is_sample: !!(old && old.is_sample), material_id: l.material_id, job_id: null, kind: 'acquisto', quantity: l.quantity, unit_cost: l.unit_cost, date: d.date, supplier: d.supplier, notes: '', purchase_id: pid }));
          }
          const part = money(l.quantity * l.unit_cost);
          net = money(net + part);
          vat = money(vat + money(part * l.vat / 100));
        }
        if ([...touched].some((id) => mine('materials', id).quantity < 0)) return no('ID422', 'già usato');
        const { lines, ...head } = d;
        const saved = { ...(old || row({})), ...head, subtotal: net, vat_total: vat, total: money(net + vat), updated_at: stamp(db) };
        t.purchases = t.purchases.filter((p) => p.id !== pid).concat(saved);
        return answer();
      }
      return { data: null, error: { message: 'Funzione non trovata' } };
    };

    const from = (table) => {
      if (!TABLES.includes(table)) throw new Error('Tabella sconosciuta: ' + table);
      let op = null;
      let payload = null;
      let filters = [];
      let orders = [];
      let limitTo = null;
      let slice = null;
      let selectCols = null;
      let expectSingle = false;

      const builder = {
        select(cols) {
          if (!op) op = 'select';
          selectCols = cols || '*';
          return builder;
        },
        insert(rows) {
          op = 'insert';
          payload = Array.isArray(rows) ? rows : [rows];
          return builder;
        },
        update(values) { op = 'update'; payload = values; return builder; },
        delete() { op = 'delete'; return builder; },
        eq(col, val) { filters.push({ col, val }); return builder; },
        order(col, opts) {
          orders.push({ col, ascending: !(opts && opts.ascending === false) });
          return builder;
        },
        limit(n) { limitTo = n; return builder; },
        range(first, last) { slice = [first, last + 1]; return builder; },
        single() { expectSingle = true; return builder; },
        then(resolve, reject) { return run().then(resolve, reject); },
        catch(reject) { return run().catch(reject); },
        finally(fn) { return run().finally(fn); }
      };

      const project = (row) => {
        if (!selectCols || selectCols === '*') return row;
        const out = {};
        String(selectCols).split(',').map((c) => c.trim()).filter(Boolean).forEach((col) => {
          if (col in row) out[col] = row[col];
        });
        return out;
      };

      const run = async () => {
        const db = load();
        const user = currentUser(db);
        if (!user) return { data: null, error: { message: 'Not authenticated' } };
        /* Per i controlli: richieste contate e guasto simulato a comando */
        (window.__fakeCalls = window.__fakeCalls || []).push(op + ' ' + table);
        const fail = window.__fakeFail;
        if (fail && fail.op === op && fail.table === table && !fail.after) {
          return { data: null, error: fail.error || { message: 'Failed to fetch' } };
        }
        const rows = db.tables[table];
        let resultData = null;

        if (op === 'select') {
          let list = rows.filter((row) => row.user_id === user.id);
          filters.forEach(({ col, val }) => { list = list.filter((row) => row[col] === val); });
          /* Come PostgreSQL: a parità di ordine le righe escono a caso */
          if (slice) list = list.map((row) => [Math.random(), row]).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
          if (orders.length) {
            list = list.slice().sort((a, b) => {
              for (const order of orders) {
                const av = a[order.col];
                const bv = b[order.col];
                if (av == null && bv == null) continue;
                if (av == null) return 1;
                if (bv == null) return -1;
                const cmp = av < bv ? -1 : (av > bv ? 1 : 0);
                if (cmp) return order.ascending ? cmp : -cmp;
              }
              return 0;
            });
          }
          if (limitTo !== null) list = list.slice(0, limitTo);
          if (slice) list = list.slice(...slice);
          list = list.slice(0, 1000); /* il tetto di Supabase */
          resultData = list.map((row) => project(JSON.parse(JSON.stringify(row))));
        } else if (op === 'insert') {
          const created = [];
          const now = new Date().toISOString();
          let refused = null;
          payload.forEach((raw) => {
            const row = Object.assign({}, raw);
            if (!row.id) row.id = nextId(db);
            if (rows.some((r) => r.id === row.id)) refused = { code: '23505', message: 'duplicate key value violates unique constraint' };
            if (!row.user_id) row.user_id = user.id;
            if (!row.created_at) row.created_at = now;
            if (!row.updated_at && !NO_STAMP.includes(table)) row.updated_at = stamp(db);
            refused = refused || badLink(db, table, row, null);
            rows.push(row);
            created.push(row);
          });
          if (refused) return { data: null, error: refused };
          save(db);
          /* after: la riga è scritta ma la risposta si perde */
          if (fail && fail.after && fail.op === op && fail.table === table) return { data: null, error: { message: 'Failed to fetch' } };
          resultData = created.map((row) => project(JSON.parse(JSON.stringify(row))));
        } else if (op === 'update') {
          const touched = [];
          let refused = null;
          rows.forEach((row, idx) => {
            if (row.user_id !== user.id) return;
            if (!filters.every(({ col, val }) => row[col] === val)) return;
            rows[idx] = Object.assign({}, row, payload);
            refused = refused || badLink(db, table, rows[idx], row);
            if (!NO_STAMP.includes(table)) rows[idx].updated_at = stamp(db);
            touched.push(rows[idx]);
          });
          if (refused) return { data: null, error: refused };
          save(db);
          resultData = selectCols ? touched.map((row) => project(JSON.parse(JSON.stringify(row)))) : null;
        } else if (op === 'delete') {
          const gone = rows.filter((row) => row.user_id === user.id &&
            filters.every(({ col, val }) => row[col] === val));
          const held = (LINKS[table] || []).some(([child, col, effect]) => effect === 'block' && db.tables[child].some((row) => gone.some((g) => g.id === row[col])));
          if (held) return { data: null, error: { code: '23503', message: 'violates foreign key constraint' } };
          gone.forEach((row) => removeRow(db, table, row.id));
          save(db);
          resultData = selectCols ? gone.map((row) => project(row)) : null;
        }

        if (expectSingle) {
          const one = Array.isArray(resultData) ? (resultData[0] || null) : resultData;
          if (!one) return { data: null, error: { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object' } };
          return { data: one, error: null };
        }
        return { data: resultData, error: null };
      };

      return builder;
    };

    /* Archivio file: una Map in memoria, con le cartelle come quelle vere */
    const files = (window.__fakeFiles = window.__fakeFiles || new Map());
    const down = (op) => {
      (window.__fakeCalls = window.__fakeCalls || []).push(op + ' storage');
      const fail = window.__fakeFail;
      return fail && fail.table === 'storage' && fail.op === op && !(fail.skip && fail.skip-- > 0) ? { data: null, error: { message: 'Failed to fetch' } } : null;
    };
    const storage = { from: () => ({
      async upload(path, blob, options) {
        const bad = down('upload');
        if (bad) return bad;
        if (files.has(path)) return { data: null, error: { message: 'The resource already exists' } };
        files.set(path, new Blob([blob], { type: (options && options.contentType) || blob.type }));
        return { data: { path }, error: null };
      },
      async remove(paths) {
        const bad = down('remove');
        if (bad) return bad;
        return { data: paths.filter((p) => files.delete(p)).map((name) => ({ name })), error: null };
      },
      async download(path) {
        const bad = down('download');
        return bad || (files.has(path) ? { data: files.get(path), error: null } : { data: null, error: { message: 'Object not found' } });
      },
      async list(folder, { limit, offset }) {
        const bad = down('list');
        if (bad) return bad;
        const names = new Map();
        [...files.keys()].filter((p) => p.startsWith(folder + '/')).forEach((p) => {
          const [name, ...more] = p.slice(folder.length + 1).split('/');
          names.set(name, more.length ? null : p);
        });
        return { data: [...names].sort().slice(offset, offset + limit).map(([name, id]) => ({ name, id })), error: null };
      },
      async createSignedUrls(paths) {
        const bad = down('sign');
        return bad || { data: paths.map((path) => (files.has(path) ? { path, signedUrl: URL.createObjectURL(files.get(path)) + '#' + path, error: null } : { path, signedUrl: null, error: 'Either the object does not exist' })), error: null };
      }
    }) };

    return { auth, from, rpc, storage };
  };

  const fake = { createClient: () => makeClient() };
  Object.defineProperty(window, 'supabase', {
    configurable: true,
    enumerable: true,
    get() { return fake; },
    set() { /* resta il client finto: il test non chiama la rete */ }
  });
}

async function run() {
  console.log(`iDesk smoke test\nApp: ${BASE_URL}\nCDP: ${CDP_URL}\n`);

  const injectedFake = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: '(' + fakeSupabaseBootstrap.toString() + ')();'
  });
  fakeSupabaseScriptId = injectedFake.identifier;

  /* Passo 0.8b: ogni blocco della Content-Security-Policy, in qualunque punto
     del test, conta come errore JavaScript. */
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('securitypolicyviolation', (e) => {
      if (window.__cspExpected) { window.__cspExpected.push(e.effectiveDirective); return; }
      console.error('CSP: ' + e.effectiveDirective + ' ' + e.blockedURI);
    });`
  });

  /* La prima apertura non deve usare copie vecchie dei file in cache. */
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  const startUrl = BASE_URL + (BASE_URL.includes('?') ? '&' : '?') + 'smoke=' + Date.now();
  await openPage('Page.navigate', { url: startUrl });
  await send('Network.setCacheDisabled', { cacheDisabled: false });

  const start = await evaluate(`({
    login: !document.querySelector('#auth-screen').hidden,
    notice: !document.querySelector('#auth-notice').hidden,
    setupButton: !!document.querySelector('#btn-open-setup'),
    localButton: !!document.querySelector('#btn-local'),
    backupNotice: !document.querySelector('#local-backup-notice').hidden,
    loginText: document.querySelector('#auth-screen').textContent,
    config: typeof getConfig === 'function' ? getConfig() : null
  })`);

  check('Schermata di login visibile', start.login);
  check('Nessun avviso di database mancante', !start.notice);
  check('Nessun pulsante per cambiare database', !start.setupButton);
  check('Configurazione Supabase presente', !!(start.config && start.config.url));
  check(
    'Schermata di login senza Prova locale',
    !start.localButton && !/Prova locale/i.test(start.loginText),
    start.localButton ? 'pulsante ancora presente' : (/Prova locale/i.test(start.loginText) ? 'testo ancora presente' : '')
  );
  check('Nessun avviso dati di prova quando il browser è pulito', !start.backupNotice);

  // Passo 0.2: nel codice dell'app non restano la modalità locale né i suoi dati.
  const appSource = await evaluate(`(async () => {
    const files = ['index.html', 'js/utils.js', 'js/store.js', 'js/auth.js', 'js/render.js', 'js/indirizzi.js', 'js/modals.js', 'js/actions.js', 'js/print.js', 'js/events.js'];
    const parts = await Promise.all(files.map((name) => fetch(name, { cache: 'no-store' }).then((r) => r.text())));
    return parts.join('\\n');
  })()`);
  const localLeftovers = appSource.match(/state\.mode\s*===\s*'local'|\blocalData\s*\(|\bsaveLocalData\s*\(|\benterLocal\s*\(|LS\.(mode|trial|local)\b|id=["']btn-local["']/g) || [];
  check(
    'Prova locale tolta dal codice: nessun ramo locale né dati in memoria',
    localLeftovers.length === 0,
    localLeftovers.slice(0, 5).join(', ')
  );

  // Decisione 0.1: nel codice dell'app solo il database vero, nessun
  // indirizzo o chiave di prova e mai la chiave segreta service_role.
  const configFile = await evaluate(`fetch('js/config.js').then((r) => r.text())`);
  const projectRefs = [...new Set(configFile.match(/[a-z0-9]{20}\.supabase\.co/g) || [])];
  check('Config dell\'app: solo il database vero, senza indirizzi di prova',
    start.config.url === 'https://brnmxombgeaxcdtubfcr.supabase.co'
      && projectRefs.length === 1
      && projectRefs[0] === 'brnmxombgeaxcdtubfcr.supabase.co'
      && !/service_role/i.test(String(start.config.key))
      && !/IDESK_TEST/.test(configFile));

  // Passo 0.1c: il flusso GitHub passa i due segreti del database di prova,
  // mette i test in coda e su main rifiuta la parte cloud saltata.
  const workflow = readFileSync(new URL('../.github/workflows/checks.yml', import.meta.url), 'utf8');
  const smokeAt = workflow.search(/^  smoke:\s*$/m);
  const smokeJob = smokeAt >= 0 ? workflow.slice(smokeAt) : '';
  const gateAt = smokeJob.indexOf('- name: Parte cloud obbligatoria su main');
  const cloudGate = gateAt >= 0 ? smokeJob.slice(gateAt) : '';
  check(
    'Controlli GitHub: due segreti di prova, un test alla volta, cloud obbligatoria su main',
    smokeAt >= 0
      && smokeJob.includes('IDESK_TEST_URL: ${{ secrets.IDESK_TEST_URL }}')
      && smokeJob.includes('IDESK_TEST_KEY: ${{ secrets.IDESK_TEST_KEY }}')
      && /concurrency:\r?\n\s+group:\s*idesk-controlli\r?\n\s+cancel-in-progress:\s*false/.test(workflow)
      && cloudGate.includes("if: github.ref == 'refs/heads/main'")
      && cloudGate.includes('Parte cloud saltata')
      && cloudGate.includes('OK   Parte cloud:')
  );
  const publishScript = readFileSync(new URL('./pubblica.sh', import.meta.url), 'utf8');
  const reviewAt = publishScript.indexOf('if ! node tests/revisione.mjs origin/main HEAD; then');
  check(
    'Lavori delicati: revisione richiesta su GitHub e prima di pubblicare',
    workflow.includes('node /tmp/revisione.mjs "$PRIMA" "$DOPO"') &&
      reviewAt > 0 && reviewAt < publishScript.indexOf('gh pr merge')
  );

  // Pagine pubbliche (presentazione, privacy, termini)
  const publicPages = await evaluate(`(async () => {
    const get = async (url) => {
      const r = await fetch(url);
      return { status: r.status, text: await r.text() };
    };
    const landing = await get('landing.html');
    const privacy = await get('privacy.html');
    const termini = await get('termini.html');
    const help = await get('aiuto.html');
    return {
      landing: landing.status === 200 && landing.text.includes('Preventivi professionali'),
      privacy: privacy.status === 200 && privacy.text.includes('Informativa privacy'),
      termini: termini.status === 200 && termini.text.includes('Termini di servizio'),
      help: help.status === 200 && help.text.includes('Guida e aiuto')
    };
  })()`);

  check('Pagina pubblica raggiungibile', publicPages.landing);
  check('Pagina Privacy raggiungibile', publicPages.privacy);
  check('Pagina Termini raggiungibile', publicPages.termini);
  check('Pagina Aiuto raggiungibile', publicPages.help);

  // Pagine pubbliche con l'aspetto dell'app, senza script e dentro lo schermo
  const publicLook = await evaluate(`(async () => {
    const out = {};
    for (const name of ['landing', 'aiuto', 'privacy', 'termini']) {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;left:-2000px;top:0;width:360px;height:740px';
      const loaded = new Promise((r) => { frame.onload = r; });
      frame.src = name + '.html';
      document.body.appendChild(frame);
      await loaded;
      const doc = frame.contentDocument;
      const css = (sel, prop) => frame.contentWindow.getComputedStyle(doc.querySelector(sel))[prop];
      doc.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; });
      const images = await Promise.all([...doc.images].map((img) => img.decode().then(() => !!img.alt || !!img.closest('.brand'), () => false)));
      out[name] = doc.scripts.length === 0 && css('header', 'backgroundColor') === 'rgb(32, 38, 45)' &&
        css('body', 'fontFamily').includes('Hanken Grotesk') && images.every(Boolean) &&
        doc.documentElement.scrollWidth <= 360;
      frame.remove();
    }
    return out;
  })()`);
  check('Pagine pubbliche con l’aspetto dell’app, a 360 px senza uscire dallo schermo',
    Object.values(publicLook).length === 4 && Object.values(publicLook).every(Boolean), JSON.stringify(publicLook));

  // Modalità invito: la scheda di registrazione si nasconde e riappare
  const inviteCheck = await evaluate(`(() => {
    const tab = document.querySelector('[data-auth-tab="signup"]');
    window.IDESK_DEFAULTS.allowPublicSignup = false;
    applySignupVisibility();
    const hiddenWhenClosed = tab.hidden;
    window.IDESK_DEFAULTS.allowPublicSignup = true;
    applySignupVisibility();
    return {
      hiddenWhenClosed,
      visibleWhenReopened: !tab.hidden
    };
  })()`);

  check(
    'Modalità invito nasconde la scheda registrazione',
    inviteCheck.hiddenWhenClosed && inviteCheck.visibleWhenReopened
  );

  // Parto da uno stato pulito e creo un account sul client Supabase finto
  await evaluate('localStorage.clear()');
  await openPage('Page.reload', { ignoreCache: true });

  await evaluate(`(() => {
    document.querySelector('[data-auth-tab="signup"]').click();
    document.querySelector('#auth-email').value = 'smoke@example.com';
    document.querySelector('#auth-password').value = 'prova123';
    document.querySelector('#auth-form').requestSubmit();
    return true;
  })()`);
  const entered = await waitForValue(
    `!document.querySelector('#app').hidden && state.mode === 'cloud' && !!state.user`,
    10000
  );
  check('Account di prova apre l’app sul percorso cloud simulato', !!entered);

  const onboardingStart = await evaluate(`({
    visible: !document.querySelector('#onboarding-box').hidden,
    steps: document.querySelectorAll('#onboarding-box .onboarding-list li').length
  })`);

  check(
    'Checklist primi passi visibile (4 passi)',
    onboardingStart.visible && onboardingStart.steps === 4
  );

  // Passo 0.3: dati di esempio nell'account
  const sampleStart = await evaluate(`({
    invite: !!document.querySelector('#onboarding-sample'),
    onboardingButtons: document.querySelectorAll('#onboarding-sample [data-action="load-sample-data"], #onboarding-sample [data-action="delete-sample-data"]').length
  })`);
  await evaluate(`showView('settings')`);
  await sleep(300);
  const samplePanelEmpty = await evaluate(`({
    panel: !!document.querySelector('#sample-data-panel'),
    status: document.querySelector('#sample-data-status').textContent,
    loadDisabled: document.querySelector('#btn-load-sample').disabled,
    deleteDisabled: document.querySelector('#btn-delete-sample').disabled
  })`);
  check(
    'Account vuoto: invito dati di esempio in Oggi e in Impostazioni',
    sampleStart.invite && sampleStart.onboardingButtons === 2 &&
      samplePanelEmpty.panel && /Nessun dato di esempio/.test(samplePanelEmpty.status) &&
      !samplePanelEmpty.loadDisabled && samplePanelEmpty.deleteDisabled,
    JSON.stringify({ sampleStart, samplePanelEmpty })
  );

  await evaluate(`document.querySelector('#btn-load-sample').click()`);
  await waitForValue(`state.sampleBusy === false && sampleDataCount() === 134`, 30000);
  await sleep(200);
  const sampleLoaded = await evaluate(`(() => {
    const quote = state.quotes.find((q) => q.job_id);
    const job = quote && state.jobs.find((j) => j.id === quote.job_id);
    const client = quote && state.clients.find((c) => c.id === quote.client_id);
    return {
      total: sampleDataCount(),
      counts: {
        clients: state.clients.filter((r) => r.is_sample === true).length,
        apartments: state.apartments.filter((r) => r.is_sample === true).length,
        quotes: state.quotes.filter((r) => r.is_sample === true).length,
        payments: state.payments.filter((r) => r.is_sample === true).length,
        jobs: state.jobs.filter((r) => r.is_sample === true).length,
        interventions: state.interventions.filter((r) => r.is_sample === true).length,
        entries: state.entries.filter((r) => r.is_sample === true).length,
        materials: state.materials.filter((r) => r.is_sample === true).length,
        materialMovements: state.materialMovements.filter((r) => r.is_sample === true).length,
        priceItems: state.priceItems.filter((r) => r.is_sample === true).length,
        purchases: state.purchases.filter((r) => r.is_sample === true).length,
        purchaseLines: state.purchaseLines.filter((r) => r.is_sample === true).length
      },
      allSample: SAMPLE_TABLE_KEYS.every((key) => Array.isArray(state[key]) && state[key].length > 0 && state[key].every((r) => r.is_sample === true)),
      linksOk: !!(job && job.is_sample && quote && quote.is_sample && client && client.is_sample) &&
        state.quotes.every((q) => state.clients.some((c) => c.id === q.client_id) && state.apartments.some((a) => a.id === q.apartment_id)) &&
        state.jobs.every((j) => state.clients.some((c) => c.id === j.client_id) && !('photos' in j)) &&
        state.interventions.every((i) => state.jobs.some((j) => j.id === i.job_id)) &&
        state.materialMovements.every((mv) => state.materials.some((m) => m.id === mv.material_id)),
      status: document.querySelector('#sample-data-status').textContent,
      loadDisabled: document.querySelector('#btn-load-sample').disabled,
      deleteDisabled: document.querySelector('#btn-delete-sample').disabled,
      onboardingInviteGone: !document.querySelector('#onboarding-sample')
    };
  })()`);
  /* Con i 7 pagamenti, 5 acquisti e le loro 9 righe: 134. Il nome resta quello di prima */
  const expectedSampleCounts = { clients: 8, apartments: 11, quotes: 12, payments: 7, jobs: 9, interventions: 26, entries: 13, materials: 8, materialMovements: 18, priceItems: 8, purchases: 5, purchaseLines: 9 };
  check(
    'Carica dati di esempio: 113 righe segnate come esempio e ben collegate',
    sampleLoaded.total === 134 && sampleLoaded.allSample &&
      Object.keys(expectedSampleCounts).every((key) => sampleLoaded.counts[key] === expectedSampleCounts[key]) &&
      sampleLoaded.linksOk && sampleLoaded.loadDisabled && !sampleLoaded.deleteDisabled &&
      sampleLoaded.onboardingInviteGone && /Dati di esempio presenti/.test(sampleLoaded.status),
    JSON.stringify(sampleLoaded)
  );

  const sampleExports = await evaluate(`(async () => {
    const saved = [];
    const previous = downloadFile;
    downloadFile = (name, content) => { saved.push({ name: String(name), content: String(content) }); };
    try {
      await exportData('json'); // con le foto non è più immediato
      exportData('clients');
      exportData('quotes');
      exportData('jobs');
    } finally {
      downloadFile = previous;
    }
    const jsonFile = saved.find((f) => f.name.endsWith('.json'));
    const backup = jsonFile ? JSON.parse(jsonFile.content) : {};
    const keys = ['clients', 'apartments', 'quotes', 'jobs', 'interventions', 'entries', 'materials', 'materialMovements', 'priceItems'];
    const jsonOk = backup.media.length === 8 && backup.media.every((m) => m.is_sample === true) && keys.every((key) => Array.isArray(backup[key]) && backup[key].length > 0 && backup[key].every((r) => r.is_sample === true));
    const csvOk = [['idesk-clienti-'], ['idesk-preventivi-'], ['idesk-lavori-']].every(([prefix]) => {
      const file = saved.find((f) => f.name.startsWith(prefix));
      if (!file) return false;
      const lines = file.content.replace(/^\\ufeff/, '').split(/\\r?\\n/).filter(Boolean);
      return /;"Di esempio"$/.test(lines[0]) && lines.length > 1 && lines.slice(1).every((line) => /;"Sì"$/.test(line));
    });
    return { count: saved.length, jsonOk, csvOk };
  })()`);
  check(
    'Backup JSON e CSV riportano il segno di esempio',
    sampleExports.count === 4 && sampleExports.jsonOk && sampleExports.csvOk,
    JSON.stringify(sampleExports)
  );

  // Passo 5.2: un file per Excel per ogni archivio, numeri con la virgola, niente formule
  const csvAll = await evaluate(`(() => {
    const out = {};
    const saved = [];
    const previous = downloadFile;
    downloadFile = (name, content) => { saved.push([String(name), String(content)]); };
    const cells = (line) => line.slice(1, -1).split('";"');
    try {
      const wrong = [];
      Object.entries(CSV_TABLES).forEach(([key, table]) => {
        const before = saved.length;
        exportData(key);
        const rows = table.rows();
        if (!rows.length) { if (saved.length !== before) wrong.push(key + ' vuoto'); return; }
        const text = saved[saved.length - 1][1];
        const head = cells(text.slice(1).split('\\r\\n')[0]);
        if (saved.length !== before + 1 || /undefined|NaN|object Object/.test(text) || head[head.length - 1] !== 'Di esempio' || text.split('\\r\\n').length < rows.length + 1) wrong.push(key);
      });
      out.tutti = !wrong.length || wrong.join();
      const pay = saved.find(([name]) => name.startsWith('idesk-pagamenti-'))[1].split('\\r\\n')[1];
      out.collegati = cells(pay)[1].length > 0 && cells(pay)[2].length > 0;
    } catch (err) { out.errore = String(err && err.stack || err); } finally { downloadFile = previous; }
    out.numeri = csvCell(1234.5) === '"1234,5"' && csvCell(-2) === '"-2"' && csvCell(0) === '"0"';
    out.formule = csvCell('=1+1') === '"' + "'" + '=1+1"' && csvCell('@x') === '"' + "'" + '@x"' && csvCell('-2+cmd|x') === '"' + "'" + '-2+cmd|x"';
    out.zeri = csvCell('00100') === '"=""00100"""' && csvCell('0') === '"0"';
    out.piuTelefoni = csvCell('+39 333 1 | +39 334 2') === '"+39 333 1 | +39 334 2"';
    out.telefoni = csvCell('+39 333 12-34') === '"+39 333 12-34"' && csvCell('dice "ciao"') === '"dice ""ciao"""';
    return out;
  })()`);
  check('File per Excel: tutti gli archivi, nomi al posto dei codici, virgola nei numeri, niente formule',
    Object.values(csvAll).every((v) => v === true), JSON.stringify(csvAll));

  // Scelta del cliente con la ricerca (richiesta del 26 dicembre 2026)
  const picks = await evaluate(`(async () => {
    const q = (s) => document.querySelector(s);
    const out = {};
    const kept = [state.clients, state.apartments];
    const hits = (name) => [...document.querySelectorAll('#' + name + '-client-pick [data-pick-client]')].map((b) => b.dataset.pickClient).join();
    const type = (name, text) => { const input = q('#' + name + '-client-search'); input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); return hits(name); };
    const mode = (name, value) => q('#' + name + '-client-pick .pick-modes [data-pick-mode="' + value + '"]');
    const step = (name) => Number(q('#' + name + '-form').dataset.step);
    const next = (name) => q('#' + name + '-form [data-step-next]').click();
    const shut = (name) => closeModal(q('#' + name + '-modal'));
    try {
      state.clients = [
        { id: 'k1', name: 'Mario Rossi', phones: ['333 12 34 567'], phone: '333 12 34 567', email: '', address: 'Via Po 1' },
        { id: 'k2', name: 'Rosa Niccolò', phones: [], phone: '', email: 'rosa@example.com', address: '' },
        { id: 'k3', name: 'Studio Mariotti <b>', phones: [], phone: '', email: '', address: '' }
      ].concat(Array.from({ length: 9 }, (_, i) => ({ id: 'z' + i, name: 'Zeta ' + i, phones: [], phone: '', email: '', address: '' })));
      state.apartments = [{ id: 'h1', client_id: 'k2', label: 'Mare', address: 'Corso Italia 9', city: 'Rimini' }];
      const open = { quote: () => openQuoteModal(null), job: () => openJobModal(null), income: () => openEntryModal(null, 'entrata'), expense: () => openEntryModal(null, 'spesa'),
        movement: () => openMovementModal('uso', ''), intervention: () => openInterventionModal(null, {}) };
      /* In tutti e sei: si cerca, si sceglie, si cambia, il valore arriva al modulo */
      const wrong = [];
      Object.keys(open).forEach((name) => {
        open[name]();
        if (mode(name, 'client')) mode(name, 'client').click();
        const select = q('#' + name + '-client');
        if (getComputedStyle(select).display !== 'none' || hits(name).split(',').length !== 6) wrong.push(name + ' elenco');
        const found = ['mario', 'ROSSI mar', 'niccolo', 'rimini', '3331234', 'boh'].map((text) => type(name, text)).join('|');
        if (found !== 'k1,k3|k1|k2|k2|k1|') wrong.push(name + ' ricerca ' + found);
        let changes = 0;
        select.addEventListener('change', () => { changes += 1; }, { once: true });
        type(name, 'rosa nic');
        q('#' + name + '-client-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        if (select.value !== 'k2' || changes !== 1 || !q('#' + name + '-client-pick .pick-chosen').textContent.includes('Rosa Niccolò')) wrong.push(name + ' scelta');
        q('#' + name + '-client-pick .pick-chosen button').click();
        if (select.value !== 'k2' || !q('#' + name + '-client-search')) wrong.push(name + ' cambia');
        shut(name);
      });
      out.tutti = !wrong.length || wrong.join();
      /* Entrata: o un cliente o nessuno, ma va detto; spesa: parte dalla propria attività */
      open.income();
      next('income');
      out.vaDetto = step('income') === 1 && q('#income-error').textContent.includes('Nessun cliente');
      mode('income', 'none').click();
      out.nessuno = q('#income-error').hidden && !q('#income-client-search') && mode('income', 'none').getAttribute('aria-pressed') === 'true';
      next('income');
      out.avanti = step('income') === 3;
      shut('income');
      open.expense();
      out.attivita = mode('expense', 'none').getAttribute('aria-pressed') === 'true';
      mode('expense', 'client').click();
      type('expense', 'studio');
      out.testo = !q('#expense-client-pick b');
      out.cercareNonSporca = !hasUnsaved(q('#expense-modal'));
      q('#expense-client-pick [data-pick-client]').click();
      out.scegliereSi = hasUnsaved(q('#expense-modal'));
      mode('expense', 'none').click();
      out.ripensato = q('#expense-client').value === '';
      shut('expense');
      /* Cambia, scrivo e non tocco: né Avanti né Salva tengono in silenzio il cliente di prima */
      open.quote();
      type('quote', 'mario');
      q('#quote-client-pick [data-pick-client]').click();
      q('#quote-client-pick .pick-chosen button').click();
      out.adesso = q('#quote-client-pick').textContent.includes('Adesso: Mario Rossi');
      type('quote', 'rosa');
      next('quote');
      const says = () => { const box = q('#quote-form .form-error'); const said = !box.hidden && box.textContent.includes('Tocca il cliente giusto'); box.hidden = true; return said; };
      out.avantiFermo = step('quote') === 1 && says();
      q('#quote-form').classList.add('step-free');
      q('#quote-form').requestSubmit();
      out.salvaFermo = says() && !q('#quote-modal').hidden;
      type('quote', '');
      next('quote');
      out.cancellato = step('quote') > 1 && q('#quote-client').value === 'k1';
      shut('quote');
      /* Un cliente arrivato a modulo aperto si può scegliere */
      open.job();
      state.clients = state.clients.concat({ id: 'k9', name: 'Zorro Nuovo', phones: [], phone: '', email: '', address: '' });
      type('job', 'zorro');
      q('#job-client-pick [data-pick-client]').click();
      out.appenaArrivato = q('#job-client').value === 'k9';
      shut('job');
      open.intervention();
      mode('intervention', 'none').click();
      next('intervention');
      out.tuttiILavori = step('intervention') === 2;
      shut('intervention');
    } catch (err) { out.errore = String(err && err.stack || err); }
    [state.clients, state.apartments] = kept;
    return out;
  })()`);
  check('Scelta del cliente: ricerca in tutti i moduli, «nessun cliente» è una scelta a parte',
    Object.values(picks).every((v) => v === true), JSON.stringify(picks));

  // Passo 5.1: rapporto del lavoro. Al cliente mai soldi, note o come si entra
  const report = await evaluate(`(async () => {
    const out = {};
    const q = (s) => document.querySelector(s);
    const real = { print: window.print, urls: mediaUrls, media: state.media };
    let printed = 0;
    window.print = () => { printed += 1; };
    const client = { id: 'rc', name: 'Rapporto <b>', phones: [], address: '' };
    const kept = {};
    ['clients', 'apartments', 'jobs', 'interventions', 'quotes', 'payments', 'entries', 'purchases', 'purchaseLines', 'materials', 'materialMovements'].forEach((key) => { kept[key] = state[key]; });
    try {
      const c = document.createElement('canvas');
      c.width = 40; c.height = 30;
      const photo = c.toDataURL('image/jpeg');
      state.clients = [client];
      state.apartments = [{ id: 'ra', client_id: 'rc', label: '', address: 'Via Rapporto 5', city: 'Lecco', kind: 'appartamento', notes: 'CHIAVI sotto il vaso' }];
      state.jobs = [{ id: 'rj', title: 'Bagno', client_id: 'rc', apartment_id: 'ra', status: 'Da iniziare', notes: 'NOTA PRIVATA' }];
      state.interventions = [{ id: 'r1', job_id: 'rj', title: 'Posa', date: '2026-12-01', status: 'Completato', notes: 'NOTA VISITA' }, { id: 'r2', job_id: 'rj', title: 'Saltato', date: '2026-12-02', status: 'Annullato' }];
      state.quotes = [{ id: 'rq', job_id: 'rj', client_id: 'rc', number: 'R-1', date: '2026-12-01', status: 'Accettato', subtotal: 1000, vat_total: 220, total: 1220, lines: [] }];
      state.payments = [{ id: 'rp', quote_id: 'rq', date: '2026-12-03', amount: 500, method: 'Bonifico' }];
      state.entries = [{ id: 're', kind: 'spesa', amount: 33.3, date: '2026-12-04', category: 'Trasporto', job_id: 'rj' }];
      state.purchases = [{ id: 'ru', supplier: 'Ferramenta', date: '2026-12-05' }];
      state.purchaseLines = [{ id: 'rl', purchase_id: 'ru', position: 0, job_id: 'rj', description: 'Colla', quantity: 2, unit_cost: 10, vat: 22, destination: 'lavoro' }];
      state.materials = []; state.materialMovements = [];
      state.media = ['prima', 'dopo', ''].map((phase, i) => ({ id: 'rm' + i, job_id: 'rj', kind: 'foto', mime: 'image/jpeg', phase, caption: i ? '' : 'Vecchie <i>', storage_path: 'x' + i }));
      mediaUrls = async (rows) => new Map(rows.filter((m) => m.id !== 'rm2').map((m) => [m.id, photo]));
      openJobModal(jobById('rj'));
      out.pulsanti = !!q('#job-modal [data-action="print-job"]') && !!q('#job-modal [data-action="print-job-costs"]');
      await printJob('rj', false);
      const area = q('#print-area');
      const text = () => area.textContent.replace(/\\s/g, ' ');
      out.cliente = printed === 1 && ['Bagno', 'Rapporto <b>', 'Via Rapporto 5', 'Posa', 'Fatto', 'Prima', 'Dopo', 'Vecchie <i>'].every((part) => text().includes(part));
      out.senzaSegreti = !/€|NOTA|CHIAVI|Saltato|Speso|Margine|Ferramenta/.test(text());
      out.foto = area.querySelectorAll('.print-photos img').length === 2 && !area.querySelector('b, i') && [...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('Una foto non è entrata'));
      await printJob('rj', true);
      out.costi = printed === 2 && ['Trasporto', 'Colla, Ferramenta', '53,30 €', '946,70 €', '500,00 €', '720,00 €', 'NOTA PRIVATA', 'NOTA VISITA', 'non darla al cliente'].every((part) => text().includes(part)) && !text().includes('CHIAVI');
      out.finestraAperta = !q('#job-modal').hidden;
      /* Stampando altro, o eliminando il lavoro, mentre si aspettano le foto */
      const slow = mediaUrls;
      let go = null;
      mediaUrls = (rows) => new Promise((resolve) => { go = () => resolve(slow(rows)); });
      printed = 0;
      let waiting = printJob('rj', true);
      printQuote('rq');
      go();
      await waiting;
      await new Promise((r) => setTimeout(r, 150));
      out.unaStampa = printed === 1 && area.querySelector('h1').textContent === 'Preventivo';
      waiting = printJob('rj', true);
      state.jobs = [];
      go();
      await waiting;
      out.eliminato = printed === 1;
    } catch (err) { out.errore = String(err && err.stack || err); }
    closeModal(q('#job-modal'));
    Object.assign(state, kept, { media: real.media });
    window.print = real.print; mediaUrls = real.urls;
    localStorage.removeItem(LS.printed); // la guida dei primi passi conta le stampe
    q('#print-area').innerHTML = '';
    return out;
  })()`);
  check('Rapporto del lavoro: al cliente senza costi e note, a te con i conti giusti, foto comprese',
    Object.values(report).every((v) => v === true), JSON.stringify(report));

  // Cliente privato oppure no (richiesta del 26 dicembre 2026)
  const kinds = await evaluate(`(async () => {
    const out = {};
    const q = (s) => document.querySelector(s);
    const wait = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return test(); };
    try {
      openClientModal(null);
      out.parte = q('#client-kind').value === 'privato' && q('[data-client-kind="privato"]').getAttribute('aria-pressed') === 'true' && !hasUnsaved(q('#client-modal'));
      q('[data-client-kind="azienda"]').click();
      out.parole = q('#client-name-label').textContent.includes('ragione sociale') && q('#client-where').textContent === 'Dove si trova?' && hasUnsaved(q('#client-modal'));
      q('#client-name').value = 'Condominio Prova Tipo';
      __save('#client-form');
      const saved = () => state.clients.find((c) => c.name === 'Condominio Prova Tipo');
      out.salvata = !!(await wait(() => saved() && q('#client-modal').hidden)) && saved().kind === 'azienda';
      state.selectedClientId = saved().id;
      showView('client-detail');
      out.scheda = q('#client-detail-content').textContent.includes('Azienda o altro');
      openClientModal(saved());
      out.riapre = q('#client-kind').value === 'azienda' && !hasUnsaved(q('#client-modal'));
      closeModal(q('#client-modal'));
      out.vecchi = ROW_BUILDERS.clients({ name: 'X' }).kind === 'privato' && ROW_BUILDERS.clients({ name: 'X', kind: 'boh' }).kind === 'privato';
      await Store.deleteClient(saved().id);
    } catch (err) { out.errore = String(err && err.stack || err); }
    return out;
  })()`);
  check('Cliente privato oppure azienda: si sceglie, si salva e si vede nella scheda',
    Object.values(kinds).every((v) => v === true), JSON.stringify(kinds));

  // Partita IVA e persona di riferimento, solo per chi non è un privato (richiesta del 26 dicembre 2026)
  const company = await evaluate(`(async () => {
    const out = {};
    const q = (s) => document.querySelector(s);
    const wait = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return !!test(); };
    const saved = () => state.clients.find((c) => c.name === 'Ditta Prova Dati');
    try {
      openClientModal(null);
      out.privatoNo = q('#client-company').hidden;
      q('[data-client-kind="azienda"]').click();
      out.aziendaSi = !q('#client-company').hidden;
      q('#client-name').value = 'Ditta Prova Dati';
      q('#client-vat').value = ' 12345678901 ';
      q('#client-contact').value = 'Bruno <b>';
      __save('#client-form');
      out.salva = await wait(() => saved() && q('#client-modal').hidden) && saved().vat_number === '12345678901' && saved().contact_name === 'Bruno <b>';
      state.selectedClientId = saved().id;
      showView('client-detail');
      const card = q('#client-detail-content');
      out.scheda = card.textContent.includes('Partita IVA 12345678901') && card.textContent.includes('Bruno <b>');
      out.cerca = findClients('bruno').some((c) => c.id === saved().id) && findClients('12345678901').some((c) => c.id === saved().id);
      const quote = { id: 'pv', client_id: saved().id, number: 'PV-1', date: todayISO(), status: 'Bozza', lines: [], subtotal: 0, vat_total: 0, total: 0 };
      const realPrint = window.print;
      window.print = () => {};
      state.quotes = state.quotes.concat(quote);
      printQuote('pv');
      out.stampa = q('#print-area').textContent.includes('P.IVA 12345678901') && !q('#print-area').textContent.includes('Bruno');
      await new Promise((r) => setTimeout(r, 120));
      window.print = realPrint;
      localStorage.removeItem(LS.printed); // la guida dei primi passi conta le stampe
      state.quotes = state.quotes.filter((x) => x.id !== 'pv');
      /* Il ripristino di un backup non trasforma le aziende in privati */
      const first = saved().id;
      await importBackupData(buildBackupJson(null, { clients: [{ ...saved(), id: 'dal-file', name: 'Ditta Dal File' }] }));
      const copy = state.clients.find((c) => c.name === 'Ditta Dal File');
      out.ripristino = copy.kind === 'azienda' && copy.vat_number === '12345678901' && copy.contact_name === 'Bruno <b>' && saved().id === first;
      await Store.deleteClient(copy.id);
      /* Tornando a privato i dati si nascondono, ma non si perdono */
      openClientModal(saved());
      q('[data-client-kind="privato"]').click();
      __save('#client-form');
      out.nonSiPerde = await wait(() => saved().kind === 'privato' && q('#client-modal').hidden) && saved().vat_number === '12345678901' && !q('#client-detail-content').textContent.includes('12345678901');
      const old = ROW_BUILDERS.clients({ name: 'X' });
      out.backupVecchi = old.vat_number === '' && old.contact_name === '';
      await Store.deleteClient(saved().id);
    } catch (err) { out.errore = String(err && err.stack || err); }
    return out;
  })()`);
  check('Azienda: Partita IVA e persona di riferimento, in scheda, ricerca e preventivo stampato',
    Object.values(company).every((v) => v === true), JSON.stringify(company));

  // Soldi: nome del cliente al posto del numero, entrate verdi e spese rosse, mesi staccati (richiesta del 26 dicembre 2026)
  const moneyLook = await evaluate(`(() => {
    const out = {};
    const q = (s) => document.querySelector(s);
    const kept = {};
    ['clients', 'jobs', 'quotes', 'payments', 'entries', 'purchases', 'materialMovements', 'moneyKind', 'moneyCategory', 'moneyPeriod', 'moneySearch'].forEach((key) => { kept[key] = state[key]; });
    try {
      state.clients = [{ id: 'sc', name: 'Soldi <b>', phones: [] }];
      state.jobs = []; state.purchases = []; state.materialMovements = [];
      state.quotes = [{ id: 'sq', client_id: 'sc', number: 'NUM-77', date: '2026-11-02', status: 'Accettato', subtotal: 100, vat_total: 22, total: 122, lines: [] }];
      state.payments = [{ id: 'sp', quote_id: 'sq', date: '2026-11-03', amount: 50, method: 'Bonifico' }];
      state.entries = [{ id: 'se', kind: 'spesa', amount: 20, date: '2026-10-04', category: 'Trasporto', description: 'Furgone' }];
      state.moneyKind = 'all'; state.moneyCategory = 'all'; state.moneyPeriod = 'all'; state.moneySearch = '';
      showView('money');
      renderMoney();
      const ink = (name) => { const x = document.createElement('i'); x.style.color = 'var(' + name + ')'; document.body.append(x); const c = getComputedStyle(x).color; x.remove(); return c; };
      const same = (row, name) => [row.querySelector('.row-title'), row.querySelector('.m-amt')].every((el) => getComputedStyle(el).color === ink(name));
      const income = q('#money-list .money-row.in');
      const spent = q('#money-list .money-row.out');
      out.nome = income.querySelector('.row-title').textContent.trim() === 'Pagamento Soldi <b>' && !income.textContent.includes('NUM-77') && income.textContent.split('Soldi <b>').length === 2;
      out.colori = same(income, '--green') && same(spent, '--red') && ink('--green') !== ink('--red');
      const months = document.querySelectorAll('#money-list .money-month');
      out.mesi = months.length === 2 && parseFloat(getComputedStyle(months[1]).paddingTop) >= 30 && parseFloat(getComputedStyle(months[0]).paddingTop) === 0;
      state.moneySearch = 'num-77';
      renderMoney();
      out.siCerca = document.querySelectorAll('#money-list .money-row').length === 1;
    } catch (err) { out.errore = String(err && err.stack || err); }
    Object.assign(state, kept);
    showView('dashboard');
    renderMoney();
    return out;
  })()`);
  check('Soldi: pagamento con il nome del cliente, entrate verdi, spese rosse, mesi staccati',
    Object.values(moneyLook).every((v) => v === true), JSON.stringify(moneyLook));

  const linkedSafety = await evaluate(`(async () => {
    const sampleClient = state.clients.find((c) => c.name === 'Giulia Conti' && c.is_sample === true);
    await Store.saveApartment({ client_id: sampleClient.id, label: 'Immobile vero', address: 'Via Vera 1', city: 'Milano', postal_code: '20100', lat: null, lng: null, verified: false, source: '', notes: '' });
    const realApt = state.apartments.find((a) => a.label === 'Immobile vero');
    const remaining = await Store.deleteSampleData();
    const clientStill = state.clients.some((c) => c.id === sampleClient.id && c.is_sample === true);
    const aptStill = state.apartments.some((a) => a.id === realApt.id && a.is_sample !== true && a.client_id === sampleClient.id);
    const samplesLeft = state.quotes.filter((r) => r.is_sample === true).length + state.jobs.filter((r) => r.is_sample === true).length + state.apartments.filter((r) => r.is_sample === true).length;
    await Store.deleteApartment(realApt.id);
    const remainingAfter = await Store.deleteSampleData();
    return { remaining, clientStill, aptStill, samplesLeft, remainingAfter, total: sampleDataCount() };
  })()`);
  check(
    'Elimina esempi: un dato vero collegato resta e non viene cancellato',
    linkedSafety.remaining === 1 && linkedSafety.clientStill && linkedSafety.aptStill &&
      linkedSafety.samplesLeft === 0 && linkedSafety.remainingAfter === 0 && linkedSafety.total === 0,
    JSON.stringify(linkedSafety)
  );

  await evaluate(`showView('settings')`);
  await sleep(300);
  await evaluate(`document.querySelector('#btn-load-sample').click()`);
  await waitForValue(`state.sampleBusy === false && sampleDataCount() === 134`, 30000);
  const samplePhoto = await evaluate(`(async () => {
    const visit = state.interventions.find((i) => i.is_sample);
    const canvas = document.createElement('canvas');
    canvas.width = 8; canvas.height = 8;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const photo = await uploadMedia(blob, { intervention_id: visit.id });
    const left = await Store.deleteSampleData();
    const row = state.media.find((m) => m.id === photo.id);
    const kept = state.jobs.find((j) => j.id === visit.job_id) || {};
    const out = [left === 4 && state.clients.some((c) => c.id === kept.client_id) && state.apartments.some((a) => a.id === kept.apartment_id), !!row && row.intervention_id === visit.id, window.__fakeFiles.has(photo.storage_path),
      state.interventions.some((i) => i.id === visit.id), state.jobs.some((j) => j.id === visit.job_id)];
    await Store.deleteMedia(photo.id);
    out.push(await Store.deleteSampleData() === 0);
    await Store.loadSampleData();
    out.push(sampleDataCount() === 134);
    return out.join();
  })()`);
  check('Elimina esempi: l’intervento con una foto vera resta con il suo lavoro',
    samplePhoto === Array(7).fill('true').join(), samplePhoto);

  // Passo 1.2: lavoro sempre con appartamento, anche dai backup vecchi
  const jobHomes = await evaluate(`(async () => {
    const out = {};
    const known = Object.fromEntries(['clients', 'apartments', 'jobs'].map((k) => [k, new Set(state[k].map((r) => r.id))]));
    const fresh = (key) => state[key].filter((r) => !known[key].has(r.id));
    await importBackupData({
      clients: [{ id: 'a', name: 'Uno' }, { id: 'b', name: 'Due' }],
      apartments: [{ id: 'h', client_id: 'b', address: 'Via Due 2' }],
      jobs: [
        { id: '1', title: 'Primo', client_id: 'a' }, { id: '2', title: 'Secondo', client_id: 'a', apartment_id: 'sparito' },
        { id: '3', title: 'Terzo' }, { id: '4', title: 'Quarto', client_id: 'b', apartment_id: 'h' }, { id: '5', title: 'Quinto', client_id: 'a', apartment_id: 'h' }
      ]
    });
    const job = (title) => fresh('jobs').find((j) => j.title === title);
    const home = (title) => apartmentById(job(title).apartment_id);
    out.all = fresh('jobs').length === 5 && fresh('jobs').every((j) => apartmentById(j.apartment_id).client_id === j.client_id);
    out.one = home('Primo').id === home('Secondo').id && home('Primo').label === 'Da completare' && clientName(job('Primo').client_id) === 'Uno';
    out.lost = clientName(job('Terzo').client_id) === 'Cliente da completare' && fresh('clients').length === 3 && fresh('apartments').length === 3;
    out.owner = home('Quarto').address === 'Via Due 2' && clientName(job('Quinto').client_id) === 'Due';
    const refused = async (work) => { try { await work(); return ''; } catch (err) { return friendlyError(err); } };
    out.held = (await refused(() => Store.deleteClient(job('Primo').client_id))).includes('dati collegati') &&
      (await refused(() => Store.deleteApartment(home('Primo').id))).includes('dati collegati') && !!home('Primo');
    out.move = !!(await refused(() => Store.saveJob({ ...job('Primo'), apartment_id: home('Quarto').id }))) && clientName(job('Primo').client_id) === 'Uno';
    for (const row of fresh('jobs')) await Store.deleteJob(row.id);
    for (const row of fresh('clients')) await Store.deleteClient(row.id);
    out.clean = fresh('apartments').length === 0;
    return out;
  })()`);
  check('Lavoro sempre con appartamento: backup vecchi compresi, cliente dell’appartamento, niente eliminazioni a sorpresa',
    Object.values(jobHomes).every((v) => v === true), JSON.stringify(jobHomes));

  const pagedRows = await evaluate(`(async () => {
    const out = [];
    const ids = await Store.insertRecords('price_items', Array.from({ length: 2100 }, () => ({ description: 'Voce uguale', price: 1, vat: 22 })));
    const mine = () => state.priceItems.filter((p) => p.description === 'Voce uguale').map((p) => p.id);
    await Store.loadAll();
    out.push(mine().length === 2100 && new Set(mine()).size === 2100);
    /* Un altro dispositivo toglie una riga fra un blocco e l'altro */
    const realFrom = state.supa.from;
    const key = 'idesk_fake_supabase_v1';
    const gone = ids.slice().sort()[0];
    let calls = 0;
    state.supa.from = (table) => {
      if (table === 'price_items' && (calls += 1) === 2) {
        const db = JSON.parse(localStorage.getItem(key));
        db.tables.price_items = db.tables.price_items.filter((row) => row.id !== gone);
        localStorage.setItem(key, JSON.stringify(db));
      }
      return realFrom(table);
    };
    await Store.loadAll();
    state.supa.from = realFrom;
    out.push(calls > 3 && mine().length === 2099 && new Set(mine()).size === 2099);
    const db = JSON.parse(localStorage.getItem(key));
    db.tables.price_items = db.tables.price_items.filter((row) => row.description !== 'Voce uguale');
    localStorage.setItem(key, JSON.stringify(db));
    await Store.loadAll();
    out.push(mine().length === 0);
    return out.join();
  })()`);
  check('Più di 1000 righe in una tabella: si leggono tutte, anche se cambiano nel frattempo',
    pagedRows === 'true,true,true', pagedRows);

  await evaluate(`(async () => {
    await Store.saveClient({ name: 'Cliente vero', phones: ['333 000 1111'], email: '', address: 'Via Reale 1', notes: 'Dato vero' });
    return true;
  })()`);
  await evaluate(`showView('settings')`);
  await sleep(300);
  const beforeSampleDelete = await evaluate(`({
    samples: sampleDataCount(),
    real: state.clients.filter((c) => c.name === 'Cliente vero' && c.is_sample !== true).length,
    loadDisabled: document.querySelector('#btn-load-sample').disabled,
    deleteDisabled: document.querySelector('#btn-delete-sample').disabled
  })`);
  await evaluate(`document.querySelector('#btn-delete-sample').click()`);
  await waitForValue(`!document.querySelector('#confirm-modal').hidden`, 5000);
  await evaluate(`document.querySelector('#confirm-ok').click()`);
  await waitForValue(`state.sampleBusy === false && sampleDataCount() === 0`, 30000);
  await sleep(200);
  const afterSampleDelete = await evaluate(`({
    samples: sampleDataCount(),
    real: state.clients.filter((c) => c.name === 'Cliente vero' && c.is_sample !== true).length,
    totalClients: state.clients.length,
    status: document.querySelector('#sample-data-status').textContent,
    loadDisabled: document.querySelector('#btn-load-sample').disabled,
    deleteDisabled: document.querySelector('#btn-delete-sample').disabled
  })`);
  check(
    'Elimina dati di esempio con conferma: i dati veri restano',
    beforeSampleDelete.samples === 134 && beforeSampleDelete.real === 1 &&
      beforeSampleDelete.loadDisabled && !beforeSampleDelete.deleteDisabled &&
      afterSampleDelete.samples === 0 && afterSampleDelete.real === 1 && afterSampleDelete.totalClients === 1 &&
      /Nessun dato di esempio/.test(afterSampleDelete.status) &&
      !afterSampleDelete.loadDisabled && afterSampleDelete.deleteDisabled,
    JSON.stringify({ beforeSampleDelete, afterSampleDelete })
  );

  // Acquisti e foto negli esempi (richiesta del 26 dicembre 2026)
  const richSample = await evaluate(`(async () => {
    const out = {};
    const q = (s) => document.querySelector(s);
    const samples = () => state.media.filter((m) => m.is_sample === true);
    const mine = state.media.filter((m) => m.is_sample !== true).map((m) => m.id).join();
    const db = () => JSON.parse(localStorage.getItem('idesk_fake_supabase_v1')).tables;
    try {
      out.vuoto = sampleDataCount() === 0 && !samples().length;
      /* L'archivio non risponde: tutto il resto c'è, e si legge il motivo */
      window.__fakeFail = { table: 'storage', op: 'upload' };
      showView('settings');
      q('#btn-load-sample').click();
      for (let i = 0; i < 200 && (state.sampleBusy || sampleDataCount() === 0); i += 1) await new Promise((r) => setTimeout(r, 50));
      window.__fakeFail = null;
      out.senzaFoto = sampleDataCount() === 134 && !samples().length && [...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('8 foto di esempio') && t.textContent.includes('Motivo: la rete'));
      out.eliminaUno = await Store.deleteSampleData() === 0;
      /* Caricamento buono */
      const got = await Store.loadSampleData();
      const rows = samples();
      const urls = await mediaUrls(rows);
      out.foto = got.missing === 0 && rows.length === 8 && urls.size === 8 && rows.filter((m) => m.kind === 'ricevuta' && m.purchase_id).length === 2 &&
        rows.filter((m) => m.job_id).length === 6 && rows.every((m) => m.width === 800 && m.thumb_path);
      out.conti = state.purchases.length === 5 && state.purchases.every((p) => {
        const net = round2(purchaseLinesOf(p.id).reduce((sum, l) => sum + l.quantity * l.unit_cost, 0));
        return p.subtotal === net && p.total === round2(net * 1.22);
      });
      out.magazzino = state.purchaseLines.filter((l) => l.destination === 'magazzino').every((l) => state.materialMovements.some((mv) =>
        mv.purchase_id === l.purchase_id && mv.material_id === l.material_id && Number(mv.quantity) === l.quantity));
      /* Una ricevuta vera su un acquisto di esempio: resta l'acquisto con righe, carico e materiale */
      const buy = state.purchases.find((p) => p.doc_number === '1131');
      const file = await drawSamplePhoto({ scene: 'libreria', phase: 'dopo' }, {});
      const receipt = await uploadMedia(file, { purchase_id: buy.id, kind: 'ricevuta' });
      const paths = rows.map((m) => m.storage_path);
      await Store.deleteSampleData();
      out.resta = state.purchases.length === 1 && state.purchases[0].id === buy.id && purchaseLinesOf(buy.id).length === 2 &&
        purchaseLinesOf(buy.id).some((l) => l.job_id && jobById(l.job_id)) && state.materialMovements.filter((mv) => mv.purchase_id === buy.id).length === 1 &&
        state.media.some((m) => m.id === receipt.id);
      out.file = !samples().length && !(await Store.signMedia(paths, 60)).size && (await Store.signMedia([receipt.storage_path], 60)).size === 1;
      await Store.deleteMedia(receipt.id);
      out.eliminaTutto = await Store.deleteSampleData() === 0 && !db().purchases.length && !db().purchase_lines.length;
      /* Un lavoro e un materiale veri dentro un acquisto e una spesa di esempio: i conti veri non cambiano */
      await Store.loadSampleData();
      const client = await Store.saveRow('clients', { name: 'Vero esempi', phones: [] });
      const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Vera 1' });
      const job = await Store.saveRow('jobs', { title: 'Lavoro vero', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
      const stuff = await Store.saveRow('materials', { name: 'Materiale vero', quantity: 0, unit_cost: 1 });
      const mixed = state.purchases.find((p) => p.doc_number === '1190');
      const clean = (l) => ({ description: l.description, destination: l.destination, material_id: l.material_id, job_id: l.job_id, quantity: l.quantity, unit_cost: l.unit_cost, vat: l.vat });
      openedRows.set(mixed.id, mixed.updated_at);
      await Store.savePurchase({ id: mixed.id, supplier: mixed.supplier, date: mixed.date, doc_number: mixed.doc_number, method: mixed.method, notes: '', lines: purchaseLinesOf(mixed.id).map(clean).concat(
        { description: 'Mio', destination: 'lavoro', material_id: null, job_id: job.id, quantity: 1, unit_cost: 50, vat: 22 },
        { description: 'Mio', destination: 'magazzino', material_id: stuff.id, job_id: null, quantity: 7, unit_cost: 3, vat: 22 }) });
      const spent = state.entries.find((e) => e.amount === 86.5);
      openedRows.set(spent.id, spent.updated_at);
      await Store.saveEntry({ ...spent, job_id: job.id, client_id: client.id });
      const cost = () => allJobAccounts().get(job.id).spent;
      const costBefore = cost();
      out.eranoEsempi = purchaseLinesOf(mixed.id).every((l) => l.is_sample) && state.entries.find((e) => e.id === spent.id).is_sample === true && costBefore === 136.5;
      const rest = await Store.deleteSampleData();
      out.contiVeri = rest > 0 && cost() === costBefore && Number(state.materials.find((m) => m.id === stuff.id).quantity) === 7 &&
        state.materialMovements.some((mv) => mv.material_id === stuff.id && Number(mv.quantity) === 7);
      await Store.deletePurchase(mixed.id);
      await Store.deleteEntry(spent.id);
      await Store.deleteJob(job.id);
      await Store.deleteMaterial(stuff.id);
      await Store.deleteClient(client.id);
      out.ripulito = await Store.deleteSampleData() === 0;
      out.mie = state.media.map((m) => m.id).join() === mine;
    } catch (err) { out.errore = String(err && err.stack || err); }
    window.__fakeFail = null;
    return out;
  })()`);
  check('Dati di esempio con acquisti e foto: se le foto non si caricano il resto resta, e si elimina tutto senza toccare i dati veri',
    Object.values(richSample).every((v) => v === true), JSON.stringify(richSample));

  await evaluate(`(async () => {
    const real = state.clients.find((c) => c.name === 'Cliente vero');
    if (real) await Store.deleteClient(real.id);
    showView('dashboard');
    return true;
  })()`);
  await sleep(200);
  const sampleReset = await evaluate(`({
    empty: accountIsEmpty(),
    invite: !!document.querySelector('#onboarding-sample'),
    steps: document.querySelectorAll('#onboarding-box .onboarding-list li').length
  })`);
  check(
    'Dopo l’eliminazione degli esempi l’account torna vuoto',
    sampleReset.empty && sampleReset.invite && sampleReset.steps === 4,
    JSON.stringify(sampleReset)
  );

  // Passo 0.4: salvataggi mirati (DT-7, DT-24). "same" confronta ciò che
  // l'app ha in memoria con ciò che c'è davvero nel database.
  await evaluate(`(() => {
    window.__snap = () => JSON.stringify(SAMPLE_TABLE_KEYS.map((key) => state[key].slice()
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((row) => Object.keys(row).sort().map((k) => [k, row[k]]))));
    window.__same = async () => {
      const mine = window.__snap();
      const names = state.clients.map((c) => c.name).join('|');
      await Store.loadAll();
      return mine === window.__snap() && names === state.clients.map((c) => c.name).join('|');
    };
    window.__count = async (fn) => {
      window.__fakeCalls = [];
      await fn();
      return window.__fakeCalls.length;
    };
    return true;
  })()`);

  const manyRows = await evaluate(`(async () => {
    const calls = [];
    const add = async (fn) => { calls.push(await window.__count(fn)); };
    const N = 30;
    for (let n = 0; n < N; n++) {
      const tag = String((n * 7) % N).padStart(2, '0');
      await add(() => Store.saveClient({ name: 'Molti ' + tag, phones: ['333 00000' + tag] }));
      const client = state.clients.find((c) => c.name === 'Molti ' + tag);
      await add(() => Store.saveApartment({ client_id: client.id, label: 'Casa ' + tag, address: 'Via ' + tag }));
      const apartment = state.apartments.find((a) => a.label === 'Casa ' + tag);
      await add(() => Store.saveQuote({ client_id: client.id, apartment_id: apartment.id, number: 'M/' + tag, date: todayISO(), status: 'Bozza', lines: [], subtotal: 10, vat_total: 0, total: 10, notes: '' }));
      const quote = state.quotes.find((q) => q.number === 'M/' + tag);
      await add(() => Store.savePayment({ id: uid(), quote_id: quote.id, amount: 10, date: todayISO(), method: 'Carta', notes: '' }));
      await add(() => Store.saveJob({ client_id: client.id, apartment_id: apartment.id, title: 'Lavoro ' + tag, status: 'Completato', photos: [], notes: '' }));
      const job = state.jobs.find((j) => j.title === 'Lavoro ' + tag);
      await add(() => Store.saveIntervention({ job_id: job.id, title: '', date: todayISO(), status: 'Programmato' }));
      await add(() => Store.saveEntry({ kind: 'spesa', amount: 10, date: todayISO(), description: 'Spesa ' + tag, job_id: job.id, quote_id: quote.id }));
      await add(() => Store.saveMaterial({ name: 'Materiale ' + tag, quantity: 5, unit_cost: 1 }));
      const material = state.materials.find((m) => m.name === 'Materiale ' + tag);
      await add(() => Store.saveMovement({ material_id: material.id, job_id: job.id, kind: 'uso', quantity: 2 }));
      await add(() => Store.savePriceItem({ description: 'Voce ' + tag, price: 5, vat: 22 }));
    }
    const sizes = SAMPLE_TABLE_KEYS.map((key) => state[key].length);
    return {
      sizes, maxCalls: Math.max(...calls),
      reopened: state.jobs.every((j) => j.status === 'In corso'),
      stock: state.materials.every((m) => Number(m.quantity) === 3),
      same: await window.__same()
    };
  })()`);
  check(
    'Salvataggi mirati: 30 righe per tabella, nessuna sparisce dagli elenchi',
    manyRows.sizes.length === 12 && manyRows.sizes.slice(0, 10).every((n) => n === 30) && !manyRows.sizes[10] && manyRows.reopened && manyRows.stock && manyRows.same,
    JSON.stringify(manyRows)
  );

  // Righe di Soldi, Magazzino, Listino e finestra del lavoro: dentro lo schermo,
  // nome e dettaglio staccati. Si confronta con la larghezza impostata.
  await evaluate(`(async () => {
    window.__rowIds = {};
    const long = 'Studio Tecnico Associato Bianchi & Figli Srl';
    await Store.saveMaterial({ name: 'Zz ' + long, quantity: 1, unit_cost: 123456.78, reorder_level: 5, supplier: long });
    window.__rowIds.material = state.materials.find((m) => m.name === 'Zz ' + long).id;
    await Store.saveEntry({ kind: 'spesa', amount: 123456.78, date: todayISO(), description: long, contact_name: long });
    window.__rowIds.entry = state.entries.find((e) => e.description === long).id;
    return true;
  })()`);
  const rowProblems = [];
  let rowsSeen = 0;
  for (const [width, mobile] of [[360, true], [390, true], [1366, false]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile });
    for (const place of ['money', 'warehouse', 'settings', 'job']) {
      await evaluate(place === 'job' ? `openJobModal(jobById(state.interventions[0].job_id))` : `showView('${place}')`);
      await sleep(250);
      const seen = await evaluate(`(() => {
        const box = document.querySelector('${place === 'job' ? '#job-modal' : '#view-' + place}');
        const rows = [...box.querySelectorAll('.payment-row')];
        const bad = [];
        rows.forEach((row) => {
          const out = [...row.querySelectorAll('*')].some((el) => el.getBoundingClientRect().right > ${width} + 0.5);
          const name = row.querySelector('.m-name').getBoundingClientRect();
          const meta = row.querySelector('.m-meta').getBoundingClientRect();
          const chip = row.querySelector('.m-name .chip');
          if (out) bad.push('fuori');
          if (meta.top < name.bottom - 0.5) bad.push('attaccati');
          if (chip && chip.getBoundingClientRect().bottom > meta.top + 0.5) bad.push('etichetta sopra il testo');
        });
        if (document.documentElement.scrollWidth > ${width}) bad.push('pagina ' + document.documentElement.scrollWidth);
        return { rows: rows.length, bad: [...new Set(bad)] };
      })()`);
      rowsSeen += seen.rows ? 1 : 0;
      if (seen.bad.length) rowProblems.push(place + ' ' + width + ': ' + seen.bad.join(', '));
      if (place === 'job') await evaluate(`closeModal(document.querySelector('#job-modal'))`);
    }
  }
  await send('Emulation.clearDeviceMetricsOverride');
  await evaluate(`(async () => {
    await Store.deleteMaterial(window.__rowIds.material);
    await Store.deleteEntry(window.__rowIds.entry);
    showView('dashboard');
    return true;
  })()`);
  check(
    'Righe di Soldi, Magazzino, Listino e lavoro: dentro lo schermo, nome e dettaglio staccati',
    rowsSeen === 12 && rowProblems.length === 0,
    rowsSeen + ' schermate; ' + rowProblems.join(' | ')
  );

  // Collegamenti fissi: si scelgono alla creazione e poi si leggono soltanto
  const fixedJob = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const client = document.querySelector('#job-client');
    const field = document.querySelector('#job-client-field');
    const line = document.querySelector('#job-client-line');
    const job = state.jobs.find((j) => j.title === 'Lavoro 03');
    const other = state.clients.find((c) => c.id !== job.client_id);
    openJobModal(job);
    const edit = { name: field.hidden && !line.hidden && line.querySelector('strong').textContent, links: line.querySelectorAll('a').length,
      select: !document.querySelector('#job-apartment').hidden, home: document.querySelector('#job-apartment-name').textContent, words: line.textContent.includes('non si cambia') };
    client.value = other.id;
    document.querySelector('#job-title').value = 'Lavoro 03 rivisto';
    __save('#job-form');
    await wait(600);
    const saved = state.jobs.find((j) => j.id === job.id);
    const out = { edit, title: saved.title, kept: saved.client_id === job.client_id };
    openJobModal(null);
    out.create = !field.hidden && line.hidden;
    closeModal(document.querySelector('#job-modal'));
    await Store.saveJob({ ...saved, title: 'Lavoro 03', apartment_id: job.apartment_id });
    out.same = await window.__same();
    return out;
  })()`);
  check(
    'Lavoro: in modifica il cliente si legge ma non si cambia',
    fixedJob.edit.name === 'Molti 03' && fixedJob.edit.links === 2 && !fixedJob.edit.select && fixedJob.edit.home === 'Casa 03' && !fixedJob.edit.words &&
      fixedJob.title === 'Lavoro 03 rivisto' && fixedJob.kept && fixedJob.create && fixedJob.same,
    JSON.stringify(fixedJob)
  );

  const fixedIntervention = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const select = document.querySelector('#intervention-job');
    const hint = document.querySelector('#intervention-job-fixed');
    const item = state.interventions.find((i) => i.title === 'Lavoro 04');
    const other = state.jobs.find((j) => j.id !== item.job_id);
    openInterventionModal(item);
    const edit = { locked: select.disabled, hint: !hint.hidden, value: select.value === item.job_id };
    select.value = other.id;
    document.querySelector('#intervention-notes').value = 'Nota rivista';
    __save('#intervention-form');
    await wait(600);
    const saved = state.interventions.find((i) => i.id === item.id);
    const out = { edit, notes: saved.notes, kept: saved.job_id === item.job_id };
    openInterventionModal(null, {});
    out.create = { locked: select.disabled, hint: !hint.hidden };
    closeModal(document.querySelector('#intervention-modal'));
    out.same = await window.__same();
    return out;
  })()`);
  check(
    'Intervento: in modifica il lavoro si legge ma non si cambia',
    fixedIntervention.edit.locked && fixedIntervention.edit.hint && fixedIntervention.edit.value &&
      fixedIntervention.notes === 'Nota rivista' && fixedIntervention.kept &&
      !fixedIntervention.create.locked && !fixedIntervention.create.hint && fixedIntervention.same,
    JSON.stringify(fixedIntervention)
  );

  const fixedApartment = await evaluate(`(async () => {
    const apartment = state.apartments.find((a) => a.label === 'Casa 05');
    const other = state.clients.find((c) => c.id !== apartment.client_id);
    await Store.saveApartment({ ...apartment, client_id: other.id, notes: 'Nota rivista' });
    const saved = state.apartments.find((a) => a.id === apartment.id);
    return { kept: saved.client_id === apartment.client_id, notes: saved.notes, same: await window.__same() };
  })()`);
  check(
    'Appartamento: una modifica non cambia mai il cliente',
    fixedApartment.kept && fixedApartment.notes === 'Nota rivista' && fixedApartment.same,
    JSON.stringify(fixedApartment)
  );
  check('Salvataggi mirati: al massimo 2 richieste per salvataggio', manyRows.maxCalls <= 2, 'massimo ' + manyRows.maxCalls);

  const editsAndDeletes = await evaluate(`(async () => {
    const out = {};
    const c = state.clients[3];
    const editCalls = await window.__count(() => Store.saveClient({ ...c, name: 'Zeta rinominato' }));
    out.renamed = state.clients.length === 30 && state.clients[29].name === 'Zeta rinominato';
    const statusCalls = await window.__count(() => Store.updateJobStatus(state.jobs[0].id, 'Completato'));
    out.edit = await window.__same();
    const job = state.jobs[1];
    const deleteCalls = await window.__count(() => Store.deleteJob(job.id));
    out.jobEffects = !state.interventions.some((i) => i.job_id === job.id) && !state.entries.some((e) => e.job_id === job.id) &&
      state.interventions.length === 29 && state.entries.length === 30 && state.materialMovements.length === 30;
    out.job = await window.__same();
    await Store.deleteQuote(state.quotes[2].id);
    out.quote = await window.__same();
    await Store.deleteMaterial(state.materials[2].id);
    out.material = state.materialMovements.length === 29 && await window.__same();
    for (const j of state.jobs.filter((x) => x.apartment_id === state.apartments[4].id)) await Store.deleteJob(j.id);
    await Store.deleteApartment(state.apartments[4].id);
    out.apartment = await window.__same();
    for (const j of state.jobs.filter((x) => x.client_id === state.clients[5].id)) await Store.deleteJob(j.id);
    await Store.deleteClient(state.clients[5].id);
    out.client = await window.__same();
    await Store.deleteEntry(state.entries[0].id);
    await Store.deletePriceItem(state.priceItems[0].id);
    await Store.deleteIntervention(state.interventions[0].id);
    out.others = await window.__same();
    out.maxCalls = Math.max(editCalls, statusCalls, deleteCalls) <= 2;
    return out;
  })()`);
  check(
    'Modifiche ed eliminazioni: elenchi uguali al database, collegamenti compresi',
    Object.values(editsAndDeletes).every((v) => v === true),
    JSON.stringify(editsAndDeletes)
  );

  const failedSaves = await evaluate(`(async () => {
    const before = window.__snap();
    const wrong = [];
    const attempt = async (table, op, fn) => {
      window.__fakeFail = { table, op };
      let refused = false;
      try { await fn(); } catch (err) { refused = true; }
      window.__fakeFail = null;
      if (!refused || window.__snap() !== before) wrong.push(op + ' ' + table);
    };
    const q = state.quotes[0];
    const j = state.jobs[0];
    const m = state.materials[0];
    await attempt('clients', 'insert', () => Store.saveClient({ name: 'Mai salvato' }));
    await attempt('quotes', 'insert', () => Store.saveQuote({ ...q, id: null }));
    await attempt('quotes', 'update', () => Store.saveQuote({ ...q, notes: 'mai' }));
    await attempt('jobs', 'insert', () => Store.saveJob({ ...j, id: null }));
    await attempt('jobs', 'update', () => Store.saveJob({ ...j, notes: 'mai' }));
    await attempt('jobs', 'delete', () => Store.deleteJob(j.id));
    await attempt('materials', 'rpc', () => Store.saveMovement({ material_id: m.id, kind: 'acquisto', quantity: 1, unit_cost: 1 }));
    return { wrong, same: await window.__same() };
  })()`);
  check('Salvataggio non riuscito: errore segnalato e dati invariati',
    failedSaves.wrong.length === 0 && failedSaves.same, JSON.stringify(failedSaves));

  await evaluate(`showView('clients'); document.querySelector('#view-clients [data-action="new-client"]').click()`);
  await sleep(250);
  await evaluate(`(() => {
    window.__consoleError = console.error;
    console.error = () => {};
    window.__fakeFail = { table: 'clients', op: 'insert' };
    document.querySelector('#client-name').value = 'Scritto senza rete';
    __save('#client-form');
    return true;
  })()`);
  await sleep(500);
  const keptForm = await evaluate(`(() => {
    const out = {
      open: !document.querySelector('#client-modal').hidden,
      name: document.querySelector('#client-name').value,
      saved: state.clients.some((c) => c.name === 'Scritto senza rete')
    };
    window.__fakeFail = null;
    console.error = window.__consoleError;
    closeModal(document.querySelector('#client-modal'));
    return out;
  })()`);
  check('Rete assente: il modulo resta aperto con i dati scritti',
    keptForm.open && keptForm.name === 'Scritto senza rete' && !keptForm.saved, JSON.stringify(keptForm));

  const backFresh = await evaluate(`(async () => {
    showView('quotes');
    await new Promise((r) => setTimeout(r, 20));
    showView('clients');
    await new Promise((r) => setTimeout(r, 20));
    const quote = state.quotes.find((q) => clientById(q.client_id));
    await Store.saveClient({ ...clientById(quote.client_id), name: 'Nome aggiornato' });
    renderCurrentView();
    const listed = document.querySelector('#clients-list').textContent.includes('Nome aggiornato');
    handleBackButton();
    return { listed, view: state.view, fresh: document.querySelector('#view-quotes').textContent.includes('Nome aggiornato') };
  })()`);
  check('Tasto indietro dopo un salvataggio: la schermata mostra i dati nuovi',
    backFresh.listed && backFresh.view === 'quotes' && backFresh.fresh, JSON.stringify(backFresh));

  await evaluate(`(() => {
    showView('settings');
    const db = JSON.parse(localStorage.getItem('idesk_fake_supabase_v1'));
    db.tables.clients[0].name = 'Cambiato altrove';
    localStorage.setItem('idesk_fake_supabase_v1', JSON.stringify(db));
    document.querySelector('#btn-refresh-data').click();
    return true;
  })()`);
  const refreshed = await waitForValue(`state.clients.some((c) => c.name === 'Cambiato altrove') &&
    !document.querySelector('#btn-refresh-data').disabled`, 5000);
  check('Pulsante “Aggiorna i dati”: arrivano le modifiche di un altro dispositivo', !!refreshed);

  // Passo 0.6b: nessuna sovrascrittura silenziosa tra dispositivi (DT-12, DAT-4)
  await evaluate(`(() => {
    window.__elsewhere = (table, id, change) => {
      const db = JSON.parse(localStorage.getItem('idesk_fake_supabase_v1'));
      const row = db.tables[table].find((r) => r.id === id);
      db.clock = Math.max(Date.now(), (db.clock || 0) + 1);
      Object.assign(row, change, { updated_at: new Date(db.clock).toISOString().replace('Z', '789+00:00') });
      localStorage.setItem('idesk_fake_supabase_v1', JSON.stringify(db));
    };
    window.__inDb = (table, id) => JSON.parse(localStorage.getItem('idesk_fake_supabase_v1')).tables[table].find((r) => r.id === id);
    window.__try = async (fn) => { try { await fn(); return ''; } catch (err) { return friendlyError(err); } };
    return true;
  })()`);
  const conflictText = 'Modificato su un altro dispositivo: ricarica e riprova';

  const conflictForm = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const client = state.clients[1];
    openClientModal(client);
    window.__elsewhere('clients', client.id, { notes: 'Nota dal telefono' });
    document.querySelector('#toasts').innerHTML = '';
    const consoleError = console.error;
    console.error = () => {}; // rifiuto previsto, non un errore del test
    document.querySelector('#client-name').value = 'Nome dal PC';
    __save('#client-form');
    await wait(500);
    console.error = consoleError;
    const row = window.__inDb('clients', client.id);
    const out = {
      message: document.querySelector('#toasts').textContent,
      open: !document.querySelector('#client-modal').hidden,
      typed: document.querySelector('#client-name').value,
      kept: row.notes === 'Nota dal telefono' && row.name === client.name
    };
    closeModal(document.querySelector('#client-modal'));
    await Store.loadAll();
    const fresh = state.clients.find((c) => c.id === client.id);
    out.retry = await window.__try(() => Store.saveClient({ ...fresh, name: 'Nome dal PC' }));
    out.again = await window.__try(() => Store.saveClient({ ...fresh, name: 'Nome dal PC, due' }));
    const last = window.__inDb('clients', client.id);
    out.both = last.name === 'Nome dal PC, due' && last.notes === 'Nota dal telefono';
    return out;
  })()`);
  check('Modificato altrove: messaggio chiaro, modulo aperto, niente sovrascritto',
    conflictForm.message === conflictText && conflictForm.open && conflictForm.typed === 'Nome dal PC' && conflictForm.kept,
    JSON.stringify(conflictForm));
  check('Due salvataggi di fila dallo stesso dispositivo riescono',
    conflictForm.retry === '' && conflictForm.again === '' && conflictForm.both, JSON.stringify(conflictForm));

  const conflictAll = await evaluate(`(async () => {
    const saves = {
      clients: 'saveClient', apartments: 'saveApartment', quotes: 'saveQuote', jobs: 'saveJob', entries: 'saveEntry',
      materials: 'saveMaterial', price_items: 'savePriceItem', interventions: 'saveIntervention'
    };
    const bad = [];
    for (const [table, method] of Object.entries(saves)) {
      const row = state[TABLE_STATE[table].key][0];
      window.__elsewhere(table, row.id, { notes: 'Altrove ' + table });
      const before = JSON.stringify(window.__inDb(table, row.id));
      const message = await window.__try(() => Store[method]({ ...row, notes: 'Mia' }));
      if (message !== ${JSON.stringify(conflictText)}) bad.push(table + ': ' + message);
      if (JSON.stringify(window.__inDb(table, row.id)) !== before) bad.push(table + ' sovrascritta');
    }
    const status = await window.__try(() => Store.updateJobStatus(state.jobs[0].id, 'Completato'));
    if (status !== ${JSON.stringify(conflictText)}) bad.push('stato lavoro: ' + status);
    const moves = JSON.parse(localStorage.getItem('idesk_fake_supabase_v1')).tables.material_movements.length;
    const move = await window.__try(() => Store.saveMovement({ material_id: state.materials[0].id, kind: 'acquisto', quantity: 1, unit_cost: 1 }));
    /* Dal passo 4.4 la giacenza la conta il database: materiale cambiato
       altrove e movimento valgono tutti e due */
    const stock = window.__inDb('materials', state.materials[0].id);
    if (move) bad.push('movimento: ' + move);
    if (JSON.parse(localStorage.getItem('idesk_fake_supabase_v1')).tables.material_movements.length !== moves + 1 || stock.notes !== 'Altrove materials') bad.push('movimento perso');
    const gone = await window.__try(() => Store.saveClient({ id: 'eliminato-altrove', name: 'X' }));
    if (gone !== ${JSON.stringify(conflictText)}) bad.push('riga sparita: ' + gone);
    window.__fakeFail = { table: 'quotes', op: 'insert', error: { code: '23503', message: 'insert or update on table "quotes" violates foreign key constraint' } };
    const orphan = await window.__try(() => Store.saveQuote({ number: 'X', client_id: 'eliminato-altrove', date: todayISO(), status: 'Bozza', lines: [] }));
    window.__fakeFail = null;
    if (orphan !== ${JSON.stringify(conflictText)}) bad.push('collegamento sparito: ' + orphan);
    await Store.loadAll();
    return bad;
  })()`);
  check('Modificato altrove: vale per tutte le tabelle, stato del lavoro e movimenti',
    conflictAll.length === 0, conflictAll.join(' | '));

  const reopened = await evaluate(`(async () => {
    const job = state.jobs[0];
    await Store.updateJobStatus(job.id, 'Completato');
    const count = () => JSON.parse(localStorage.getItem('idesk_fake_supabase_v1')).tables.interventions.filter((i) => i.job_id === job.id).length;
    const start = count();
    const visit = { job_id: job.id, title: 'Ritorno', date: todayISO(), status: 'Programmato' };
    window.__fakeFail = { table: 'jobs', op: 'update' };
    const failed = await window.__try(() => Store.saveIntervention(visit));
    window.__fakeFail = null;
    const afterFail = count() - start;
    window.__elsewhere('jobs', job.id, { notes: 'Nota dal telefono' });
    const ok = await window.__try(() => Store.saveIntervention(visit));
    const row = window.__inDb('jobs', job.id);
    return { failed: !!failed, afterFail, ok, added: count() - start, status: row.status, notes: row.notes, same: await window.__same() };
  })()`);
  check('Riapertura del lavoro: nessun intervento doppio e modifiche altrui intatte',
    reopened.failed && reopened.afterFail === 0 && reopened.ok === '' && reopened.added === 1 &&
      reopened.status === 'In corso' && reopened.notes === 'Nota dal telefono' && reopened.same,
    JSON.stringify(reopened));

  // Finestra aperta e dati ricaricati sotto: conta la data dell'apertura
  const staleWindows = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const consoleError = console.error;
    console.error = () => {};
    const windows = {
      clients: [openClientModal, 'client'], apartments: [openApartmentModal, 'apartment'], quotes: [openQuoteModal, 'quote'],
      jobs: [openJobModal, 'job'], entries: [openEntryModal, entryPrefix(state.entries[0].kind)], materials: [openMaterialModal, 'material'],
      price_items: [openPriceItemModal, 'price-item'], interventions: [openInterventionModal, 'intervention']
    };
    const bad = [];
    for (const [table, [open, name]] of Object.entries(windows)) {
      const rowId = state[TABLE_STATE[table].key][0].id;
      const modal = document.querySelector('#' + name + '-modal');
      const submit = async () => { document.querySelector('#' + name + '-form').requestSubmit(); await wait(150); };
      open(state[TABLE_STATE[table].key][0]);
      window.__elsewhere(table, rowId, { notes: 'Dal telefono' });
      await Store.loadAll();
      const before = JSON.stringify(window.__inDb(table, rowId));
      await submit();
      if (modal.hidden) bad.push(table + ': finestra chiusa');
      if (JSON.stringify(window.__inDb(table, rowId)) !== before) bad.push(table + ': sovrascritta');
      closeModal(modal);
      open(state[TABLE_STATE[table].key].find((row) => row.id === rowId));
      await submit();
      if (!modal.hidden) { bad.push(table + ': riaperta non si salva'); closeModal(modal); }
    }
    console.error = consoleError;
    return bad;
  })()`);
  check('Finestra aperta e dati aggiornati sotto: nessuna sovrascrittura, riaperta si salva',
    staleWindows.length === 0, staleWindows.join(' | '));

  const reopenOpen = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const consoleError = console.error;
    console.error = () => {};
    const id = state.jobs[0].id;
    const modal = document.querySelector('#job-modal');
    const visit = () => Store.saveIntervention({ job_id: id, title: 'Ritorno', date: todayISO(), status: 'Programmato' });
    const round = async (elsewhere) => {
      await Store.updateJobStatus(id, 'Completato');
      openJobModal(state.jobs.find((j) => j.id === id));
      if (elsewhere) window.__elsewhere('jobs', id, { notes: 'Nota e foto dal telefono' });
      await visit();
      document.querySelector('#job-notes').value = 'Nota dal PC';
      __save('#job-form');
      await wait(150);
      const out = { saved: modal.hidden, notes: window.__inDb('jobs', id).notes };
      closeModal(modal);
      return out;
    };
    const changed = await round(true);
    const alone = await round(false);
    /* Un pagamento registrato qui, con il preventivo aperto, non è un'altra mano */
    const quote = state.quotes[0];
    openQuoteModal(quote);
    await Store.saveQuote({ ...quote, notes: 'Mia' });
    __save('#quote-form');
    await wait(150);
    const own = document.querySelector('#quote-modal').hidden;
    closeModal(document.querySelector('#quote-modal'));
    console.error = consoleError;
    return { changed, alone, own, same: await window.__same() };
  })()`);
  check('Lavoro riaperto con la sua finestra aperta: la nota del telefono resta, senza falsi avvisi',
    !reopenOpen.changed.saved && reopenOpen.changed.notes === 'Nota e foto dal telefono' &&
      reopenOpen.alone.saved && reopenOpen.alone.notes === 'Nota dal PC' && reopenOpen.own && reopenOpen.same,
    JSON.stringify(reopenOpen));

  // Rete lenta: un pagamento arrivato durante la conferma non si perde
  const slowPayments = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const consoleError = console.error;
    console.error = () => {};
    const id = state.quotes[0].id;
    const quote = () => state.quotes.find((q) => q.id === id);
    const pay = (amount) => ({ amount, date: todayISO(), method: 'Bonifico', notes: '' });
    const original = new Set(quotePayments(id).map((p) => p.id));
    const added = () => quotePayments(id).filter((p) => !original.has(p.id));
    const out = {};
    const [first] = await Store.insertRecords('payments', [pay(50), pay(10)].map((p) => ({ ...p, quote_id: id })));
    const removing = handleAction('delete-payment', first);
    await wait(100);
    await Store.insertRecords('payments', [{ ...pay(20), quote_id: id }]);
    document.querySelector('#confirm-ok').click();
    await removing;
    await Store.loadAll();
    out.removed = added().map((p) => Number(p.amount)).sort().join(',');
    closeModal(document.querySelector('#payment-modal'));

    // Tre tocchi con rete lenta su A, B, A: nessun falso avviso
    const realSave = Store.saveIntervention;
    const saves = [];
    Store.saveIntervention = async (i) => { saves.push(i.id); await wait(150); };
    const [a, b] = state.interventions;
    const second = b || { ...a, id: 'altro' };
    if (!b) state.interventions = state.interventions.concat(second);
    await Promise.all([a.id, second.id, a.id].map((one) => handleAction('complete-intervention', one)));
    out.saves = saves.length;
    Store.saveIntervention = realSave;
    for (const p of added()) await Store.deletePayment(p.id);
    await Store.loadAll();
    console.error = consoleError;
    return out;
  })()`);
  check('Pagamenti con rete lenta: nessuno sparisce, e tocchi incrociati senza falsi avvisi',
    slowPayments.removed === '10,20' && slowPayments.saves === 2, JSON.stringify(slowPayments));

  const quoteAfterDelete = await evaluate(`(async () => {
    const quote = state.quotes.find((q) => clientById(q.client_id));
    for (const j of state.jobs.filter((x) => x.client_id === quote.client_id)) await Store.deleteJob(j.id);
    await Store.deleteClient(quote.client_id);
    return window.__try(() => Store.saveQuote({ ...state.quotes.find((q) => q.id === quote.id), notes: 'Dopo' }));
  })()`);
  check('Dopo aver eliminato un cliente i suoi preventivi si salvano ancora', quoteAfterDelete === '', quoteAfterDelete);

  const bulkImport = await evaluate(`(async () => {
    const wipe = async () => {
      for (const j of state.jobs.slice()) await Store.deleteJob(j.id);
      for (const c of state.clients.slice()) await Store.deleteClient(c.id);
      for (const q of state.quotes.slice()) await Store.deleteQuote(q.id);
      for (const e of state.entries.slice()) await Store.deleteEntry(e.id);
      for (const m of state.materials.slice()) await Store.deleteMaterial(m.id);
      for (const p of state.priceItems.slice()) await Store.deletePriceItem(p.id);
      for (const p of state.purchases.slice()) await Store.deletePurchase(p.id);
    };
    await wipe();
    const emptied = SAMPLE_TABLE_KEYS.every((key) => state[key].length === 0);
    const data = buildSampleData();
    let counts = null;
    const calls = await window.__count(async () => { counts = await importBackupData(data); });
    const nameOf = (list, id) => (list.find((x) => x.id === id) || {}).name;
    const linked = data.quotes.every((q) => {
      const mine = state.quotes.find((x) => x.number === q.number);
      return mine && nameOf(state.clients, mine.client_id) === nameOf(data.clients, q.client_id);
    }) && state.interventions.every((i) => state.jobs.some((j) => j.id === i.job_id)) &&
      state.materialMovements.every((mv) => state.materials.some((m) => m.id === mv.material_id));
    const total = SAMPLE_TABLE_KEYS.reduce((sum, key) => sum + state[key].length, 0);
    const counted = Object.values(counts).reduce((a, b) => a + b, 0);
    const same = await window.__same();
    await wipe();
    showView('dashboard');
    return { emptied, calls, total, counted, linked, same, empty: accountIsEmpty() };
  })()`);
  check(
    'Importazione a gruppi: 113 righe collegate con una richiesta per tabella',
    bulkImport.emptied && bulkImport.calls === 12 && bulkImport.total === 134 && bulkImport.counted === 125 &&
      bulkImport.linked && bulkImport.same && bulkImport.empty,
    JSON.stringify(bulkImport)
  );

  // Passo 0.8a: libreria Supabase a versione esatta e disponibile offline (DT-6)
  const library = await evaluate(`(async () => {
    const page = await fetch('index.html', { cache: 'no-store' }).then((r) => r.text());
    const tag = document.querySelector('script[src^="https://"]');
    const wait = new Promise((resolve) => setTimeout(() => resolve(null), 15000));
    const registration = await Promise.race([navigator.serviceWorker.ready, wait]);
    const cached = await caches.match(tag.src);
    const bytes = cached ? await cached.arrayBuffer() : new ArrayBuffer(0);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-384', bytes));
    return {
      external: [...page.matchAll(/<script[^>]+src="(https?:[^"]+)"/g)].map((m) => m[1]),
      integrity: tag.integrity,
      exact: /supabase-js@\\d+\\.\\d+\\.\\d+\\//.test(tag.src),
      crossorigin: tag.crossOrigin === 'anonymous',
      worker: !!registration,
      size: bytes.byteLength,
      intact: tag.integrity === 'sha384-' + btoa(String.fromCharCode(...hash))
    };
  })()`);
  const workerSource = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  check('Service worker: la libreria si salva solo se è integra, stesso codice di index.html',
    workerSource.includes(`LIBRARY_INTEGRITY = '${library.integrity}'`) && /new Request\(LIBRARY, \{ integrity: LIBRARY_INTEGRITY \}\)/.test(workerSource),
    library.integrity);
  check('Libreria Supabase: versione esatta, integrità e copia per aprire l’app senza rete',
    library.external.length === 1 && library.exact && library.crossorigin && library.worker &&
      library.size > 100000 && library.intact,
    JSON.stringify(library));

  // Passo 2.2: giorno a ore anche sul telefono, pallini nel mese
  const dayHours = await (async () => {
    const run = (width) => evaluate(`(() => {
      const bad = [];
      const keep = ['clients', 'apartments', 'jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
      const q = (s) => document.querySelector(s);
      const mk = (id, start_time, end_time, status) => ({ id, job_id: 'gj', title: 'Att ' + id, date: todayISO(), start_time, end_time, all_day: !start_time, assigned_to: '', status: status || 'Programmato', notes: '' });
      state.clients = [{ id: 'gc', name: 'Rossi <b>x</b>' }];
      state.apartments = [{ id: 'ga', client_id: 'gc', label: 'Scala B', address: 'Via Prova 1', city: 'Monza' }];
      state.jobs = [{ id: 'gj', title: 'Cucina', client_id: 'gc', apartment_id: 'ga', status: 'In corso', photos: [] }];
      state.interventions = [mk('lunga', '08:00', '12:00'), mk('mezz', '14:00', '14:30'), mk('fatta', '17:00', null, 'Completato'), mk('tutto', null, null),
        ...[1, 2, 3, 4].map((n) => mk('insieme' + n, '15:00', '16:00'))];
      state.calendarDate = todayISO(); state.calendarMode = 'day'; showView('calendar');
      const box = (id) => q('.cal-day-row:has([data-id="' + id + '"])');
      const at = (id) => box(id).getBoundingClientRect();
      const hours = q('.cal-hours').getBoundingClientRect();
      const hour = hours.height / 13;
      if (Math.abs(at('lunga').top - hours.top - hour) > 4 || Math.abs(at('lunga').height - 4 * hour) > 6) bad.push('posizione');
      if (['Rossi <b>x</b>', 'Scala B', 'Via Prova 1', '08:00–12:00'].some((s) => !box('lunga').textContent.includes(s))) bad.push('testo: ' + box('lunga').textContent);
      if (at('tutto').bottom > hours.top) bad.push('tutto il giorno non in alto');
      if ([1, 2, 3].some((n) => at('insieme' + n).right > at('insieme' + (n + 1)).left + 1) || at('insieme4').right > hours.right + 1) bad.push('insieme non affiancati');
      const name = box('mezz').querySelector('.m-name').getBoundingClientRect(), open = box('mezz').querySelector('.cal-open').getBoundingClientRect();
      if (name.height < 15 || name.bottom > at('mezz').bottom + 1 || open.height < (${width} < 960 ? 43 : 30)) bad.push('mezz’ora: ' + [name.height, open.height, at('mezz').height]);
      if (q('#calendar-grid .cal-day-row button:not(.cal-open)')) bad.push('pulsanti nella riga');
      if (document.documentElement.scrollWidth > ${width}) bad.push('esce di lato');
      state.calendarMode = 'month'; renderCalendar();
      const dot = q('.cal-day.today .cal-ev'), size = dot.getBoundingClientRect();
      const color = (s) => getComputedStyle(q('.cal-day.today ' + s)).backgroundColor;
      if (color('.cal-ev.done') === getComputedStyle(dot).backgroundColor) bad.push('stesso colore');
      if (${width} < 960) {
        if (size.width > 12 || size.height > 12) bad.push('pallino: ' + size.width);
        document.elementFromPoint(size.left + 5, size.top + 5).click();
        if (state.calendarMode !== 'day' || !q('#intervention-modal').hidden) bad.push('il pallino non apre il giorno');
      }
      keep.forEach(([k, v]) => { state[k] = v; });
      showView('dashboard');
      return bad.join(' | ');
    })()`);
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
    const pc = await run(1366);
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
    const phone = await run(360);
    await send('Emulation.clearDeviceMetricsOverride');
    return pc + phone && 'PC ' + pc + ' TEL ' + phone;
  })();
  check('Agenda del giorno a ore con cliente, immobile e indirizzo; nel mese un pallino colorato sul telefono', dayHours === '', dayHours);

  // Passo 2.2: tre insieme leggibili anche su PC stretto, primo intervento in vista
  // entrando in Agenda, clic vero sulla riga, orario anche sotto l'ora
  const dayUse = await (async () => {
    const bad = [];
    await evaluate(`(() => {
      window.__dayKeep = ['clients', 'apartments', 'jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
      window.__daySave = Store.saveIntervention;
      Store.saveIntervention = async (i) => { state.interventions = state.interventions.map((x) => (x.id === i.id ? { ...x, ...i } : x)); };
      const mk = (id, start_time, end_time) => ({ id, job_id: 'uj', title: 'Montaggio ' + id, date: todayISO(), start_time, end_time, all_day: false, assigned_to: '', status: 'Programmato', notes: '' });
      state.clients = []; state.apartments = [];
      state.jobs = [{ id: 'uj', title: 'Cucina', client_id: null, status: 'In corso', photos: [] }];
      state.interventions = [mk('sera', '18:00', '19:00'), mk('t1', '19:30', '20:30'), mk('t2', '19:30', '20:30'), mk('t3', '19:30', '20:30'), mk('breve', '21:00', '21:30')];
      state.calendarDate = todayISO(); state.calendarMode = 'day';
    })()`);
    for (const [width, height] of [[960, 700], [1366, 800], [360, 740]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 960 });
      for (const turn of [1, 2]) {
        const spot = await evaluate(`(() => {
          showView('dashboard'); showView('calendar');
          const box = document.querySelector('.cal-day-row:has([data-id="sera"])').getBoundingClientRect();
          const b = document.querySelector('.cal-hours [data-id="sera"][data-action="edit-intervention"]').getBoundingClientRect();
          return { seen: box.top >= 0 && box.bottom <= innerHeight, x: b.left + b.width / 2, y: b.top + b.height / 2 };
        })()`);
        if (!spot.seen) bad.push(width + ' primo intervento fuori vista, volta ' + turn);
        if (turn === 1) continue;
        await sleep(100);
        for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: spot.x, y: spot.y, button: 'left', clickCount: 1 });
        await sleep(200);
      }
      const seen = await evaluate(`(() => {
        const row = (id) => document.querySelector('.cal-day-row:has([data-id="' + id + '"])');
        const out = [];
        if (document.querySelector('#intervention-modal').hidden || document.querySelector('#intervention-id').value !== 'sera') out.push('la riga non si apre');
        closeModal(document.querySelector('#intervention-modal'));
        ['t1', 't2', 't3'].forEach((id) => { const n = row(id).querySelector('.m-name').getBoundingClientRect(); if (n.width < (innerWidth < 960 ? 50 : 110)) out.push(id + ' titolo largo ' + Math.round(n.width)); });
        const meta = row('breve').querySelector('.m-meta'), r = meta.getBoundingClientRect(), b = row('breve').getBoundingClientRect();
        if (!meta.textContent.startsWith('21:00') || r.width < 60 || r.height < 10 || r.top > b.bottom - 10) out.push('orario sotto l’ora');
        return out.join(', ');
      })()`);
      if (seen) bad.push(width + ' ' + seen);
    }
    await evaluate(`(() => { Store.saveIntervention = window.__daySave; window.__dayKeep.forEach(([k, v]) => { state[k] = v; }); showView('dashboard'); })()`);
    await send('Emulation.clearDeviceMetricsOverride');
    return bad.join(' | ');
  })();
  check('Giorno: tre interventi insieme si leggono, il primo è in vista e il clic apre la scheda', dayUse === '', dayUse);

  // Passo 2.3: avviso di sovrapposizione, senza bloccare
  const overlap = await evaluate(`(async () => {
    const bad = [];
    const keep = ['clients', 'jobs', 'interventions'].map((k) => [k, state[k]]);
    const q = (s) => document.querySelector(s);
    const note = q('#intervention-overlap');
    const mk = (id, start_time, end_time, status) => ({ id, job_id: 'sj', title: 'Att ' + id, date: '2031-05-05', start_time, end_time, all_day: !start_time, assigned_to: '', status: status || 'Programmato', notes: '' });
    state.clients = [{ id: 'sc', name: 'Rossi <img src=x>' }];
    state.jobs = [{ id: 'sj', title: 'Cucina', client_id: 'sc', status: 'In corso', photos: [] }];
    state.interventions = [mk('a', '09:00:00', '12:00:00'), mk('b', '14:00', null), mk('c', '16:00', '17:00', 'Completato'), mk('d', null, null)];
    openInterventionModal(null, { jobId: 'sj', date: '2031-05-05' });
    const set = (values) => { Object.entries(values).forEach(([k, v]) => { q('#intervention-' + k).value = v; }); q('#intervention-time').dispatchEvent(new Event('change', { bubbles: true })); };
    const says = (text, label) => { if (text ? note.hidden || !note.textContent.includes(text) : !note.hidden) bad.push(label + ': ' + note.textContent); };
    says('', 'senza ora');
    set({ time: '11:00', end: '13:00' }); says('09:00–12:00 Att a, Rossi <img src=x>', 'accavallato');
    if (note.querySelector('img')) bad.push('testo non protetto');
    set({ time: '12:00', end: '14:00' }); says('', 'uno dopo l’altro');
    set({ time: '14:30', end: '' }); says('Att b', 'senza fine');
    set({ time: '16:00', end: '17:00' }); says('', 'già completato');
    set({ time: '10:00', end: '11:00', date: '2031-05-06' }); says('', 'altro giorno');
    set({ date: '2031-05-05' }); says('Att a', 'giorno rimesso');
    q('#intervention-all-day').click(); says('', 'tutto il giorno');
    q('#intervention-all-day').click(); says('Att a', 'di nuovo a ore');
    const realSave = Store.saveIntervention;
    let saved = 0;
    Store.saveIntervention = async () => { saved++; };
    await handleInterventionSubmit({ preventDefault() {}, target: q('#intervention-form') });
    Store.saveIntervention = realSave;
    if (saved !== 1) bad.push('l’avviso blocca il salvataggio');
    openInterventionModal(state.interventions[0]); says('', 'con sé stesso');
    closeModal(q('#intervention-modal'));
    keep.forEach(([k, v]) => { state[k] = v; });
    renderAll();
    return bad.join(' | ');
  })()`);
  check('Interventi accavallati: avviso mentre si scelgono le ore, ma si può salvare', overlap === '', overlap);

  // Passo 2.4: sposta (finestra e mouse) e ripeti
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 1100, deviceScaleFactor: 1, mobile: false });
  const moveForm = await evaluate(`(async () => {
    const bad = [];
    const q = (s) => document.querySelector(s);
    window.__moveKeep = ['clients', 'jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
    window.__moveReal = [Store.saveIntervention, Store.repeatIntervention];
    window.__moved = [];
    Store.saveIntervention = async (i) => {
      const row = { ...normalizeIntervention(i), id: i.id };
      window.__moved.push(row);
      state.interventions = state.interventions.map((x) => (x.id === i.id ? { ...x, ...row } : x));
    };
    let repeated = null;
    Store.repeatIntervention = async (i, dates) => { repeated = [i.id, dates.join()]; };
    const mk = (id, date, start_time, end_time) => ({ id, job_id: 'mj', title: 'Att ' + id, date, start_time, end_time, all_day: !start_time, assigned_to: 'Luca', status: 'Programmato', notes: 'n' });
    state.clients = []; state.jobs = [{ id: 'mj', title: 'Cucina', client_id: null, status: 'In corso', photos: [] }];
    state.interventions = [mk('a', '2031-05-05', '09:00:00', '11:30:00'), mk('b', '2031-05-06', '15:00', '16:00'), mk('c', '2031-05-05', null, null)];
    const submit = () => handleMoveSubmit({ preventDefault() {} });
    handleAction('edit-intervention', 'a');
    const tool = q('#intervention-modal [data-action="move-intervention"]');
    if (!tool) return 'manca Sposta nella scheda';
    tool.click();
    if (!q('#intervention-modal').hidden || q('#move-modal').hidden || q('#move-time').value !== '09:00') bad.push('Sposta non si apre');
    q('#move-date').value = '2031-05-06'; q('#move-time').value = '14:00'; q('#move-time').dispatchEvent(new Event('change', { bubbles: true }));
    if (!q('#move-overlap').textContent.includes('Att b')) bad.push('sovrapposizione: ' + q('#move-overlap').textContent);
    q('#move-time').value = '22:00'; await submit();
    if (window.__moved.length || !q('#move-error').textContent.includes('mezzanotte')) bad.push('oltre mezzanotte');
    q('#move-time').value = '14:15'; await submit();
    const m = window.__moved[0] || {};
    if ([m.date, m.start_time, m.end_time, m.assigned_to, m.notes].join() !== '2031-05-06,14:15,16:45,Luca,n' || !q('#move-modal').hidden) bad.push('spostato: ' + JSON.stringify(m));
    handleAction('move-intervention', 'c');
    if (!q('#move-time-field').hidden) bad.push('ora chiesta per tutto il giorno');
    closeModal(q('#move-modal'));
    handleAction('repeat-intervention', 'a');
    await submit();
    if (repeated || !q('#move-error').textContent.includes('almeno un giorno')) bad.push('ripeti senza giorni');
    ['2031-05-20', '2031-05-06', '2031-05-13', '2031-05-20', '2031-05-07'].forEach((day) => { q('#move-date').value = day; q('#move-add').click(); });
    q('#move-days [data-remove-day="2031-05-07"]').click();
    if (q('#move-submit').textContent !== 'Crea 2 interventi') bad.push('giorni: ' + q('#move-submit').textContent);
    q('#move-date').value = '2031-05-27'; await submit();
    if (!repeated || repeated.join() !== 'a,2031-05-13,2031-05-20,2031-05-27') bad.push('ripetuti: ' + repeated);
    window.__moved = [];
    state.interventions = [mk('a', '2031-05-05', '09:00:00', '11:30:00'), mk('c', '2031-05-05', null, null)];
    state.calendarMode = 'week'; state.calendarDate = '2031-05-05'; showView('calendar'); renderCalendar();
    return bad.join(' | ');
  })()`);
  const spot = (id) => evaluate(`(() => { const r = document.querySelector('#calendar-grid [data-id="${id}"]').getBoundingClientRect(); const c = document.querySelectorAll('.cal-week-day'); return { x: r.left + 20, y: r.top + 12, day: c[1].getBoundingClientRect().left - c[0].getBoundingClientRect().left, hour: parseFloat(getComputedStyle(document.querySelector('.cal-week')).getPropertyValue('--hour')) }; })()`);
  const dragTo = async (from, x, y, release = true) => {
    const mouse = (type, px, py) => send('Input.dispatchMouseEvent', { type, x: px, y: py, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await mouse('mousePressed', from.x, from.y);
    await mouse('mouseMoved', from.x + (x - from.x) / 2, from.y + (y - from.y) / 2);
    await mouse('mouseMoved', x, y);
    if (!release) await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await mouse('mouseReleased', x, y);
    await sleep(150);
  };
  let from = await spot('a');
  await dragTo(from, from.x + from.day, from.y + from.hour, false);
  const cancelled = await evaluate(`window.__moved.length === 0`);
  from = await spot('a');
  await evaluate(`closeModal(document.querySelector('#intervention-modal'))`);
  await dragTo(from, from.x + 2 * from.day, from.y + 1.5 * from.hour);
  from = await spot('c');
  await dragTo(from, from.x + from.day, from.y);
  const dragged = await evaluate(`(() => {
    const out = { moved: window.__moved.map((m) => [m.id, m.date, m.start_time, m.end_time, m.all_day].join()).join(' / '), closed: document.querySelector('#intervention-modal').hidden, mode: state.calendarMode, left: document.querySelectorAll('.drag-label, .dragging').length };
    [Store.saveIntervention, Store.repeatIntervention] = window.__moveReal;
    window.__moveKeep.forEach(([k, v]) => { state[k] = v; });
    showView('dashboard');
    return out;
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  check('Sposta e ripeti: stessa durata, giorni scelti, trascinamento con il mouse in settimana',
    moveForm === '' && cancelled && dragged.closed && dragged.mode === 'week' && dragged.left === 0 &&
      dragged.moved === 'a,2031-05-07,10:30,13:00,false / c,2031-05-06,,,true',
    moveForm + ' ' + cancelled + ' ' + JSON.stringify(dragged));

  // Passo 2.4: le copie nascono insieme con una richiesta sola; trascinare nel giorno e nel mese
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 1100, deviceScaleFactor: 1, mobile: false });
  const copies = await evaluate(`(async () => {
    const bad = [];
    window.__copyKeep = ['supa', 'user', 'clients', 'jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
    window.__copyReal = Store.saveIntervention;
    const calls = [];
    let fail = null;
    state.user = { id: 'utente' };
    state.supa = { from: (table) => ({ insert: (rows) => { calls.push([table, rows]); return { select: async () => (fail ? { data: null, error: fail } : { data: rows.map((r, n) => ({ ...r, id: 'n' + calls.length + n })), error: null }) }; } }) };
    const base = { id: 'o', job_id: 'cj', title: 'Posa', date: '2031-05-05', start_time: '09:00', end_time: '11:00', all_day: false, assigned_to: 'Luca', status: 'Completato', notes: 'chiavi', is_sample: true, updated_at: 'x' };
    state.clients = []; state.jobs = [{ id: 'cj', title: 'Cucina', client_id: null, status: 'In corso', photos: [] }];
    state.interventions = [base];
    await Store.repeatIntervention(base, ['2031-05-12', '2031-05-19']);
    const rows = calls.length === 1 ? calls[0][1] : [];
    if (calls.length !== 1 || calls[0][0] !== 'interventions' || rows.length !== 2) bad.push('richieste: ' + calls.length);
    if (rows.some((r) => r.id || r.updated_at || r.status !== 'Programmato' || r.job_id !== 'cj' || r.user_id !== 'utente' || r.is_sample !== true || r.assigned_to !== 'Luca' || r.notes !== 'chiavi' || !String(r.start_time).startsWith('09:00') || !String(r.end_time).startsWith('11:00'))) bad.push('copie: ' + JSON.stringify(rows));
    if (rows.map((r) => r.date).join() !== '2031-05-12,2031-05-19' || state.interventions.length !== 3 || state.interventions.find((i) => i.id === 'o').status !== 'Completato') bad.push('elenco: ' + state.interventions.length);
    fail = new Error('rete');
    const refused = await Store.repeatIntervention(base, ['2031-05-26']).then(() => false, () => true);
    if (!refused || state.interventions.length !== 3 || Store.isWriting()) bad.push('errore di rete');
    window.__moved = [];
    Store.saveIntervention = async (i) => { const row = { ...normalizeIntervention(i), id: i.id }; window.__moved.push(row); state.interventions = state.interventions.map((x) => (x.id === i.id ? { ...x, ...row } : x)); };
    state.interventions = [{ ...base, status: 'Programmato' }];
    state.calendarDate = '2031-05-05'; state.calendarMode = 'day'; showView('calendar');
    return bad.join(' | ');
  })()`);
  const dayFrom = await evaluate(`(() => { const r = document.querySelector('.cal-day-row [data-id="o"]').getBoundingClientRect(); return { x: r.left + 20, y: r.top + 12, hour: document.querySelector('.cal-hours').getBoundingClientRect().height / 13 }; })()`);
  await dragTo(dayFrom, dayFrom.x, dayFrom.y + 2.25 * dayFrom.hour);
  await evaluate(`state.calendarMode = 'month'; renderCalendar()`);
  const monthFrom = await evaluate(`(() => { const r = document.querySelector('#calendar-grid [data-id="o"]').getBoundingClientRect(); const c = document.querySelector('#calendar-grid [data-cal-day="2031-05-14"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + r.height / 2, tx: c.left + c.width / 2, ty: c.top + c.height / 2 }; })()`);
  await dragTo(monthFrom, monthFrom.tx, monthFrom.ty);
  const dragRest = await evaluate(`(() => {
    const out = window.__moved.map((m) => [m.date, m.start_time, m.end_time].join()).join(' / ') + (state.calendarMode === 'month' && document.querySelector('#intervention-modal').hidden ? '' : ' aperto altro');
    Store.saveIntervention = window.__copyReal;
    window.__copyKeep.forEach(([k, v]) => { state[k] = v; });
    showView('dashboard');
    return out;
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  check('Ripeti crea tutte le copie insieme o nessuna; trascinare funziona anche nel giorno e nel mese',
    copies === '' && dragRest === '2031-05-05,11:15,13:15 / 2031-05-14,11:15,13:15', copies + ' ' + dragRest);

  // Passo 2.4: dati cambiati a mouse premuto, settimana senza ore, Esc e finestra chiusa
  const mouseAt = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const placeOf = (sel) => evaluate(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.left + 20, y: r.top + 12, bottom: r.bottom }; })()`);
  const movedNow = () => evaluate(`window.__moved.splice(0).map((m) => [m.date, m.start_time, m.end_time].join()).join(' / ') + (document.querySelector('#intervention-modal').hidden ? '' : ' scheda aperta') + ' ' + state.calendarMode`);
  await evaluate(`(() => {
    window.__edgeKeep = ['clients', 'jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
    window.__edgeReal = Store.saveIntervention;
    window.__moved = [];
    Store.saveIntervention = async (i) => { window.__moved.push({ ...normalizeIntervention(i), id: i.id }); };
    state.clients = []; state.jobs = [{ id: 'ej', title: 'Cucina', client_id: null, status: 'In corso', photos: [] }];
    state.interventions = [{ id: 'e1', job_id: 'ej', title: 'Posa', date: '2031-05-05', start_time: '14:10', end_time: '15:10', all_day: false, assigned_to: '', status: 'Programmato', notes: '', updated_at: 'uno' }];
    state.calendarDate = '2031-05-05'; state.calendarMode = 'week';
  })()`);
  const edge = {};
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 1100, deviceScaleFactor: 1, mobile: false });
  await evaluate(`showView('calendar')`);
  let edgeFrom = await placeOf('#calendar-grid [data-id="e1"]');
  let edgeTo = await placeOf('.cal-week-day[data-cal-day="2031-05-07"]');
  await mouseAt('mousePressed', edgeFrom.x, edgeFrom.y);
  await mouseAt('mouseMoved', edgeTo.x, edgeFrom.y + 3);
  await evaluate(`state.interventions = state.interventions.map((i) => ({ ...i, status: 'In corso', updated_at: 'due' }))`);
  await mouseAt('mouseReleased', edgeTo.x, edgeFrom.y + 3);
  await sleep(100);
  edge.changed = await movedNow();
  await evaluate(`renderCalendar()`);
  await dragTo(edgeFrom, edgeTo.x, edgeFrom.y + 2);
  edge.minutes = await movedNow();
  await mouseAt('mousePressed', edgeFrom.x, edgeFrom.y);
  await mouseAt('mouseMoved', edgeFrom.x + 5, edgeFrom.y + 30);
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await mouseAt('mouseReleased', edgeFrom.x + 5, edgeFrom.y + 30);
  await sleep(100);
  edge.escape = await movedNow();
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 1100, deviceScaleFactor: 1, mobile: false });
  await evaluate(`showView('calendar')`);
  edgeFrom = await placeOf('#calendar-grid [data-id="e1"]');
  edgeTo = await placeOf('.cal-week-day[data-cal-day="2031-05-07"]');
  await dragTo(edgeFrom, edgeTo.x, edgeTo.bottom - 4);
  edge.list = await movedNow();
  edge.form = await evaluate(`(async () => {
    const bad = [];
    const q = (s) => document.querySelector(s);
    const submit = () => handleMoveSubmit({ preventDefault() {} });
    openMoveModal(state.interventions[0]);
    q('#move-date').value = '0031-05-05'; await submit();
    if (!q('#move-error').textContent.includes('anno')) bad.push('anno');
    q('#move-date').value = '2031-05-06'; q('#move-time').value = ''; await submit();
    if (!q('#move-error').textContent.includes('inizio') || window.__moved.length) bad.push('ora vuota');
    let fail;
    Store.saveIntervention = () => new Promise((ok, no) => { fail = no; });
    q('#move-time').value = '10:00';
    const work = submit();
    closeModal(q('#move-modal'));
    const realError = console.error;
    console.error = () => {};
    fail(new Error('Rete assente di prova')); await work;
    console.error = realError;
    if (!q('#toasts').textContent.includes('Rete assente di prova')) bad.push('errore nascosto');
    let done;
    Store.saveIntervention = () => new Promise((ok) => { done = ok; });
    openMoveModal(state.interventions[0]);
    const slow = submit();
    closeModal(q('#move-modal'));
    openMoveModal(state.interventions[0], true);
    done(); await slow;
    if (q('#move-modal').hidden) bad.push('chiusa un’altra finestra');
    closeModal(q('#move-modal'));
    Store.saveIntervention = window.__edgeReal;
    window.__edgeKeep.forEach(([k, v]) => { state[k] = v; });
    showView('dashboard');
    return bad.join(', ');
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  check('Trascinando non si perde una modifica appena arrivata e non si inventa un’ora; Esc annulla',
    edge.changed === ' week' && edge.minutes === '2031-05-07,14:10,15:10 week' && edge.escape === ' week' &&
      edge.list === '2031-05-07,14:10,15:10 week' && edge.form === '', JSON.stringify(edge));

  // Passo 2.6: file .ics per un intervento e per la settimana
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
  const phoneCalendar = await evaluate(`(() => {
    const bad = [];
    const keep = ['clients', 'jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
    const realDownload = window.downloadFile;
    const files = [];
    window.downloadFile = (name, text, type) => files.push({ name, text, type });
    const mk = (id, date, start_time, end_time, more) => ({ id, job_id: 'ij', title: 'Posa ' + id, date, start_time, end_time, all_day: !start_time, assigned_to: '', status: 'Programmato', notes: '', ...more });
    state.clients = [{ id: 'ic', name: 'Rossi, Mario; figli', address: 'Via Roma 1, Monza' }];
    state.jobs = [{ id: 'ij', title: 'Cucina', client_id: 'ic', status: 'In corso', photos: [] }];
    state.interventions = [mk('a', '2031-05-06', '09:00:00', '11:30:00', { assigned_to: 'Luca', notes: 'Portare \\\\ viti\\nEND:VEVENT ' + 'perché così è più '.repeat(12) }),
      mk('b', '2031-05-05', '23:30', null), mk('c', '2031-05-31', null, null), mk('d', '2031-05-07', '10:00', null, { status: 'Annullato' }), mk('e', '2031-05-11', null, null), mk('f', '2031-05-12', '08:00', null)];
    const iso = (text) => new Date(text.replace(/(....)(..)(..)T(..)(..)(..)Z/, '$1-$2-$3T$4:$5:$6Z')).getTime();
    const line = (text, key) => (text.replace(/\\r\\n /g, '').split('\\r\\n').find((l) => l.startsWith(key)) || '').slice(key.length);
    handleAction('edit-intervention', 'a');
    document.querySelector('#intervention-modal [data-action="intervention-to-calendar"]').click();
    closeModal(document.querySelector('#intervention-modal'));
    const one = files[0] || { text: '', name: '', type: '' };
    if (one.name !== 'idesk-intervento-2031-05-06.ics' || !one.type.startsWith('text/calendar')) bad.push('file: ' + one.name);
    if (iso(line(one.text, 'DTSTART:')) !== new Date('2031-05-06T09:00:00').getTime() || iso(line(one.text, 'DTEND:')) !== new Date('2031-05-06T11:30:00').getTime()) bad.push('ore: ' + line(one.text, 'DTSTART:'));
    if (line(one.text, 'SUMMARY:') !== 'Posa a - Rossi\\\\, Mario\\\\; figli' || line(one.text, 'LOCATION:') !== 'Via Roma 1\\\\, Monza') bad.push('testi: ' + line(one.text, 'SUMMARY:'));
    if (!line(one.text, 'DESCRIPTION:').includes('Luca\\\\nPortare \\\\\\\\ viti\\\\nEND:VEVENT') || one.text.split('\\r\\n').filter((l) => l === 'END:VEVENT').length !== 1) bad.push('nota: ' + line(one.text, 'DESCRIPTION:').slice(0, 60));
    if (one.text.split('\\r\\n').some((l) => new TextEncoder().encode(l).length > 75)) bad.push('righe lunghe');
    state.calendarDate = '2031-05-08'; state.calendarMode = 'week'; showView('calendar');
    const button = document.querySelector('#cal-export');
    if (button.hidden) bad.push('pulsante settimana assente'); else button.click();
    const size = button.getBoundingClientRect();
    if (size.right > 360 || size.height < 44 || document.documentElement.scrollWidth > 360) bad.push('pulsante fuori dallo schermo: ' + size.right + ' x ' + size.height);
    const week = files[1] || { text: '', name: '' };
    if ((week.text.match(/UID:./g) || []).join() !== 'UID:b,UID:a,UID:e' || week.name !== 'idesk-settimana-2031-05-05.ics') bad.push('settimana: ' + (week.text.match(/UID:./g) || []).join());
    if (iso(line(week.text, 'DTEND:')) !== new Date('2031-05-06T00:30:00').getTime()) bad.push('un’ora dopo mezzanotte');
    const whole = calendarFile([state.interventions[2]]);
    if (line(whole, 'DTSTART;VALUE=DATE:') !== '20310531' || line(whole, 'DTEND;VALUE=DATE:') !== '20310601') bad.push('tutto il giorno');
    state.calendarDate = '2031-06-20'; renderCalendar();
    if (!button.hidden) bad.push('pulsante con settimana vuota');
    state.calendarDate = '2031-05-08'; state.calendarMode = 'day'; renderCalendar();
    if (!button.hidden) bad.push('pulsante nel giorno');
    window.downloadFile = realDownload;
    keep.forEach(([k, v]) => { state[k] = v; });
    showView('dashboard');
    return bad.join(' | ');
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  check('Calendario del telefono: file con ore, testi e indirizzo giusti, per un intervento e per la settimana', phoneCalendar === '', phoneCalendar);

  // Passo 0.8d: si apre dalla copia salvata; la versione nuova si annuncia e aspetta (PWA-3)
  // Il service worker vero gira qui con una rete finta che non risponde mai.
  const worker = await (async () => {
    const bad = [];
    const on = {};
    const scope = 'https://prova.test/iDesk/';
    const stores = new Map();
    const open = async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const files = stores.get(name);
      return { match: async (key) => files.get(key), put: async (key, value) => { files.set(key, value); }, add: async (r) => { files.set(r.url, 'libreria'); } };
    };
    let skipped = 0;
    let network = async (address) => new Response(address);
    const self = { registration: { scope }, location: { origin: 'https://prova.test' }, clients: { claim: async () => {} },
      skipWaiting: () => { skipped++; }, addEventListener: (type, fn) => { on[type] = fn; } };
    new Function('self', 'caches', 'fetch', 'Request', workerSource)(self, { open, keys: async () => [...stores.keys()], delete: async (k) => stores.delete(k) },
      (...args) => network(...args), class { constructor(url) { this.url = url; } });
    const wait = async (type, extra) => { let work; on[type]({ ...extra, waitUntil: (p) => { work = p; } }); await work; };
    const ask = async (url, mode) => {
      let answer;
      on.fetch({ request: { method: 'GET', url, mode }, respondWith: (p) => { answer = p; } });
      const got = await Promise.race([answer, new Promise((r) => setTimeout(() => r(null), 300))]);
      return got ? got.text() : 'in attesa';
    };
    await wait('install');
    const name = [...stores.keys()][0];
    if (skipped) bad.push('la versione nuova parte senza chiedere');
    await (await open('idesk-altra')).put(scope + 'js/utils.js', new Response('altra versione'));
    network = () => new Promise(() => {});
    if (await ask(scope + 'js/utils.js') !== scope + 'js/utils.js?v=' + name) bad.push('file non preso dalla sua copia');
    if (!(await ask(scope + '?code=abc', 'navigate')).includes('index.html')) bad.push('pagina con ?code');
    if (!(await ask(scope + 'aiuto.html?x=1', 'navigate')).includes('aiuto.html')) bad.push('aiuto con ?x');
    on.message({ data: 'altro' });
    if (skipped) bad.push('messaggio estraneo accettato');
    on.message({ data: 'aggiorna' });
    if (skipped !== 1) bad.push('Aggiorna non fa partire la versione nuova');
    const newer = 'idesk-v' + (Number(name.slice(7)) + 1);
    await open(newer);
    await open('idesk-v9');
    await wait('activate');
    if (!stores.has(newer)) bad.push('cancellata la copia di una versione più nuova');
    stores.delete(newer);
    if ([...stores.keys()].join() !== name) bad.push('copie vecchie rimaste');
    network = async () => new Response('', { status: 503 });
    if (await wait('install').then(() => true, () => false)) bad.push('installata con file mancanti');
    return bad.join(' | ');
  })();
  const updateNotice = await evaluate(`(async () => {
    const bad = [];
    const banner = document.querySelector('#update-banner');
    const button = document.querySelector('#btn-update');
    if (!banner.hidden) bad.push('avviso alla prima visita');
    const copy = button.cloneNode(true);
    button.replaceWith(copy);
    const sent = [];
    const registration = { waiting: { postMessage: (m) => sent.push(m) }, addEventListener() {} };
    const controller = (value) => Object.defineProperty(navigator.serviceWorker, 'controller', { configurable: true, value });
    controller(null);
    watchUpdates(registration);
    if (!banner.hidden) bad.push('avviso senza una versione precedente');
    const clean = button.cloneNode(true);
    copy.replaceWith(clean);
    controller({});
    watchUpdates(registration);
    if (banner.hidden || !banner.textContent.includes('Nuova versione disponibile')) bad.push('avviso assente');
    if (Number(getComputedStyle(banner).zIndex) >= Number(getComputedStyle(document.querySelector('.modal-backdrop')).zIndex)) bad.push('avviso sopra le finestre');
    navigator.serviceWorker.addEventListener = () => {};
    clean.click();
    if (sent.join() !== 'aggiorna' || !clean.disabled) bad.push('pulsante: ' + sent.join());
    delete navigator.serviceWorker.addEventListener;
    delete navigator.serviceWorker.controller;
    clean.replaceWith(button);
    banner.hidden = true;
    return bad.join(' | ');
  })()`);
  check('Apertura dalla copia salvata; la versione nuova si annuncia e parte solo con Aggiorna', worker === '' && updateNotice === '', worker + ' / ' + updateNotice);

  // Passo 0.8d: avviso anche se lo scaricamento era già partito; mai una ricarica
  // durante un'importazione o con una finestra aperta (PWA-3)
  const updateSafe = await evaluate(`(async () => {
    const bad = [];
    const banner = document.querySelector('#update-banner');
    const original = document.querySelector('#btn-update');
    const button = original.cloneNode(true);
    original.replaceWith(button);
    const keep = [state.supa, state.user, state.priceItems];
    const sw = navigator.serviceWorker;
    Object.defineProperty(sw, 'controller', { configurable: true, value: {} });
    let changed = null;
    sw.addEventListener = (type, fn) => { changed = fn; };
    window.__swReload = 'resta';
    const sent = [];
    const installing = new EventTarget();
    const registration = { installing, waiting: null, addEventListener() {} };
    watchUpdates(registration);
    if (!banner.hidden) bad.push('avviso prima che sia pronta');
    registration.waiting = { postMessage: (m) => sent.push(m) };
    installing.dispatchEvent(new Event('statechange'));
    if (banner.hidden) bad.push('avviso perso se lo scaricamento era già partito');
    let answer;
    state.user = { id: 'u' };
    state.supa = { from: () => ({ insert: () => ({ select: () => new Promise((r) => { answer = r; }) }) }) };
    const work = Store.insertRecords('price_items', [{ description: 'x', price: 1 }]);
    button.click();
    if (sent.length || button.disabled) bad.push('Aggiorna durante una importazione');
    answer({ data: [], error: null });
    await work;
    if (Store.isWriting()) bad.push('scrittura finita ma ancora contata');
    state.supa = { from: () => ({ insert: () => ({ select: async () => ({ data: null, error: new Error('rete') }) }) }) };
    await Store.insertRecords('price_items', [{ description: 'x', price: 1 }]).catch(() => {});
    if (Store.isWriting()) bad.push('scrittura fallita ma ancora contata');
    const jobsNow = state.jobs;
    state.jobs = [{ id: 'x' }];
    photoQueue = [{ jobId: 'x', userId: 'u', failed: true }];
    button.click();
    if (sent.length || button.disabled) bad.push('Aggiorna con foto ancora in coda');
    /* Il lavoro non c'è più: quella foto non blocca niente */
    state.jobs = jobsNow;
    if (waitingPhotos()) bad.push('coda di un lavoro eliminato');
    button.click();
    if (sent.join() !== 'aggiorna' || !button.disabled) bad.push('Aggiorna non parte');
    const modal = document.querySelector('#client-modal');
    modal.hidden = false;
    changed();
    if (button.disabled || banner.hidden) bad.push('finestra aperta: avviso sparito');
    await new Promise((r) => setTimeout(r, 200));
    modal.hidden = true;
    delete sw.addEventListener;
    delete sw.controller;
    button.replaceWith(original);
    banner.hidden = true;
    [state.supa, state.user, state.priceItems] = keep;
    return bad.join(' | ');
  })()`).catch((err) => 'pagina ricaricata: ' + err.message);
  const stillThere = await evaluate(`window.__swReload || 'ricaricata'`);
  check('Aggiorna aspetta la fine dei salvataggi e non chiude una finestra aperta', updateSafe === '' && stillThere === 'resta', updateSafe + ' / ' + stillThere);

  // Passo 0.8d: Aggiorna si può premere a ogni larghezza e non butta i Dati attività;
  // l'avviso di una versione già pronta non aspetta lo scaricamento successivo
  const updateReach = await (async () => {
    const bad = [];
    for (const [width, height] of [[360, 740], [820, 1180], [958, 900], [1366, 800]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 960 });
      const seen = await evaluate(`(() => {
        const app = document.querySelector('#app'), auth = document.querySelector('#auth-screen');
        const keep = [app.hidden, auth.hidden, state.view];
        app.hidden = false; auth.hidden = true;
        const banner = document.querySelector('#update-banner');
        banner.hidden = false;
        showView('settings');
        window.scrollTo(0, 99999);
        const b = document.querySelector('#btn-update').getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        const last = document.querySelector('#btn-delete-account').getBoundingClientRect();
        const out = [];
        if (!hit || !hit.closest('#btn-update')) out.push('Aggiorna coperto');
        if (last.bottom > banner.getBoundingClientRect().top) out.push('ultimo pulsante coperto');
        banner.hidden = true;
        showView(keep[2] || 'dashboard'); app.hidden = keep[0]; auth.hidden = keep[1];
        return out.join(', ');
      })()`);
      if (seen) bad.push(width + ' ' + seen);
    }
    await send('Emulation.clearDeviceMetricsOverride');
    const rest = await evaluate(`(async () => {
      const bad = [];
      const banner = document.querySelector('#update-banner'), original = document.querySelector('#btn-update');
      const button = original.cloneNode(true);
      original.replaceWith(button);
      const sw = navigator.serviceWorker;
      const keep = [state.supa, state.mode, state.profile, localStorage.getItem('idesk_business_profile')];
      const sent = [];
      const registration = { scope: new URL('./', location.href).href, installing: null, waiting: { postMessage: (m) => sent.push(m) }, addEventListener() {} };
      Object.defineProperty(sw, 'controller', { configurable: true, value: {} });
      sw.getRegistration = async () => registration;
      sw.register = () => new Promise(() => {});
      sw.addEventListener = () => {};
      startServiceWorker();
      await new Promise((r) => setTimeout(r, 50));
      if (banner.hidden) bad.push('avviso fermo finché scarica');
      const outer = document.querySelector('#app'), wasHidden = outer.hidden;
      outer.hidden = false;
      showView('settings');
      if (businessUnsaved()) bad.push('modulo appena aperto già modificato');
      const name = document.querySelector('#business-name'), before = name.value;
      name.value = 'Nome non salvato';
      button.click();
      if (sent.length) bad.push('dati attività persi');
      name.value = before;
      let answer;
      state.mode = 'cloud';
      state.supa = { auth: { getSession: async () => ({ data: { session: null }, error: null }), updateUser: () => new Promise((r) => { answer = r; }) } };
      const saving = saveBusinessProfile(state.profile || {});
      button.click();
      if (sent.length) bad.push('Aggiorna durante il salvataggio dei dati attività');
      /* La richiesta parte un attimo dopo: prima si aspettano le scritture del logo */
      for (let i = 0; i < 40 && !answer; i += 1) await new Promise((r) => setTimeout(r, 25));
      answer({ error: null });
      await saving;
      const phone = document.querySelector('#business-phone'), kept = JSON.stringify(state.profile);
      phone.value = '02 555';
      for (const reply of [async () => ({ error: new Error('no') }), async () => { throw new Error('rete'); }]) {
        state.supa = { auth: { getSession: async () => ({ data: { session: null }, error: null }), updateUser: reply } };
        const failed = await saveBusinessProfile({ ...state.profile, phone: '02 555' }).then(() => false, () => true);
        if (!failed || JSON.stringify(state.profile) !== kept || phone.value !== '02 555' || Store.isWriting()) bad.push('salvataggio fallito dato per buono');
      }
      const app = document.querySelector('#app'), shown = app.hidden;
      app.hidden = false;
      button.click();
      if (sent.length) bad.push('dati attività persi dopo un errore');
      app.hidden = true;
      if (businessUnsaved()) bad.push('fuori dall’app Aggiorna resta fermo');
      app.hidden = shown;
      phone.value = (state.profile || {}).phone || '';
      button.click();
      if (sent.join() !== 'aggiorna') bad.push('Aggiorna non parte');
      outer.hidden = wasHidden;
      ['controller', 'getRegistration', 'register', 'addEventListener'].forEach((k) => { delete sw[k]; });
      [state.supa, state.mode, state.profile] = keep;
      if (keep[3] === null) localStorage.removeItem('idesk_business_profile'); else localStorage.setItem('idesk_business_profile', keep[3]);
      button.replaceWith(original);
      banner.hidden = true;
      showView('dashboard');
      return bad.join(' | ');
    })()`);
    return [...bad, rest].filter(Boolean).join(' | ');
  })();
  check('Aggiorna si preme a ogni larghezza e non butta i dati dell’attività', updateReach === '', updateReach);

  // Passo 0.8d: i file salvati per l'uso senza rete cambiano solo con una versione
  // nuova, comprese le pagine pubbliche: altrimenti resterebbe la copia vecchia (PWA-1)
  const staleCopies = (() => {
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8', cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'pipe'] });
    let online = 'origin/main';
    try { git('rev-parse', '--verify', online); } catch { git('fetch', '-q', '--depth=1', 'origin', 'main'); online = 'FETCH_HEAD'; }
    const version = (text) => /CACHE_NAME = '([^']+)'/.exec(text)[1];
    if (version(git('show', online + ':service-worker.js')) !== version(workerSource)) return '';
    const files = [...workerSource.split('const FILES = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    return files.length < 30 ? 'elenco non letto' : git('diff', '--name-only', online, '--', ...files).trim();
  })();
  check('File salvati per l\'uso senza rete cambiati solo con una versione nuova', staleCopies === '', staleCopies);

  // Passo 0.8b: Content-Security-Policy (DT-15, SIC-12)
  const csp = await evaluate(`(async () => {
    const policyOf = (doc) => (doc.querySelector('meta[http-equiv="Content-Security-Policy"]') || { content: '' }).content;
    const policy = policyOf(document);
    const part = (name) => (policy.split(';').map((p) => p.trim()).find((p) => p.startsWith(name + ' ')) || '').split(' ').slice(1);
    window.__cspExpected = [];
    const inline = document.createElement('script');
    inline.textContent = 'window.__inlineRan = true';
    document.body.appendChild(inline);
    inline.remove();
    const outside = await fetch('https://example.com/').then(() => 'passata', () => 'bloccata');
    await new Promise((r) => setTimeout(r, 100));
    const blocked = window.__cspExpected;
    window.__cspExpected = null;
    const pages = {};
    for (const name of ['landing', 'privacy', 'termini', 'aiuto']) {
      const html = await fetch(name + '.html').then((r) => r.text());
      pages[name] = policyOf(new DOMParser().parseFromString(html, 'text/html'));
    }
    return {
      inlineRan: !!window.__inlineRan, outside, blocked,
      scripts: part('script-src'),
      connects: [getConfig().url, new URL(PHOTON_SEARCH_URL).origin]
        .every((url) => part('connect-src').includes(url)),
      photos: ['data:', 'blob:', getConfig().url].every((src) => part('img-src').includes(src)),
      publicPages: Object.values(pages).every((p) => p.startsWith("default-src 'none'"))
    };
  })()`);
  check('Pagina protetta: script e indirizzi estranei bloccati, servizi dell’app ammessi',
    !csp.inlineRan && csp.outside === 'bloccata' && csp.blocked.some((d) => d.startsWith('script-src')) &&
      csp.blocked.includes('connect-src') && !csp.scripts.some((s) => /unsafe|\*/.test(s)) &&
      csp.connects && csp.photos && csp.publicPages,
    JSON.stringify(csp));

  // Passo 0.5: via il codice di ripiego per colonne mancanti (DT-8, DAT-7)
  const appSources = ['actions', 'auth', 'events', 'home', 'indirizzi', 'modals', 'render', 'store', 'utils']
    .map((name) => readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8')).join('\n');
  const noFallback = await evaluate(`(async () => {
    const calls = await window.__count(() => Store.loadAll());
    window.__fakeFail = { table: 'jobs', op: 'insert' };
    let refused = false;
    const tries = await window.__count(async () => {
      try { await Store.saveJob({ title: 'Mai salvato', status: 'Da iniziare', photos: [] }); } catch (err) { refused = true; }
    });
    window.__fakeFail = null;
    return { calls, refused, tries };
  })()`);
  /* Una richiesta per tabella: con media, acquisti (2), pagamenti, misure e note ora sono 15.
     Il nome del controllo non cambia (lo vieta tests/regole.mjs) */
  check('Nessun codice di ripiego: caricamento in 9 richieste, un solo tentativo per salvataggio',
    !/Unavailable\b|isMissing\w*Error/.test(appSources) && noFallback.calls === 15 && noFallback.refused && noFallback.tries === 1,
    JSON.stringify(noFallback));

  const loadFailure = await evaluate(`(async () => {
    await Store.saveClient({ name: 'Resta visibile' });
    await Store.savePriceItem({ description: 'Voce visibile', price: 1, vat: 22 });
    const before = window.__snap();
    window.__fakeFail = { table: 'interventions', op: 'select' };
    let refused = false;
    try { await Store.loadAll(); } catch (err) { refused = true; }
    window.__fakeFail = null;
    const kept = window.__snap() === before;
    for (const j of state.jobs.filter((x) => x.client_id === state.clients[0].id)) await Store.deleteJob(j.id);
    await Store.deleteClient(state.clients[0].id);
    await Store.deletePriceItem(state.priceItems[0].id);
    return { refused, kept, empty: accountIsEmpty() };
  })()`);
  check('Caricamento interrotto: errore segnalato e dati di prima ancora presenti',
    loadFailure.refused && loadFailure.kept && loadFailure.empty, JSON.stringify(loadFailure));

  // Importi: il punto delle migliaia non deve mancare (DT-1, UI-1)
  const moneyFormat = await evaluate(`(() => {
    const clean = (s) => s.replace(/\\u00a0/g, ' ');
    return {
      thousand: clean(fmtMoney(1000)),
      large: clean(fmtMoney(27577.2)),
      zero: clean(fmtMoney(0)),
      negative: clean(fmtMoney(-5))
    };
  })()`);
  check(
    'Importi con punto delle migliaia',
    moneyFormat.thousand === '1.000,00 €' &&
      moneyFormat.large === '27.577,20 €' &&
      moneyFormat.zero === '0,00 €' &&
      moneyFormat.negative === '-5,00 €',
    JSON.stringify(moneyFormat)
  );

  // Cliente
  await evaluate(`document.querySelector('[data-action="new-client"]').click()`);
  await sleep(250);
  await evaluate(`(() => {
    document.querySelector('#client-name').value = 'Mario Rossi';
    document.querySelector('#client-phones .phone-number').value = '333 1234567';
    writeAddress('client', { address: 'Via Roma', number: '1', city: 'Milano' });
    document.querySelector('#client-notes').value = 'Cliente di prova';
    __save('#client-form');
    document.querySelector('#confirm-ok').click();
    return true;
  })()`);
  await sleep(800);

  const client = await evaluate(`({
    count: state.clients.length,
    name: state.clients[0] && state.clients[0].name
  })`);
  check('Cliente creato', client.count === 1 && client.name === 'Mario Rossi');

  // Preventivo: 2 x 100 + IVA 22% = 244
  await evaluate(`document.querySelector('[data-action="new-quote"]').click()`);
  await sleep(300);
  await evaluate(`(() => {
    const select = document.querySelector('#quote-client');
    select.value = select.options[1].value;

    const row = document.querySelector('#quote-lines .line-row');
    row.querySelector('.line-desc').value = 'Riparazione porta';

    const qty = row.querySelector('.line-qty');
    qty.value = '2';
    qty.dispatchEvent(new Event('input', { bubbles: true }));

    const price = row.querySelector('.line-price');
    price.value = '100';
    price.dispatchEvent(new Event('input', { bubbles: true }));

    const vat = row.querySelector('.line-vat');
    vat.value = '22';
    vat.dispatchEvent(new Event('change', { bubbles: true }));

    __save('#quote-form');
    return true;
  })()`);
  await sleep(900);

  const quote = await evaluate(`(() => {
    const q = state.quotes[0];
    return {
      count: state.quotes.length,
      subtotal: q && q.subtotal,
      vat: q && q.vat_total,
      total: q && q.total,
      status: q && q.status
    };
  })()`);

  check('Preventivo creato', quote.count === 1);
  check('Subtotale = 200', quote.subtotal === 200, String(quote.subtotal));
  check('IVA = 44', quote.vat === 44, String(quote.vat));
  check('Totale = 244', quote.total === 244, String(quote.total));
  check('Stato iniziale = Bozza', quote.status === 'Bozza', quote.status);

  // Lavoro
  await evaluate(`document.querySelector('[data-action="new-job"]').click()`);
  await sleep(300);
  const jobNeeds = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const shown = (s) => q(s).getClientRects().length > 0;
    q('#job-title').value = 'Tapparella camera';
    const out = { before: !shown('#job-apartment-field') };
    __save('#job-form');
    await wait(100);
    out.client = q('#toast-root, #toasts, body').textContent.includes('Scegli il cliente del lavoro');
    const select = q('#job-client');
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    __save('#job-form');
    await wait(100);
    out.none = shown('#job-apartment-new') && !shown('#job-apartment') && state.jobs.length === 0;
    q('#job-apartment-new').click();
    await wait(100);
    writeAddress('apt', { address: 'Via Prima', number: '1', city: 'Milano' });
    __save('#apartment-form');
    q('#confirm-ok').click();
    await wait(500);
    out.only = !q('#job-modal').hidden && !shown('#job-apartment') && q('#job-apartment-name').textContent === 'Via Prima, 1' && q('#job-title').value === 'Tapparella camera';
    out.zero = state.apartments[0].lat === null;
    return out;
  })()`);
  check('Un lavoro ha sempre cliente e appartamento: si aggiunge dal modulo, uno solo si legge e basta',
    Object.values(jobNeeds).every(Boolean), JSON.stringify(jobNeeds));
  await evaluate(`(() => {
    __save('#job-form');
    return true;
  })()`);
  await sleep(900);

  const job = await evaluate(`({
    count: state.jobs.length,
    status: state.jobs[0] && state.jobs[0].status
  })`);
  check('Lavoro creato', job.count === 1 && job.status === 'Da iniziare' && await evaluate(`state.jobs[0].apartment_id === state.apartments[0].id`));

  // Lo stato si capisce dagli interventi; si chiude e si riapre dalla scheda
  const derived = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const keep = state.interventions, realHour = hourNow, job = state.jobs[0], seen = [];
    const visit = (date, start_time, status) => ({ id: 'v' + Math.random(), job_id: job.id, title: 'V', date, start_time, end_time: null, all_day: false, status: status || 'Programmato', notes: '' });
    hourNow = () => 10;
    const say = (list) => { state.interventions = list; seen.push(jobStatus(job)); };
    say([]);
    say([visit('2099-01-01', '09:00', 'Annullato')]);
    say([visit('2099-01-01', '09:00')]);
    say([visit(todayISO(), '10:30')]);
    say([visit(todayISO(), '10:00'), visit('2099-01-01', '09:00')]);
    say([visit('2020-01-01', '09:00', 'Completato')]);
    state.interventions = keep; hourNow = realHour;
    showView('jobs');
    document.querySelector('#jobs-list [data-action="edit-job"]').click();
    const modal = document.querySelector('#job-modal');
    modal.querySelector('[data-action="close-job"]').click();
    await wait(200);
    document.querySelector('#confirm-ok').click();
    await wait(600);
    seen.push(jobStatus(state.jobs[0]), modal.querySelector('.view-status').textContent);
    modal.querySelector('[data-action="reopen-job"]').click();
    await wait(600);
    seen.push(jobStatus(state.jobs[0]));
    closeModal(modal);
    return seen.join(',') + (document.querySelector('#job-status, #intervention-status') ? ' tendina' : '');
  })()`);
  const steps = derived.split(',');
  check('Stato del lavoro ricavato da solo dagli interventi',
    steps.slice(0, 6).join() === 'Da iniziare,Da iniziare,Programmato,Programmato,In corso,In corso', derived);
  check('Lavoro chiuso e riaperto dalla scheda, senza tendine',
    steps.slice(6).join() === 'Chiuso,Chiuso,Da iniziare', derived);
  await evaluate(`showView('dashboard')`);

  // Home Oggi prima dell'accettazione
  await evaluate(`showView('dashboard')`);
  await sleep(400);

  check(
    'Home Oggi: nessuna vecchia scheda numerica né riepilogo duplicato',
    await evaluate(`!document.querySelector('#view-dashboard .stats-grid, #view-dashboard .stat-card, #view-dashboard #dash-date-panel')`)
  );

  const dashboard1 = await evaluate(`({
    date: document.querySelector('#today-date').textContent.trim(),
    summary: document.querySelector('#hello-sub').textContent.trim(),
    jobs: document.querySelectorAll('#today-jobs .job').length,
    jobsText: document.querySelector('#today-jobs').textContent,
    agenda: document.querySelector('#today-agenda').textContent.trim(),
    received: document.querySelector('#today-received').textContent.replace(/\\s/g, ''),
    accepted: document.querySelector('#today-accepted-total').textContent.replace(/\\s/g, ''),
    percent: document.querySelector('#today-percent').textContent.trim()
  })`);

  const blocks = await evaluate(`(() => {
    const clear = (el) => ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(el).backgroundColor);
    const titles = [...document.querySelectorAll('#view-dashboard .panel:not([hidden]) .block-title')];
    const surface = getComputedStyle(document.querySelector('#today-money')).backgroundColor;
    return {
      icons: titles.length >= 2 && titles.every((t) => t.firstElementChild.matches('.block-icon') && t.querySelector('svg') && !clear(t.firstElementChild)),
      all: document.querySelectorAll('#view-dashboard .panel-top h3:not(.block-title)').length === 0,
      jobs: [...document.querySelectorAll('#today-jobs .job')].every((j) => getComputedStyle(j).backgroundColor === surface)
    };
  })()`);
  check('Home Oggi: ogni blocco ha la sua icona colorata e i lavori hanno lo stesso colore delle altre card',
    blocks.icons && blocks.all && blocks.jobs, JSON.stringify(blocks));
  check(
    'Home Oggi: data di oggi e saluto',
    dashboard1.date.length > 5 && dashboard1.summary.length > 5,
    JSON.stringify({ date: dashboard1.date, summary: dashboard1.summary })
  );
  check(
    'Home Oggi: lavoro aperto in Lavori aperti',
    dashboard1.jobs === 1 && dashboard1.jobsText.includes('Tapparella camera'),
    JSON.stringify({ jobs: dashboard1.jobs, text: dashboard1.jobsText })
  );
  check(
    'Home Oggi: agenda vuota e nessun incasso all\'inizio',
    dashboard1.agenda.includes('Nessun intervento') && /0,00/.test(dashboard1.received) &&
      /0,00/.test(dashboard1.accepted) && dashboard1.percent === '0%',
    JSON.stringify(dashboard1)
  );
  check(
    'Promemoria nascosto senza preventivi vecchi',
    await evaluate(`document.querySelector('#quote-reminders').hidden`)
  );

  // Promemoria: preventivo inviato da 14 giorni (inviato davvero, data vecchia solo in memoria)
  await evaluate(`(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return Store.updateQuoteStatus(state.quotes[0].id, 'Inviato').then(() => {
      state.quotes[0].date = iso;
      renderDashboard();
      return iso;
    });
  })()`);
  await sleep(300);

  const reminder = await evaluate(`({
    visible: !document.querySelector('#quote-reminders').hidden,
    text: document.querySelector('#quote-reminders').textContent,
    summary: document.querySelector('#hello-sub').textContent.trim()
  })`);

  check(
    'Promemoria preventivo in attesa da 14 giorni',
    reminder.visible && reminder.text.includes('Da sollecitare') &&
      reminder.text.includes('14 giorni') && reminder.text.includes('Mario Rossi'),
    reminder.text.replace(/\\s+/g, ' ').slice(0, 120)
  );
  check(
    'Home Oggi: la frase riassuntiva segnala il preventivo da sollecitare',
    reminder.summary.includes('1 preventivo da sollecitare'),
    reminder.summary
  );

  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  const reminderLayout = await evaluate(`(() => {
    const box = document.querySelector('#quote-reminders');
    const row = box.querySelector('.reminder-row');
    const name = row && row.querySelector('.m-name');
    const meta = row && row.querySelector('.m-meta');
    const amt = row && row.querySelector('.m-amt');
    const acts = row && row.querySelector('.reminder-actions');
    const btn = row && row.querySelector('a.btn.wa');
    if (!row || !name || !meta || !amt || !acts || !btn) return { ok: false };
    const b = box.getBoundingClientRect();
    const r = btn.getBoundingClientRect();
    const n = name.getBoundingClientRect();
    const m = meta.getBoundingClientRect();
    const t = amt.getBoundingClientRect();
    const s = acts.getBoundingClientRect();
    return {
      text: row.textContent.replace(/\\s+/g, ' ').trim(),
      boxText: box.textContent.replace(/\\s+/g, ' ').trim(),
      separate: n.bottom <= m.top + 1,
      topRow: t.left >= n.right - 1 && Math.abs(t.top - n.top) <= 2,
      bottomRow: s.top >= n.bottom - 1 && s.left >= m.right - 1,
      inside: r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1,
      metaInside: m.left >= b.left - 1 && m.right <= b.right + 1,
      full: btn.scrollWidth <= btn.clientWidth + 1,
      noApri: !/Apri/.test(row.textContent),
      opens: !!row.querySelector('button.row-title[data-action="edit-quote"]') && btn.closest('[data-action]') === null,
      btnH: Math.round(r.height),
      boxH: Math.round(b.height),
      rowH: Math.round(row.getBoundingClientRect().height),
      hasSub: !!box.querySelector('.reminder-sub'),
      noOverflow: box.scrollWidth <= box.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1
    };
  })()`);

  check(
    'Promemoria: nome e importo sopra, numero e pulsanti sotto, riga leggibile a 360',
    reminderLayout.separate && /^Mario Rossi\s/.test(reminderLayout.text) && !/RossiN\./.test(reminderLayout.text) &&
      reminderLayout.topRow && reminderLayout.bottomRow &&
      reminderLayout.inside && reminderLayout.metaInside && reminderLayout.full && reminderLayout.noApri && reminderLayout.opens &&
      reminderLayout.btnH >= 44 && reminderLayout.noOverflow,
    JSON.stringify(reminderLayout)
  );
  check(
    'Promemoria compatto: frase tolta e riquadro più basso',
    !reminderLayout.hasSub && !/Inviati da più di 7 giorni|vale la pena richiamare/.test(reminderLayout.boxText) &&
      reminderLayout.boxH <= 170 && reminderLayout.rowH <= 95,
    JSON.stringify({ boxH: reminderLayout.boxH, rowH: reminderLayout.rowH, hasSub: reminderLayout.hasSub })
  );
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(300);

  // Telefono: scorrendo in fondo, la barra non deve coprire pulsanti o schede
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  const bottomClear = await evaluate(`(() => {
    showView('dashboard');
    window.scrollTo(0, document.documentElement.scrollHeight);
    const bar = document.querySelector('.bottomnav').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('#view-dashboard button, #view-dashboard a')]
      .filter((e) => e.offsetParent !== null)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return {
          label: (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40),
          top: Math.round(r.top), bottom: Math.round(r.bottom),
          left: Math.round(r.left), right: Math.round(r.right)
        };
      })
      .filter((x) => x.bottom > bar.top && x.top < bar.bottom && x.right > bar.left && x.left < bar.right);
    return {
      scrollable: document.documentElement.scrollHeight > window.innerHeight + 20,
      buttons,
      barTop: Math.round(bar.top),
      barH: Math.round(bar.height)
    };
  })()`);
  check(
    'Telefono: in fondo la barra non copre le schede',
    bottomClear.scrollable && bottomClear.buttons.length === 0 && bottomClear.barH >= 60,
    JSON.stringify(bottomClear)
  );
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(300);

  // Accetto il preventivo
  await evaluate(`showView('quotes')`);
  await sleep(300);

  await evaluate(`document.querySelector('#quotes-list [data-action="edit-quote"]').click()`);
  await sleep(350);
  const waLink = await evaluate(`(() => {
    const link = document.querySelector('#quote-modal .modal-tools a.btn.wa');
    return link ? link.getAttribute('href') : '';
  })()`);

  check(
    'Sollecito WhatsApp sul preventivo inviato',
    waLink.startsWith('https://wa.me/39') && waLink.includes('preventivo'),
    waLink.slice(0, 80)
  );
  await evaluate(`(() => {
    document.querySelector('#quote-modal [data-action="quote-accept"]').click();
    document.querySelector('#confirm-ok').click();
    return true;
  })()`);
  await sleep(900);

  await evaluate(`showView('dashboard')`);
  await sleep(400);

  const dashboard2 = await evaluate(`({
    received: document.querySelector('#today-received').textContent.replace(/\\s/g, ''),
    accepted: document.querySelector('#today-accepted-total').textContent.replace(/\\s/g, ''),
    missing: document.querySelector('#today-missing').textContent.replace(/\\s/g, ''),
    percent: document.querySelector('#today-percent').textContent.trim(),
    reminderHidden: document.querySelector('#quote-reminders').hidden
  })`);

  check('Promemoria sparisce dopo accettazione', dashboard2.reminderHidden);
  check(
    'Home Oggi dopo accettazione: 0 incassati, 244 da incassare',
    /0,00/.test(dashboard2.received) && /244,00/.test(dashboard2.accepted) &&
      /244,00/.test(dashboard2.missing) && dashboard2.percent === '0%',
    JSON.stringify(dashboard2)
  );

  // Pagamento completo del preventivo accettato
  await evaluate(`showView('quotes')`);
  await sleep(300);
  await evaluate(`document.querySelector('#quotes-list [data-action="edit-quote"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('#quote-modal [data-action="new-payment"]').click()`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#payment-amount').value = '244';
    document.querySelector('#payment-method').value = 'Bonifico';
    document.querySelector('#payment-form').requestSubmit();
    return true;
  })()`);
  await sleep(900);

  const paymentCheck = await evaluate(`(() => {
    const q = state.quotes.find((item) => item.status === 'Accettato');
    return {
      payments: q ? quotePayments(q.id).length : 0,
      amount: q && quotePayments(q.id).length ? Number(quotePayments(q.id)[0].amount) : 0,
      modalOpen: !document.querySelector('#payment-modal').hidden
    };
  })()`);

  check(
    'Pagamento registrato sul preventivo',
    paymentCheck.payments === 1 && paymentCheck.amount === 244 && paymentCheck.modalOpen,
    JSON.stringify(paymentCheck)
  );

  await evaluate(`closeModal(document.querySelector('#payment-modal'))`);
  await evaluate(`closeModal(document.querySelector('#quote-modal'))`);
  await evaluate(`showView('dashboard')`);
  await sleep(400);

  const dashboard3 = await evaluate(`({
    received: document.querySelector('#today-received').textContent.replace(/\\s/g, ''),
    accepted: document.querySelector('#today-accepted-total').textContent.replace(/\\s/g, ''),
    missing: document.querySelector('#today-missing').textContent.replace(/\\s/g, ''),
    percent: document.querySelector('#today-percent').textContent.trim(),
    tapeWidth: document.querySelector('#today-tape-fill').style.width,
    tapeLabel: document.querySelector('#today-tape').getAttribute('aria-label')
  })`);

  check(
    'Home Oggi dopo pagamento: incassati 244, mancano 0, nastro al 100%',
    /244,00/.test(dashboard3.received) && /244,00/.test(dashboard3.accepted) &&
      /0,00/.test(dashboard3.missing) && dashboard3.percent === '100%' &&
      dashboard3.tapeWidth === '100%' && dashboard3.tapeLabel.includes('100 per cento'),
    JSON.stringify(dashboard3)
  );

  // Duplica preventivo: nasce una bozza copia e si apre il suo editor
  await evaluate(`showView('quotes')`);
  await sleep(300);
  await evaluate(`document.querySelector('#quotes-list [data-action="edit-quote"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('#quote-modal [data-action="duplicate-quote"]').click()`);
  await sleep(900);

  const duplicated = await evaluate(`({
    count: state.quotes.length,
    drafts: state.quotes.filter((q) => q.status === 'Bozza').length,
    modalOpen: !document.querySelector('#quote-modal').hidden
  })`);

  check('Preventivo duplicato come bozza', duplicated.count === 2 && duplicated.drafts === 1);
  check('Editor della copia aperto', duplicated.modalOpen);

  await evaluate(`closeModal(document.querySelector('#quote-modal'))`);
  await sleep(300);

  // Persistenza dopo ricarica
  await openPage('Page.reload', { ignoreCache: true });

  const persisted = await evaluate(`({
    app: !document.querySelector('#app').hidden,
    clients: state.clients.length,
    quotes: state.quotes.length,
    jobs: state.jobs.length,
    total: state.quotes[0] && state.quotes[0].total
  })`);

  check(
    'Dati persistono dopo ricarica',
    persisted.app && persisted.clients === 1 && persisted.quotes === 2 && persisted.jobs === 1 && persisted.total === 244
  );

  // Passo 0.8a: già entrato ma senza rete, l'app non deve sembrare vuota (DAT-8)
  const noData = await evaluate(`(async () => {
    const seen = (sel) => { const el = document.querySelector(sel); return !!el && el.offsetParent !== null; };
    const look = () => ({ app: seen('#app'), notice: seen('#load-failed'), out: seen('#btn-load-logout'),
      big: document.querySelector('#btn-load-retry').offsetHeight >= 44,
      title: document.querySelector('#load-failed-title').textContent });
    const before = state.quotes.length;
    const realError = console.error;
    console.error = () => {};
    ['clients', 'quotes', 'jobs'].forEach((key) => { state[key] = []; });
    window.__fakeFail = { table: 'quotes', op: 'select' };
    showScreen('splash');
    await enterCloud();
    const first = look();
    document.querySelector('#btn-load-retry').click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const again = look();
    window.__fakeFail = null;
    document.querySelector('#btn-load-retry').click();
    await new Promise((resolve) => setTimeout(resolve, 600));
    const back = look();
    /* Sessione scaduta che non si può rinnovare senza rete: niente password */
    const { auth } = state.supa;
    const real = auth.getSession;
    auth.getSession = async () => ({ data: { session: null }, error: { message: 'Failed to fetch' } });
    await openSession();
    const expired = look();
    auth.getSession = real;
    await openSession();
    console.error = realError;
    return { first, again, back, expired, end: look(), same: before > 0 && state.quotes.length === before };
  })()`);
  const offlineNotice = (v) => !v.app && v.notice && v.big && !v.out && v.title.startsWith('Sei offline');
  check('Senza rete: avviso fisso con Riprova, mai l’app vuota; tornata la rete ci sono tutti i dati',
    [noData.first, noData.again, noData.expired].every(offlineNotice) &&
      [noData.back, noData.end].every((v) => v.app && !v.notice) && noData.same,
    JSON.stringify(noData));

  // Sessione scaduta: Riprova ricarica la pagina, perché la libreria vera non
  // ritenta il rinnovo per un minuto. Senza rete invece risponde subito.
  const expiredNotice = await evaluate(`(async () => {
    const { auth } = state.supa;
    const real = auth.getSession;
    const user = state.user;
    const seen = () => !document.querySelector('#load-failed').hidden;
    let asked = 0;
    state.user = null;
    auth.getSession = async () => { asked += 1; return { data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Bad Gateway' } }; };
    await openSession();
    const gateway = seen() && document.querySelector('#btn-load-logout').hidden;
    localStorage.setItem('sb-prova-auth-token', '{}');
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    showScreen('splash');
    await openSession();
    const instant = seen() && asked === 1;
    window.__primaDiRiprova = true;
    await retryLoad();
    const stays = seen() && asked === 2 && window.__primaDiRiprova;
    // Il browser si crede senza rete per errore: Riprova entra lo stesso
    auth.getSession = async () => ({ data: { session: { user } }, error: null });
    await retryLoad();
    const wrongOffline = !document.querySelector('#app').hidden && !seen();
    state.user = null;
    showLoadFailed(new Error('network'));
    delete navigator.onLine;
    localStorage.removeItem('sb-prova-auth-token');
    auth.getSession = real;
    return { gateway, instant, stays, wrongOffline, user: !!user };
  })()`);
  await evaluate(`document.querySelector('#btn-load-retry').click()`);
  const reloaded = await waitForValue(`!window.__primaDiRiprova && typeof state === 'object' && !!state.user &&
    !document.querySelector('#app').hidden`, 20000);
  await sleep(500);
  check('Sessione scaduta senza rete: avviso subito, e Riprova a rete tornata fa rientrare',
    expiredNotice.gateway && expiredNotice.instant && expiredNotice.stays && expiredNotice.wrongOffline && !!reloaded,
    JSON.stringify({ ...expiredNotice, reloaded }));

  // Dati attività (profilo professionale)
  await evaluate(`showView('settings')`);
  await sleep(300);
  await evaluate(`(() => {
    document.querySelector('#business-name').value = 'Falegnameria Rossi';
    document.querySelector('#business-phone').value = '333 1234567';
    document.querySelector('#business-address').value = 'Via Roma 1, Milano';
    document.querySelector('#business-vat').value = '12345678901';
    document.querySelector('#business-email').value = 'info@falegnameria.it';
    document.querySelector('#business-default-vat').value = '10';
    document.querySelector('#business-quote-prefix').value = '2026/';
    document.querySelector('#business-form').requestSubmit();
    return true;
  })()`);
  await sleep(600);

  const profile = await evaluate(`({
    name: state.profile && state.profile.name,
    vat: state.profile && state.profile.vatNumber,
    defaultVat: state.profile && state.profile.defaultVat,
    stored: (localStorage.getItem('idesk_business_profile') || '').includes('12345678901'),
    exports: document.querySelectorAll('[data-export]').length,
    tables: document.querySelectorAll('#export-table option').length
  })`);

  check('Dati attività salvati', profile.name === 'Falegnameria Rossi' && profile.vat === '12345678901');
  check('IVA predefinita salvata', profile.defaultVat === 10, String(profile.defaultVat));
  check('Profilo salvato nel dispositivo', profile.stored);
  check('Pulsanti di esportazione presenti (4)', profile.exports === 4, String(profile.exports));
  /* Con misure e note sono 10; il nome del controllo resta */
  check('Altri 8 archivi da scaricare per Excel', profile.tables === 10, String(profile.tables));

  // Nuovo preventivo: IVA predefinita e prefisso numero
  await evaluate(`document.querySelector('[data-action="new-quote"]').click()`);
  await sleep(500);

  const quoteDefaults = await evaluate(`({
    vat: document.querySelector('#quote-lines .line-vat').value,
    number: document.querySelector('#quote-number').value
  })`);

  check('Nuova riga usa IVA predefinita 10%', quoteDefaults.vat === '10', quoteDefaults.vat);

  const qtySteps = await evaluate(`({
    lineQty: document.querySelector('#quote-lines .line-qty').step,
    linePrice: document.querySelector('#quote-lines .line-price').step,
    materialQty: document.querySelector('#material-quantity').step,
    movementQty: document.querySelector('#movement-quantity').step,
    paymentAmount: document.querySelector('#payment-amount').step
  })`);
  check(
    'Pulsante +: quantità a scatti di 1, importi a centesimi',
    qtySteps.lineQty === '1' && qtySteps.materialQty === '1' && qtySteps.movementQty === '1' &&
      qtySteps.linePrice === '0.01' && qtySteps.paymentAmount === '0.01',
    JSON.stringify(qtySteps)
  );
  check('Numero preventivo usa il prefisso', quoteDefaults.number === '2026/001', quoteDefaults.number);

  await evaluate(`closeModal(document.querySelector('#quote-modal'))`);
  await sleep(300);

  // Logo attività nel profilo (preparato dal test come immagine minuscola)
  await evaluate(`(async () => {
    state.profile.logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    await saveBusinessProfile(state.profile);
    return true;
  })()`);
  await sleep(600);

  const logoCheck = await evaluate(`({
    logo: (state.profile.logo || '').startsWith('data:image/png'),
    preview: document.querySelector('#business-logo-preview').src.startsWith('data:image/')
  })`);

  check('Logo attività salvato nel profilo', logoCheck.logo && logoCheck.preview);

  // Il logo non viaggia più con l'accesso: bloccava le foto (segnalazione del 26 dicembre 2026)
  const logoMove = await evaluate(`(async () => {
    const out = {};
    const auth = state.supa.auth;
    const inMeta = async () => (await auth.getUser()).data.user.user_metadata.business_profile;
    const logo = state.profile.logo;
    const other = 'data:image/png;base64,QUJD';
    /* I guasti simulati qui sotto si annotano: devono essere solo quei due */
    const realError = console.error;
    const noted = [];
    console.error = (err) => { noted.push(String(err && err.message)); };
    const name = state.profile.name;
    try {
      out.fuori = logo.startsWith('data:image/') && (await inMeta()).logo === '' && await Store.loadLogo() === logo;
      /* Account di prima: logo dentro l'accesso. Se la copia fallisce resta lì */
      await auth.updateUser({ data: { business_profile: { ...state.profile, logo: other } } });
      const old = (await auth.getUser()).data.user.user_metadata;
      window.__fakeFail = { table: 'business_logos', op: 'update' };
      out.nonSiPerde = await moveLogo(old).then(() => false, () => true) && (await inMeta()).logo === other;
      window.__fakeFail = null;
      await moveLogo(old);
      out.spostato = (await inMeta()).logo === '' && (await inMeta()).name === name && await Store.loadLogo() === other && state.profile.logo === other;
      /* Un dispositivo con i dati vecchi non rimette il logo di prima */
      await saveBusinessProfile({ ...state.profile, logo });
      await moveLogo(old);
      out.vecchioNonVince = await Store.loadLogo() === logo && state.profile.logo === logo;
      /* Salvare il resto non tocca il logo, toglierlo lo toglie */
      window.__fakeCalls = [];
      await saveBusinessProfile({ ...state.profile });
      out.soloSeCambia = !window.__fakeCalls.some((c) => c.includes('business_logos'));
      await saveBusinessProfile({ ...state.profile, logo: '' });
      out.togli = await Store.loadLogo() === '';
      await saveBusinessProfile({ ...state.profile, logo });
      out.rimesso = await Store.loadLogo() === logo;
      /* Accesso ancora pesante: si rinnova all'ingresso, dopo un salvataggio e prima di una foto */
      const session = auth.getSession;
      auth.getSession = async () => ({ data: { session: { access_token: 'x'.repeat(40000) } }, error: null });
      const count = async (fn) => { const from = window.__fakeRefresh || 0; await fn(); await new Promise((r) => setTimeout(r, 50)); return (window.__fakeRefresh || 0) - from; };
      const now = (await auth.getUser()).data.user.user_metadata;
      out.siRinnova = await count(() => moveLogo(now)) === 1 && await count(() => saveBusinessProfile({ ...state.profile })) === 1 &&
        await count(() => Store.addMedia({}, {}).catch(() => 0)) === 1;
      auth.getSession = session;
      /* Il logo che non risponde non tiene fermo l'ingresso, e intanto si vede quello del dispositivo */
      const load = Store.loadLogo;
      let answer = null;
      Store.loadLogo = () => new Promise((resolve) => { answer = resolve; });
      state.user = (await auth.getUser()).data.user;
      const start = Date.now();
      await enterCloud();
      out.entraSubito = Date.now() - start < 6000 && !document.querySelector('#app').hidden && state.profile.logo === logo;
      /* Salva intanto l'attività: la risposta lenta non rimette i dati di prima */
      await saveBusinessProfile({ ...state.profile, phone: '02 777' });
      answer(other);
      await new Promise((r) => setTimeout(r, 100));
      out.lentoNonVince = state.profile.phone === '02 777' && state.profile.logo === logo;
      Store.loadLogo = load;
      out.intatto = await Store.loadLogo() === logo;
      const reading = Store.loadLogo();
      out.leggereNonEScrivere = !Store.isWriting();
      await reading;
      /* Salvo mentre lo spostamento sta scrivendo: vince quello che ho salvato io */
      const write = auth.updateUser;
      await auth.updateUser({ data: { business_profile: { ...state.profile, phone: '02 111', logo: other } } });
      let go = null;
      let first = true;
      auth.updateUser = async (values) => {
        if (first) { first = false; await new Promise((resolve) => { go = resolve; }); }
        return write(values);
      };
      const moving = moveLogo((await auth.getUser()).data.user.user_metadata);
      for (let i = 0; i < 40 && !go; i += 1) await new Promise((r) => setTimeout(r, 25));
      const mine = saveBusinessProfile({ ...state.profile, phone: '02 999', logo });
      await new Promise((r) => setTimeout(r, 100));
      go();
      await Promise.all([moving, mine]);
      auth.updateUser = write;
      out.vinceIlMio = (await inMeta()).phone === '02 999' && await Store.loadLogo() === logo && state.profile.phone === '02 999';
      /* Cambia account mentre si scrive: il logo resta del primo */
      const me = state.user;
      await state.supa.from('business_logos').delete().eq('user_id', me.id);
      const saving = Store.saveLogo(logo);
      state.user = { ...me, id: 'un-altro' };
      await saving;
      state.user = me;
      out.nonFinisceAdAltri = await Store.loadLogo() === logo && !JSON.parse(localStorage.getItem('idesk_fake_supabase_v1')).tables.business_logos.some((r) => r.user_id === 'un-altro');
      /* Spostamento fallito all'ingresso: la foto lo riprova */
      await auth.updateUser({ data: { business_profile: { ...state.profile, logo } } });
      state.user = (await auth.getUser()).data.user;
      window.__fakeFail = { table: 'business_logos', op: 'update' };
      await enterCloud();
      window.__fakeFail = null;
      const stuck = (await inMeta()).logo === logo;
      await Store.addMedia({}, {}).catch(() => 0);
      out.laFotoRiprova = stuck && (await inMeta()).logo === '';
      state.user = (await auth.getUser()).data.user;
      /* Su un altro account il logo del dispositivo non si vede */
      Store.loadLogo = async () => { throw new Error('Failed to fetch'); };
      localStorage.setItem(LS.logoOwner, 'altro');
      await enterCloud();
      out.nonDiAltri = state.profile.logo === '';
      Store.loadLogo = load;
      await enterCloud();
      out.torna = state.profile.logo === logo;
      out.soloIGuasti = noted.join() === 'Failed to fetch,Failed to fetch';
    } catch (err) { out.errore = String(err && err.stack || err); }
    window.__fakeFail = null;
    console.error = realError;
    showView('settings');
    return out;
  })()`);
  check('Logo fuori dai dati dell’accesso: si sposta da solo e non si perde',
    Object.values(logoMove).every((v) => v === true), JSON.stringify(logoMove));

  const onboardingProgress = await evaluate(
    `document.querySelectorAll('#onboarding-box .onboarding-list li.done').length`
  );

  check('Checklist primi passi aggiornata (3 passi su 4)', onboardingProgress === 3, String(onboardingProgress));

  // Rubrica clienti: elenco alfabetico; toccando un nome compaiono le azioni
  await evaluate(`showView('clients')`);
  await sleep(300);
  const book = await evaluate(`(() => {
    const items = [...document.querySelectorAll('#clients-list .c-item')];
    const li = items[0];
    const box = li.getBoundingClientRect();
    const quick = [...li.querySelectorAll('.c-quick .btn')];
    const last = quick[quick.length - 1].getBoundingClientRect();
    /* Si toccano davvero: niente li copre */
    const onTop = quick.map((b) => { const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.contains(hit) || (hit ? hit.id + '.' + (hit.className.baseVal ?? hit.className) : 'fuori ' + Math.round(r.top) + ' di ' + innerHeight); });
    const phones = state.clients[0].phones;
    const oldPhone = state.clients[0].phone;
    Object.assign(state.clients[0], { phones: [], phone: '' });
    renderClients();
    const off = [...document.querySelectorAll('#clients-list .c-quick .btn')].map((b) => b.disabled);
    Object.assign(state.clients[0], { phones, phone: oldPhone });
    renderClients();
    return {
      rows: items.length,
      call: (quick[0].getAttribute('href') || '').startsWith('tel:'),
      wa: (quick[1].getAttribute('href') || '').includes('wa.me'),
      only: li.querySelectorAll('button, a').length === 3 && quick.length === 2,
      right: box.right - last.right < 24,
      onTop,
      off
    };
  })()`);
  check(
    'Rubrica clienti: una card per cliente, solo Chiama e WhatsApp fissi a destra, spenti senza telefono',
    book.rows === 1 && book.call && book.wa && book.only && book.right && book.onTop.every((x) => x === true) && JSON.stringify(book.off) === '[true,true]',
    JSON.stringify(book)
  );

  // Scheda cliente: si apre toccando la card
  await evaluate(`document.querySelector('#clients-list .c-main').click()`);
  await sleep(400);

  const clientDetail = await evaluate(`({
    view: state.view,
    visible: !document.querySelector('#view-client-detail').hidden,
    hasClient: document.querySelector('#client-detail-content').textContent.includes('Mario Rossi'),
    hasQuotes: document.querySelector('#client-detail-content').textContent.includes('Preventivi')
  })`);

  check(
    'Scheda cliente con dati e storico',
    clientDetail.view === 'client-detail' && clientDetail.visible && clientDetail.hasClient && clientDetail.hasQuotes
  );

  // Appartamento con una via che non è nell'elenco: si salva solo dopo la conferma
  await evaluate(`document.querySelector('[data-action="new-apartment-for-client"]').click()`);
  await sleep(400);
  const manualApartment = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const before = state.apartments.length;
    const out = {};
    const refused = async (parts) => {
      writeAddress('apt', parts);
      __save('#apartment-form');
      await wait(50);
      return q('#confirm-modal').hidden && !q('#apartment-modal').hidden && state.apartments.length === before;
    };
    q('#apt-label').value = 'Casa Via Roma';
    out.noRoad = await refused({ number: '1', city: 'Milano' });
    out.noNumber = await refused({ address: 'Via Roma', city: 'Milano' });
    out.badNumber = await refused({ address: 'Via Roma', number: 'primo', city: 'Milano' });
    out.noCity = await refused({ address: 'Via Roma', number: '1' });
    out.badPostal = await refused({ address: 'Via Roma', number: '1', city: 'Milano', postal: '201' });
    writeAddress('apt', { address: 'Via Roma', number: '1', city: 'Milano', postal: '20121' });
    __save('#apartment-form');
    out.asked = !q('#confirm-modal').hidden && q('#confirm-message').textContent.includes('Via Roma, 1, 20121 Milano') && q('#confirm-ok').textContent === 'Usa lo stesso';
    q('#confirm-cancel').click();
    await wait(300);
    out.cancel = !q('#apartment-modal').hidden && state.apartments.length === before;
    __save('#apartment-form');
    q('#confirm-ok').click();
    await wait(700);
    out.saved = state.apartments.length === before + 1 && state.apartments[0].address === 'Via Roma, 1' && state.apartments[0].source === 'manual';
    out.label = q('#apt-label').compareDocumentPosition(q('#apt-address')) === Node.DOCUMENT_POSITION_PRECEDING && q('label[for="apt-label"]').textContent === 'Etichetta appartamento';
    out.noBadge = !/verificat/i.test(document.body.textContent);
    return out;
  })()`);
  check('Indirizzo incompleto non salvato: servono via, civico valido, città e CAP di 5 cifre',
    ['noRoad', 'noNumber', 'badNumber', 'noCity', 'badPostal'].every((k) => manualApartment[k] === true), JSON.stringify(manualApartment));
  check('Indirizzo fuori dall’elenco: si salva solo dopo la conferma',
    Object.values(manualApartment).every((v) => v === true), JSON.stringify(manualApartment));

  // Ricerca automatica mentre si scrive (Photon simulato): nessun pulsante,
  // il civico sta nella sua casella, le risposte in ritardo si scartano
  const addressSearch = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    window.__origFetch = window.fetch;
    const asked = [];
    const feature = (props) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [9.19, 45.4642] }, properties: { countrycode: 'IT', ...props } });
    let answer = [];
    let slow = 0;
    window.fetch = async (url, options) => {
      if (!String(url).startsWith(PHOTON_SEARCH_URL)) return window.__origFetch(url, options);
      asked.push(decodeURIComponent(String(url).split('q=')[1].split('&')[0]));
      const now = answer;
      if (slow) await wait(slow);
      if (now === 'errore') throw new TypeError('Failed to fetch');
      return { ok: true, json: async () => ({ features: now }) };
    };
    const type = async (sel, text, pause) => { q(sel).value = text; q(sel).dispatchEvent(new Event('input', { bubbles: true })); await wait(pause === undefined ? 550 : pause); };
    const hits = (sel) => [...document.querySelectorAll(sel + ' .apt-result')].map((b) => b.textContent);
    window.__closeSearch = () => { window.fetch = window.__origFetch; };
    window.__setAnswer = (value) => { answer = value; };
    window.__typeAddress = type;
    window.__feature = feature;

    q('[data-action="edit-apartment"]').click();
    await wait(200);
    out.opened = JSON.stringify(readAddress('apt')) === JSON.stringify({ address: 'Via Roma', number: '1', city: 'Milano', postal: '20121' });
    answer = [feature({ name: 'Via Roma', city: 'Milano', postcode: '20121' }), feature({ street: 'Via Roma', housenumber: '14', city: 'Milano', postcode: '20121' }),
      feature({ name: 'Via Roma', city: 'Koper', countrycode: 'SI' }), feature({ type: 'house', name: 'Bar Roma', city: 'Milano' }), feature({ street: '<b>Via Roma</b>', housenumber: '12/b', city: 'Monza', postcode: '20900' })];
    await type('#apt-address', 'Via', 550);
    out.short = asked.length === 0;
    await type('#apt-address', 'Via Rom', 50);
    await type('#apt-address', 'Via Roma Milano');
    out.once = asked.length === 1 && asked[0] === 'Via Roma Milano';
    const list = hits('#apt-suggestions');
    out.list = list.length === 2 && list[0].trim() === 'Via Roma 20121 Milano' && list[1].startsWith('<b>Via Roma</b>');
    /* Il civico della mappa non sostituisce mai quello scritto */
    q('#apt-number').value = '12/B';
    q('#apt-suggestions .apt-result').click();
    out.number = JSON.stringify(readAddress('apt')) === JSON.stringify({ address: 'Via Roma', number: '12/B', city: 'Milano', postal: '20121' });
    out.fromList = addressFromList('apt') && await checkAddress('apt');
    q('#apt-city').value = 'Milan';
    out.changed = !addressFromList('apt');
    /* L'elenco di prima sparisce alla prima lettera */
    q('#apt-city').value = '';
    answer = [feature({ name: 'Via Roma', city: 'Lodi' })];
    await type('#apt-address', 'Via Roma Lodi');
    out.stale = hits('#apt-suggestions').length === 1;
    await type('#apt-address', 'Via Romagna Lodi', 20);
    out.stale = out.stale && hits('#apt-suggestions').length === 0;
    answer = [feature({ name: 'Via Roma', city: 'Pavia di Udine', county: 'Udine' }), feature({ name: 'Via Roma', city: 'Siziano', county: 'Pavia' }), feature({ name: 'Via Roma', city: 'Pavia', county: 'Pavia' })];
    await type('#apt-address', 'via roma pavia');
    out.order2 = hits('#apt-suggestions')[0].trim() === 'Via Roma Pavia';
    /* La città del suo campo entra nella domanda; un altro comune svuota il CAP vecchio */
    q('#apt-city').value = 'Lodi';
    q('#apt-postal').value = '26900';
    asked.length = 0;
    answer = [feature({ name: 'Via Roma', city: 'Torino' })];
    await type('#apt-address', 'via roma');
    out.cityAsked = asked[0] === 'via roma Lodi';
    q('#apt-suggestions .apt-result').click();
    out.postal = q('#apt-city').value === 'Torino' && q('#apt-postal').value === '';
    /* Finestra chiusa: nessuna domanda parte più */
    asked.length = 0;
    q('#apt-address').value = 'via chiusa';
    q('#apt-address').dispatchEvent(new Event('input', { bubbles: true }));
    closeModal(q('#apartment-modal'));
    await wait(700);
    out.stopped = asked.length === 0;
    openApartmentModal(null, state.clients[0].id);
    out.empty0 = Object.values(readAddress('apt')).every((v) => v === '') && !addressFromList('apt');
    out.town = otherTown('via roma pavia', 'Pavia di Udine') > 0 && otherTown('via roma pavia', 'Pavia') === 0;
    out.closed = hits('#apt-suggestions').length === 0;
    /* Prima la via giusta; con un civico che la mappa non ha si richiede senza numeri */
    answer = [feature({ street: 'Vico di Mezzagalera', housenumber: '5', city: 'Genova' }), feature({ name: 'Vico di San Donato', city: 'Genova' })];
    await type('#apt-address', 'vico san donato genova');
    out.order = hits('#apt-suggestions')[0].startsWith('Vico di San Donato');
    answer = [feature({ street: 'Vico di Mezzagalera', housenumber: '5', city: 'Genova' })];
    asked.length = 0;
    await type('#apt-address', 'vico san donato 5/a genova');
    out.again = asked.join('|') === 'vico san donato 5/a genova|vico san donato genova';
    /* Risposta lenta di un testo vecchio */
    answer = [feature({ name: 'Via Vecchia', city: 'Lodi' })];
    slow = 1200;
    await type('#apt-address', 'Via Vecchia', 450);
    slow = 0;
    answer = [feature({ name: 'Via Nuova', city: 'Lodi' })];
    await type('#apt-address', 'Via Nuova');
    out.late = hits('#apt-suggestions').join().startsWith('Via Nuova');
    await wait(1000);
    out.late = out.late && hits('#apt-suggestions').join().startsWith('Via Nuova');
    const consoleError = console.error;
    console.error = () => {};
    answer = 'errore';
    await type('#apt-address', 'Via Senza Rete');
    console.error = consoleError;
    out.offline = q('#apt-suggestions').textContent.includes('a mano') && q('#apt-address').value === 'Via Senza Rete';
    answer = [];
    await type('#apt-address', 'Via Inesistente');
    out.empty = q('#apt-suggestions').textContent.includes('Nessuna via');
    closeModal(q('#apartment-modal'));
    return out;
  })()`);
  check('Indirizzi: vie vere mentre si scrive, civico nella sua casella, risposte vecchie scartate, senza rete si scrive a mano',
    Object.values(addressSearch).every((v) => v === true), JSON.stringify(addressSearch));

  const addressParts = await evaluate(`(() => {
    /* Salvato e riaperto: ogni parte torna nella sua casella */
    const wrong = [];
    for (const [address, number] of [['Via Roma', '12'], ['Via 25 Aprile', '25'], ['Via dei 1000', '5'], ['Via Lorenzo Lotto', '12-14'], ['Via della Scala', '12 scala A'], ['Località 7 Fratelli', 'snc'], ['Strada Statale 16', 'km 3,5'], ['Via Roma', '12, int. 3'], ['Via Roma', '12 p. 2']]) {
      const back = splitRoad(joinRoad({ address, number }));
      const whole = splitClientAddress(joinClientAddress({ address, number, city: "L'Aquila", postal: '67100' }));
      const noPostal = splitClientAddress(joinClientAddress({ address, number, city: 'Reggio Emilia', postal: '' }));
      if ([back, whole, noPostal].some((p) => p.address !== address || p.number !== number) || whole.city !== "L'Aquila" || whole.postal !== '67100' || noPostal.city !== 'Reggio Emilia' || noPostal.postal) wrong.push(address + ' ' + number);
    }
    for (const [text, address, number] of [['Via Roma 12', 'Via Roma', '12'], ['Via dei 1000', 'Via dei 1000', ''], ['Via 25 Aprile', 'Via 25 Aprile', ''], ['Via Roma, snc', 'Via Roma', 'snc'], ['Via Roma', 'Via Roma', ''], ['Via Roma 12, scala B', 'Via Roma 12, scala B', ''], ['', '', '']]) {
      const p = splitClientAddress(text);
      if (p.address !== address || p.number !== number || p.city) wrong.push('vecchio ' + text);
    }
    return wrong.join(' | ');
  })()`);
  check('Indirizzo salvato e riaperto: via, civico, città e CAP tornano ognuno nella sua casella', addressParts === '', String(addressParts));

  // Scelto dall'elenco: nessuna domanda. Senza modifiche l'indirizzo vecchio resta identico
  const listApartment = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const id = state.apartments[0].id;
    openApartmentModal(apartmentById(id));
    window.__setAnswer([window.__feature({ name: 'Via Roma', city: 'Milano', postcode: '20121' })]);
    await window.__typeAddress('#apt-address', 'Via Roma');
    q('#apt-suggestions .apt-result').click();
    q('#apt-number').value = '12';
    __save('#apartment-form');
    out.noQuestion = q('#confirm-modal').hidden;
    await wait(500);
    out.saved = q('#apartment-modal').hidden && apartmentById(id).address === 'Via Roma, 12' && apartmentById(id).city === 'Milano' && apartmentById(id).source === 'online';
    const old = { ...apartmentById(id), address: 'Via Vecchia 7', city: '', postal_code: '' };
    state.apartments = state.apartments.map((a) => (a.id === id ? old : a));
    openApartmentModal(old);
    out.split = q('#apt-address').value === 'Via Vecchia' && q('#apt-number').value === '7';
    q('#apt-notes').value = 'solo la nota';
    __save('#apartment-form');
    out.noQuestion2 = q('#confirm-modal').hidden;
    await wait(500);
    out.kept = apartmentById(id).address === 'Via Vecchia 7' && apartmentById(id).notes === 'solo la nota';
    openApartmentModal(apartmentById(id));
    writeAddress('apt', { address: 'Via Roma', number: '1', city: 'Milano', postal: '20121' });
    __save('#apartment-form');
    q('#confirm-ok').click();
    await wait(500);
    return out;
  })()`);
  const roadChanged = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const wrong = [];
    const base = { ...state.apartments[0], city: 'Milano', postal_code: '20121' };
    /* [salvato, scritto, via toccata, civico atteso: vuoto = va riscritto] */
    for (const [saved, typed, road, want] of [['Via Roma, 12', 'Via Verdi 5 Milano', 'Via Verdi', ''], ['Via Roma, 12', 'Via Roma 15', 'Via Roma', ''], ['Via Roma, 12', 'Via Verdi', 'Via Verdi', ''],
      ['Via Roma 12 int 3', 'Via Roma 12 int', 'Via Roma', ''], ['Strada Statale 16', 'Strada Statale', 'Strada Statale 16', ''], ['Via Roma, 12', 'Via Rom', 'Via Roma', '12']]) {
      openApartmentModal({ ...base, address: saved });
      window.__setAnswer([window.__feature({ name: road, city: 'Milano', postcode: '20121' })]);
      await window.__typeAddress('#apt-address', typed);
      q('#apt-suggestions .apt-result').click();
      __save('#apartment-form');
      await wait(50);
      if (want ? q('#apt-number').value !== want : q('#apt-number').value !== '' || q('#apartment-modal').hidden) wrong.push(saved + ' > ' + road + ': ' + q('#apt-number').value);
      await wait(want ? 500 : 0);
      closeModal(q('#apartment-modal'));
    }
    openApartmentModal(apartmentById(base.id));
    writeAddress('apt', { address: 'Via Roma', number: '1', city: 'Milano', postal: '20121' });
    __save('#apartment-form');
    if (!q('#confirm-modal').hidden) q('#confirm-ok').click();
    await wait(500);
    return wrong.join(' | ');
  })()`);
  check('Cambiando via il civico di prima non resta: va riscritto', roadChanged === '', String(roadChanged));
  check('Via scelta dall’elenco salvata senza domande; un indirizzo vecchio non cambia se non lo si tocca',
    Object.values(listApartment).every((v) => v === true), JSON.stringify(listApartment));

  // Archivio foto (passo 0.7b): riduzione, caricamento, errori, backup, pulizia
  const mediaFiles = await evaluate(`(async () => {
    const out = {};
    const files = window.__fakeFiles;
    const picture = (w, h) => new Promise((resolve) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').fillRect(0, 0, w / 2, h / 2);
      c.toBlob((b) => resolve(b), 'image/png');
    });
    const sizeOf = async (blob) => { const b = await createImageBitmap(blob); return b.width + 'x' + b.height; };
    const fails = async (work) => { try { await work(); return false; } catch (err) { return true; } };
    const big = await picture(4000, 3000);
    const ready = await prepareMedia(big);
    out.big = await sizeOf(ready.blob) === '1600x1200' && await sizeOf(ready.thumb) === '320x240' && ready.width === 1600 && ready.height === 1200 && ready.blob.type === 'image/jpeg';
    const tall = await prepareMedia(await picture(200, 600));
    out.small = await sizeOf(tall.blob) === '200x600' && await sizeOf(tall.thumb) === '107x320';
    out.wrong = await fails(() => prepareMedia(new Blob(['x'], { type: 'text/plain' }))) && await fails(() => prepareMedia(new Blob(['x'], { type: 'image/png' })));
    const consoleError = console.error;
    console.error = () => {};
    const rowsNow = async () => (await state.supa.from('media').select('*')).data.length;
    /* Interrotto alla foto, alla miniatura o alla riga: niente resta */
    window.__fakeFail = { table: 'storage', op: 'upload' };
    out.stop1 = await fails(() => uploadMedia(big)) && files.size === 0 && await rowsNow() === 0;
    window.__fakeFail = { table: 'storage', op: 'upload', skip: 1 };
    out.stop2 = await fails(() => uploadMedia(big)) && files.size === 0 && await rowsNow() === 0;
    window.__fakeFail = { table: 'media', op: 'insert' };
    out.stop3 = await fails(() => uploadMedia(big)) && files.size === 0 && state.media.length === 0;
    /* Riga scritta ma risposta persa: si tolgono riga e file, e se la rete non
       torna restano tutti e due */
    window.__fakeFail = { table: 'media', op: 'insert', after: true };
    out.lost = await fails(() => uploadMedia(big)) && files.size === 0 && await rowsNow() === 0;
    window.__fakeFail = null;
    const job = await Store.saveRow('jobs', { title: 'Foto', client_id: state.clients[0].id, apartment_id: state.apartments[0].id, status: 'Da iniziare' });
    const visit = await Store.saveRow('interventions', { job_id: job.id, title: 'Posa', date: '2031-05-05', all_day: true, status: 'Programmato' });
    const row = await uploadMedia(big, { job_id: job.id, intervention_id: visit.id, phase: 'prima', caption: ' Porta ' });
    const pdf = await uploadMedia(new Blob(['%PDF-1.4 prova'], { type: 'application/pdf' }), { job_id: job.id, kind: 'documento' });
    out.saved = state.media.length === 2 && files.size === 3 && row.storage_path === state.user.id + '/jobs/' + job.id + '/' + row.id + '.jpg' && row.phase === 'prima' && row.caption === 'Porta' && row.size === files.get(row.storage_path).size;
    out.pdf = pdf.thumb_path === '' && pdf.kind === 'documento' && pdf.storage_path.endsWith('.pdf');
    /* Indirizzi temporanei: una richiesta sola, poi la copia */
    window.__fakeCalls = [];
    const urls = await mediaUrls([row, pdf, { id: 'x', storage_path: 'manca', thumb_path: '' }], true);
    await mediaUrls([row, pdf], true);
    out.urls = urls.size === 2 && urls.get(row.id).includes('-mini.jpg') && window.__fakeCalls.filter((c) => c === 'sign storage').length === 1;
    /* Backup e ritorno: stesso file, collegamento al lavoro nuovo */
    const { rows, failed } = await mediaForBackup(state.media);
    const text = JSON.stringify(buildBackupJson(null, { jobs: [job], interventions: [visit], media: rows }));
    const known = new Set(state.jobs.map((j) => j.id));
    const counts = await importBackupData(JSON.parse(text));
    const newJob = state.jobs.find((j) => !known.has(j.id));
    const newVisit = state.interventions.find((i) => i.job_id === newJob.id);
    const back = state.media.find((m) => m.job_id === newJob.id && m.mime === 'image/jpeg');
    out.backup = failed === 0 && counts.media === 2 && counts.mediaMissing === 0 && back.caption === 'Porta' && back.phase === 'prima' && !!newVisit && back.intervention_id === newVisit.id && newVisit.id !== visit.id && back.id !== row.id &&
      await blobToDataUrl(files.get(back.storage_path)) === await blobToDataUrl(files.get(row.storage_path));
    window.__fakeFail = { table: 'storage', op: 'download' };
    const partial = await mediaForBackup(state.media);
    window.__fakeFail = null;
    out.partial = partial.failed === 4 && partial.rows.length === 4;
    /* Troppe foto per un file: escono le prime, i dati ci sono tutti */
    const few = await mediaForBackup(state.media, state.media[0].size + 1);
    out.limit = few.left > 0 && few.rows.length === 4 && few.rows.filter((r) => r.file).length === 4 - few.left;
    const realDownload = downloadFile;
    const realText = JSON.stringify;
    let backupText = '';
    downloadFile = (name, content) => { backupText = content; };
    JSON.stringify = (value, ...more) => { if (value && value.media && value.media.some((r) => r.file)) throw new RangeError('Invalid string length'); return realText(value, ...more); };
    await exportData('json');
    JSON.stringify = realText;
    downloadFile = realDownload;
    out.always = JSON.parse(backupText || '{"clients":[]}').clients.length === state.clients.length && document.querySelector('#toasts').textContent.includes('troppi per un file solo');
    out.badFile = dataUrlToBlob('data:text/html;base64,AAAA') === null && dataUrlToBlob('') === null;
    /* Eliminare: se il file non si toglie la riga resta */
    window.__fakeFail = { table: 'storage', op: 'remove' };
    out.keep = await fails(() => Store.deleteMedia(row.id)) && state.media.some((m) => m.id === row.id);
    window.__fakeFail = null;
    await Store.deleteMedia(row.id);
    out.removed = !state.media.some((m) => m.id === row.id) && !files.has(row.storage_path) && !files.has(row.thumb_path);
    await Store.deleteJob(newJob.id);
    await Store.deleteClient(newJob.client_id);
    out.unlinked = state.media.filter((m) => m.job_id === null).length === 2;
    /* Pulizia prima di eliminare l'account: anche i file senza riga, oltre i 100 */
    for (let i = 0; i < 130; i += 1) files.set(state.user.id + '/jobs/molti/' + i + '.jpg', new Blob(['x']));
    files.set('altro-utente/jobs/a/1.jpg', new Blob(['x']));
    const mine = files.size - 1;
    out.all = await Store.deleteAllFiles() === mine && files.size === 1;
    files.clear();
    /* Account: se i file non si tolgono, l'account resta */
    const real = [window.askConfirm, state.supa.rpc];
    let asked = 0;
    askConfirm = async () => true;
    state.supa.rpc = async () => { asked += 1; return { error: { message: 'fermo' } }; };
    window.__fakeFail = { table: 'storage', op: 'list' };
    await deleteAccount();
    window.__fakeFail = null;
    out.account = asked === 0 && !!state.user;
    for (let i = 0; i < 130; i += 1) files.set(state.user.id + '/jobs/molti/' + i + '.jpg', new Blob(['x']));
    window.__fakeFail = { table: 'storage', op: 'remove', skip: 1 };
    await deleteAccount();
    window.__fakeFail = null;
    out.halfway = asked === 0 && !!state.user && files.size === 30 && document.querySelector('#toasts').textContent.includes('100 foto o documenti sono già stati eliminati');
    state.supa.rpc = async () => ({ error: { message: 'Could not find the function' } });
    await deleteAccount();
    out.noFunction = !!state.user && files.size === 0 && document.querySelector('#toasts').textContent.includes('foto e documenti sono stati eliminati, gli altri dati no');
    [askConfirm, state.supa.rpc] = real;
    console.error = consoleError;
    for (const m of [...state.media]) await Store.deleteMedia(m.id);
    await Store.deleteJob(job.id);
    out.clean = state.media.length === 0;
    return out;
  })()`);
  check('Archivio foto: ridotte a 1600 e 320, caricamento interrotto senza righe a metà, backup, eliminazione',
    Object.values(mediaFiles).every((v) => v === true), JSON.stringify(mediaFiles));

  // Righe con campi diversi: nel database vero quello che manca diventa NULL
  const uneven = await evaluate(`(() => {
    const data = buildSampleData(new Date());
    const fields = (row) => Object.keys(row).sort().join();
    return SAMPLE_TABLE_KEYS.filter((key) => new Set(data[key].map(fields)).size !== 1).join(', ');
  })()`);
  check('Dati di esempio: in ogni tabella tutte le righe hanno gli stessi campi', uneven === '', uneven);

  // Piano e interno facoltativi (25 dicembre 2026)
  const insideFields = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const id = state.apartments[0].id;
    const row = () => state.apartments.find((a) => a.id === id);
    const save = async (floor, unit) => {
      openApartmentModal(row());
      q('#apt-floor').value = floor;
      q('#apt-unit').value = unit;
      __save('#apartment-form');
      await wait(500);
    };
    const out = { empty: row().floor === '' && row().unit === '' && apartmentInside(row()) === '' };
    await save(' 3 ', '5 <b>');
    await Store.loadAll();
    out.saved = row().floor === '3' && row().unit === '5 <b>' && row().address === 'Via Roma, 1';
    openApartmentModal(row());
    out.again = q('#apt-floor').value === '3' && q('#apt-unit').value === '5 <b>';
    closeModal(q('#apartment-modal'));
    out.words = apartmentInside({ floor: 'piano terra', unit: 'int. B' }) === 'piano terra, int. B' && apartmentInside({ floor: 'terra' }) === 'piano terra';
    out.client = q('#view-client-detail').textContent.includes('piano 3, interno 5 <b>') && !q('#view-client-detail .apt-row b');
    const jobs = state.jobs;
    state.jobs = [{ id: 'jx', title: 'L', client_id: row().client_id, apartment_id: id, status: 'Da iniziare' }];
    const place = interventionPlace({ job_id: 'jx' });
    out.map = place.where.includes('piano 3, interno 5') && !mapHref(place.address).includes('interno');
    openJobModal(state.jobs[0]);
    out.job = q('#job-modal').textContent.includes('piano 3, interno 5');
    closeModal(q('#job-modal'));
    state.jobs = jobs;
    out.file = ROW_BUILDERS.apartments({ client_id: 'c', address: 'x' }).floor === '' && ROW_BUILDERS.apartments({ floor: 'y'.repeat(30) }).floor.length === 20;
    await save('', '');
    out.cleared = row().unit === '';
    /* Cliente nuovo: i due campi compaiono solo se si salva anche l'appartamento */
    openClientModal(null);
    out.hidden = q('#client-home-inside').hidden;
    q('#client-home').click();
    out.shown = !q('#client-home-inside').hidden;
    const real = [Store.saveClient, Store.saveApartment];
    let home = null;
    Store.saveClient = async () => ({ id: 'nuovo' });
    Store.saveApartment = async (a) => { home = a; return a; };
    q('#client-name').value = 'Con interno';
    writeAddress('client', { address: 'Via Uno', number: '1', city: 'Milano' });
    q('#client-floor').value = '2';
    q('#client-unit').value = '7';
    __save('#client-form');
    q('#confirm-ok').click();
    await wait(300);
    [Store.saveClient, Store.saveApartment] = real;
    out.home = !!home && home.floor === '2' && home.unit === '7' && home.client_id === 'nuovo';
    return out;
  })()`);
  check('Piano e interno: facoltativi, salvati, visibili e fuori dal link della mappa',
    Object.values(insideFields).every((v) => v === true), JSON.stringify(insideFields));

  // Passo 1.3: stato del preventivo solo con i passaggi
  const quoteSteps = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const real = [window.open, askConfirm, Store.updateQuoteStatus];
    const opened = [];
    let asked = [];
    let answer = true;
    window.open = (href) => { opened.push(href); };
    askConfirm = async (o) => { asked.push(o.title); return answer; };
    const client = await Store.saveRow('clients', { name: 'Passi', phones: ['333 444 5555'] });
    const mute = await Store.saveRow('clients', { name: 'Senza telefono', phones: [] });
    const make = (c, number) => Store.saveRow('quotes', { client_id: c.id, number, date: todayISO(), status: 'Bozza', lines: [{ description: 'V', qty: 1, price: 10, vat: 22 }], subtotal: 10, vat_total: 2.2, total: 12.2, payments: [], notes: '' });
    const first = await make(client, 'P-1');
    const second = await make(mute, 'P-2');
    const status = (row) => state.quotes.find((x) => x.id === row.id).status;
    const buttons = () => [...document.querySelectorAll('#quote-modal .modal-view [data-action^="quote-"], #quote-modal .view-actions [data-action^="quote-"]')].map((b) => b.dataset.action).join();
    const press = async (action) => { q('#quote-modal [data-action="' + action + '"]').click(); await wait(120); };
    out.noList = !q('#quote-status') && !q('#quote-modal select option[value="Accettato"]');
    openQuoteModal(first);
    out.draft = buttons() === 'quote-send';
    let calls = 0;
    Store.updateQuoteStatus = async function (...args) { calls += 1; await wait(60); return real[2].apply(Store, args); };
    q('#quote-modal [data-action="quote-send"]').click();
    q('#quote-modal [data-action="quote-send"]').click();
    await wait(250);
    out.sent = status(first) === 'Inviato' && calls === 1 && opened.length === 1 && opened[0].startsWith('https://wa.me/39') && asked.join() === 'Inviare il preventivo?' && buttons() === 'quote-revise,quote-cancel,quote-refuse,quote-accept';
    Store.updateQuoteStatus = real[2];
    await press('quote-refuse');
    out.refused = status(first) === 'Rifiutato' && buttons() === 'quote-reopen';
    asked = [];
    answer = false;
    await press('quote-reopen');
    out.stay = status(first) === 'Rifiutato' && asked.join() === 'Riaprire il preventivo?';
    answer = true;
    await press('quote-reopen');
    await press('quote-cancel');
    out.cancelled = status(first) === 'Annullato' && buttons() === 'quote-reopen';
    await press('quote-reopen');
    asked = [];
    await press('quote-accept');
    out.accepted = asked.join() === 'Il cliente ha accettato?' && status(first) === 'Accettato' && buttons() === 'quote-revise,quote-cancel' && !!q('#quote-modal [data-action="create-job-from-quote"]');
    editCard('quote-modal');
    q('#quote-notes').value = 'Nota';
    __save('#quote-form');
    await wait(200);
    out.edit = status(first) === 'Accettato' && state.quotes.find((x) => x.id === first.id).notes === 'Nota';
    openQuoteModal(second);
    asked = [];
    await press('quote-send');
    out.noPhone = asked.join() === 'Segnare come inviato?' && opened.length === 1 && status(second) === 'Inviato';
    closeModal(q('#quote-modal'));
    await handleAction('quote-send', first.id);
    out.wrongStep = status(first) === 'Accettato';
    [window.open, askConfirm] = real;
    for (const row of [first, second]) await Store.deleteQuote(row.id);
    for (const row of [client, mute]) await Store.deleteClient(row.id);
    return out;
  })()`);
  check('Preventivo: ogni passaggio con conferma, Annulla e Riapri, senza elenco degli stati',
    Object.values(quoteSteps).every((v) => v === true), JSON.stringify(quoteSteps));

  // Versioni del preventivo (disegno approvato il 26 dicembre 2026)
  const versions = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const real = [window.open, askConfirm, console.error];
    const startView = state.view;
    let asked = [];
    window.open = () => {};
    console.error = () => {};
    askConfirm = async (o) => { asked.push(o.title + ' ' + o.message); return true; };
    const known = new Set(state.quotes.map((x) => x.id));
    const mine = () => state.quotes.filter((x) => !known.has(x.id));
    const now = (r) => state.quotes.find((x) => x.id === r.id);
    const statuses = (...list) => list.map((r) => now(r).status).join();
    const client = await Store.saveRow('clients', { name: 'Versioni <b>x</b>', phones: ['333 444 5555'] });
    const other = await Store.saveRow('clients', { name: 'Altro', phones: [] });
    const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Versioni 1' });
    const v1 = await Store.saveRow('quotes', { client_id: client.id, apartment_id: home.id, number: 'VE-1', date: '2026-01-10', status: 'Inviato', lines: [{ description: 'Anta', qty: 1, price: 100, vat: 0 }], subtotal: 100, vat_total: 0, total: 100, notes: 'N' });
    try {
      await Store.savePayment({ id: uid(), quote_id: v1.id, amount: 30, date: todayISO(), method: 'Contanti', notes: '' });
      const stale = () => staleQuotes().some((x) => x.q.id === v1.id);
      out.prima = stale();
      openQuoteModal(v1);
      q('#quote-modal [data-action="quote-revise"]').click();
      q('#quote-modal [data-action="quote-revise"]').click();
      await wait(250);
      const v2 = mine().find((x) => x.replaces_id === v1.id);
      out.nasce = mine().length === 2 && v2.status === 'Bozza' && v2.client_id === client.id && v2.lines[0].description === 'Anta' && v2.notes === 'N' && statuses(v1) === 'Inviato';
      out.modulo = !q('#quote-modal').hidden && !q('#quote-form').classList.contains('reading') && q('#quote-id').value === v2.id && q('#quote-client').disabled;
      out.nonSollecita = !stale();
      await Store.saveQuote({ ...now(v2), total: 200, subtotal: 200, lines: [{ description: 'Anta', qty: 2, price: 100, vat: 0 }] });
      renderCurrentView();
      /* In elenco solo l'ultima, con scritto «versione 2» */
      showView('quotes');
      const list = q('#quotes-list').textContent;
      out.elenco = list.includes(v2.number + ' · versione 2') && !list.includes('VE-1');
      openQuoteModal(now(v2));
      const card = q('#quote-modal .view-top').textContent;
      out.scheda = q('#quote-modal h2').textContent.includes('versione 2') && card.includes('Versione 1, n. VE-1') && !card.includes('Versione 2');
      asked = [];
      q('#quote-modal [data-action="quote-send"]').click();
      await wait(120);
      out.inviata = statuses(v1, v2) === 'Sostituito,Inviato' && asked[0].includes('La versione prima diventa');
      /* L'acconto sulla prima conta sulla seconda, anche senza lavoro */
      out.acconto = quoteDue(now(v2)) === 170;
      let refused = '';
      try { await Store.savePayment({ id: uid(), quote_id: v2.id, amount: 171, date: todayISO(), method: 'Contanti', notes: '' }); } catch (err) { refused = err.message; }
      out.troppo = refused.includes('controlla quanto manca');
      /* Dalla scheda si apre quella prima: non si accetta, non si sollecita, non si elimina */
      q('#quote-modal .search-hit[data-id="' + v1.id + '"]').click();
      await wait(100);
      out.vecchia = q('#quote-id').value === v1.id && !q('#quote-modal .view-actions [data-action^="quote-"], #quote-modal .modal-tools a') && readyForTool(q('#quote-modal .modal-tools button'));
      await handleAction('quote-accept', v1.id);
      await handleAction('quote-reopen', v1.id);
      await handleAction('delete-quote', v1.id);
      out.ferma = statuses(v1) === 'Sostituito' && q('#toasts').textContent.includes('prima elimina quella');
      let twice = '';
      try { await Store.saveQuote({ ...now(v1), id: null, number: 'VE-X', status: 'Bozza', replaces_id: v1.id }); } catch (err) { twice = friendlyError(err); }
      out.unaSola = twice.includes('versione più nuova');
      await handleAction('quote-accept', v2.id);
      /* Una terza su quella accettata: la seconda vale finché non si accetta la terza */
      await handleAction('quote-revise', v2.id);
      const v3 = mine().find((x) => x.replaces_id === v2.id);
      closeModal(q('#quote-modal'));
      asked = [];
      await handleAction('quote-send', v3.id);
      out.terza = statuses(v1, v2, v3) === 'Sostituito,Accettato,Inviato' && asked[0].includes('resta valida finché');
      await handleAction('quote-refuse', v3.id);
      showView('quotes'); renderQuotes();
      out.torna = quoteListed(now(v2)) && quoteListed(now(v3)) && !quoteListed(now(v1));
      const job = await Store.createJobFromQuote(v2.id, { apartment_id: home.id, title: 'Lavoro versioni' });
      out.lavoro = [v1, v2, v3].every((r) => now(r).job_id === job.id) && allJobAccounts().get(job.id).paid === 30;
      await handleAction('quote-reopen', v3.id);
      await handleAction('quote-accept', v3.id);
      out.accettata = statuses(v1, v2, v3) === 'Sostituito,Sostituito,Accettato' && jobQuote(job.id).id === v3.id && quoteDue(now(v3)) === 170;
      /* Duplica è indipendente: niente versioni e niente lavoro */
      await handleAction('duplicate-quote', v3.id);
      const copy = mine().find((x) => !x.replaces_id && x.id !== v1.id);
      out.duplica = !!copy && copy.job_id === null && quoteVersions(copy).length === 1 && !q('#quote-client').disabled;
      closeModal(q('#quote-modal'));
      await Store.deleteQuote(copy.id);
      /* Backup: la catena torna uguale, anche con le righe in ordine rovesciato */
      const data = buildBackupJson(null, { clients: [client], apartments: [home], jobs: [now(v1) && job], quotes: [now(v3), now(v2), now(v1)], payments: state.payments.filter((p) => p.quote_id === v1.id) });
      const before = new Set(state.quotes.map((x) => x.id));
      await importBackupData(JSON.parse(JSON.stringify(data)));
      const last = state.quotes.find((x) => !before.has(x.id) && x.status === 'Accettato');
      out.backup = quoteVersions(last).map((x) => x.status).join() === 'Sostituito,Sostituito,Accettato' && quoteDue(last) === 170;
      /* Rete assente: non cambia niente */
      window.__fakeFail = { op: 'rpc' };
      await handleAction('quote-cancel', v3.id);
      window.__fakeFail = null;
      out.rete = statuses(v2, v3) === 'Sostituito,Accettato';
      /* Un altro dispositivo ha già cambiato: conflitto, niente a metà */
      const stolen = now(v3).updated_at;
      await Store.updateQuoteStatus(v3.id, 'Annullato');
      state.quotes = state.quotes.map((x) => (x.id === v3.id ? { ...x, status: 'Accettato', updated_at: stolen } : x));
      let conflict = '';
      try { await Store.updateQuoteStatus(v3.id, 'Annullato'); } catch (err) { conflict = err.code; }
      out.conflitto = conflict === CONFLICT_CODE;
      await Store.loadAll();
      /* Eliminata la nuova, quella prima si può riaprire */
      await Store.deleteQuote(v3.id);
      await handleAction('quote-reopen', v2.id);
      out.riapre = statuses(v2) === 'Inviato';
      out.testo = !q('#view-quotes b') || !q('#quotes-list b');
    } catch (err) { out.errore = String(err && err.stack || err); }
    window.__fakeFail = null;
    [window.open, askConfirm, console.error] = real;
    closeModal(q('#quote-modal'));
    for (const x of mine().sort((a, b) => quotesBefore(b).length - quotesBefore(a).length)) await Store.deleteQuote(x.id);
    for (const j of state.jobs.filter((x) => x.title === 'Lavoro versioni')) await Store.deleteJob(j.id);
    for (const c of state.clients.filter((x) => x.name === client.name || x.id === other.id)) await Store.deleteClient(c.id);
    showView(startView);
    return out;
  })()`);
  check('Preventivi: versioni, sostituito, acconto che resta, lavoro, backup, conflitto e rete assente',
    !versions.errore && Object.values(versions).every((v) => v === true), JSON.stringify(versions));

  // Passo 1.4: preventivo che diventa lavoro, più preventivi per lavoro
  const jobFromQuotes = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const consoleError = console.error;
    console.error = () => {};
    const known = Object.fromEntries(['clients', 'quotes', 'jobs'].map((k) => [k, new Set(state[k].map((r) => r.id))]));
    const fresh = (key) => state[key].filter((r) => !known[key].has(r.id));
    const client = await Store.saveRow('clients', { name: 'Quattro', phones: [] });
    const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Quattro 4' });
    const quote = await Store.saveRow('quotes', { client_id: client.id, number: 'Q-1', date: '2026-12-01', status: 'Accettato', lines: [{ description: 'V', qty: 1, price: 100, vat: 0 }], subtotal: 100, vat_total: 0, total: 100, payments: [], notes: 'Nota <b>q</b>' });
    const row = (id) => state.quotes.find((x) => x.id === id);
    /* La rete cade: né lavoro né collegamento, e si può riprovare */
    window.__fakeFail = { op: 'rpc' };
    await handleAction('create-job-from-quote', quote.id);
    window.__fakeFail = null;
    await Store.loadAll();
    out.failed = fresh('jobs').length === 0 && !row(quote.id).job_id;
    await handleAction('create-job-from-quote', quote.id);
    const job = fresh('jobs')[0];
    out.made = fresh('jobs').length === 1 && row(quote.id).job_id === job.id && job.client_id === client.id && job.apartment_id === home.id && job.notes === 'Nota <b>q</b>' && !q('#job-modal').hidden;
    /* Un altro dispositivo l'aveva già trasformato: torna lo stesso lavoro */
    const again = await Store.createJobFromQuote(quote.id, { apartment_id: home.id, title: 'Doppio' });
    out.once = again.id === job.id && fresh('jobs').length === 1;
    /* Nuovo preventivo dal lavoro: cliente fermo */
    q('#job-modal [data-action="new-quote-for-job"]').click();
    out.locked = q('#quote-client').disabled && q('#quote-client').value === client.id && q('#quote-apartment').value === home.id;
    q('#quote-number').value = 'Q-2';
    const line = q('#quote-lines');
    line.querySelector('input').value = 'Variante';
    __save('#quote-form');
    await wait(250);
    const second = fresh('quotes').find((x) => x.number === 'Q-2');
    out.second = !!second && second.job_id === job.id && second.status === 'Bozza' && jobQuotes(job.id).length === 2 && jobQuote(job.id).id === quote.id;
    out.card = q('#job-modal .view-steps').textContent.includes('Q-1') && q('#job-modal .view-steps').textContent.includes('Q-2');
    openQuoteModal(null);
    out.free = !q('#quote-client').disabled && q('#quote-job-id').value === '';
    /* Un solo accettato: lo dice l'app e lo rifiuta il database */
    await Store.updateQuoteStatus(second.id, 'Inviato');
    await handleAction('quote-accept', second.id);
    let refused = '';
    try { await Store.updateQuoteStatus(second.id, 'Accettato'); } catch (err) { refused = friendlyError(err); }
    out.one = row(second.id).status === 'Inviato' && q('#toasts').textContent.includes('ha già il preventivo n. Q-1') && refused.includes('già un preventivo accettato');
    /* La nuova versione nasce nello stesso lavoro */
    const realAsk = askConfirm;
    askConfirm = async () => true;
    await handleAction('quote-revise', second.id);
    askConfirm = realAsk;
    out.variant = jobQuotes(job.id).length === 3;
    closeModal(q('#quote-modal'));
    /* Backup nuovo e vecchio: collegamenti conservati */
    const text = JSON.stringify(buildBackupJson(null, { clients: [client], apartments: [home], jobs: [job], quotes: jobQuotes(job.id) }));
    await importBackupData(JSON.parse(text));
    const copy = fresh('jobs').find((j) => j.id !== job.id);
    const copied = jobQuotes(copy.id).find((x) => x.replaces_id);
    out.versions = !!copied && row(copied.replaces_id).number === 'Q-2 (2)' && row(copied.replaces_id).job_id === copy.id;
    out.backup = jobQuotes(copy.id).length === 3 && jobQuote(copy.id).number === 'Q-1 (2)';
    await importBackupData({ clients: [{ id: 'c', name: 'Vecchio' }], quotes: [{ id: 'v', client_id: 'c', number: 'V-1', status: 'Accettato', lines: [] }], jobs: [{ id: 'l', title: 'Vecchio lavoro', client_id: 'c', quote_id: 'v' }] });
    const old = fresh('jobs').find((j) => j.title === 'Vecchio lavoro');
    out.old = jobQuotes(old.id).length === 1 && jobQuote(old.id).number === 'V-1';
    /* Eliminato il lavoro, i preventivi restano da soli */
    await Store.deleteJob(job.id);
    await Store.loadAll();
    out.alone = row(quote.id).job_id === null && row(second.id).job_id === null;
    closeModal(q('#job-modal'));
    for (const j of fresh('jobs')) await Store.deleteJob(j.id);
    for (const x of fresh('quotes')) await Store.deleteQuote(x.id);
    for (const c of fresh('clients')) await Store.deleteClient(c.id);
    console.error = consoleError;
    return out;
  })()`);
  check('Preventivo in lavoro una volta sola, più preventivi per lavoro e uno solo accettato, backup compresi',
    Object.values(jobFromQuotes).every((v) => v === true), JSON.stringify(jobFromQuotes));

  // Passo 1.5: numeri dei preventivi dal database, mai doppi
  const quoteNumbers = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const consoleError = console.error;
    console.error = () => {};
    const known = new Set(state.quotes.map((r) => r.id));
    const fresh = () => state.quotes.filter((r) => !known.has(r.id));
    const client = await Store.saveRow('clients', { name: 'Numeri', phones: [] });
    const open = () => { openQuoteModal(null); q('#quote-client').value = client.id; q('#quote-lines input').value = 'V'; };
    const save = async () => { __save('#quote-form'); await wait(200); };
    const last = (text) => Number(/(\\d+)$/.exec(text)[1]);
    /* Mentre il modulo è aperto un altro dispositivo prende lo stesso numero */
    open();
    const shown = q('#quote-number').value;
    const taken = await Store.nextQuoteNumber();
    out.same = last(taken) >= last(shown);
    window.__fakeFail = { op: 'insert', table: 'quotes' };
    await save();
    window.__fakeFail = null;
    out.kept = !q('#quote-modal').hidden && fresh().length === 0;
    const given = q('#quote-number').dataset.given;
    await save();
    out.next = fresh().length === 1 && fresh()[0].number === given && last(given) === last(taken) + 1 && q('#toasts').textContent.includes(given + ' creato');
    /* Eliminato: quel numero non torna */
    await Store.deleteQuote(fresh()[0].id);
    out.gone = last(await Store.nextQuoteNumber()) === last(given) + 1;
    /* Scritto a mano: vale, ma non due volte */
    open(); q('#quote-number').value = 'MANO-7'; await save();
    out.hand = fresh().length === 1 && fresh()[0].number === 'MANO-7';
    open(); q('#quote-number').value = 'MANO-7'; await save();
    out.twice = fresh().length === 1 && !q('#quote-modal').hidden && q('#toasts').textContent.includes('già un preventivo n. MANO-7');
    closeModal(q('#quote-modal'));
    let refused = '';
    try { await Store.saveRow('quotes', { ...fresh()[0], id: null }); } catch (err) { refused = friendlyError(err); }
    out.refused = refused.includes('già un preventivo con questo numero');
    /* Importare due volte lo stesso backup */
    const data = { quotes: [{ id: 'x', number: 'MANO-7', status: 'Bozza', lines: [] }, { id: 'y', number: 'MANO-7', status: 'Bozza', lines: [] }] };
    await importBackupData(data);
    out.backup = fresh().map((r) => r.number).sort().join() === 'MANO-7,MANO-7 (2),MANO-7 (3)';
    /* Un prefisso che finisce con una cifra */
    const profile = state.profile;
    state.profile = { ...profile, quotePrefix: 'P26' };
    out.prefix = nextQuoteNumber() === 'P26001' && await Store.nextQuoteNumber() === 'P26001' && await Store.nextQuoteNumber() === 'P26002';
    state.profile = profile;
    for (const r of fresh()) await Store.deleteQuote(r.id);
    await Store.deleteClient(client.id);
    console.error = consoleError;
    return out;
  })()`);
  check('Numeri dei preventivi dal database: mai doppi, nemmeno da due dispositivi o reimportando',
    Object.values(quoteNumbers).every((v) => v === true), JSON.stringify(quoteNumbers));

  // Passo 1.6: da una scheda all'altra, la nuova sempre sopra e indietro torna a quella di prima
  const cardTrail = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const keep = ['clients', 'apartments', 'jobs', 'quotes', 'interventions'].map((k) => [k, state[k]]);
    state.clients = [{ id: 'tc', name: 'Traccia <b>c</b>', phones: [] }];
    state.apartments = [{ id: 'ta', client_id: 'tc', kind: 'negozio', label: 'Bottega <b>x</b>', address: 'Via Sei 6', city: 'Como', postal_code: '22100', floor: '', unit: '', contact_name: 'Custode', contact_phone: '333 999 0000', notes: 'Suonare' }];
    state.jobs = [{ id: 'tj', title: 'Lavoro <i>t</i>', client_id: 'tc', apartment_id: 'ta', status: 'Da iniziare', notes: '' }];
    state.quotes = [{ id: 'tq', number: 'T-1', client_id: 'tc', apartment_id: 'ta', job_id: 'tj', status: 'Bozza', date: todayISO(), total: 5, lines: [], payments: [] },
      { id: 'ts', number: 'T-2', client_id: 'tc', apartment_id: 'ta', job_id: null, status: 'Bozza', date: todayISO(), total: 5, lines: [], payments: [] }];
    state.interventions = [];
    /* La finestra che si vede davvero in mezzo allo schermo */
    const top = () => { const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('.modal-backdrop'); return el ? el.id : ''; };
    const press = async (box, action) => { q('#' + box + ' .modal-view [data-action="' + action + '"]').click(); await wait(120); };
    const back = async () => { handleBackButtonTop(); await wait(60); };
    const handleBackButtonTop = () => { const open = [...document.querySelectorAll('.modal-backdrop')].filter((m) => !m.hidden); closeModal(open[open.length - 1]); };
    await handleAction('edit-apartment', 'ta');
    const text = q('#apartment-modal').textContent;
    out.card = top() === 'apartment-modal' && text.includes('Bottega <b>x</b>') && text.includes('Negozio, Via Sei 6') && text.includes('Suonare') && text.includes('Custode') &&
      text.includes('Lavoro <i>t</i>') && text.includes('N. T-2') && !text.includes('T-1') && !q('#apartment-modal .modal-view b, #apartment-modal .modal-view i');
    await press('apartment-modal', 'edit-job');
    out.job = top() === 'job-modal';
    await press('job-modal', 'edit-quote');
    out.quote = top() === 'quote-modal';
    await press('quote-modal', 'edit-job');
    out.again = top() === 'job-modal';
    await back(); out.back1 = top() === 'quote-modal';
    await back(); out.back2 = top() === 'apartment-modal';
    await back(); out.back3 = top() === '';
    openJobModal(state.jobs[0]);
    await press('job-modal', 'new-quote-for-job');
    out.fresh = top() === 'quote-modal';
    const sure = askConfirm({ title: 'x' });
    out.confirm = top() === 'confirm-modal';
    q('#confirm-cancel').click();
    await sure;
    await back(); await back();
    /* Modifica dalla scheda, lavoro nuovo già sull'appartamento, ricerca */
    openApartmentModal(state.apartments[0]);
    editCard('apartment-modal');
    out.edit = !q('#apartment-form').classList.contains('reading') && q('#apt-contact').value === 'Custode' && q('#apt-address').offsetParent !== null;
    closeModal(q('#apartment-modal'));
    await handleAction('new-job-for-apartment', 'ta');
    out.newJob = q('#job-client').value === 'tc' && getSelectedApartmentId('tc', '#job-apartment') === 'ta' && q('#job-id').value === '';
    closeModal(q('#job-modal'));
    openSearch();
    q('#search-text').value = 'via sei';
    renderSearch();
    out.search = !!q('#search-results [data-action="edit-apartment"][data-id="ta"]') && !q('#search-results b');
    closeModal(q('#search-modal'));
    keep.forEach(([k, v]) => { state[k] = v; });
    renderCurrentView();
    return out;
  })()`);
  check('Schede cliente, appartamento, lavoro e preventivo: la nuova sta sopra, indietro torna a quella di prima',
    Object.values(cardTrail).every((v) => v === true), JSON.stringify(cardTrail));

  // Revisione della Fase 1: soldi su più preventivi, clienti dei backup vecchi, rete lenta
  const phaseOne = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const out = {};
    const known = Object.fromEntries(['clients', 'quotes', 'jobs'].map((k) => [k, new Set(state[k].map((r) => r.id))]));
    const fresh = (key) => state[key].filter((r) => !known[key].has(r.id));
    const client = await Store.saveRow('clients', { name: 'Revisione', phones: [] });
    const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Cinque 5' });
    const job = await Store.saveRow('jobs', { title: 'Soldi', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
    const add = async (number, status, total, paid) => {
      const row = await Store.saveRow('quotes', { client_id: client.id, job_id: job.id, number, date: '2026-12-01', status,
      lines: [{ description: 'V', qty: 1, price: total, vat: 0 }], subtotal: total, vat_total: 0, total });
      if (paid) await Store.insertRecords('payments', [{ quote_id: row.id, date: '2026-12-01', amount: paid }]);
      return row;
    };
    /* Acconto di 500 su una versione poi sostituita da una da 1.000 */
    await add('R-1', 'Inviato', 800, 500);
    renderDashboard();
    const before = numVal(q('#today-missing').textContent.replace(/[^0-9,]/g, ''));
    const good = await add('R-2', 'Accettato', 1000, 0);
    openJobModal(jobById(job.id));
    const card = q('#job-modal .view-body').textContent.replace(/\\s/g, ' ');
    out.due = quoteDue(good) === 500 && card.includes('Ancora da incassaresu 1.000,00 €500,00 €') && card.includes('Già pagato su altri preventivi');
    renderDashboard();
    out.today = round2(numVal(q('#today-missing').textContent.replace(/[^0-9,]/g, '')) - before) === 500;
    await handleAction('job-payment', job.id);
    out.payAccepted = !q('#payment-modal').hidden && paymentQuoteId === good.id;
    /* La finestra Pagamenti dice la stessa cifra e non lascia incassare di più */
    const shown = q('#payment-modal').textContent.replace(/\\s/g, ' ');
    out.payShown = shown.includes('500,00 € su altri preventivi del lavoro') && shown.includes('Mancano 500,00 €');
    q('#payment-amount').value = '501';
    q('#payment-form').requestSubmit();
    await wait(100);
    out.payMax = !q('#payment-error').hidden && q('#payment-error').textContent.includes('500,00') && quotePaidTotal(state.quotes.find((x) => x.id === good.id)) === 0;
    q('#payment-amount').value = '500';
    q('#payment-form').requestSubmit();
    await wait(200);
    out.payAll = quoteDue(state.quotes.find((x) => x.id === good.id)) === 0 && quotePaidTotal(state.quotes.find((x) => x.id === good.id)) === 500;
    closeModal(q('#payment-modal'));
    /* Bozza o rifiutato: il pagamento resta del lavoro */
    for (const x of fresh('quotes')) await Store.deleteQuote(x.id);
    for (const status of ['Bozza', 'Rifiutato']) {
      const only = await add('R-3', status, 100, 0);
      await handleAction('job-payment', job.id);
      out['pay' + status] = q('#payment-modal').hidden && !q('#income-modal').hidden;
      closeModal(q('#income-modal'));
      await Store.deleteQuote(only.id);
    }
    closeModal(q('#job-modal'));
    /* Due tocchi su Duplica: una copia sola */
    const single = await add('R-4', 'Bozza', 100, 0);
    await Promise.all([handleAction('duplicate-quote', single.id), handleAction('duplicate-quote', single.id)]);
    out.copy = fresh('quotes').length === 2;
    closeModal(q('#quote-modal'));
    for (const x of fresh('quotes')) await Store.deleteQuote(x.id);
    /* Rete lenta: il modulo aperto dopo non si chiude e non eredita il numero */
    const realNumber = Store.nextQuoteNumber;
    Store.nextQuoteNumber = async () => { await wait(300); return realNumber.call(Store); };
    openQuoteModal(null);
    q('#quote-client').value = client.id;
    q('#quote-lines input').value = 'Primo';
    __save('#quote-form');
    closeModal(q('#quote-modal'));
    openQuoteModal(null);
    q('#quote-notes').value = 'Sto scrivendo';
    await wait(700);
    Store.nextQuoteNumber = realNumber;
    out.slow = fresh('quotes').length === 1 && !q('#quote-modal').hidden && q('#quote-notes').value === 'Sto scrivendo' && q('#quote-number').dataset.given === '';
    closeModal(q('#quote-modal'));
    /* Backup vecchio: cliente e appartamento presi dal preventivo del lavoro */
    await importBackupData({
      clients: [{ id: 'r', name: 'Rossi R' }, { id: 'b', name: 'Bianchi R' }, { id: 'v', name: 'Verdi R' }],
      apartments: [{ id: 'ra', client_id: 'r', address: 'Via Rossi 1' }, { id: 'ba', client_id: 'b', address: 'Via Bianchi 2' }],
      quotes: [{ id: '1', client_id: 'r', apartment_id: 'ra', number: 'B-1', status: 'Accettato', lines: [] },
        { id: '2', client_id: 'b', number: 'B-2', status: 'Inviato', lines: [] },
        { id: '3', client_id: 'v', number: 'B-3', status: 'Inviato', lines: [] },
        { id: '4', client_id: null, apartment_id: 'ba', number: 'B-4', status: 'Inviato', lines: [] }],
      jobs: [{ id: 'n', title: 'L nuovo', quote_id: '1', created_at: '2026-02-01' }, { id: 'o', title: 'L vecchio', quote_id: '1', created_at: '2026-01-01' },
        { id: 'p', title: 'L Bianchi', quote_id: '2' }, { id: 's', title: 'L Rossi', client_id: 'r', apartment_id: 'ra', quote_id: '3' }, { id: 't', title: 'L solo casa', quote_id: '4' }] });
    const jobOf = (title) => fresh('jobs').find((j) => j.title === title);
    const quoteOf = (number) => fresh('quotes').find((x) => x.number === number);
    const names = (row) => clientName(row.client_id);
    out.kept = names(quoteOf('B-1')) === 'Rossi R' && names(quoteOf('B-2')) === 'Bianchi R' && names(quoteOf('B-3')) === 'Verdi R' && names(quoteOf('B-4')) === 'Bianchi R';
    out.place = apartmentById(jobOf('L nuovo').apartment_id).address === 'Via Rossi 1' && names(jobOf('L Bianchi')) === 'Bianchi R' && apartmentById(jobOf('L solo casa').apartment_id).address === 'Via Bianchi 2';
    out.links = quoteOf('B-1').job_id === jobOf('L vecchio').id && quoteOf('B-2').job_id === jobOf('L Bianchi').id && quoteOf('B-3').job_id === null;
    out.noFake = !fresh('clients').some((c) => c.name === 'Cliente da completare');
    for (const j of fresh('jobs')) await Store.deleteJob(j.id);
    for (const x of fresh('quotes')) await Store.deleteQuote(x.id);
    for (const c of fresh('clients')) await Store.deleteClient(c.id);
    renderCurrentView();
    return out;
  })()`);
  check('Acconto su un altro preventivo tolto da quanto manca, clienti dei backup vecchi conservati, rete lenta senza danni',
    Object.values(phaseOne).every((v) => v === true), JSON.stringify(phaseOne));

  // Passo 1.1: tipo, referente sul posto e note di accesso
  const siteFields = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const id = state.apartments[0].id;
    const row = () => state.apartments.find((a) => a.id === id);
    const before = row();
    const out = { empty: before.kind === 'appartamento' && before.contact_name === '' && before.contact_phone === '' };
    const save = async (kind, name, phone, notes) => {
      openApartmentModal(row());
      q('#apt-kind').value = kind;
      q('#apt-contact').value = name;
      q('#apt-contact-phone').value = phone;
      q('#apt-notes').value = notes;
      __save('#apartment-form');
      await wait(500);
    };
    await save('negozio', ' Tosi <b>x</b> ', '333 111 2222', 'Citofono <i>9</i>');
    await Store.loadAll();
    out.saved = row().kind === 'negozio' && row().contact_name === 'Tosi <b>x</b>' && row().contact_phone === '333 111 2222' && row().address === before.address;
    openApartmentModal(row());
    out.again = q('#apt-kind').value === 'negozio' && q('#apt-contact').value === 'Tosi <b>x</b>' && q('#apt-contact-phone').value === '333 111 2222';
    openApartmentModal(null, row().client_id);
    out.fresh = q('#apt-kind').value === 'appartamento' && q('#apt-contact').value === '';
    closeModal(q('#apartment-modal'));
    const card = q('#view-client-detail .apt-row');
    out.client = card.textContent.includes('Negozio, ') && card.textContent.includes('Sul posto: Tosi <b>x</b>, 333 111 2222') && !card.querySelector('b');
    const keep = [state.jobs, state.interventions];
    state.jobs = [{ id: 'sx', title: 'L', client_id: row().client_id, apartment_id: id, status: 'Da iniziare' }];
    openJobModal(state.jobs[0]);
    const lines = [...document.querySelectorAll('#job-modal .client-line')].filter((el) => el.textContent.includes('Sul posto'));
    out.job = lines.length === 1 && lines[0].querySelector('a').getAttribute('href') === phoneHref('333 111 2222') && !lines[0].querySelector('b') &&
      q('#job-modal').textContent.includes('Come si entra') && q('#job-modal').textContent.includes('Citofono <i>9</i>');
    closeModal(q('#job-modal'));
    const now = todayNowHtml({ id: 'v', job_id: 'sx', title: 'V', date: todayISO(), all_day: true, status: 'Programmato' });
    out.today = now.includes(phoneHref('333 111 2222')) && now.includes('Chiama Tosi &lt;b&gt;');
    const built = ROW_BUILDERS.apartments({ kind: 'castello', contact_name: 'y'.repeat(200) });
    out.file = built.kind === 'appartamento' && built.contact_name.length === 120 && built.contact_phone === '';
    [state.jobs, state.interventions] = keep;
    await save('appartamento', '', '', before.notes);
    out.cleared = row().contact_name === '' && !q('#view-client-detail .apt-row').textContent.includes('Sul posto');
    return out;
  })()`);
  check('Appartamento: tipo, referente sul posto e note di accesso, salvati e visibili dove servono',
    Object.values(siteFields).every((v) => v === true), JSON.stringify(siteFields));

  // Scheda del lavoro, elenco lavori, rubrica e menu laterale (24 dicembre 2026)
  const jobCard = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const keep = ['clients', 'apartments', 'quotes', 'jobs', 'entries', 'profile', 'media'].map((k) => [k, state[k]]);
    const view = state.view;
    const real = Store.saveEntry;
    const out = {};
    closeModal(q('#apartment-modal'));
    const photo = 'data:image/png;base64,iVBORw0KGgo=';
    state.clients = [{ id: 'k1', name: 'Rossi <b>x</b>', phones: ['+39 333 1112223'], phone: '+39 333 1112223' }];
    state.apartments = [{ id: 'a1', client_id: 'k1', label: '', address: 'Via Uno 1' }, { id: 'a2', client_id: 'k1', label: 'Mare', address: 'Via Due 2' }];
    state.quotes = [{ id: 'q1', client_id: 'k1', job_id: 'j1', number: '9', status: 'Accettato', date: todayISO(), total: 100, lines: [], payments: [] },
      { id: 'q2', client_id: 'k1', number: '10', status: 'Bozza', date: todayISO(), total: 50, lines: [], payments: [] }];
    state.jobs = [{ id: 'j1', title: 'Con preventivo', client_id: 'k1', apartment_id: 'a1', status: 'Da iniziare' },
      { id: 'j2', title: 'Senza preventivo', client_id: 'k1', apartment_id: 'a2', quote_id: null, status: 'Da iniziare', photos: [] }];
    state.entries = [];
    state.media = [{ id: 'f1', job_id: 'j1', kind: 'foto', mime: 'image/jpeg', phase: '', caption: '', storage_path: 'x/f1.jpg', thumb_path: '' }];
    out.book = clientLinkParts('k1', false).parts.join() === '1 preventivo,2 lavori' && clientLinkParts('k1', true).quotes === 2;
    showView('jobs');
    out.list = !q('#jobs-list img');
    openJobModal(state.jobs[0]);
    const tools = [...document.querySelectorAll('#job-modal .modal-tools .btn')].map((b) => b.textContent.trim());
    out.tools = tools.includes('Spesa') && tools.includes('Pagamento') && !tools.includes('Chiama');
    const line = q('#job-modal .view-top .client-line');
    out.client = line.textContent.includes('Rossi <b>x</b>') && [...line.querySelectorAll('a')].map((a) => a.getAttribute('aria-label')).join() === 'Chiama,WhatsApp';
    out.photo = document.querySelectorAll('#job-modal .photo-tile').length === 1;
    /* Dal preventivo senza appartamento: si apre il modulo già scritto */
    state.quotes[1].status = 'Accettato';
    state.quotes[1].apartment_id = null;
    await handleAction('create-job-from-quote', 'q2');
    out.fromQuote = q('#job-quote-id').value === 'q2' && q('#job-client-field').hidden && !q('#job-apartment').hidden && q('#job-apartment').value === '' && state.jobs.length === 2;
    openJobModal(state.jobs[0]);
    q('#job-modal [data-action="job-payment"]').click();
    out.quotePayment = !q('#payment-modal').hidden && paymentQuoteId === 'q1';
    closeModal(q('#payment-modal'));
    closeModal(q('#job-modal'));
    openJobModal(state.jobs[1]);
    out.choice = !q('#job-apartment').hidden && q('#job-apartment').value === 'a2';
    const saved = [];
    Store.saveEntry = async (entry) => { saved.push(entry); const row = { ...entry, id: 'e' + saved.length }; state.entries = state.entries.concat(row); return row; };
    for (const [action, amount] of [['job-payment', '80'], ['job-expense', '30']]) {
      q('#job-modal [data-action="' + action + '"]').click();
      const form = action === 'job-payment' ? 'income' : 'expense';
      q('#' + form + '-amount').value = amount;
      q('#' + form + '-form').requestSubmit();
      await wait(100);
    }
    Store.saveEntry = real;
    out.entries = saved.map((e) => [e.kind, Number(e.amount), e.job_id].join()).join('|') === 'entrata,80,j2|spesa,30,j2';
    const money = q('#job-modal .view-body').textContent;
    out.money = money.includes('80,00') && money.includes('30,00');
    /* Dall'intervento si torna al lavoro che si sta modificando: niente si perde */
    editCard('job-modal');
    q('#job-notes').value = 'Nota non salvata';
    await handleAction('edit-job', 'j2');
    out.unsaved = q('#job-notes').value === 'Nota non salvata';
    closeModal(q('#job-modal'));
    /* Mai un lavoro nuovo senza appartamento o senza cliente */
    state.jobs = state.jobs.concat({ id: 'j3', title: 'Vecchio', client_id: 'k1', apartment_id: null, quote_id: null, status: 'Da iniziare', notes: 'n', photos: [] });
    await handleAction('duplicate-job', 'j3');
    out.copy = state.jobs.length === 3 && !q('#job-modal').hidden && q('#job-title').value === 'Vecchio' && q('#job-client').value === 'k1' && q('#job-id').value === '';
    closeModal(q('#job-modal'));
    state.quotes = state.quotes.concat({ id: 'q3', client_id: null, number: '11', status: 'Accettato', date: todayISO(), total: 5, lines: [], payments: [] });
    await handleAction('create-job-from-quote', 'q3');
    out.noClient = state.jobs.length === 3 && q('#job-modal').hidden;
    /* Soldi incassati su un preventivo tornato bozza: si vedono lo stesso */
    state.quotes[0].status = 'Bozza';
    const realPayments = state.payments;
    state.payments = [{ id: 'p1', quote_id: state.quotes[0].id, date: todayISO(), amount: 40, notes: '' }];
    openJobModal(state.jobs[0]);
    out.draftPaid = q('#job-modal .view-body').textContent.includes('40,00');
    state.payments = realPayments;
    closeModal(q('#job-modal'));
    /* Doppio tocco su Riapri: parte una volta sola */
    const realStatus = Store.updateJobStatus;
    let reopened = 0;
    Store.updateJobStatus = async () => { reopened += 1; await wait(50); };
    state.jobs[0].status = 'Completato';
    await Promise.all([handleAction('reopen-job', 'j1'), handleAction('reopen-job', 'j1')]);
    Store.updateJobStatus = realStatus;
    out.reopenOnce = reopened === 1;
    /* Tanti dati: Oggi resta svelta (prima 0,7 s, adesso molto meno) */
    const [allJobs, allVisits] = [state.jobs, state.interventions];
    state.jobs = Array.from({ length: 1000 }, (_, n) => ({ id: 'm' + n, title: 'L' + n, client_id: 'k1', status: n < 100 ? 'Da iniziare' : 'Completato' }));
    state.interventions = Array.from({ length: 4000 }, (_, n) => ({ id: 'v' + n, job_id: 'm' + (n % 1000), title: 'V', date: '2026-01-10', status: 'Completato' }));
    let lookups = 0;
    const realFind = state.jobs.find;
    state.jobs.find = function (...args) { lookups += 1; return realFind.apply(this, args); };
    renderDashboard();
    out.fast = lookups < 100;
    state.jobs = allJobs;
    state.interventions = allVisits;
    await handleAction('delete-apartment', 'a1');
    out.kept = q('#confirm-modal').hidden && state.apartments.length === 2;
    state.profile = { ...state.profile, name: 'Rossi <i>Srl</i>', logo: photo };
    updateModeUI();
    out.side = q('#side-user-name').textContent === 'Rossi <i>Srl</i>' && !!q('#side-avatar img') && !q('#side-mode');
    state.profile = { ...state.profile, name: '', logo: '' };
    updateModeUI();
    out.sideEmpty = q('#side-user-name').textContent === 'La tua attività' && q('#side-avatar').textContent === 'L';
    keep.forEach(([k, v]) => { state[k] = v; });
    updateModeUI();
    showView(view);
    return out;
  })()`);
  check('Scheda del lavoro: spesa e pagamento, cliente con i suoi pulsanti; foto, rubrica e menu laterale',
    Object.values(jobCard).every((v) => v === true), JSON.stringify(jobCard));

  // Nuovo cliente: l'indirizzo scelto dall'elenco diventa anche un appartamento
  const clientHomeSaved = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const before = { clients: state.clients.map((c) => c.id), apartments: state.apartments.map((a) => a.id) };
    const out = {};
    const fill = async (name, home) => {
      openClientModal(null);
      q('#client-name').value = name;
      await window.__typeAddress('#client-address', 'Via Po Torino');
      q('#client-suggestions .apt-result').click();
      q('#client-number').value = '7';
      q('#client-home').checked = home;
    };
    const mine = (name) => { const c = state.clients.find((x) => x.name === name); return state.apartments.filter((a) => a.client_id === c.id); };
    window.__setAnswer([window.__feature({ street: 'Via Po', housenumber: '7', city: 'Torino', postcode: '10123' })]);
    await fill('Con Casa', true);
    out.text = q('#client-address').value === 'Via Po' && q('#client-city').value === 'Torino' && q('#client-postal').value === '10123';
    window.__fakeCalls = [];
    __save('#client-form');
    await wait(500);
    const calls = window.__fakeCalls.length;
    const [home] = mine('Con Casa');
    out.saved = !!home && home.address === 'Via Po, 7' && home.city === 'Torino' && home.source === 'online' && state.clients.some((c) => c.address === 'Via Po, 7, 10123 Torino') && home.label === '';
    out.calls = calls === 2;
    await fill('Senza Casa', false);
    __save('#client-form');
    await wait(500);
    out.optional = mine('Senza Casa').length === 0;
    /* Appartamento non salvato: il cliente c'è, si riprova solo l'appartamento */
    const consoleError = console.error;
    console.error = () => {};
    await fill('Casa a Meta', true);
    window.__fakeFail = { table: 'apartments', op: 'insert' };
    __save('#client-form');
    await wait(500);
    window.__fakeFail = null;
    console.error = consoleError;
    out.half = state.clients.filter((c) => c.name === 'Casa a Meta').length === 1 && !q('#apartment-modal').hidden && q('#apt-address').value === 'Via Po' && q('#apt-number').value === '7';
    __save('#apartment-form');
    await wait(500);
    out.retry = mine('Casa a Meta').length === 1;
    openClientModal(null);
    q('#client-name').value = 'Spunta Vuota';
    q('#client-home').checked = true;
    __save('#client-form');
    await wait(200);
    out.emptyAddress = !q('#client-modal').hidden && !state.clients.some((c) => c.name === 'Spunta Vuota');
    openClientModal(state.clients[0]);
    out.editing = q('#client-home-field').hidden;
    closeModal(q('#client-modal'));
    window.__closeSearch();
    for (const c of state.clients.filter((x) => !before.clients.includes(x.id))) await Store.deleteClient(c.id);
    out.clean = state.apartments.length === before.apartments.length;
    return out;
  })()`);
  check('Nuovo cliente: l’indirizzo si salva anche come appartamento, solo se scelto, e un errore non perde niente',
    Object.values(clientHomeSaved).every(Boolean), JSON.stringify(clientHomeSaved));

  // Collegamento appartamento sul preventivo accettato
  const apartmentId = await evaluate(`state.apartments[0].id`);

  await evaluate(`openQuoteModal(state.quotes.find((q) => q.status === 'Accettato'))`);
  await sleep(400);

  const apartmentOptions = await evaluate(
    `document.querySelectorAll('#quote-apartment option').length`
  );

  await evaluate(`(() => {
    document.querySelector('#quote-apartment').value = state.apartments[0].id;
    __save('#quote-form');
    return true;
  })()`);
  await sleep(800);

  const linkedQuote = await evaluate(
    `state.quotes.find((q) => q.status === 'Accettato')`
  );

  check(
    'Collegamento appartamento su preventivo salvato',
    apartmentOptions >= 2 && linkedQuote.apartment_id === apartmentId
  );

  // Collegamento appartamento sul lavoro
  await evaluate(`openJobModal(state.jobs[0])`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#job-apartment').value = state.apartments[0].id;
    __save('#job-form');
    return true;
  })()`);
  await sleep(800);

  const linkedJob = await evaluate(`state.jobs[0]`);

  check(
    'Collegamento appartamento su lavoro salvato',
    linkedJob.apartment_id === apartmentId
  );

  // Ricerca preventivi per stato: resta solo l'accettato
  await evaluate(`showView('quotes')`);
  await sleep(300);
  await evaluate(`(() => {
    const input = document.querySelector('#quote-search');
    input.value = 'accettato';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(400);

  const quoteSearchResult = await evaluate(
    `document.querySelectorAll('#quotes-list .quote-card').length`
  );
  check('Ricerca preventivi filtra per stato', quoteSearchResult === 1, String(quoteSearchResult));

  // Ricerca lavori per titolo
  await evaluate(`showView('jobs')`);
  await sleep(300);
  await evaluate(`(() => {
    const input = document.querySelector('#job-search');
    input.value = 'tapparella';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(400);

  const jobSearchResult = await evaluate(
    `document.querySelectorAll('#jobs-list .job-card').length`
  );
  check('Ricerca lavori filtra per titolo', jobSearchResult === 1, String(jobSearchResult));

  // Duplica lavoro: copia “Da iniziare” creata ed editor aperto
  await evaluate(`document.querySelector('#jobs-list [data-action="edit-job"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('#job-modal [data-action="duplicate-job"]').click()`);
  await sleep(900);

  const duplicatedJob = await evaluate(`({
    count: state.jobs.length,
    fresh: state.jobs.filter((j) => j.status === 'Da iniziare').length,
    modalOpen: !document.querySelector('#job-modal').hidden,
    title: document.querySelector('#job-title').value
  })`);

  check(
    'Lavoro duplicato come “Da iniziare”',
    duplicatedJob.count === 2 && duplicatedJob.fresh === 1,
    JSON.stringify(duplicatedJob)
  );
  check('Editor della copia lavoro aperto', duplicatedJob.modalOpen && duplicatedJob.title === 'Tapparella camera', duplicatedJob.title);

  await evaluate(`closeModal(document.querySelector('#job-modal'))`);
  await sleep(300);

  // Preventivo accettato -> lavoro collegato, poi foto del lavoro
  await evaluate(`showView('quotes')`);
  await sleep(300);
  await evaluate(`openQuoteModal(state.quotes.find((q) => q.status === 'Accettato'))`);
  await sleep(300);
  await evaluate(`document.querySelector('#quote-modal [data-action="create-job-from-quote"]').click()`);
  await sleep(900);

  const converted = await evaluate(`({
    linked: state.jobs.filter((j) => jobQuotes(j.id).length).length,
    modalOpen: !document.querySelector('#job-modal').hidden,
    title: document.querySelector('#job-title').value
  })`);

  check(
    'Lavoro creato dal preventivo accettato',
    converted.linked === 1 && converted.modalOpen && converted.title.includes('2026-001'),
    JSON.stringify(converted)
  );

  await evaluate(`document.querySelector('#add-intervention-btn').click()`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#intervention-title').value = 'Primo sopralluogo';
    document.querySelector('#intervention-date').value = todayISO();
    document.querySelector('#intervention-time').value = '09:30';
    __save('#intervention-form');
    return true;
  })()`);
  await sleep(900);

  const intervCreated = await evaluate(`({
    count: state.interventions.length,
    linked: !!(state.interventions[0] && state.interventions[0].job_id === state.jobs.find((j) => jobQuotes(j.id).length).id),
    jobModalOpen: !document.querySelector('#job-modal').hidden
  })`);
  check(
    'Intervento creato dentro il lavoro',
    intervCreated.count === 1 && intervCreated.linked && intervCreated.jobModalOpen,
    JSON.stringify(intervCreated)
  );

  await evaluate(`(() => {
    const bin = atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], 'foto.png', { type: 'image/png' });
    const input = document.querySelector('#job-photo-file');
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(900);

  check(
    'Foto aggiunta in anteprima nel lavoro',
    await evaluate(`document.querySelectorAll('#job-gallery .photo-tile').length === 1`)
  );

  await evaluate(`__save('#job-form')`);
  await sleep(900);

  const photoSaved = await evaluate(`(() => {
    const job = state.jobs.find((j) => jobQuotes(j.id).length);
    const rows = state.media.filter((m) => m.job_id === job.id);
    return rows.length === 1 && window.__fakeFiles.has(rows[0].storage_path) ? rows[0].mime : '';
  })()`);

  check(
    'Foto salvata sul lavoro collegato',
    photoSaved === 'image/jpeg',
    String(photoSaved).slice(0, 30)
  );

  // Ora fissa: l'intervento delle 09:30 deve ancora iniziare
  await evaluate(`window.__realHour = hourNow; hourNow = () => 8; showView('dashboard'); renderDashboard()`);
  await sleep(400);
  const todayPanel = await evaluate(`({
    items: document.querySelectorAll('#today-agenda .agenda li').length,
    text: document.querySelector('#today-agenda').textContent,
    title: (document.querySelector('#today-agenda .agenda-title') || {}).textContent || '',
    mapHref: (document.querySelector('#today-agenda a[href*="google.com/maps/dir"]') || {}).href || '',
    callHref: (document.querySelector('#today-agenda a[href^="tel:"]') || {}).href || '',
    start: /Inizia/.test(document.querySelector('#today-agenda').textContent),
    time: (document.querySelector('#today-agenda .t') || {}).textContent || ''
  })`);
  check(
    'Home Oggi: agenda di oggi con ora, titolo, mappa, Chiama e stato',
    todayPanel.items === 1 && todayPanel.text.includes('Primo sopralluogo') &&
      todayPanel.time.trim() === '09:30' && todayPanel.title === 'Primo sopralluogo' &&
      todayPanel.mapHref.startsWith('https://www.google.com/maps/dir/') &&
      todayPanel.callHref.startsWith('tel:') && !todayPanel.start,
    JSON.stringify(todayPanel)
  );

  const cancelledToday = await evaluate(`(() => {
    const fake = {
      id: 'test-annullato', job_id: state.jobs[0].id, title: 'Intervento annullato',
      date: todayISO(), time: '12:00', status: 'Annullato', notes: ''
    };
    state.interventions.push(fake);
    renderDashboard();
    const text = document.querySelector('#today-agenda').textContent + document.querySelector('#today-later').textContent;
    const plan = document.querySelector('#today-unplanned').textContent;
    const items = document.querySelectorAll('#today-agenda .agenda li, #today-later .agenda li').length;
    state.interventions = state.interventions.filter((i) => i.id !== 'test-annullato');
    renderDashboard();
    return { hidden: !text.includes('Intervento annullato'), plan: plan.includes('Intervento annullato'), items };
  })()`);
  check(
    'Home Oggi: l’intervento annullato non compare in agenda',
    cancelledToday.hidden && cancelledToday.plan && cancelledToday.items === 1,
    JSON.stringify(cancelledToday)
  );

  // Home: interventi in ritardo e prossimi (né completati né annullati)
  const otherDays = await evaluate(`(() => {
    const saved = state.interventions;
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const mk = (id, n, status) => ({ id, job_id: state.jobs[0].id, title: 'T-' + id, date: day(n), time: '08:00', status, notes: '' });
    state.interventions = saved.concat([mk('ieri', -1, 'Programmato'), mk('fatto', -2, 'Completato'),
      mk('domani', 1, 'Programmato'), mk('annullato', 1, 'Annullato'), mk('dopo', 3, 'Programmato'), mk('xss', 1, 'Programmato')]);
    state.interventions[state.interventions.length - 1].title = '<img src=x>';
    renderDashboard();
    const q = (s) => document.querySelector(s);
    const r = { late: q('#today-late').textContent, next: q('#today-next').textContent, today: q('#today-agenda').textContent,
      img: !!q('#today-next img'), summary: q('#hello-sub').textContent };
    state.interventions = saved;
    renderDashboard();
    r.hidden = q('#today-late').hidden && q('#today-next').hidden;
    hourNow = window.__realHour;
    return r;
  })()`);
  check(
    'Home Oggi: interventi in ritardo e prossimi visibili, conclusi e annullati no',
    otherDays.late.includes('T-ieri') && !otherDays.late.includes('T-fatto') &&
      otherDays.next.includes('Domani') && otherDays.next.includes('T-domani') && !otherDays.next.includes('T-annullato') &&
      otherDays.next.includes('<img src=x>') && !otherDays.next.includes('T-dopo') && otherDays.next.includes('Un altro nei giorni dopo') &&
      !otherDays.today.includes('T-ieri') && !otherDays.img && otherDays.hidden &&
      otherDays.summary.includes('1 intervento da confermare'),
    JSON.stringify(otherDays)
  );

  // Calendario: mese, settimana, giorno e chiudi/riapri intervento
  await evaluate(`showView('calendar')`);
  await sleep(400);
  check(
    'Calendario mensile mostra l’intervento di oggi',
    await evaluate(`document.querySelector('#calendar-grid').textContent.includes('Primo sopralluogo')`)
  );

  // Calendario mese su PC: sette colonne dentro lo schermo e titoli con "…"
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
  const calendarFit = await evaluate(`(() => {
    const intervention = state.interventions[0];
    const oldTitle = intervention.title;
    intervention.title = 'Montaggio pensili e cappa con finitura su misura';
    state.calendarMode = 'month';
    state.calendarDate = todayISO();
    renderCalendar();
    const grid = document.querySelector('#calendar-grid');
    const view = document.querySelector('#view-calendar');
    const gr = grid.getBoundingClientRect();
    const vr = view.getBoundingClientRect();
    const days = [...grid.querySelectorAll('.cal-day')].map((d) => d.getBoundingClientRect());
    const longEvent = [...grid.querySelectorAll('.cal-ev')]
      .find((e) => e.textContent.includes('Montaggio pensili e cappa'));
    const result = {
      gridInside: gr.right <= vr.right + 1 && gr.width <= vr.width + 1,
      daysInside: Math.max(...days.map((r) => r.right)) <= vr.right + 1,
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      truncated: !!longEvent && longEvent.scrollWidth > longEvent.clientWidth &&
        getComputedStyle(longEvent).textOverflow === 'ellipsis',
      gridWidth: Math.round(gr.width),
      viewWidth: Math.round(vr.width)
    };
    intervention.title = oldTitle;
    renderCalendar();
    return result;
  })()`);
  check(
    'Calendario mese: colonne dentro lo schermo e titoli con “…”',
    calendarFit.gridInside && calendarFit.daysInside && calendarFit.noOverflow && calendarFit.truncated,
    JSON.stringify(calendarFit)
  );

  // Calendario: titolo e filtri solo in alto, attività dentro il giorno, niente elenco sotto
  const calendarTop = await evaluate(`(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const t = r('#page-title'), f = r('#cal-mode-filters'), bar = r('.topbar');
    const ev = document.querySelector('.cal-day[data-cal-day="' + todayISO() + '"] .cal-ev');
    const out = {
      title: document.querySelector('#page-title').textContent,
      right: f.left >= t.right && f.top < t.bottom && f.bottom > t.top && f.bottom <= bar.bottom,
      oldText: /Calendario interventi|mese per mese/.test(document.querySelector('#view-calendar').textContent),
      detail: !!document.querySelector('#cal-day-detail'),
      inDay: !!ev
    };
    if (ev) ev.click();
    out.modal = !document.querySelector('#intervention-modal').hidden;
    out.modalTitle = document.querySelector('#intervention-title').value;
    out.mode = state.calendarMode;
    document.querySelector('#intervention-modal [data-close]').click();
    showView('jobs'); out.hiddenElsewhere = document.querySelector('#cal-tools').hidden;
    showView('calendar');
    document.querySelector('.cal-day[data-cal-day="' + todayISO() + '"]').click();
    out.dayMode = state.calendarMode;
    out.newBtn = !!document.querySelector('#calendar-grid [data-action="new-intervention-day"][data-id="' + todayISO() + '"]');
    return out;
  })()`);
  check(
    'Calendario: titolo e filtri in alto, attività nel giorno che apre la scheda intervento',
    calendarTop.title === 'Agenda' && calendarTop.right && !calendarTop.oldText && !calendarTop.detail &&
      calendarTop.inDay && calendarTop.modal && calendarTop.modalTitle === 'Primo sopralluogo' &&
      calendarTop.mode === 'month' && calendarTop.hiddenElsewhere && calendarTop.dayMode === 'day' && calendarTop.newBtn,
    JSON.stringify(calendarTop)
  );

  // Calendario, vista giorno: titolo e lavoro separati (DT-23)
  const dayDetail = await evaluate(`(() => {
    const detail = document.querySelector('#calendar-grid');
    const row = detail.querySelector('.payment-row');
    const name = row && row.querySelector('.m-name');
    const meta = row && row.querySelector('.m-meta');
    if (!row || !name || !meta) return { found: false };
    const nr = name.getBoundingClientRect();
    const mr = meta.getBoundingClientRect();
    return {
      found: true,
      name: name.textContent,
      meta: meta.textContent,
      attached: row.textContent.includes(name.textContent + meta.textContent),
      stacked: mr.top >= nr.bottom - 1
    };
  })()`);
  check(
    'Calendario, dettaglio del giorno: titolo e lavoro separati',
    dayDetail.found && dayDetail.name === 'Primo sopralluogo' &&
      dayDetail.meta.length > 0 && !dayDetail.attached && dayDetail.stacked,
    JSON.stringify(dayDetail)
  );

  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  const dayDetailPhone = await evaluate(`(() => {
    const detail = document.querySelector('#calendar-grid');
    const row = detail.querySelector('.payment-row');
    if (!row) return { found: false };
    const vr = detail.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    const buttons = [...row.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
    return {
      found: true,
      viewport: window.innerWidth,
      noOverflow: window.innerWidth <= 361 && document.documentElement.scrollWidth <= 361,
      rowInside: rr.left >= vr.left - 1 && rr.right <= vr.right + 1,
      buttonsOk: buttons.length === 1 && buttons.every((r) => r.height >= 44),
      buttonHeights: buttons.map((r) => Math.round(r.height))
    };
  })()`);
  check(
    'Calendario, dettaglio del giorno sul telefono: sta nello schermo e pulsanti grandi',
    dayDetailPhone.found && dayDetailPhone.noOverflow && dayDetailPhone.rowInside && dayDetailPhone.buttonsOk,
    JSON.stringify(dayDetailPhone)
  );
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(300);

  // L'esito si dà dalla scheda: completato, torna indietro, saltato, riprogrammato
  const outcome = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => document.querySelector(s);
    const seen = [];
    const press = async (box, action) => { q(box + ' [data-action="' + action + '"]').click(); await wait(600); };
    const status = () => state.interventions[0].status;
    const open = () => openInterventionModal(state.interventions[0]);
    /* Si apre da leggere; in modifica restano solo i campi (richiesta del 26 dicembre 2026) */
    const shown = (sel) => !!q(sel) && q(sel).getClientRects().length > 0;
    const box = '#intervention-modal ';
    open();
    window.__visitCard = [
      !shown('#intervention-title'), !shown('#intervention-submit'), shown('#intervention-outcome .btn'), shown(box + '.modal-tools .btn'),
      q(box + '.view-body').textContent.includes('Quando'), shown(box + '.view-actions [data-action="edit-card"]')];
    q(box + '.view-actions [data-action="edit-card"]').click();
    window.__visitCard.push(shown('#intervention-title'), shown('#intervention-submit'), !shown('#intervention-outcome'), !shown(box + '.modal-tools'), !shown(box + '.view-actions'));
    closeModal(q('#intervention-modal'));
    openJobModal(state.jobs[0]);
    window.__visitCard.push(shown('#job-modal .modal-tools .btn'));
    q('#job-modal .view-actions [data-action="edit-card"]').click();
    window.__visitCard.push(shown('#job-title'), !shown('#job-modal .modal-tools'));
    closeModal(q('#job-modal'));
    open(); await press('#intervention-outcome', 'complete-intervention'); seen.push(status());
    open(); await press('#intervention-outcome', 'undo-intervention'); q('#confirm-ok').click(); await wait(600); seen.push(status());
    open(); await press('#intervention-outcome', 'skip-intervention'); seen.push(!q('#skip-modal').hidden);
    await press('#skip-modal', 'cancel-intervention'); seen.push(status(), q('#skip-modal').hidden);
    showView('dashboard');
    const day = state.interventions[0].date;
    seen.push(q('#today-unplanned').textContent.includes('Primo sopralluogo'), q('#today-todo').hidden);
    q('#today-unplanned .other-row').click(); await wait(200);
    await press('#intervention-outcome', 'move-intervention');
    q('#move-date').value = day; q('#move-form').requestSubmit(); await wait(600);
    seen.push(status(), q('#move-modal').hidden, q('#today-unplanned').hidden);
    showView('calendar');
    return seen.join(',');
  })()`);
  const visitCard = await evaluate(`window.__visitCard`);
  check('Intervento da leggere con Modifica in fondo; in modifica niente pulsanti in alto, anche nel lavoro',
    visitCard.length === 14 && visitCard.every((value) => value === true), JSON.stringify(visitCard));
  const told = outcome.split(',');
  check('Intervento completato dalla scheda e Torna indietro', told.slice(0, 2).join() === 'Completato,Programmato', outcome);
  check('Intervento saltato e annullato: resta in Oggi da programmare', told.slice(2, 7).join() === 'true,Annullato,true,true,false', outcome);
  check('Intervento annullato programmato di nuovo da Oggi', told.slice(7).join() === 'Programmato,true,true', outcome);

  await evaluate(`document.querySelector('[data-cal-mode-btn="week"]').click()`);
  await sleep(400);
  check(
    'Vista settimanale mostra l’intervento',
    await evaluate(`document.querySelector('#calendar-grid').textContent.includes('Primo sopralluogo')`)
  );

  await evaluate(`document.querySelector('[data-cal-mode-btn="day"]').click()`);
  await sleep(400);
  check(
    'Vista giornaliera mostra l’agenda',
    await evaluate(`document.querySelector('#calendar-grid').textContent.includes('Primo sopralluogo')`)
  );

  // Listino prezzi: nuova voce in Impostazioni, poi inserita in un preventivo
  await evaluate(`showView('settings')`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-action="new-price-item"]').click()`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#price-item-description').value = 'Sostituzione maniglia';
    document.querySelector('#price-item-price').value = '45';
    document.querySelector('#price-item-vat').value = '22';
    __save('#price-item-form');
    return true;
  })()`);
  await sleep(900);

  const priceCreated = await evaluate(`({
    count: state.priceItems.length,
    description: state.priceItems[0] && state.priceItems[0].description,
    price: state.priceItems[0] && state.priceItems[0].price
  })`);
  check(
    'Voce di listino creata nelle Impostazioni',
    priceCreated.count === 1 && priceCreated.description === 'Sostituzione maniglia' && priceCreated.price === 45,
    JSON.stringify(priceCreated)
  );

  await evaluate(`document.querySelector('[data-action="new-quote"]').click()`);
  await sleep(500);
  await evaluate(`(() => {
    document.querySelector('#quote-price-item').value = state.priceItems[0].id;
    document.querySelector('#add-price-line').click();
    return true;
  })()`);
  await sleep(300);

  const priceLine = await evaluate(`({
    description: document.querySelector('#quote-lines .line-desc').value,
    price: document.querySelector('#quote-lines .line-price').value
  })`);
  check(
    'Voce di listino inserita nel preventivo',
    priceLine.description === 'Sostituzione maniglia' && priceLine.price === '45',
    JSON.stringify(priceLine)
  );

  await evaluate(`closeModal(document.querySelector('#quote-modal'))`);
  await sleep(300);

  const navItems = await evaluate(`[...document.querySelectorAll('.side-nav [data-nav]')].map((b) => b.getAttribute('data-nav') + ':' + b.textContent.trim()).join(',')`);
  check(
    'Menu: Soldi e Magazzino sono voci separate, Oggi al posto di Riepilogo',
    navItems.includes('money:Soldi') && navItems.includes('warehouse:Magazzino') &&
      navItems.includes('dashboard:Oggi') && !navItems.includes('Riepilogo'),
    navItems
  );

  /* Richiesta del 25 dicembre 2026: chiudendo un modulo scritto a metà si chiede */
  const leaving = await evaluate(`(async () => {
    const q = (sel) => document.querySelector(sel);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const modal = q('#client-modal');
    const asked = () => !q('#confirm-modal').hidden;
    const ways = {
      x: () => modal.querySelector('[data-close]').click(),
      fuori: () => modal.click(),
      esc: () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
      indietro: () => history.back()
    };
    const out = {};
    for (const [name, close] of Object.entries(ways)) {
      openClientModal(null);
      addBackSteps();
      close();
      await wait(150);
      out[name + 'Vuoto'] = modal.hidden && !asked();
      openClientModal(null);
      addBackSteps();
      q('#client-name').value = 'Scritto a metà';
      close();
      await wait(150);
      out[name + 'Chiede'] = asked() && !modal.hidden;
      q('#confirm-cancel').click();
      await wait(50);
      out[name + 'Resta'] = !asked() && !modal.hidden && q('#client-name').value === 'Scritto a metà';
      close();
      await wait(150);
      q('#confirm-ok').click();
      await wait(50);
      out[name + 'Esce'] = !asked() && modal.hidden;
    }
    return out;
  })()`);
  check('Modulo scritto a metà: X, fuori, Esc e indietro chiedono conferma, vuoto no',
    Object.keys(leaving).length === 16 && Object.values(leaving).every(Boolean), JSON.stringify(leaving));

  /* Richiesta del 25 dicembre 2026: Impostazioni in alto, a destra del nome */
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  const gear = await evaluate(`(() => {
    const button = document.querySelector('.sidebar .side-settings');
    const box = button.getBoundingClientRect();
    const name = document.querySelector('.sidebar .brand-name').getBoundingClientRect();
    button.click();
    return { right: box.width > 0 && box.left >= name.right && box.top < name.bottom && box.bottom > name.top, opens: state.view === 'settings',
      active: button.classList.contains('active'), once: document.querySelectorAll('.sidebar [data-nav="settings"]').length === 1 };
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(200);
  check('Impostazioni: ingranaggio in alto nel menu, a destra del nome iDesk', Object.values(gear).every(Boolean), JSON.stringify(gear));

  // Soldi: spesa collegata al lavoro convertito ed entrata varia
  await evaluate(`showView('money')`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('[data-action="new-entry"][data-id="spesa"]').click();
    const job = state.jobs.find((j) => jobQuotes(j.id).length);
    const next = document.querySelector('#expense-form [data-step-next]');
    document.querySelector('#expense-client').value = job.client_id;
    document.querySelector('#expense-client').dispatchEvent(new Event('change', { bubbles: true }));
    next.click();
    document.querySelector('#expense-job').value = job.id;
    next.click();
    document.querySelector('#expense-amount').value = '50';
    document.querySelector('#expense-category').value = 'Carburante';
    document.querySelector('#expense-description').value = 'Benzina furgone';
    document.querySelector('#expense-form').requestSubmit();
    return true;
  })()`);
  await sleep(900);
  await evaluate(`(() => {
    document.querySelector('[data-action="new-entry"][data-id="entrata"]').click();
    document.querySelector('#income-client-pick [data-pick-mode="none"]').click();
    document.querySelector('#income-form [data-step-next]').click();
    document.querySelector('#income-amount').value = '20';
    document.querySelector('#income-description').value = 'Rimborso spese';
    document.querySelector('#income-form').requestSubmit();
    return true;
  })()`);
  await sleep(900);

  const entriesCheck = await evaluate(`state.entries.map((e) => e.kind + ':' + e.amount).sort().join(',')`);
  check(
    'Entrata e spesa manuali registrate',
    entriesCheck === 'entrata:20,spesa:50',
    entriesCheck
  );

  await evaluate(`showView('dashboard')`);
  await sleep(400);
  const moneyDash = await evaluate(`({
    expenses: document.querySelector('#today-expenses').textContent.replace(/\\s/g, ''),
    received: document.querySelector('#today-received').textContent.replace(/\\s/g, ''),
    title: document.querySelector('#today-money-title').textContent.trim()
  })`);
  check(
    'Home Oggi: soldi del mese con spese 50 e incassati 264',
    /50,00/.test(moneyDash.expenses) && /264,00/.test(moneyDash.received) &&
      moneyDash.title.toLowerCase().startsWith('soldi di '),
    JSON.stringify(moneyDash)
  );

  // Il nastro conta solo i pagamenti dei preventivi accettati, di qualsiasi mese
  const moneyCases = await evaluate(`(() => {
    const saved = { q: state.quotes, e: state.entries, m: state.materialMovements, p: state.payments };
    const read = () => { renderDashboard(); const t = (s) => document.querySelector(s).textContent.replace(/\\s/g, '');
      return [t('#today-received'), t('#today-accepted-paid'), t('#today-missing'), t('#today-percent')].join('|'); };
    const quote = (payments) => { state.payments = payments.map((p) => ({ ...p, quote_id: 'm1' })); return [{ id: 'm1', status: 'Accettato', total: 1000, date: '2020-01-10' }]; };
    state.entries = []; state.materialMovements = [];
    state.quotes = quote([{ amount: 1000, date: '2020-01-10' }]);
    const old = read();
    state.quotes = quote([]);
    state.entries = [{ id: 'm2', kind: 'entrata', amount: 5000, date: todayISO(), category: 'Altro' }];
    const extra = read();
    state.entries = [];
    state.quotes = quote([{ amount: 999, date: '2020-01-10' }]);
    const almost = read();
    state.quotes = saved.q; state.entries = saved.e; state.materialMovements = saved.m; state.payments = saved.p;
    renderDashboard();
    return { old, extra, almost };
  })()`);
  check(
    'Home Oggi: percentuale pagata coerente (mesi passati, altre entrate, quasi saldato)',
    moneyCases.old === '0,00€|1.000,00€|0,00€|100%' &&
      moneyCases.extra === '5.000,00€|0,00€|1.000,00€|0%' &&
      moneyCases.almost === '0,00€|999,00€|1,00€|99%',
    JSON.stringify(moneyCases)
  );

  const homeTouch = [];
  for (const [width, height, mobile] of [[1366, 800, false], [360, 740, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await sleep(300);
    homeTouch.push(await evaluate(`({
      actions: [...document.querySelectorAll('.home-actions button')].filter((b) => b.offsetParent).length,
      small: [...document.querySelectorAll('#view-dashboard button, #view-dashboard a')]
        .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim()),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    })`));
  }
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(200);
  check(
    'Home Oggi: pulsanti "Nuovo…" su PC, sul telefono tutto toccabile (44 px)',
    homeTouch[0].actions === 2 && !homeTouch[0].overflow &&
      homeTouch[1].actions === 0 && homeTouch[1].small.length === 0 && !homeTouch[1].overflow,
    JSON.stringify(homeTouch)
  );

  await evaluate(`showView('money')`);
  await sleep(300);
  const moneyNet = await evaluate(`document.querySelector('#money-net').textContent.replace(/\\s/g, '')`);
  check('Registro Soldi: netto 214', /214,00/.test(moneyNet), moneyNet);
  await evaluate(`document.querySelector('[data-money-kind="spesa"]').click()`);
  await sleep(400);
  const moneyFilterText = await evaluate(`document.querySelector('#money-list').textContent`);
  check(
    'Filtro registro: solo spese',
    moneyFilterText.includes('Carburante') && !moneyFilterText.includes('Rimborso spese')
  );
  await evaluate(`document.querySelector('[data-money-kind="all"]').click()`);
  await sleep(300);

  // Magazzino: materiale, acquisto e utilizzo su un lavoro
  await evaluate(`showView('warehouse')`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-action="new-material"]').click()`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#material-name').value = 'Vite 4x40';
    document.querySelector('#material-unit').value = 'pz';
    document.querySelector('#material-quantity').value = '100';
    document.querySelector('#material-cost').value = '0.10';
    document.querySelector('#material-supplier').value = 'Ferramenta Rossi';
    document.querySelector('#material-reorder').value = '20';
    __save('#material-form');
    return true;
  })()`);
  await sleep(900);

  const materialCreated = await evaluate(`({
    count: state.materials.length,
    qty: state.materials[0] && state.materials[0].quantity
  })`);
  check(
    'Materiale creato in magazzino',
    materialCreated.count === 1 && materialCreated.qty === 100,
    JSON.stringify(materialCreated)
  );

  check(
    'Schermata Magazzino separata mostra il materiale',
    await evaluate(`document.querySelector('#materials-list').textContent.includes('Vite 4x40') && document.querySelector('#wh-count').textContent === '1'`)
  );

  const materialId = await evaluate(`state.materials[0].id`);
  await evaluate(`document.querySelector('#materials-list [data-action="edit-material"][data-id="${materialId}"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-action="new-movement"][data-id="acquisto|${materialId}"]').click()`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#movement-quantity').value = '50';
    document.querySelector('#movement-cost').value = '0.12';
    __save('#movement-form');
    return true;
  })()`);
  await sleep(900);

  const afterPurchase = await evaluate(`({
    qty: state.materials[0].quantity,
    cost: state.materials[0].unit_cost,
    movements: state.materialMovements.length,
    modalOpen: !document.querySelector('#movement-modal').hidden,
    modalError: document.querySelector('#movement-error').textContent,
    materialValue: document.querySelector('#movement-material').value,
    kindValue: document.querySelector('#movement-kind').value
  })`);
  check(
    'Acquisto: giacenza 150 e costo aggiornato',
    afterPurchase.qty === 150 && afterPurchase.cost === 0.12,
    JSON.stringify(afterPurchase)
  );

  await evaluate(`document.querySelector('#materials-list [data-action="edit-material"][data-id="${materialId}"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-action="new-movement"][data-id="uso|${materialId}"]').click()`);
  await sleep(400);
  await evaluate(`(() => {
    document.querySelector('#movement-quantity').value = '30';
    document.querySelector('#movement-job').value = state.jobs.find((j) => jobQuotes(j.id).length).id;
    __save('#movement-form');
    return true;
  })()`);
  await sleep(900);

  const afterUse = await evaluate(`({
    qty: state.materials[0].quantity,
    uses: state.materialMovements.filter((m) => m.kind === 'uso').length
  })`);
  check(
    'Utilizzo: giacenza 120 e movimento registrato',
    afterUse.qty === 120 && afterUse.uses === 1,
    JSON.stringify(afterUse)
  );

  await evaluate(`showView('jobs'); state.jobSearch = ''; renderJobs();`);
  await sleep(400);
  check(
    'Costo materiali visibile sulla scheda lavoro',
    await evaluate(`document.querySelector('#jobs-list').textContent.includes('Speso 53,60')`)
  );

  /* Passi 4.1-4.3: acquisto con righe per magazzino, due lavori, e ricevuta */
  const buy = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const wait = async (test) => { for (let i = 0; i < 100 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return !!test(); };
    const $q = (sel) => document.querySelector(sel);
    const realError = console.error;
    console.error = () => {};
    const out = {};
    try {
      const home = state.apartments[0];
      await Store.saveJob({ apartment_id: home.id, client_id: home.client_id, title: 'Acquisti A', status: 'Da iniziare' });
      await Store.saveJob({ apartment_id: home.id, client_id: home.client_id, title: 'Acquisti B', status: 'Da iniziare' });
      const [a, b] = ['Acquisti A', 'Acquisti B'].map((title) => state.jobs.find((j) => j.title === title));
      const material = state.materials[0];
      const qty = () => Number(materialById(material.id).quantity);
      const start = qty();
      const spent = () => round2(buildMoneyRows().filter((r) => r.kind === 'spesa').reduce((sum, r) => sum + r.amount, 0));
      const spentStart = spent();
      const fill = (row, v) => Object.entries(v).forEach(([key, value]) => { const el = row.querySelector('.buy-' + key); el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); });
      const submit = async () => { showStep($q('#purchase-form'), 3); $q('#purchase-form').requestSubmit(); await wait(() => !$q('#purchase-submit').disabled); };
      const rows = () => [...document.querySelectorAll('.buy-row')];
      showView('money');
      $q('#view-money [data-action="new-purchase"]').click();
      await submit();
      out.vuoto = $q('#purchase-error').textContent.includes('scrivi che cosa') && !state.purchases.length;
      $q('#purchase-supplier').value = '<b>Ferramenta</b>';
      $q('#purchase-add-line').click();
      $q('#purchase-add-line').click();
      fill(rows()[0], { target: 'magazzino', material: material.id, qty: '3', cost: '2.50' });
      fill(rows()[1], { desc: 'Tubo', target: 'lavoro', job: a.id, qty: '1', cost: '10.05' });
      fill(rows()[2], { desc: 'Colla', target: 'lavoro', job: b.id, qty: '2', cost: '0.33', vat: '10' });
      out.totale = $q('#purchase-total').textContent.replace(/\\s/g, ' ');
      window.__fakeFail = { op: 'rpc' };
      await submit();
      const db = () => JSON.parse(localStorage.getItem(KEY)).tables;
      out.senzaRete = !$q('#purchase-modal').hidden && $q('#purchase-error').textContent.includes('Impossibile collegarsi') && !db().purchases.length && !db().purchase_lines.length && qty() === start;
      /* Salvato, ma la risposta si perde; poi si corregge e si riprova */
      window.__fakeFail = { op: 'answer' };
      await submit();
      window.__fakeFail = null;
      out.rispostaPersa = db().purchases.length === 1 && !state.purchases.length;
      $q('#purchase-number').value = '77';
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 40;
      const photo = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const box = new DataTransfer();
      box.items.add(new File([photo], 'scontrino.png', { type: 'image/png' }));
      $q('#purchase-modal [type="file"]').files = box.files;
      $q('#purchase-modal [type="file"]').dispatchEvent(new Event('change', { bubbles: true }));
      out.ricevutaScelta = $q('#purchase-modal .attachment-list').textContent.includes('scontrino.png');
      await submit();
      const p = state.purchases[0];
      out.unoSolo = db().purchases.length === 1 && state.purchases.length === 1 && p.doc_number === '77' && $q('#purchase-modal').hidden;
      out.conti = qty() === start + 3 && Number(p.total) === 22.14 && allJobAccounts().get(a.id).bought === 10.05 && allJobAccounts().get(b.id).bought === 0.66;
      out.soldi = round2(spent() - spentStart) === 22.14;
      out.ricevuta = state.media.filter((m) => m.purchase_id === p.id && m.kind === 'ricevuta').length === 1;
      out.registro = !!$q('#money-list [data-action="edit-purchase"]') && $q('#money-list').textContent.includes('<b>Ferramenta</b>') && !$q('#money-list b');
      $q('[data-money-kind="acquisti"]').click();
      out.filtro = document.querySelectorAll('#money-list .money-row').length === 1;
      $q('[data-money-kind="all"]').click();
      openJobModal(a);
      out.scheda = $q('#job-modal').textContent.replace(/\\s/g, ' ').includes('Acquisti 10,05 € senza IVA');
      closeModal($q('#job-modal'));
      /* Backup: acquisto, righe e collegamenti */
      const file = JSON.parse(JSON.stringify(buildBackupJson(null, { ...state, media: [] })));
      out.backup = file.purchases.length === 1 && file.purchaseLines.length === 3;
      await importBackupData(file);
      const twin = state.purchases.find((x) => x.id !== p.id);
      const twinLines = twin ? purchaseLinesOf(twin.id) : [];
      const twinJob = jobById((twinLines[1] || {}).job_id);
      out.importato = twinLines.length === 3 && Number(twin.total) === 22.14 && !!twinJob && twinJob.id !== a.id && twinJob.title === 'Acquisti A' &&
        !!materialById(twinLines[0].material_id) && twinLines[0].material_id !== material.id && state.materialMovements.filter((m) => m.purchase_id === twin.id).length === 1;
      /* Modifica, versione vecchia, materiale già usato */
      openPurchaseModal(state.purchases.find((x) => x.id === p.id));
      rows()[0].querySelector('.buy-qty').value = '1';
      await submit();
      out.modificato = qty() === start + 1 && state.media.some((m) => m.purchase_id === p.id);
      const old = state.purchases.find((x) => x.id === p.id);
      openPurchaseModal(old);
      const changed = JSON.parse(localStorage.getItem(KEY));
      changed.tables.purchases.find((x) => x.id === p.id).updated_at = '2030-01-01T00:00:00.000456+00:00';
      localStorage.setItem(KEY, JSON.stringify(changed));
      await submit();
      out.altrove = $q('#purchase-error').textContent.includes('altro dispositivo');
      closeModal($q('#purchase-modal'));
      await Store.saveMovement({ material_id: material.id, job_id: a.id, kind: 'uso', quantity: qty(), unit_cost: 1 });
      const remove = async () => { const done = handlePurchaseAction('delete-purchase', p.id); await wait(() => !$q('#confirm-modal').hidden); $q('#confirm-ok').click(); await done; };
      await remove();
      out.usato = state.purchases.some((x) => x.id === p.id) && qty() === 0 && state.media.some((m) => m.purchase_id === p.id);
      await Store.saveMovement({ material_id: material.id, kind: 'rettifica', quantity: 5 });
      await remove();
      out.eliminato = !state.purchases.some((x) => x.id === p.id) && qty() === 4 && !state.media.some((m) => m.kind === 'ricevuta') && !db().purchase_lines.some((l) => l.purchase_id === p.id);
      /* Movimento salvato con la risposta persa: riprovando resta uno */
      const move = { id: uid(), material_id: material.id, kind: 'acquisto', quantity: 2, unit_cost: 1 };
      window.__fakeFail = { op: 'answer' };
      const refused = await Store.saveMovement(move).then(() => false, () => true);
      window.__fakeFail = null;
      await Store.saveMovement(move);
      out.movimentoUnico = refused && qty() === 6;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    window.__fakeFail = null;
    console.error = realError;
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Acquisto: tre righe, giacenza, costi dei lavori, ricevuta, backup ed eliminazione, mai a metà',
    !buy.errore && buy.totale === '22,14 €' && Object.entries(buy).every(([key, value]) => key === 'totale' || value === true), JSON.stringify(buy));

  /* Richieste del 25 dicembre 2026: entrata e spesa separate, a card, con allegati */
  const entryCards = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (sel) => document.querySelector(sel);
    const wait = async (test) => { for (let i = 0; i < 100 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return !!test(); };
    const realError = console.error;
    const realAdd = Store.addMedia;
    console.error = () => {};
    const out = {};
    const at = (form) => formStep(q('#' + form + '-form'));
    const next = (form) => q('#' + form + '-form [data-step-next]').click();
    const back = (form) => q('#' + form + '-form [data-step-back]').click();
    const pick = (sel, value) => { q(sel).value = value; q(sel).dispatchEvent(new Event('change', { bubbles: true })); };
    const send = async (form) => { q('#' + form + '-form').requestSubmit(); await wait(() => !q('#' + form + '-submit').disabled); };
    const attach = async (form) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 40;
      const photo = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const box = new DataTransfer();
      box.items.add(new File([photo], 'scontrino.png', { type: 'image/png' }));
      const input = q('#' + form + '-modal [type="file"]');
      input.files = box.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    try {
      const home = state.apartments[0];
      await Store.saveClient({ name: 'Zeta senza lavori', phones: [] });
      const lone = state.clients.find((c) => c.name === 'Zeta senza lavori');
      await Store.saveJob({ apartment_id: home.id, client_id: home.client_id, title: 'Card libero', status: 'Da iniziare' });
      const job = state.jobs.find((j) => j.title === 'Card libero');
      const count = state.entries.length;
      /* I due moduli non hanno gli stessi campi */
      out.campi = !!q('#expense-category') && !q('#income-category') && !!q('#income-payer-field') && !q('#entry-modal');
      openEntryModal(null, 'spesa');
      out.parte = at('expense') === 1 && q('#expense-submit').hidden && q('#expense-amount').closest('.step').hidden;
      pick('#expense-client', lone.id);
      next('expense');
      out.salta = at('expense') === 3;
      back('expense');
      out.indietro = at('expense') === 1;
      /* Invio va avanti, non salva */
      pick('#expense-client', home.client_id);
      q('#expense-form').requestSubmit();
      out.invio = at('expense') === 2 && state.entries.length === count;
      out.soloSuoi = [...q('#expense-job').options].slice(1).every((o) => jobById(o.value).client_id === home.client_id) && [...q('#expense-job').options].some((o) => o.value === job.id);
      pick('#expense-job', job.id);
      next('expense');
      out.riassunto = q('#expense-about').textContent.includes('Card libero');
      await send('expense');
      out.senzaImporto = !q('#expense-error').hidden && state.entries.length === count;
      q('#expense-amount').value = '12.5';
      await attach('expense');
      /* L'allegato non si carica: la spesa c'è, riprovando non raddoppia */
      Store.addMedia = async () => { throw new TypeError('Failed to fetch'); };
      await send('expense');
      out.allegatoFermo = !q('#expense-modal').hidden && q('#expense-error').textContent.includes('manca un allegato') && state.entries.length === count + 1;
      Store.addMedia = realAdd;
      await send('expense');
      const spent = state.entries.find((e) => Number(e.amount) === 12.5);
      out.spesa = q('#expense-modal').hidden && state.entries.length === count + 1 && spent.kind === 'spesa' && spent.job_id === job.id && spent.client_id === home.client_id &&
        state.media.filter((m) => m.entry_id === spent.id).length === 1;
      /* Entrata di un cliente senza lavoro */
      openEntryModal(null, 'entrata');
      pick('#income-client', lone.id);
      next('income');
      out.daChi = q('#income-payer-field').hidden && at('income') === 3;
      q('#income-amount').value = '33';
      await attach('income');
      leaveModal(q('#income-modal'));
      out.chiede = !q('#confirm-modal').hidden;
      q('#confirm-cancel').click();
      await new Promise((r) => setTimeout(r, 50));
      await send('income');
      const got = state.entries.find((e) => Number(e.amount) === 33);
      out.entrata = got.kind === 'entrata' && got.client_id === lone.id && !got.job_id && got.contact_name === 'Zeta senza lavori' && state.media.some((m) => m.entry_id === got.id);
      /* Un lavoro con preventivo mandato: il pagamento va sul preventivo */
      const quoted = state.jobs.find((j) => { const x = jobQuote(j.id); return x && ['Accettato', 'Inviato'].includes(x.status); });
      openEntryModal(null, 'entrata');
      pick('#income-client', quoted.client_id);
      next('income');
      pick('#income-job', quoted.id);
      next('income');
      out.preventivo = q('#income-modal').hidden && !q('#payment-modal').hidden && paymentQuoteId === jobQuote(quoted.id).id;
      closeModal(q('#payment-modal'));
      /* Modifica: si apre sull'ultima card con tutto scritto */
      const realSign = Store.signMedia;
      mediaUrlCache.clear();
      Store.signMedia = async (paths) => new Map(paths.map((path) => [path, 'https://archivio.test/' + path]));
      openEntryModal(spent);
      out.modifica = at('expense') === 3 && q('#expense-job').value === job.id && q('#expense-client').value === home.client_id && await wait(() => q('#expense-modal .attachment-list a[href^="https://archivio.test/"]'));
      Store.signMedia = realSign;
      mediaUrlCache.clear();
      closeModal(q('#expense-modal'));
      const done = handleAction('delete-entry', spent.id);
      await wait(() => !q('#confirm-modal').hidden);
      q('#confirm-ok').click();
      await done;
      out.elimina = !state.entries.some((e) => e.id === spent.id) && !state.media.some((m) => m.entry_id === spent.id) && state.media.some((m) => m.entry_id === got.id);
      /* Backup con cliente e allegati */
      const file = JSON.parse(JSON.stringify(buildBackupJson(null, { ...state, media: [] })));
      await importBackupData(file);
      const twin = state.entries.find((e) => Number(e.amount) === 33 && e.id !== got.id);
      out.backup = !!twin && !!twin.client_id && twin.client_id !== lone.id && clientName(twin.client_id) === 'Zeta senza lavori';
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    Store.addMedia = realAdd;
    console.error = realError;
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Entrata e spesa: due moduli a card, cliente poi lavoro poi il resto, con allegati',
    !entryCards.errore && Object.keys(entryCards).length === 17 && Object.values(entryCards).every((value) => value === true), JSON.stringify(entryCards));

  /* Richiesta del 25 dicembre 2026: «in generale voglio i form a piu card» */
  const allCards = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (sel) => document.querySelector(sel);
    const wait = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return !!test(); };
    const out = {};
    const form = (name) => q('#' + name + '-form');
    const at = (name) => formStep(form(name));
    const next = (name) => form(name).querySelector('[data-step-next]').click();
    const says = (name) => { const p = form(name).querySelector('.form-error'); return p.hidden ? '' : p.textContent; };
    const save = (name) => form(name).querySelector('[type="submit"]');
    const pick = (sel, value) => { q(sel).value = value; q(sel).dispatchEvent(new Event('change', { bubbles: true })); };
    const shut = (name) => closeModal(q('#' + name + '-modal'));
    try {
      const names = ['client', 'apartment', 'quote', 'job', 'intervention', 'material', 'movement', 'price-item'];
      await Store.saveClient({ name: 'Card Uno', phones: [] });
      await Store.saveClient({ name: 'Card Due', phones: [] });
      const [one, two] = ['Card Uno', 'Card Due'].map((name) => state.clients.find((c) => c.name === name));
      await Store.saveApartment({ client_id: one.id, address: 'Via Sola, 1', city: 'Milano' });
      const home = state.apartments.find((a) => a.client_id === one.id);
      await Store.saveJob({ client_id: one.id, apartment_id: home.id, title: 'Lavoro card', status: 'Da iniziare' });
      const job = state.jobs.find((j) => j.title === 'Lavoro card');
      await Store.saveMaterial({ name: 'Vite card', unit: 'pz', quantity: 5, unit_cost: 1 });
      const material = state.materials.find((m) => m.name === 'Vite card');
      const counts = () => [state.clients, state.apartments, state.quotes, state.jobs, state.interventions, state.materials, state.priceItems].map((l) => l.length).join();
      const start = counts();
      /* Moduli nuovi: una card alla volta, si parte dalla prima, Salva solo in fondo e senza il necessario non si va avanti */
      const openNew = { client: () => openClientModal(null), apartment: () => openApartmentModal(null, one.id), quote: () => openQuoteModal(null), job: () => openJobModal(null),
        intervention: () => openInterventionModal(null, {}), material: () => openMaterialModal(null), movement: () => openMovementModal('acquisto', ''), 'price-item': () => openPriceItemModal(null) };
      const wrong = [];
      names.forEach((name) => {
        openNew[name]();
        const seen = [...form(name).querySelectorAll('.step')].filter((s) => s.offsetParent).length;
        if (at(name) !== 1 || seen !== 1 || !save(name).hidden) wrong.push(name + ' inizio');
        if (name === 'intervention') next(name);
        const from = at(name);
        next(name);
        if (at(name) !== from || !says(name)) wrong.push(name + ' va avanti vuoto');
        shut(name);
      });
      out.nuovi = wrong.join() || true;
      /* Modificando, Salva c'è in ogni card */
      const openOld = { client: () => openClientModal(one), apartment: () => { openApartmentModal(home); editCard('apartment-modal'); }, job: () => { openJobModal(job); editCard('job-modal'); }, material: () => openMaterialModal(material) };
      out.modifica = Object.entries(openOld).every(([name, open]) => {
        open();
        const steps = form(name).querySelectorAll('.step').length;
        let ok = true;
        for (let i = 1; i <= steps; i += 1) { showStep(form(name), i); ok = ok && !!save(name).offsetParent; }
        shut(name);
        return ok;
      });
      /* Un errore in un'altra card ci porta lì */
      openClientModal(one);
      q('#client-name').value = '';
      showStep(form('client'), 3);
      save('client').click();
      out.erroreAltrove = at('client') === 1 && !q('#client-modal').hidden;
      shut('client');
      /* Quello che si sa già si salta, e uscendo subito non si chiede niente */
      await handleAction('new-quote-for-client', one.id);
      out.daCliente = at('quote') === 2 && form('quote').querySelector('.step-count').textContent.includes('Card Uno') && !hasUnsaved(q('#quote-modal'));
      await handleAction('new-quote-for-client', two.id);
      out.senzaAppartamento = at('quote') === 3;
      form('quote').querySelector('[data-step-back]').click();
      out.indietro = at('quote') === 1;
      shut('quote');
      await handleAction('new-quote-for-job', job.id);
      out.daLavoro = at('quote') === 3 && q('#quote-client').disabled && !hasUnsaved(q('#quote-modal'));
      shut('quote');
      await handleAction('new-job-for-client', one.id);
      out.unSoloAppartamento = at('job') === 3 && q('#job-apartment').value === home.id && !hasUnsaved(q('#job-modal'));
      shut('job');
      await handleAction('new-job-for-client', two.id);
      next('job');
      out.nessunAppartamento = at('job') === 2 && says('job').includes('Aggiungi l’appartamento');
      shut('job');
      /* Intervento: prima il cliente, poi solo i suoi lavori */
      openInterventionModal(null, { date: todayISO() });
      pick('#intervention-client', one.id);
      next('intervention');
      out.soloSuoi = q('#intervention-job').options.length === 2 && q('#intervention-job').options[1].value === job.id;
      pick('#intervention-job', job.id);
      next('intervention');
      /* L'orario è l'ultimo passaggio (richiesta del 26 dicembre 2026): si controlla salvando */
      next('intervention');
      q('#intervention-time').value = '10:00';
      q('#intervention-end').value = '09:00';
      save('intervention').click();
      out.ore = at('intervention') === 4 && says('intervention').includes('dopo l’inizio');
      shut('intervention');
      openInterventionModal(null, { jobId: job.id });
      out.interventoDaLavoro = at('intervention') === 3 && q('#intervention-client').value === one.id;
      shut('intervention');
      /* Magazzino: l'uso vuole il lavoro, l'acquisto senza cliente lo salta */
      openMovementModal('uso', material.id);
      next('movement');
      next('movement');
      out.uso = at('movement') === 3 && says('movement').includes('scegli il lavoro');
      openMovementModal('acquisto', material.id);
      next('movement');
      out.acquisto = at('movement') === 4;
      shut('movement');
      /* Un prezzo scritto male non diventa zero */
      openPriceItemModal(null);
      q('#price-item-description').value = 'Voce card';
      next('price-item');
      q('#price-item-price').value = '-4';
      save('price-item').click();
      out.prezzo = !!says('price-item') && !q('#price-item-modal').hidden;
      q('#price-item-price').value = '12.5';
      save('price-item').click();
      out.salva = await wait(() => q('#price-item-modal').hidden) && state.priceItems.some((p) => p.description === 'Voce card' && Number(p.price) === 12.5);
      await Store.deletePriceItem(state.priceItems.find((p) => p.description === 'Voce card').id);
      out.nienteAltro = counts() === start;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Moduli a card: uno per volta, prima il cliente, si salta quello che si sa, modificando Salva è sempre lì',
    !allCards.errore && Object.keys(allCards).length === 17 && Object.values(allCards).every((value) => value === true), JSON.stringify(allCards));

  /* Passo 4.5: ogni pagamento è una riga, e quanto manca lo conta il database */
  const pays = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (sel) => document.querySelector(sel);
    const wait = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return !!test(); };
    const realError = console.error;
    console.error = () => {};
    const out = {};
    try {
      const home = state.apartments[0];
      const row = await Store.saveRow('quotes', { client_id: home.client_id, number: 'PAG-1', date: todayISO(), status: 'Accettato', lines: [{ description: 'V', qty: 1, price: 100, vat: 0 }], subtotal: 100, vat_total: 0, total: 100, notes: '' });
      const mine = () => quotePayments(row.id).map((p) => Number(p.amount)).join();
      const send = async (amount) => { q('#payment-amount').value = amount; q('#payment-submit').click(); await wait(() => !q('#payment-submit').disabled); };
      openPaymentModal(row);
      await send('30');
      out.salvato = mine() === '30' && q('#payment-list').textContent.includes('30,00') && q('#payment-summary').textContent.includes('70,00');
      /* La risposta si perde: riprovando non raddoppia */
      window.__fakeFail = { op: 'answer' };
      await send('20');
      out.senzaRisposta = !q('#payment-error').hidden && mine() === '30';
      window.__fakeFail = null;
      await send('20');
      await Store.loadAll();
      out.unaVolta = mine() === '30,20';
      /* Un altro dispositivo incassa 40: qui sembra che ne manchino 50 */
      const seen = state.payments;
      await state.supa.rpc('save_payment', { p_data: { id: uid(), quote_id: row.id, amount: 40, date: todayISO(), method: 'Contanti', notes: '' } });
      state.payments = seen;
      await send('50');
      out.dueDispositivi = q('#payment-error').textContent.includes('un altro pagamento') && mine() === '30,20';
      await Store.loadAll();
      out.niente = mine() === '30,20,40' && quoteDue(row) === 10;
      closeModal(q('#payment-modal'));
      /* Modificare il preventivo non tocca i pagamenti */
      await Store.saveQuote({ ...state.quotes.find((x) => x.id === row.id), notes: 'Cambiato' });
      await Store.loadAll();
      out.modifica = mine() === '30,20,40';
      out.registro = buildMoneyRows().filter((r) => r.quote_id === row.id && r.kind === 'entrata').reduce((sum, r) => sum + r.amount, 0) === 90;
      const file = JSON.parse(JSON.stringify(buildBackupJson(null, { ...state, media: [] })));
      out.file = file.payments.length === state.payments.length && file.quotes.every((x) => !('payments' in x));
      await importBackupData(file);
      const twin = state.quotes.find((x) => x.number === 'PAG-1 (2)');
      out.backup = !!twin && quotePaidTotal(twin) === 90 && quotePayments(twin.id).length === 3 && mine() === '30,20,40';
      /* Il file dei vecchi dati di prova tiene i pagamenti nel preventivo */
      out.vecchio = buildBackupJson(null, { quotes: [{ id: 'v', payments: [{ amount: 5 }] }] }).quotes[0].payments.length === 1;
      await Store.deleteQuote(row.id);
      out.elimina = mine() === '';
      await Store.loadAll();
      out.eliminaDavvero = mine() === '';
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    window.__fakeFail = null;
    console.error = realError;
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Pagamenti in una tabella propria: niente doppioni, mai più di quanto manca, backup nuovi e vecchi',
    !pays.errore && Object.keys(pays).length === 12 && Object.values(pays).every((value) => value === true), JSON.stringify(pays));

  /* Passo 4.4: materiale dal magazzino a un lavoro o a un intervento */
  const used = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (sel) => document.querySelector(sel);
    const wait = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await new Promise((r) => setTimeout(r, 50)); return !!test(); };
    const out = {};
    try {
      const home = state.apartments[0];
      await Store.saveJob({ client_id: home.client_id, apartment_id: home.id, title: 'Lavoro materiale', status: 'Da iniziare' });
      const job = state.jobs.find((j) => j.title === 'Lavoro materiale');
      await Store.saveIntervention({ job_id: job.id, title: 'Posa', date: todayISO(), status: 'Programmato' });
      const visit = state.interventions.find((i) => i.job_id === job.id);
      await Store.saveMaterial({ name: 'Colla prova', unit: 'kg', quantity: 5, unit_cost: 3 });
      const glue = () => state.materials.find((m) => m.name === 'Colla prova');
      const use = async (from, quantity) => {
        q(from + ' [data-action="use-material"]').click();
        out.soloMateriale = q('#movement-form .step h3').textContent === 'Che cosa hai usato?' && !q('#movement-kind').offsetParent && !!q('#movement-material').offsetParent;
        q('#movement-material').value = glue().id;
        q('#movement-material').dispatchEvent(new Event('change', { bubbles: true }));
        q('#movement-form [data-step-next]').click();
        out.salta = formStep(q('#movement-form')) === 4 && q('#movement-form .step-count').textContent.includes('Lavoro materiale');
        q('#movement-quantity').value = quantity;
        q('#movement-form [type="submit"]').click();
        await wait(() => !q('#movement-submit').disabled);
      };
      openInterventionModal(visit);
      out.vuoto = q('#intervention-materials').hidden;
      await use('#intervention-modal', '2');
      const moved = state.materialMovements.find((m) => m.intervention_id === visit.id);
      out.intervento = q('#movement-modal').hidden && !!moved && moved.job_id === job.id && moved.kind === 'uso' && Number(glue().quantity) === 3;
      out.siLegge = !q('#intervention-modal').hidden && q('#intervention-materials').textContent === 'Materiale usato: Colla prova (2 kg)';
      closeModal(q('#intervention-modal'));
      openJobModal(jobById(job.id));
      await use('#job-modal', '1');
      out.lavoro = state.materialMovements.some((m) => m.job_id === job.id && !m.intervention_id && Number(m.quantity) === 1) && Number(glue().quantity) === 2;
      out.costo = allJobAccounts().get(job.id).materials === 9 && q('#job-modal .view-body').textContent.includes('9,00');
      /* Più di quello che c'è: resta tutto com'era */
      const realError = console.error;
      console.error = () => {};
      await use('#job-modal', '50');
      console.error = realError;
      out.troppo = !q('#movement-modal').hidden && q('#movement-error').textContent.includes('insufficiente') && Number(glue().quantity) === 2;
      closeModal(q('#movement-modal'));
      closeModal(q('#job-modal'));
      openMovementModal('acquisto', '');
      out.dalMagazzino = !!q('#movement-kind').offsetParent && movementLink === null;
      closeModal(q('#movement-modal'));
      /* Backup: la copia è collegata al suo intervento */
      await importBackupData(JSON.parse(JSON.stringify(buildBackupJson(null, { ...state, media: [] }))));
      const copy = state.materialMovements.find((m) => m.intervention_id && m.intervention_id !== visit.id);
      const copyVisit = copy && state.interventions.find((i) => i.id === copy.intervention_id);
      out.backup = !!copyVisit && copyVisit.title === 'Posa' && copyVisit.job_id === copy.job_id && copy.job_id !== job.id;
      /* Eliminando l'intervento il materiale resta usato nel lavoro */
      await Store.deleteIntervention(visit.id);
      out.elimina = state.materialMovements.some((m) => m.id === moved.id && !m.intervention_id && m.job_id === job.id) && allJobAccounts().get(job.id).materials === 9;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Materiale usato da un lavoro o da un intervento: giacenza, costo, backup, niente se non basta',
    !used.errore && Object.keys(used).length === 11 && Object.values(used).every((value) => value === true), JSON.stringify(used));

  // Passo 4.6: i conti del lavoro tornano al centesimo, senza IVA nel margine
  const accounts = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (s) => document.querySelector(s);
    const text = (el) => el.textContent.replace(/\\s/g, ' ');
    const out = {};
    try {
      const client = await Store.saveRow('clients', { name: 'Conti', phones: [] });
      const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Conti 1' });
      const job = await Store.saveRow('jobs', { title: 'Conti prova', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
      const other = await Store.saveRow('jobs', { title: 'Conti altro', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
      const quote = (number, status, net) => Store.saveRow('quotes', { client_id: client.id, job_id: job.id, number, date: '2026-12-01', status,
        lines: [{ description: 'V', qty: 1, price: net, vat: 22 }], subtotal: net, vat_total: round2(net * 0.22), total: round2(net * 1.22) });
      const sent = await quote('CT-1', 'Inviato', 900);
      await Store.insertRecords('payments', [{ quote_id: sent.id, date: '2026-12-01', amount: 100 }]);
      const get = () => allJobAccounts().get(job.id);
      out.senzaAccettato = get().margin === null && get().quoted === 0 && get().received === 100;
      openJobModal(jobById(job.id));
      out.senzaMargine = !text(q('#job-modal .view-body')).includes('Margine') && text(q('#job-modal .view-body')).includes('IncassatoCon IVA100,00 €');
      /* Senza preventivo accettato: quanto resta di quello incassato */
      const spesa = await Store.saveRow('entries', { kind: 'spesa', amount: 40.1, date: todayISO(), category: 'Varie', method: 'Carta', job_id: job.id, client_id: client.id });
      openJobModal(jobById(job.id));
      state.jobSearch = 'conti prova';
      state.jobFilter = 'all';
      renderJobs();
      out.restano = get().left === 59.9 && text(q('#job-modal .view-body')).includes('Ti restanoIncassato meno speso59,90 €') &&
        text(q('#jobs-list')).includes('Incassato 100,00 € · Ti restano 59,90 €');
      await Store.deleteEntry(spesa.id);
      const good = await quote('CT-2', 'Accettato', 1000);
      out.restanoSoloSenza = get().left === null && allJobAccounts().get(other.id).left === null;
      await Store.insertRecords('payments', [{ quote_id: good.id, date: '2026-12-02', amount: 300.1 }]);
      const line = (job_id, unit_cost, quantity) => ({ description: 'x', destination: 'lavoro', quantity, unit_cost, vat: 22, material_id: null, job_id });
      await Store.savePurchase({ id: uid(), isNew: true, supplier: 'Conti', date: todayISO(), method: 'Carta', doc_number: '', notes: '',
        lines: [line(job.id, 10.05, 3), line(other.id, 7, 1)] });
      await Store.saveMaterial({ name: 'Conti colla', quantity: 5, unit_cost: 2.35 });
      const glue = state.materials.find((m) => m.name === 'Conti colla');
      await Store.saveMovement({ material_id: glue.id, job_id: job.id, kind: 'uso', quantity: 2, unit_cost: 2.35 });
      await Store.saveRow('entries', { kind: 'spesa', amount: 20.4, date: todayISO(), category: 'Varie', method: 'Carta', job_id: job.id, client_id: client.id });
      await Store.saveRow('entries', { kind: 'entrata', amount: 50, date: todayISO(), category: 'Varie', method: 'Carta', job_id: job.id, client_id: client.id });
      const a = get();
      out.conti = a.quoted === 1000 && a.bought === 30.15 && a.materials === 4.7 && a.expenses === 20.4 && a.spent === 55.25 &&
        a.paid === 400.1 && a.received === 450.1 && a.margin === 944.75;
      out.altro = allJobAccounts().get(other.id).spent === 7 && allJobAccounts().get(other.id).margin === null;
      openJobModal(jobById(job.id));
      const card = text(q('#job-modal .view-body'));
      out.scheda = ['PreventivatoSenza IVA1.000,00 €', 'Acquisti 30,15 € senza IVA, materiali 4,70 €, altre spese 20,40 €55,25 €', 'MarginePreventivato meno speso944,75 €',
        'Dai preventivi 400,10 € con IVA, altro 50,00 €450,10 €', 'su 1.220,00 €819,90 €'].every((part) => card.includes(part)) || card;
      closeModal(q('#job-modal'));
      state.jobSearch = 'conti prova';
      state.jobFilter = 'all';
      renderJobs();
      out.elenco = text(q('#jobs-list')).includes('Preventivato 1.000,00 € senza IVA · Speso 55,25 € · Incassato 450,10 € · Margine 944,75 €');
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    state.jobSearch = '';
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Conti del lavoro: preventivato, speso, incassato e margine senza IVA, in scheda e in elenco',
    !accounts.errore && Object.keys(accounts).length === 8 && Object.values(accounts).every((value) => value === true), JSON.stringify(accounts));

  // Passo 4.7: registro Soldi con i totali di ogni mese, 50 righe alla volta
  const register = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (s) => document.querySelector(s);
    const text = (el) => el.textContent.replace(/\\s/g, ' ');
    const heads = () => [...document.querySelectorAll('#money-list .money-month')].map(text);
    const rows = () => document.querySelectorAll('#money-list .money-row').length;
    const out = {};
    try {
      state.moneySearch = 'registro prova';
      const add = (kind, date, amount, count) => Store.insertRecords('entries', Array.from({ length: count }, () =>
        ({ kind, date, amount, category: 'Varie', method: 'Carta', description: 'Registro prova' })));
      await add('entrata', '2024-03-31', 0.1, 55);
      await add('spesa', '2024-03-01', 2.05, 2);
      await add('spesa', '2024-02-29', 7, 1);
      showView('money');
      renderMoney();
      /* Il totale di marzo conta anche le righe non ancora mostrate */
      out.pagina = rows() === 50 && heads().length === 1 && heads()[0] === 'Marzo 2024Entrate 5,50 € · Spese 4,10 € · Netto 1,40 €' || heads();
      q('#money-list [data-action="more-money"]').click();
      await new Promise((r) => setTimeout(r, 50));
      out.altri = rows() === 58 && !q('#money-list [data-action="more-money"]') && heads().length === 2 &&
        heads()[1] === 'Febbraio 2024Entrate 0,00 € · Spese 7,00 € · Netto -7,00 €' || heads();
      out.fuoco = document.activeElement === document.querySelectorAll('#money-list .money-row')[50].querySelector('button');
      out.somma = text(q('#money-net')) === '-5,60 €' || text(q('#money-net'));
      q('[data-money-kind="spesa"]').click();
      out.filtro = rows() === 3 && heads()[0] === 'Marzo 2024Entrate 0,00 € · Spese 4,10 € · Netto -4,10 €' || heads();
      q('[data-money-kind="all"]').click();
      out.daCapo = rows() === 50;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    state.moneySearch = '';
    state.moneyKind = 'all';
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Registro Soldi: totali di ogni mese sui filtri scelti, 50 righe alla volta',
    !register.errore && Object.keys(register).length === 6 && Object.values(register).every((value) => value === true), JSON.stringify(register));

  // Difetti trovati dalla revisione della Fase 4 (26 dicembre 2026)
  const reviewed = await evaluate(`(async () => {
    const KEY = 'idesk_fake_supabase_v1';
    const before = localStorage.getItem(KEY);
    const q = (s) => document.querySelector(s);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const db = () => JSON.parse(localStorage.getItem(KEY)).tables;
    const set = (sel, value) => { q(sel).value = value; q(sel).dispatchEvent(new Event('change', { bubbles: true })); };
    const out = {};
    const realError = console.error;
    try {
      const client = await Store.saveRow('clients', { name: 'Revisione Rossi', phones: [] });
      const home = await Store.saveRow('apartments', { client_id: client.id, address: 'Via Revisione 1' });
      const plain = await Store.saveRow('jobs', { title: 'Senza preventivo', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
      const priced = await Store.saveRow('jobs', { title: 'Con preventivo', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
      const quote = await Store.saveRow('quotes', { client_id: client.id, job_id: priced.id, number: 'RV-1', date: '2026-12-01', status: 'Accettato',
        lines: [{ description: 'V', qty: 1, price: 1000, vat: 0 }], subtotal: 1000, vat_total: 0, total: 1000 });

      /* 1: modificando una nota il nome di chi ha pagato resta e si vede */
      const paid = await Store.saveEntry({ kind: 'entrata', amount: 10, date: todayISO(), client_id: client.id, contact_name: 'Sig.ra Pozzi' });
      openEntryModal(state.entries.find((e) => e.id === paid.id));
      out.pagatoreVisibile = !q('#income-payer-field').hidden && q('#income-contact').value === 'Sig.ra Pozzi';
      q('#income-notes').value = 'cambiata';
      q('#income-form').requestSubmit();
      await wait(150);
      const kept = state.entries.find((e) => e.id === paid.id);
      out.pagatoreResta = kept.contact_name === 'Sig.ra Pozzi' && kept.notes === 'cambiata';
      const own = await Store.saveEntry({ kind: 'entrata', amount: 10, date: todayISO(), client_id: client.id, contact_name: client.name });
      openEntryModal(state.entries.find((e) => e.id === own.id));
      out.clienteNonRipetuto = q('#income-payer-field').hidden && !hasUnsaved(q('#income-modal'));
      closeModal(q('#income-modal'));

      /* 2: passando a un lavoro con preventivo quello che è scritto resta */
      const income = async (file) => {
        openEntryModal(null, 'entrata');
        set('#income-client', client.id);
        moveStep(q('#income-form'), 1);
        set('#income-job', plain.id);
        moveStep(q('#income-form'), 1);
        q('#income-amount').value = '300';
        q('#income-method').value = 'Contanti';
        q('#income-notes').value = 'acconto';
        if (file) attachmentsOf('income-modal').files.push(new File(['x'], 'x.pdf', { type: 'application/pdf' }));
        moveStep(q('#income-form'), -1);
        set('#income-job', priced.id);
        moveStep(q('#income-form'), 1);
        await wait(20);
      };
      await income(false);
      out.bozzaResta = !q('#payment-modal').hidden && q('#payment-amount').value === '300' && q('#payment-method').value === 'Contanti' &&
        q('#payment-notes').value === 'acconto' && hasUnsaved(q('#payment-modal'));
      q('#payment-notes').value = 'n'.repeat(121);
      q('#payment-form').requestSubmit();
      out.notaLunga = q('#payment-error').textContent.includes('120 caratteri') && quotePaidTotal(quote) === 0;
      q('#payment-notes').value = 'acconto';
      /* 3: dopo il salvataggio chiudere non chiede niente */
      q('#payment-form').requestSubmit();
      await wait(150);
      out.pagatoSenzaDomanda = quotePaidTotal(quote) === 300 && q('#payment-method').value === 'Contanti' && !hasUnsaved(q('#payment-modal'));
      closeModal(q('#payment-modal'));
      await income(true);
      out.allegatiChiede = !q('#confirm-modal').hidden && !q('#income-modal').hidden;
      q('#confirm-cancel').click();
      await wait(20);
      out.allegatiResta = !q('#income-modal').hidden && q('#payment-modal').hidden && attachmentsOf('income-modal').files.length === 1 && q('#income-amount').value === '300';
      closeModal(q('#income-modal'));

      /* 4: risposta persa, si corregge e si riprova: una sola, con gli ultimi dati */
      console.error = () => {};
      openEntryModal(null, 'spesa');
      showStep(q('#expense-form'), 3);
      q('#expense-amount').value = '50';
      q('#expense-description').value = 'Risposta persa';
      window.__fakeFail = { table: 'entries', op: 'insert', after: true };
      q('#expense-form').requestSubmit();
      await wait(150);
      window.__fakeFail = null;
      out.persaAperta = !q('#expense-modal').hidden && !q('#expense-error').hidden;
      q('#expense-amount').value = '55';
      q('#expense-form').requestSubmit();
      await wait(200);
      console.error = realError;
      const twice = (list) => list.filter((e) => e.description === 'Risposta persa');
      out.unaSola = q('#expense-modal').hidden && twice(db().entries).length === 1 && twice(state.entries).length === 1 && Number(twice(db().entries)[0].amount) === 55;

      /* 5: il secondo tocco di un doppio tocco non salva; quello dopo sì */
      const tap = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      const count = state.purchases.length;
      await wait(450);
      openPurchaseModal(null);
      showStep(q('#purchase-form'), 2);
      q('.buy-desc').value = 'Viti';
      q('.buy-qty').value = '1000';
      q('.buy-cost').value = '0.035';
      /* 6: tre decimali si rifiutano, non si arrotondano di nascosto */
      tap(q('#purchase-form [data-step-next]'));
      out.decimali = formStep(q('#purchase-form')) === 2 && q('#purchase-error').textContent.includes('due decimali');
      q('.buy-cost').value = '0.29';
      tap(q('#purchase-form [data-step-next]'));
      tap(q('#purchase-submit'));
      await wait(150);
      out.doppioTocco = formStep(q('#purchase-form')) === 3 && !q('#purchase-modal').hidden && state.purchases.length === count;
      await wait(350);
      tap(q('#purchase-submit'));
      await wait(200);
      out.poiSalva = q('#purchase-modal').hidden && state.purchases.length === count + 1;

      /* Doppio tocco quando Avanti porta in un'altra finestra: il secondo non registra e non risponde alla domanda */
      const intoQuote = async (file) => {
        openEntryModal(null, 'entrata');
        set('#income-client', client.id);
        showStep(q('#income-form'), 3);
        q('#income-amount').value = '20';
        if (file) attachmentsOf('income-modal').files.push(new File(['x'], 'x.pdf', { type: 'application/pdf' }));
        showStep(q('#income-form'), 2);
        set('#income-job', priced.id);
        await wait(450);
        tap(q('#income-form [data-step-next]'));
      };
      const paidBefore = quotePaidTotal(quote);
      await intoQuote(false);
      tap(q('#payment-form [type="submit"]'));
      await wait(150);
      out.doppioNonPaga = !q('#payment-modal').hidden && q('#payment-amount').value === '20' && quotePaidTotal(quote) === paidBefore;
      closeModal(q('#payment-modal'));
      await intoQuote(true);
      tap(q('#confirm-ok'));
      await wait(50);
      out.doppioNonRisponde = !q('#confirm-modal').hidden && !q('#income-modal').hidden && q('#payment-modal').hidden;
      await wait(450);
      tap(q('#confirm-ok'));
      await wait(20);
      tap(q('#payment-form [type="submit"]'));
      await wait(150);
      out.doppioSullaDomanda = !q('#payment-modal').hidden && q('#payment-amount').value === '20' && quotePaidTotal(quote) === paidBefore;
      closeModal(q('#payment-modal'));

      /* Tre decimali anche nel movimento di magazzino */
      await Store.saveMaterial({ name: 'Viti revisione', quantity: 5, unit_cost: 1 });
      const screws = state.materials.find((m) => m.name === 'Viti revisione');
      const moves = state.materialMovements.length;
      openMovementModal('acquisto', screws.id);
      q('#movement-quantity').value = '1000';
      q('#movement-cost').value = '0.035';
      showStep(q('#movement-form'), q('#movement-form').querySelectorAll('.step').length);
      q('#movement-form').requestSubmit();
      await wait(100);
      out.decimaliMovimento = !q('#movement-modal').hidden && q('#movement-error').textContent.includes('due decimali') && state.materialMovements.length === moves;
      closeModal(q('#movement-modal'));

      out.centesimo = purchaseLineTotals({ quantity: 18.9, unit_cost: 76.75, vat: 0 }).total === 1450.58;

      /* 7: molti acquisti, le righe si cercano con l'indice */
      const purchases = state.purchases;
      const lines = state.purchaseLines;
      state.purchases = Array.from({ length: 2000 }, (_, i) => ({ id: 'p' + i, total: 1, date: '2026-01-01', supplier: '', doc_number: '', notes: '', method: 'Carta' }));
      state.purchaseLines = Array.from({ length: 6000 }, (_, i) => ({ id: 'l' + i, purchase_id: 'p' + (i % 2000), position: 3 - Math.floor(i / 2000), description: 'r', job_id: null }));
      const start = performance.now();
      buildMoneyRows();
      const time = performance.now() - start;
      out.indice = purchaseLinesOf('p7').map((l) => l.position).join() === '1,2,3' && time < 150 || time;
      state.purchases = purchases;
      state.purchaseLines = lines;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    console.error = realError;
    window.__fakeFail = null;
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    localStorage.setItem(KEY, before);
    await Store.loadAll();
    renderAll();
    return out;
  })()`);
  check('Revisione Fase 4: pagatore, bozza, risposta persa, doppio tocco, decimali e tanti acquisti',
    !reviewed.errore && Object.keys(reviewed).length === 19 && Object.values(reviewed).every((value) => value === true), JSON.stringify(reviewed));

  /* Passo 5.3: con anni di dati le schermate restano veloci, le liste vanno a
     50 righe alla volta e gli indici seguono salvataggi ed eliminazioni */
  const many = await evaluate(`(async () => {
    const out = {};
    const q = (sel) => document.querySelector(sel);
    const keys = Object.values(TABLE_STATE).map((t) => t.key);
    const kept = Object.fromEntries(keys.map((key) => [key, state[key]]));
    const filters = { quoteFilter: state.quoteFilter, jobFilter: state.jobFilter, clientSearch: state.clientSearch, quoteSearch: state.quoteSearch, jobSearch: state.jobSearch, moneySearch: state.moneySearch, selectedClientId: state.selectedClientId };
    const view = state.view;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const make = (n, row) => Array.from({ length: n }, (_, i) => row(i));
    const day = (i) => { const d = new Date(); d.setDate(d.getDate() - i % 1500); return isoFromDate(d); };
    try {
      Object.assign(state, { quoteFilter: 'all', jobFilter: 'all', clientSearch: '', quoteSearch: '', jobSearch: '', moneySearch: '', selectedClientId: null });
      keys.forEach((key) => { state[key] = []; });
      state.clients = make(2000, (i) => ({ id: 'c' + i, name: 'Cliente ' + String(i).padStart(4, '0'), phones: [], created_at: day(i) }));
      state.apartments = make(3000, (i) => ({ id: 'a' + i, client_id: 'c' + i % 2000, label: 'Casa ' + i, address: 'Via Prova ' + i, kind: 'appartamento' }));
      state.jobs = make(5000, (i) => ({ id: 'j' + i, client_id: 'c' + i % 2000, apartment_id: 'a' + i % 2000, title: 'Lavoro ' + i, status: i % 5 ? 'Completato' : 'In corso', created_at: day(i) }));
      state.quotes = make(10000, (i) => ({ id: 'q' + i, client_id: 'c' + i % 2000, job_id: i % 2 ? 'j' + i % 5000 : null, number: 'N' + i, date: day(i), status: i % 3 ? 'Accettato' : 'Inviato', lines: [], subtotal: 100, total: 122 }));
      state.payments = make(10000, (i) => ({ id: 'p' + i, quote_id: 'q' + i, amount: 10, date: day(i), method: 'Bonifico', created_at: day(i) }));
      state.interventions = make(20000, (i) => ({ id: 'i' + i, job_id: 'j' + i % 5000, title: 'Visita', date: day(i), start_time: '08:00', end_time: '09:00', status: i % 50 ? 'Completato' : 'Annullato' }));
      state.materials = make(200, (i) => ({ id: 'm' + i, name: 'Materiale ' + i, quantity: 1, unit_cost: 1 }));
      state.materialMovements = make(50000, (i) => ({ id: 'mm' + i, material_id: 'm' + i % 200, job_id: 'j' + i % 5000, kind: i % 2 ? 'uso' : 'acquisto', quantity: 1, unit_cost: 2, date: day(i) }));
      state.entries = make(20000, (i) => ({ id: 'e' + i, kind: i % 2 ? 'entrata' : 'spesa', amount: 5, date: day(i), category: 'Varie', job_id: null }));

      state.notes = make(2000, (i) => ({ id: 'n' + i, body: 'Nota ' + i, remind_date: null, remind_time: '', done: false, created_at: day(i) }));

      const slow = [];
      ['dashboard', 'clients', 'quotes', 'jobs', 'money', 'warehouse', 'calendar', 'notes'].forEach((name) => {
        const start = performance.now();
        showView(name, true);
        const time = Math.round(performance.now() - start);
        if (time > 1500) slow.push(name + ' ' + time + ' ms');
      });
      out.veloci = !slow.length || slow.join(', ');

      const rows = (name) => document.querySelectorAll(LONG_LISTS[name].row).length;
      out.cinquanta = Object.keys(LONG_LISTS).filter((name) => name !== 'prices').every((name) => rows(name) === 50) ||
        JSON.stringify(Object.keys(LONG_LISTS).map((name) => name + ' ' + rows(name)));
      showView('quotes', true);
      q('#quotes-list [data-action="more-quotes"]').click();
      await wait(50);
      out.altri = rows('quotes') === 100 && document.activeElement === document.querySelectorAll('#quotes-list .quote-card')[50].querySelector('button');
      state.quoteFilter = 'Inviato';
      renderQuotes();
      out.filtroRiparte = rows('quotes') === 50;
      showView('clients', true);
      state.selectedClientId = 'c120';
      renderClients();
      out.clienteAperto = !!q('#clients-list [data-id="c120"]') && rows('clients') === 150;

      /* Con molti dati la ricerca aspetta una pausa, poi trova */
      const search = q('#client-search');
      state.selectedClientId = null;
      search.value = 'cliente 1999';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      const atOnce = rows('clients');
      await wait(400);
      out.ricerca = atOnce !== 1 && rows('clients') === 1;
      search.value = '';

      /* Gli indici dicono le stesse cose di una ricerca riga per riga */
      const same = () => ['j1', 'j7', 'j4999'].every((id) =>
        jobQuotes(id).map((r) => r.id).sort().join() === state.quotes.filter((r) => r.job_id === id).map((r) => r.id).sort().join() &&
        interventionsForJob(id).length === state.interventions.filter((r) => r.job_id === id).length) &&
        clientApartments('c7').length === state.apartments.filter((r) => r.client_id === 'c7').length;
      const paid = allJobAccounts().get('j1').paid;
      const money = moneyRows().length;
      out.uguali = same();
      putRows('payments', [{ id: 'nuovo', quote_id: 'q1', amount: 7, date: day(0), created_at: day(0) }]);
      out.pagamento = quotePaidTotal(rowById('quotes', 'q1')) === 17 && allJobAccounts().get('j1').paid === paid + 7 && moneyRows().length === money + 1;
      putRows('clients', [{ ...clientById('c7'), name: 'Nome cambiato' }]);
      out.nome = clientName('c7') === 'Nome cambiato' && moneyRows().some((r) => r.description === 'Pagamento Nome cambiato');
      dropRow('quotes', 'q1');
      out.eliminato = same() && rowById('quotes', 'q1') === null && !quotePayments('q1').length && allJobAccounts().get('j1').paid === paid - 10;
      jobQuotes('j7').pop();
      quotePayments('q7').pop();
      out.copia = same() && quotePayments('q7').length === 1;
      out.periodo = moneyPeriodMatch(todayISO(), 'month') && moneyPeriodMatch(todayISO(), 'year') && !moneyPeriodMatch('2001-01-01', 'year') &&
        !moneyPeriodMatch('', 'month') && moneyPeriodMatch(new Date().toISOString(), 'year');
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    Object.assign(state, kept, filters);
    showView(view, true);
    renderAll();
    return out;
  })()`);
  check('Anni di dati: schermate veloci, 50 righe alla volta, indici e conti sempre aggiornati',
    !many.errore && Object.keys(many).length === 12 && Object.values(many).every((value) => value === true), JSON.stringify(many));

  /* Percorso in alto nei moduli (richiesta del 26 dicembre 2026): nomi al posto di
     «Passo 1 di 4», si torna toccando, avanti solo se quello in mezzo è a posto */
  const path = await evaluate(`(async () => {
    const out = {};
    const q = (sel) => document.querySelector(sel);
    const form = q('#intervention-form');
    const points = () => [...form.querySelectorAll('.step-path button')];
    const look = () => points().map((b) => b.className || (b.disabled ? '-' : '?')).join();
    const tap = (n) => points()[n - 1].click();
    const kept = { clients: state.clients, jobs: state.jobs };
    try {
      state.clients = [{ id: 'pc', name: 'Percorso <b>Uno</b>', phones: [] }, ...kept.clients];
      state.jobs = [{ id: 'pj', client_id: 'pc', title: 'Lavoro percorso', status: 'In corso' }, ...kept.jobs];
      openInterventionModal(null, {});
      out.nomi = points().map((b) => b.textContent).join() === 'Cliente,Lavoro,Titolo,Orario' && !form.textContent.includes('Passo ');
      out.inizio = look() === 'now,-,-,-';
      $('#intervention-client').value = 'pc';
      $('#intervention-client').dispatchEvent(new Event('change', { bubbles: true }));
      moveStep(form, 1);
      $('#intervention-job').value = 'pj';
      moveStep(form, 1);
      out.titolo = look() === 'done,done,now,-' && !!q('#intervention-title').offsetParent && !q('#intervention-date').offsetParent;
      moveStep(form, 1);
      out.orario = look() === 'done,done,done,now' && !!q('#intervention-date').offsetParent && !q('#intervention-submit').hidden;
      tap(1);
      out.indietro = formStep(form) === 1 && look() === 'now,done,done,done' && !!q('#intervention-client-pick').offsetParent;
      tap(4);
      out.avanti = formStep(form) === 4;
      $('#intervention-job').value = '';
      tap(1); tap(4);
      out.ferma = formStep(form) === 2 && !q('#intervention-error').hidden;
      out.sicuro = !form.querySelector('.step-path b, .step-count b');
      document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
      openInterventionModal(null, {});
      out.daCapo = look() === 'now,-,-,-';
      closeModal(q('#intervention-modal'));
      openMovementModal('acquisto', state.materials.length ? state.materials[0].id : '');
      const stops = () => q('#movement-form .step-path').textContent;
      out.saltati = stops().includes('Lavoro');
      showStep(q('#movement-form'), 4, undefined, true);
      out.saltati = out.saltati && !stops().includes('Lavoro') && stops().includes('Quantità');
      closeModal(q('#movement-modal'));
      out.tutti = [...document.querySelectorAll('.step-form .step')].every((s) => s.dataset.name) && document.querySelectorAll('.step-form').length === document.querySelectorAll('.step-path').length;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    Object.assign(state, kept);
    document.querySelectorAll('.modal-backdrop').forEach((m) => { m.hidden = true; });
    renderAll();
    return out;
  })()`);
  /* Difetto trovato in revisione: cambiando cliente e toccando «Importo» si saltava
     il lavoro in silenzio, e il pagamento restava senza lavoro né preventivo */
  const again = await evaluate(`(async () => {
    const out = {};
    const q = (sel) => document.querySelector(sel);
    const kept = { clients: state.clients, jobs: state.jobs, apartments: state.apartments };
    const names = (form) => [...form.querySelectorAll('.step-path button')].map((b) => b.textContent + (b.disabled ? '-' : '')).join();
    const point = (form, name) => [...form.querySelectorAll('.step-path button')].find((b) => b.textContent === name);
    const pick = (prefix, id) => { const el = q('#' + prefix + '-client'); el.value = id; el.dispatchEvent(new Event('change', { bubbles: true })); };
    try {
      state.clients = [{ id: 'senza', name: 'Senza lavori', phones: [] }, { id: 'con', name: 'Con lavoro', phones: [] }, ...kept.clients];
      state.jobs = [{ id: 'cj', client_id: 'con', apartment_id: 'ca', title: 'Lavoro del cliente', status: 'In corso' }, ...kept.jobs];
      state.apartments = [{ id: 'ca', client_id: 'con', address: 'Via Uno 1' }, { id: 'cb', client_id: 'con', address: 'Via Due 2' }, ...kept.apartments];
      for (const [prefix, kind] of [['income', 'entrata'], ['expense', 'spesa']]) {
        openEntryModal(null, kind);
        const form = q('#' + prefix + '-form');
        pick(prefix, 'senza');
        moveStep(form, 1);
        out[kind + 'Salta'] = formStep(form) === 3;
        point(form, 'Cliente').click();
        pick(prefix, 'con');
        out[kind + 'Rifare'] = names(form) === 'Cliente,Lavoro-,Importo-';
        point(form, 'Importo').click();
        out[kind + 'Fermo'] = formStep(form) === 1;
        moveStep(form, 1);
        out[kind + 'Lavoro'] = formStep(form) === 2;
        closeModal(q('#' + prefix + '-modal'));
      }
      openQuoteModal(null);
      const quote = q('#quote-form');
      pick('quote', 'senza');
      moveStep(quote, 1);
      const beyond = formStep(quote);
      point(quote, 'Cliente').click();
      pick('quote', 'con');
      quote.querySelector('.step-path button:last-child').click();
      out.preventivo = beyond > 2 && formStep(quote) === 1;
      moveStep(quote, 1);
      out.appartamento = formStep(quote) === 2;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    Object.assign(state, kept);
    document.querySelectorAll('.modal-backdrop').forEach((m) => { m.hidden = true; });
    renderAll();
    return out;
  })()`);
  check('Moduli: cambiando cliente i passaggi dopo si rifanno, il lavoro non si salta in silenzio',
    !again.errore && Object.keys(again).length === 10 && Object.values(again).every((value) => value === true), JSON.stringify(again));

  check('Moduli: percorso con i nomi, si torna toccando, intervento prima titolo e poi orario',
    !path.errore && Object.keys(path).length === 11 && Object.values(path).every((value) => value === true), JSON.stringify(path));

  // Cliente con lavori collegati: eliminazione bloccata dentro la scheda
  await evaluate(`(() => {
    state.clientSearch = '';
    const search = document.querySelector('#client-search');
    if (search) search.value = '';
    showView('clients');
    document.querySelector('#clients-list .c-main[data-id="' + state.clients[0].id + '"]').click();
    return true;
  })()`);
  await sleep(450);
  const deleteBlockedMark = await evaluate(`(() => {
    const b = document.querySelector('#client-detail-content [data-action="delete-client"]');
    return {
      inDetail: state.view === 'client-detail',
      blocked: !!(b && b.classList.contains('is-blocked')),
      note: (document.querySelector('#client-detail-content .detail-danger-text') || {}).textContent || ''
    };
  })()`);
  await evaluate(`document.querySelector('#client-detail-content [data-action="delete-client"]').click()`);
  await sleep(500);

  const deleteBlocked = await evaluate(`({
    confirmOpen: !document.querySelector('#confirm-modal').hidden,
    toast: document.querySelector('#toasts').textContent,
    stillThere: !!state.clients[0]
  })`);
  check(
    'Cliente con lavori non eliminabile (dalla scheda)',
    deleteBlockedMark.inDetail && deleteBlockedMark.blocked &&
      deleteBlockedMark.note.includes('Non eliminabile') && deleteBlockedMark.note.includes('lavor') &&
      !deleteBlocked.confirmOpen && deleteBlocked.toast.includes('Non puoi eliminare') && deleteBlocked.stillThere,
    JSON.stringify({ deleteBlockedMark, deleteBlocked: { ...deleteBlocked, toast: deleteBlocked.toast.replace(/\s+/g, ' ').slice(-120) } })
  );

  // Cliente con SOLI preventivi: stessa regola (non eliminabile, pulsante segnato)
  await evaluate(`showView('clients'); document.querySelector('#view-clients [data-action="new-client"]').click()`);
  await sleep(250);
  await evaluate(`(() => {
    document.querySelector('#client-name').value = 'Anna Verdi';
    __save('#client-form');
    return true;
  })()`);
  await sleep(700);

  // Rubrica con più clienti: ordine alfabetico, lettere, un nome aperto alla volta, ricerca
  await evaluate(`(() => {
    state.clientSearch = '';
    const search = document.querySelector('#client-search');
    if (search) search.value = '';
    showView('clients');
    return true;
  })()`);
  await sleep(250);
  const bookSorted = await evaluate(`(() => {
    const letters = [...document.querySelectorAll('#clients-list .letter')].map((x) => x.textContent);
    const names = [...document.querySelectorAll('#clients-list .c-name')].map((x) => x.textContent);
    const tags = [...document.querySelectorAll('#clients-list .c-item')].map((li) => (li.querySelector('.c-tag') || {}).textContent || '');
    return { letters, names, tags };
  })()`);
  await sleep(200);
  const bookSearch = await evaluate(`(() => {
    const input = document.querySelector('#client-search');
    input.value = 'anna';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const found = {
      names: [...document.querySelectorAll('#clients-list .c-name')].map((x) => x.textContent),
      letters: [...document.querySelectorAll('#clients-list .letter')].map((x) => x.textContent),
      count: document.querySelector('#client-count').textContent
    };
    input.value = 'zzzz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const none = {
      empty: document.querySelector('#clients-list').textContent.includes('Nessun cliente trovato'),
      clearBtn: !!document.querySelector('#clients-list [data-action="clear-client-search"]')
    };
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return { found, none };
  })()`);
  check(
    'Rubrica: lettere, ordine alfabetico e ricerca',
    JSON.stringify(bookSorted.letters) === JSON.stringify(['A', 'M']) &&
      JSON.stringify(bookSorted.names) === JSON.stringify(['Anna Verdi', 'Mario Rossi']) &&
      /preventiv/.test(bookSorted.tags[1]) && /lavor/.test(bookSorted.tags[1]) &&
      JSON.stringify(bookSearch.found.names) === JSON.stringify(['Anna Verdi']) &&
      JSON.stringify(bookSearch.found.letters) === JSON.stringify(['A']) &&
      bookSearch.found.count.includes('1 di 2 clienti') &&
      bookSearch.none.empty && bookSearch.none.clearBtn,
    JSON.stringify({ bookSorted, bookSearch })
  );

  // Email + più telefoni con prefisso separato (+41 e +39), poi scheda cliente
  await evaluate(`(() => {
    const c = state.clients.find((x) => x.name === 'Anna Verdi');
    document.querySelector('#clients-list .c-main[data-id="' + c.id + '"]').click();
    return true;
  })()`);
  await sleep(350);
  await evaluate(`document.querySelector('#client-detail-content [data-action="edit-client"]').click()`);
  await sleep(350);
  await evaluate(`(() => {
    document.querySelector('#client-email').value = 'anna@example.it';
    const rows = document.querySelectorAll('#client-phones .phone-row');
    rows[0].querySelector('.phone-prefix').value = '+41';
    rows[0].querySelector('.phone-number').value = '791234567';
    document.querySelector('#add-client-phone').click();
    const rows2 = document.querySelectorAll('#client-phones .phone-row');
    rows2[1].querySelector('.phone-prefix').value = '+39';
    rows2[1].querySelector('.phone-number').value = '333 7654321';
    __save('#client-form');
    return true;
  })()`);
  await sleep(800);
  const contactCheck = await evaluate(`(() => {
    const c = state.clients.find((x) => x.name === 'Anna Verdi');
    const detail = document.querySelector('#client-detail-content');
    const icon = detail.querySelector('.detail-meta svg, .detail-phone-num svg');
    return {
      view: state.view,
      email: c.email,
      phones: c.phones,
      waFirst: whatsappHref(c.phone),
      waWithPrefix: whatsappHref('+39 333 7654321'),
      detailHasEmail: detail.textContent.includes('anna@example.it'),
      detailHasPhones: detail.textContent.includes('791234567') && detail.textContent.includes('7654321'),
      iconW: icon ? Math.round(icon.getBoundingClientRect().width) : -1
    };
  })()`);
  check(
    'Cliente: email, più telefoni con prefisso staccato, WhatsApp senza duplicati, icone a misura',
    contactCheck.view === 'client-detail' && contactCheck.email === 'anna@example.it' &&
      JSON.stringify(contactCheck.phones) === JSON.stringify(['+41 791234567', '+39 333 7654321']) &&
      contactCheck.waFirst === 'https://wa.me/41791234567' &&
      contactCheck.waWithPrefix === 'https://wa.me/393337654321' &&
      contactCheck.detailHasEmail && contactCheck.detailHasPhones && contactCheck.iconW > 0 && contactCheck.iconW <= 24,
    JSON.stringify(contactCheck)
  );
  await evaluate(`(() => {
    const c = state.clients.find((x) => x.name === 'Anna Verdi');
    state.quotes.push({ id: 'smoke-quote-solo', client_id: c.id, number: 'SMOKE/1', status: 'Bozza', lines: [], total: 0 });
    renderAll();
    return true;
  })()`);
  await sleep(400);
  const quoteOnlyMarked = await evaluate(`(() => {
    const c = state.clients.find((x) => x.name === 'Anna Verdi');
    const b = document.querySelector('#client-detail-content [data-action="delete-client"][data-id="' + c.id + '"]');
    return {
      blockedClass: !!(b && b.classList.contains('is-blocked')),
      label: (b && b.getAttribute('aria-label')) || '',
      note: (document.querySelector('#client-detail-content .detail-danger-text') || {}).textContent || ''
    };
  })()`);
  await evaluate(`document.querySelector('#client-detail-content [data-action="delete-client"]').click()`);
  await sleep(450);
  const quoteOnlyBlocked = await evaluate(`({
    view: state.view,
    confirmOpen: !document.querySelector('#confirm-modal').hidden,
    toast: document.querySelector('#toasts').textContent,
    stillThere: !!state.clients.find((x) => x.name === 'Anna Verdi')
  })`);
  // Pulizia: tolgo il preventivo finto, la scheda torna eliminabile
  await evaluate(`(() => {
    state.quotes = state.quotes.filter((q) => q.id !== 'smoke-quote-solo');
    renderAll();
    return true;
  })()`);
  await sleep(350);
  const quoteOnlyUnblocked = await evaluate(`(() => {
    const b = document.querySelector('#client-detail-content [data-action="delete-client"]');
    return { blocked: !!(b && b.classList.contains('is-blocked')) };
  })()`);
  await evaluate(`document.querySelector('#client-detail-content [data-action="delete-client"]').click()`);
  await sleep(450);
  await evaluate(`document.querySelector('#confirm-ok').click()`);
  await sleep(700);
  const quoteOnlyCleaned = await evaluate(`({
    gone: !state.clients.find((x) => x.name === 'Anna Verdi'),
    view: state.view,
    clientsVisible: !document.querySelector('#view-clients').hidden,
    detailHidden: document.querySelector('#view-client-detail').hidden,
    listNames: [...document.querySelectorAll('#clients-list .c-name')].map((x) => x.textContent)
  })`);
  check(
    'Cliente con soli preventivi non eliminabile (dalla scheda), poi eliminabile e si torna alla rubrica',
    quoteOnlyMarked.blockedClass && quoteOnlyMarked.label.includes('non eliminabile') &&
      quoteOnlyMarked.note.toLowerCase().includes('non eliminabile') &&
      quoteOnlyBlocked.view === 'client-detail' && !quoteOnlyBlocked.confirmOpen &&
      quoteOnlyBlocked.toast.includes('preventiv') && quoteOnlyBlocked.stillThere &&
      !quoteOnlyUnblocked.blocked && quoteOnlyCleaned.gone && quoteOnlyCleaned.view === 'clients' &&
      quoteOnlyCleaned.clientsVisible && quoteOnlyCleaned.detailHidden &&
      JSON.stringify(quoteOnlyCleaned.listNames) === JSON.stringify(['Mario Rossi']),
    JSON.stringify({ quoteOnlyMarked, quoteOnlyBlocked, quoteOnlyUnblocked, quoteOnlyCleaned })
  );

  // Richiesta del 26 dicembre 2026: sui documenti niente iDesk né indirizzo del sito
  const plain = await evaluate(`(async () => {
    const out = {};
    const print = window.print;
    const title = document.title;
    const area = document.querySelector('#print-area');
    let name = '';
    window.print = () => { name = document.title; };
    const clean = () => !/idesk|https?:|github|www[.]/i.test(area.innerHTML.replace(/ src="[^"]*"/g, '')) && !/idesk/i.test(name);
    const done = () => { window.dispatchEvent(new Event('afterprint')); return document.title === title; };
    try {
      const quote = state.quotes[0];
      printQuote(quote.id);
      await new Promise((r) => setTimeout(r, 200));
      out.preventivo = clean() && name.startsWith('Preventivo ' + quote.number) && done();
      for (const costs of [false, true]) {
        name = '';
        await printJob(state.jobs[0].id, costs);
        out['rapporto' + costs] = clean() && name === 'Rapporto ' + state.jobs[0].title && done();
      }
      out.margini = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch (err) { return []; } })
        .flatMap((r) => (r.media && r.media.mediaText === 'print' ? [...r.cssRules] : [])).some((r) => /^@page/.test(r.cssText) && /margin: 0/.test(r.cssText));
    } catch (err) { out.errore = String(err && err.stack || err); }
    window.print = print;
    area.innerHTML = '';
    return out;
  })()`);
  check('Stampe: niente iDesk e niente indirizzo del sito in preventivi e rapporti',
    Object.keys(plain).length === 4 && Object.values(plain).every((v) => v === true), JSON.stringify(plain));

  // Stampa: genero il documento senza aprire la finestra di stampa
  const printed = await evaluate(`(() => {
    window.print = () => {};
    printQuote((state.quotes.find((q) => q.status === 'Accettato') || state.quotes[0]).id);
    const html = document.querySelector('#print-area').innerHTML;
    return {
      length: html.length,
      hasClient: html.includes('Mario Rossi'),
      hasTotal: html.includes('244,00'),
      hasBusiness: html.includes('Falegnameria Rossi'),
      hasVatNumber: html.includes('12345678901'),
      hasLogo: html.includes('print-logo') && html.includes('data:image/png'),
      hasApartment: html.includes('Appartamento:') && html.includes('Casa Via Roma')
    };
  })()`);

  check(
    'Documento di stampa con dati attività',
    printed.length > 500 && printed.hasClient && printed.hasTotal && printed.hasBusiness && printed.hasVatNumber && printed.hasLogo && printed.hasApartment
  );

  // Importazione backup simulata: file con collegamenti da rimappare
  await evaluate(`showView('settings')`);
  await sleep(300);
  await evaluate(`(() => {
    const data = {
      app: 'iDesk', version: 2,
      profile: { name: 'Importata SRL', vatNumber: '999', defaultVat: 22 },
      clients: [{ id: 'old-c1', name: 'Cliente Importato', phone: '111', address: 'Via Prova 1', notes: '' }],
      apartments: [{ id: 'old-a1', client_id: 'old-c1', label: 'Casa importata', address: 'Via Prova 1', city: 'Genova', postal_code: '16100', verified: true, source: 'online', notes: '' }],
      quotes: [{ id: 'old-q1', client_id: 'old-c1', apartment_id: 'old-a1', number: 'IMP/001', date: todayISO(), status: 'Accettato', lines: [{ description: 'Voce importata', qty: 1, price: 100, vat: 22 }], subtotal: 100, vat_total: 22, total: 122, payments: [{ date: todayISO(), amount: 22, method: 'Contanti', notes: 'Acconto import' }], notes: '' }],
      jobs: [{ id: 'old-j1', client_id: 'old-c1', apartment_id: 'old-a1', quote_id: 'old-q1', title: 'Lavoro importato', status: 'Da iniziare', notes: '', photos: [], work_date: null }],
      interventions: [{ id: 'old-i1', job_id: 'old-j1', title: 'Sopralluogo importato', date: todayISO(), time: '10:00', status: 'Programmato', notes: '' }],
      materials: [{ id: 'old-m1', name: 'Materiale importato', unit: 'pz', quantity: 10, unit_cost: 2, supplier: '', reorder_level: 0, notes: '' }],
      materialMovements: [{ id: 'old-mv1', material_id: 'old-m1', job_id: 'old-j1', kind: 'uso', quantity: 2, unit_cost: 2, date: todayISO(), supplier: '', notes: '' }],
      entries: [{ id: 'old-e1', kind: 'spesa', amount: 15, date: todayISO(), category: 'Varie', description: 'Spesa importata', contact_name: '', method: 'Carta', job_id: 'old-j1', quote_id: null, notes: '' }],
      priceItems: [{ id: 'old-p1', description: 'Voce importata listino', price: 30, vat: 22, notes: '', is_sample: true }]
    };
    const file = new File([JSON.stringify(data)], 'backup.json', { type: 'application/json' });
    const input = document.querySelector('#import-backup-file');
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(600);

  check(
    'Importazione backup: conferma richiesta',
    await evaluate(`!document.querySelector('#confirm-modal').hidden`)
  );

  await evaluate(`document.querySelector('#confirm-ok').click()`);
  await sleep(2500);

  const imported = await evaluate(`(() => {
    const job = state.jobs.find((j) => j.title === 'Lavoro importato');
    const quote = state.quotes.find((q) => q.number === 'IMP/001');
    return {
      clients: state.clients.filter((c) => c.name === 'Cliente Importato').length,
      linked: !!(job && quote && quote.job_id === job.id) && quotePaidTotal(quote) === 22 && quotePayments(quote.id)[0].method === 'Contanti',
      interventions: state.interventions.filter((i) => i.title === 'Sopralluogo importato').length,
      materials: state.materials.filter((m) => m.name === 'Materiale importato').length,
      entries: state.entries.filter((e) => e.description === 'Spesa importata').length,
      prices: state.priceItems.filter((p) => p.description === 'Voce importata listino').length,
      samplePreserved: (state.priceItems.find((p) => p.description === 'Voce importata listino') || {}).is_sample === true && (state.clients.find((c) => c.name === 'Cliente Importato') || {}).is_sample === false
    };
  })()`);

  check(
    'Backup importato con collegamenti rimappati',
    imported.clients === 1 && imported.linked && imported.interventions === 1 &&
      imported.materials === 1 && imported.entries === 1 && imported.prices === 1 && imported.samplePreserved,
    JSON.stringify(imported)
  );

  // Schermo piccolo (telefono): i campi vanno in fila, uno sotto l'altro
  await evaluate(`showView('settings')`);
  await send('Emulation.setDeviceMetricsOverride', {
    width: 375, height: 667, deviceScaleFactor: 2, mobile: true
  });
  await sleep(500);

  const mobileForm = await evaluate(`(() => {
    const name = document.querySelector('#business-name').getBoundingClientRect();
    const phone = document.querySelector('#business-phone').getBoundingClientRect();
    const grid = getComputedStyle(document.querySelector('#business-form .form-grid'));
    return {
      columns: grid.gridTemplateColumns.trim().split(/\\s+/).length,
      stacked: phone.top >= name.bottom - 1,
      wide: phone.width > 250,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);

  check(
    'Telefono: campi attività in una colonna',
    mobileForm.columns === 1 && mobileForm.stacked && mobileForm.wide && !mobileForm.overflow,
    JSON.stringify(mobileForm)
  );

  // Si confronta con la larghezza impostata: "innerWidth" cresce insieme alla pagina
  const tooWide = [];
  for (const theme of ['betulla', 'metro', 'noce']) {
    for (const width of [390, 360]) {
      await evaluate(`applyTheme('${theme}')`);
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 2, mobile: true });
      await sleep(300);
      const pageWidth = await evaluate(`Math.max(document.documentElement.scrollWidth,
        ...[...document.querySelectorAll('#view-settings .panel')].map((p) => Math.ceil(p.getBoundingClientRect().right)))`);
      if (pageWidth > width) tooWide.push(theme + ' ' + width + ': ' + pageWidth);
    }
  }
  await evaluate(`applyTheme(THEME_ACTIVE)`);
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 2, mobile: true });
  await sleep(300);
  check('Telefono: Impostazioni dentro lo schermo nei tre temi', tooWide.length === 0, tooWide.join(', '));

  await evaluate(`document.querySelector('[data-action="new-quote"]').click()`);
  await sleep(500);

  const mobileQuote = await evaluate(`(() => {
    showStep(document.querySelector('#quote-form'), 3);
    const qty = document.querySelector('#quote-lines .line-qty').getBoundingClientRect();
    const price = document.querySelector('#quote-lines .line-price').getBoundingClientRect();
    const fields = getComputedStyle(document.querySelector('#quote-lines .line-fields'));
    return {
      columns: fields.gridTemplateColumns.trim().split(/\\s+/).length,
      stacked: price.top >= qty.bottom - 1,
      wide: price.width > 250
    };
  })()`);

  check(
    'Telefono: righe preventivo in una colonna',
    mobileQuote.columns === 1 && mobileQuote.stacked && mobileQuote.wide,
    JSON.stringify(mobileQuote)
  );

  await evaluate(`closeModal(document.querySelector('#quote-modal'))`);
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(300);

  // Solo Metro (decisione del 23 dicembre 2026): colori e caratteri di css/theme.css
  const themeCheck = await evaluate(`({
    primary: getComputedStyle(document.querySelector('.btn.primary')).backgroundColor,
    bg: getComputedStyle(document.body).backgroundColor,
    headingFont: getComputedStyle(document.querySelector('.hello-title')).fontFamily,
    theme: document.documentElement.dataset.theme
  })`);

  check(
    'Tema predefinito Metro applicato',
    themeCheck.theme === 'metro' && themeCheck.primary === 'rgb(245, 190, 30)' &&
      themeCheck.bg === 'rgb(243, 244, 246)' && themeCheck.headingFont.includes('Hanken'),
    JSON.stringify(themeCheck)
  );

  // Logo armadio ovunque: marchio nelle schermate, icona della scheda e dell'app
  const brandCheck = await evaluate(`({
    marks: [...document.querySelectorAll('.logo-mark img')].map((img) => img.getAttribute('src')),
    faviconSvg: !!document.querySelector('link[rel="icon"][type="image/svg+xml"]')
  })`);
  const manifestTheme = await evaluate(`fetch('manifest.json').then((r) => r.json()).then((m) => m.theme_color)`);

  check(
    'Logo armadio: marchio, scheda Chrome e icona app aggiornati',
    brandCheck.marks.length >= 5 && brandCheck.marks.every((s) => s === 'icons/logo-armadio.svg') &&
      brandCheck.faviconSvg && manifestTheme === '#F3F4F6',
    JSON.stringify(brandCheck) + ' manifest=' + manifestTheme
  );

  // Menu telefono (disegni scelti dall'utente il 24 dicembre 2026):
  // Oggi, Agenda, "+" al centro (azioni rapide), Lavori, Altro
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  const mobileNav = await evaluate(`(() => {
    const nav = document.querySelector('.bottomnav').getBoundingClientRect();
    const order = [...document.querySelectorAll('#bottomnav-items > button')].map((b) => b.id || b.getAttribute('data-nav'));
    const plus = document.querySelector('#quick-open').getBoundingClientRect();
    const kids = [...document.querySelectorAll('#bottomnav-items > button')].map((b) => b.getBoundingClientRect());
    return {
      order,
      bar: [...document.querySelectorAll('.bottomnav button[data-nav]')].map((b) => b.getAttribute('data-nav')),
      sheet: [...document.querySelectorAll('.bottom-sheet button[data-nav]')].map((b) => b.getAttribute('data-nav')),
      plus: { w: Math.round(plus.width), h: Math.round(plus.height), centerDiff: Math.round(Math.abs((plus.left + plus.right) / 2 - (nav.left + nav.right) / 2)) },
      oneRow: kids.every((r) => Math.abs(r.top - plus.top) < 2 && Math.abs(r.bottom - plus.bottom) < 2),
      oldFab: !!document.querySelector('#quick-fab') || !!document.querySelector('#quick-wrap')
    };
  })()`);
  check(
    'Menu telefono: Oggi, Clienti, + al centro, Preventivi, Altro; resto in Altro',
    mobileNav.order.join(',') === 'dashboard,calendar,quick-open,jobs,more-toggle' &&
      mobileNav.bar.join(',') === 'dashboard,calendar,jobs' &&
      mobileNav.sheet.includes('quotes') && mobileNav.sheet.includes('clients') && mobileNav.sheet.includes('money') &&
      mobileNav.sheet.includes('warehouse') && mobileNav.sheet.includes('settings') &&
      !mobileNav.sheet.includes('dashboard') && !mobileNav.sheet.includes('calendar') && !mobileNav.sheet.includes('jobs') &&
      mobileNav.plus.w === 54 && mobileNav.plus.h === 54 && mobileNav.plus.centerDiff <= 2 &&
      mobileNav.oneRow && !mobileNav.oldFab,
    JSON.stringify(mobileNav)
  );

  await evaluate(`document.querySelector('#more-toggle').click()`);
  await sleep(400);
  const sheetOpen = await evaluate(`(() => {
    const box = document.querySelector('#bottom-menu');
    const nav = document.querySelector('.bottomnav').getBoundingClientRect();
    const sheet = document.querySelector('#more-sheet').getBoundingClientRect();
    return {
      open: box.classList.contains('open'),
      sheetAbove: sheet.bottom <= nav.top + 1 && sheet.top >= 0,
      navStable: Math.abs(nav.bottom - window.innerHeight) <= 1
    };
  })()`);
  await evaluate(`document.querySelector('.bottom-sheet button[data-nav="money"]').click()`);
  await sleep(350);
  const sheetNav = await evaluate(`({
    view: state.view,
    closed: !document.querySelector('#bottom-menu').classList.contains('open')
  })`);
  check(
    'Tendina Altro: si apre sopra la barra, naviga e si chiude',
    sheetOpen.open && sheetOpen.sheetAbove && sheetOpen.navStable && sheetNav.view === 'money' && sheetNav.closed,
    JSON.stringify({ sheetOpen, sheetNav })
  );

  // Azioni rapide: il "+" al centro della barra apre il menu sopra la barra e crea una spesa
  await evaluate(`document.querySelector('#quick-open').click()`);
  await sleep(250);
  const quickOpen = await evaluate(`(() => {
    const bar = document.querySelector('.bottomnav').getBoundingClientRect();
    const menu = document.querySelector('#quick-menu').getBoundingClientRect();
    return {
      open: !document.querySelector('#quick-menu').hidden,
      items: [...document.querySelectorAll('#quick-menu [data-action]')].map((b) => b.getAttribute('data-action')),
      above: menu.bottom <= bar.top && menu.left >= 0 && menu.right <= window.innerWidth && menu.top >= 0,
      plus: document.querySelector('#quick-open').classList.contains('open'),
      expanded: document.querySelector('#quick-open').getAttribute('aria-expanded')
    };
  })()`);
  await evaluate(`document.querySelector('#quick-open').click()`);
  await sleep(150);
  const quickClosed = await evaluate(`document.querySelector('#quick-menu').hidden`);
  const quickNames = await evaluate(`[...document.querySelectorAll('#quick-menu .qa-item')].map((b) => b.textContent.trim()).join(', ')`);
  check('Tasto +: voci brevi, senza «Nuovo» ripetuto', quickNames === 'Preventivo, Lavoro, Intervento, Cliente, Entrata, Spesa, Acquisto, Materiale, Nota', quickNames);
  await evaluate(`document.querySelector('#quick-open').click()`);
  await sleep(150);
  await evaluate(`document.querySelector('#quick-menu [data-action="new-entry"][data-id="spesa"]').click()`);
  await sleep(350);
  const quickModal = await evaluate(`({
    modalOpen: !document.querySelector('#expense-modal').hidden,
    kind: document.querySelector('#income-modal').hidden ? 'spesa' : 'entrata',
    menuClosed: document.querySelector('#quick-menu').hidden
  })`);
  await evaluate(`closeModal(document.querySelector('#expense-modal'))`);
  await sleep(200);
  await evaluate(`showView('dashboard')`);
  await sleep(250);
  check(
    'Azioni rapide: il + apre il menu sopra la barra, richiude e apre la spesa',
    quickOpen.open && quickOpen.items.includes('new-quote') && quickOpen.items.includes('new-job') &&
      quickOpen.items.includes('new-entry') && quickOpen.above && quickOpen.plus && quickOpen.expanded === 'true' &&
      quickClosed && quickModal.modalOpen && quickModal.kind === 'spesa' && quickModal.menuClosed,
    JSON.stringify({ quickOpen, quickClosed, quickModal })
  );

  // Le vecchie scelte del menu e il pulsante tondo sono state tolte
  await evaluate(`showView('settings')`);
  await sleep(300);
  const oldMenuGone = await evaluate(`({
    choices: document.querySelectorAll('[data-menu-bar], #menu-quick-toggle').length,
    fab: !!document.querySelector('#quick-fab') || !!document.querySelector('#quick-wrap'),
    settingsText: document.querySelector('#view-settings').innerText.includes('Menu del telefono')
  })`);
  await evaluate(`showView('dashboard')`);
  await sleep(250);
  check(
    'Impostazioni: tolte le scelte del menu telefono e il pulsante tondo',
    oldMenuGone.choices === 0 && !oldMenuGone.fab && !oldMenuGone.settingsText,
    JSON.stringify(oldMenuGone)
  );
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(300);

  // Tasto indietro: chiude il modulo aperto, poi torna alla schermata prima
  // (mai dentro un modulo appena chiuso/salvato: i moduli non sono schermate)
  await evaluate(`showView('clients')`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-action="new-client"]').click()`);
  await sleep(350);
  const backFormOpen = await evaluate(`!document.querySelector('#client-modal').hidden`);
  await evaluate(`history.back()`);
  await sleep(400);
  const afterBack1 = await evaluate(`({
    view: state.view,
    modalOpen: !document.querySelector('#client-modal').hidden
  })`);
  await evaluate(`history.back()`);
  await sleep(400);
  const afterBack2 = await evaluate(`state.view`);
  await evaluate(`showView('dashboard')`);
  await sleep(250);
  check(
    'Tasto indietro: chiude il modulo e torna alla schermata prima',
    backFormOpen && !afterBack1.modalOpen && afterBack1.view === 'clients' && afterBack2 === 'dashboard',
    JSON.stringify({ backFormOpen, afterBack1, afterBack2 })
  );

  // Indietro vero del browser, più volte di fila e senza toccare la pagina:
  // Chrome salta i passi creati senza un tocco (history.back() non lo mostra)
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  // Le prove sopra creano passi con tocchi finti, che Chrome salta: si riparte
  // da una pagina nuova, così contano solo tocchi veri come quelli dell'utente
  await openPage('Page.navigate', { url: BASE_URL + '?vero=' + Date.now() });
  await evaluate(`(() => { window.__stessaPagina = true; state.navHistory = []; showView('dashboard'); state.navHistory = []; })()`);
  const realTap = async (selector) => {
    const [x, y] = await evaluate(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await sleep(250);
  };
  const realBack = async () => {
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 8, button: 'back', clickCount: 1 });
    await sleep(400);
    return evaluate(`window.__stessaPagina ? state.view + (document.querySelector('#client-modal').hidden ? '' : '+modulo') : 'ricaricata'`);
  };
  for (const view of ['quotes', 'jobs', 'money', 'clients']) await realTap(`.side-nav [data-nav="${view}"]`);
  await realTap('#view-clients .view-head [data-action="new-client"]');
  const realBacks = [];
  for (let n = 0; n < 6; n++) realBacks.push(await realBack());
  check(
    'Tasto indietro vero, più volte di fila: mai fuori dall\'app né ricaricata',
    realBacks.join(',') === 'clients,money,jobs,quotes,dashboard,dashboard',
    realBacks.join(',')
  );
  // Dopo tante schermate i passi non superano la memoria del browser (50)
  await evaluate(`state.navHistory = Array.from({ length: 50 }, () => ({ view: 'clients', scrollY: 0 }))`);
  await realTap('.side-nav [data-nav="quotes"]');
  await evaluate(`(() => { showView('dashboard'); state.navHistory = []; })()`);
  const manySteps = await evaluate('backSteps');
  const afterMany = await realBack();
  check('Tasto indietro dopo 50 schermate: in Oggi avvisa e non ricarica l\'app',
    manySteps <= 20 && afterMany === 'dashboard', manySteps + ' ' + afterMany);
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(200);

  const euroIcon = await evaluate(`(() => {
    const path = document.querySelector('.side-nav [data-nav="money"] svg path:last-child');
    return path ? path.getAttribute('d') : '';
  })()`);

  check(
    'Icona euro della voce Soldi corretta',
    euroIcon === 'M16.5 6.6A7 7 0 1 0 16.5 17.4',
    euroIcon
  );

  const clientLabels = await evaluate(`({
    none: clientName(null),
    missing: clientName('cliente-inesistente')
  })`);
  check(
    'Senza cliente non è “cliente eliminato”',
    clientLabels.none === 'Senza cliente' && clientLabels.missing === 'Cliente eliminato',
    JSON.stringify(clientLabels)
  );

  // Aspetto: solo Metro, nessuna scelta. Betulla e Noce restano nel codice
  // e i loro controlli usano applyTheme().
  await evaluate(`showView('settings')`);
  await sleep(300);
  const themeStart = await evaluate(`({
    choices: document.querySelectorAll('input[name="theme-choice"], #theme-panel').length,
    text: /Betulla|Noce|Automatico/.test(document.querySelector('#view-settings').textContent),
    theme: document.documentElement.dataset.theme
  })`);
  check(
    'Aspetto: solo Metro, nessuna scelta in Impostazioni',
    themeStart.choices === 0 && !themeStart.text && themeStart.theme === 'metro',
    JSON.stringify(themeStart)
  );

  await evaluate(`applyTheme('betulla')`);
  await sleep(300);
  const themeBetulla = await evaluate(`(() => {
    const s = getComputedStyle(document.documentElement);
    return {
      theme: document.documentElement.dataset.theme,
      primary: s.getPropertyValue('--primary').trim(),
      bg: getComputedStyle(document.body).backgroundColor,
      headingFont: getComputedStyle(document.querySelector('.hello-title')).fontFamily,
      radius: s.getPropertyValue('--radius').trim(),
      radiusSm: s.getPropertyValue('--radius-sm').trim(),
      panel: getComputedStyle(document.querySelector('#view-settings .panel')).borderRadius,
      choice: getComputedStyle(document.querySelector('#view-settings .btn')).borderRadius
    };
  })()`);
  check(
    'Tema Betulla: angoli da variabile (14 px riquadri, 10 px controlli)',
    themeBetulla.theme === 'betulla' && themeBetulla.radius === '14px' && themeBetulla.radiusSm === '10px' &&
      themeBetulla.panel === '14px' && themeBetulla.choice === '10px',
    JSON.stringify(themeBetulla)
  );
  check(
    'Tema Betulla: colori e carattere dei titoli',
    themeBetulla.primary === '#48739E' && themeBetulla.bg === 'rgb(241, 235, 229)' &&
      themeBetulla.headingFont.includes('Instrument Sans'),
    JSON.stringify(themeBetulla)
  );

  await evaluate(`applyTheme('metro')`);
  await sleep(400);
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  const themeMetro = await evaluate(`(() => {
    const s = getComputedStyle(document.documentElement);
    /* Impostazioni non è più nell'elenco: la linguetta si guarda su Soldi */
    showView('money');
    const active = document.querySelector('.side-nav .nav-item.active');
    const nav = document.querySelector('.side-nav');
    const before = active ? getComputedStyle(active, '::before') : null;
    const navRect = nav ? nav.getBoundingClientRect() : { left: 0 };
    const itemRect = active ? active.getBoundingClientRect() : { left: 0 };
    const markerLeft = before ? itemRect.left + parseFloat(before.left || '0') : 0;
    const markerWidth = before ? parseFloat(before.width || '0') : 0;
    return {
      theme: document.documentElement.dataset.theme,
      bar: document.querySelector('meta[name="theme-color"]').content,
      font: getComputedStyle(document.querySelector('#view-settings h3')).fontFamily,
      bg: getComputedStyle(document.body).backgroundColor,
      radius: s.getPropertyValue('--radius').trim(),
      radiusSm: s.getPropertyValue('--radius-sm').trim(),
      panel: getComputedStyle(document.querySelector('#view-settings .panel')).borderRadius,
      panelHead: getComputedStyle(document.querySelector('#view-settings .panel h3')).fontSize,
      choice: getComputedStyle(document.querySelector('#view-settings .btn')).borderRadius,
      marker: {
        content: before ? before.content : 'none',
        left: before ? parseFloat(before.left || '0') : 0,
        markerLeft,
        navLeft: navRect.left,
        visible: !!before && before.content !== 'none' && markerWidth > 0 && markerLeft >= navRect.left - 0.5 && markerLeft >= -0.5
      }
    };
  })()`);
  check(
    'Tema Metro: colori, caratteri e barra del browser',
    themeMetro.theme === 'metro' && themeMetro.bar === '#F3F4F6' &&
      themeMetro.font.includes('Hanken') && themeMetro.bg === 'rgb(243, 244, 246)',
    JSON.stringify(themeMetro)
  );
  check(
    'Tema Metro: angoli squadrati (6/4 px), titoli pannello 19 px e linguetta visibile',
    themeMetro.radius === '6px' && themeMetro.radiusSm === '4px' &&
      themeMetro.panel === '6px' && themeMetro.choice === '4px' && themeMetro.panelHead === '19px' &&
      themeMetro.marker.visible,
    JSON.stringify(themeMetro)
  );

  // Nuovo aspetto: titolo una volta sola, niente menu "…" nelle righe, Salva sempre in vista,
  // testi lunghi e importi grandi dentro lo schermo
  const look = [];
  for (const [width, height, mobile] of [[1366, 768, false], [1024, 768, false], [390, 844, true], [360, 740, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await sleep(250);
    look.push(...await evaluate(`(async () => {
      const bad = [];
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const say = (ok, text) => { if (!ok) bad.push(${width} + ': ' + text); };
      const saved = { c: state.clients, q: state.quotes, j: state.jobs, i: state.interventions };
      const long = 'Studio Tecnico Associato Bianchi & Figli Srl';
      state.clients = [{ id: 'lc', name: long, address: 'Via Giuseppe Garibaldi 145/bis, 20900 Monza', phones: ['+39 333 1234567'] }];
      state.quotes = ['Bozza', 'Inviato', 'Accettato', 'Rifiutato'].map((status, n) => ({ id: 'lq' + n, number: '2026/12' + n,
        client_id: 'lc', status, date: todayISO(), total: 123456.78, lines: [{}], payments: [] }));
      state.jobs = [{ id: 'lj', title: 'Ristrutturazione completa cucina e soggiorno', client_id: 'lc', status: 'In corso', updated_at: todayISO() }];
      state.interventions = [{ id: 'li', job_id: 'lj', title: 'Sopralluogo', date: '2020-01-10', time: '09:00', status: 'Programmato' }];
      for (const view of ['clients', 'quotes', 'jobs', 'dashboard']) {
        showView(view);
        await wait(250);
        say(document.documentElement.scrollWidth <= ${width}, view + ' esce dallo schermo');
        say(document.querySelector('.topbar').offsetHeight === 0, view + ' titolo ripetuto');
      }
      showView('quotes');
      await wait(250);
      [...document.querySelectorAll('.quote-card')].forEach((card) => {
        const boxes = ['.row-main', '.row-date', '.row-status', '.row-money', '.row-go'].map((s) => card.querySelector(s).getBoundingClientRect());
        const over = boxes.some((a, n) => boxes.some((b, m) => m > n &&
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
        say(!over, 'riga preventivo con parti sovrapposte');
      });
      say(!document.querySelector('.row-menu'), 'c’è ancora il menu "…"');
      openQuoteModal(state.quotes[2]);
      await wait(300);
      const s = document.querySelector('#quote-form [type="submit"]').getBoundingClientRect();
      say(s.top >= 0 && s.bottom <= innerHeight && s.right <= ${width}, 'Salva non visibile');
      const modal = document.querySelector('#quote-modal .modal');
      say(modal.scrollWidth <= modal.clientWidth + 1, 'finestra preventivo larga');
      closeModal(document.querySelector('#quote-modal'));
      state.clients = saved.c; state.quotes = saved.q; state.jobs = saved.j; state.interventions = saved.i;
      showView('settings');
      return bad;
    })()`));
  }
  check('Nuovo aspetto: titolo unico, menu "…", Salva in vista e testi lunghi dentro lo schermo', look.length === 0, look.join(' | '));
  await send('Emulation.clearDeviceMetricsOverride');

  // Schede: si aprono toccando la riga in un punto qualsiasi, le azioni stanno
  // dentro, X e Salva restano in vista anche scorrendo in fondo (tocchi veri)
  const cards = [];
  for (const [width, height, mobile] of [[1366, 768, false], [390, 844, true], [360, 740, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await sleep(250);
    const say = (ok, text) => { if (!ok) cards.push(width + ': ' + text); };
    const press = async (x, y) => {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      await sleep(300);
    };
    await evaluate(`(() => {
      window.__salvati = [state.clients, state.quotes, state.jobs];
      state.clients = [{ id: 'sc', name: 'Cliente Scheda', phones: ['+39 333 1234567'] }];
      const lines = Array.from({ length: 12 }, () => ({ description: 'Voce', qty: 1, price: 10, vat: 22 }));
      state.quotes = [{ id: 'sq', number: 'S/1', client_id: 'sc', status: 'Accettato', date: todayISO(), total: 146.4, lines, payments: [] }];
      state.jobs = [{ id: 'sj', title: 'Lavoro scheda', client_id: 'sc', status: 'In corso', updated_at: todayISO() }];
    })()`);
    for (const [view, list, modal, wanted] of [
      ['quotes', '#quotes-list', '#quote-modal', 'print-quote,new-payment,duplicate-quote,edit-card,create-job-from-quote'],
      ['jobs', '#jobs-list', '#job-modal', 'job-expense,job-payment,use-material,duplicate-job,edit-card,close-job']]) {
      await evaluate(`showView('${view}'); window.scrollTo(0, 0)`);
      await sleep(250);
      const row = await evaluate(`(() => {
        const el = document.querySelector('${list} .row-open');
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, controls: el.querySelectorAll('button, a, select').length };
      })()`);
      say(row.controls === 1, view + ': pulsanti nella riga');
      for (const [x, y] of [[row.left + 6, row.bottom - 5], [row.right - 14, (row.top + row.bottom) / 2]]) {
        await press(x, y);
        say(await evaluate(`!document.querySelector('${modal}').hidden`), view + ': la riga non si apre');
        const inside = await evaluate(`(async () => {
          const box = document.querySelector('${modal} .modal');
          box.scrollTop = box.scrollHeight;
          await new Promise((r) => setTimeout(r, 120));
          const seen = (el) => {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return r.top >= 0 && r.bottom <= innerHeight && el.contains(hit);
          };
          // Prima la scheda da leggere, con X e Modifica in vista; poi il modulo con X e Salva
          const edit = box.querySelector('[data-action="edit-card"]');
          const readSeen = seen(box.querySelector('[data-close]')) && seen(edit) && !box.querySelector('[type="submit"]').offsetParent;
          const tools = [...box.querySelectorAll('.modal-tools [data-action], .view-actions [data-action]')].map((b) => b.dataset.action).join(',');
          edit.click();
          box.scrollTop = box.scrollHeight;
          await new Promise((r) => setTimeout(r, 120));
          const x = box.querySelector('[data-close]').getBoundingClientRect();
          return {
            readSeen,
            scrolls: box.scrollTop > 0 || box.scrollHeight <= box.clientHeight + 1,
            closeSeen: seen(box.querySelector('[data-close]')), saveSeen: seen(box.querySelector('[type="submit"]')),
            cancel: /Annulla(?! preventivo)/.test(box.textContent), remove: !box.querySelector('.modal-delete').hidden,
            tools,
            wide: box.scrollWidth > box.clientWidth + 1, x: x.left + x.width / 2, y: x.top + x.height / 2
          };
        })()`);
        say(inside.readSeen && inside.scrolls && inside.closeSeen && inside.saveSeen && !inside.cancel && inside.remove && !inside.wide && inside.tools === wanted,
          view + ': ' + JSON.stringify(inside));
        await press(inside.x, inside.y);
        say(await evaluate(`document.querySelector('${modal}').hidden`), view + ': la X non chiude');
      }
    }
    // Con modifiche non salvate non si stampa la versione vecchia
    const guard = await evaluate(`(async () => {
      const print = window.print; let printed = 0; window.print = () => { printed += 1; };
      openQuoteModal(state.quotes[0]);
      document.querySelector('#quote-notes').value = 'Nota nuova';
      document.querySelector('#quote-modal [data-action="print-quote"]').click();
      await new Promise((r) => setTimeout(r, 200));
      const changed = printed;
      closeModal(document.querySelector('#quote-modal'));
      openQuoteModal(state.quotes[0]);
      document.querySelector('#quote-modal [data-action="print-quote"]').click();
      await new Promise((r) => setTimeout(r, 200));
      closeModal(document.querySelector('#quote-modal'));
      window.print = print;
      return changed + ',' + printed;
    })()`);
    say(guard === '0,1', 'stampa con modifiche non salvate: ' + guard);
    await evaluate(`[state.clients, state.quotes, state.jobs] = window.__salvati; showView('settings')`);
  }
  check('Schede: la riga si apre ovunque, azioni dentro, X e Salva sempre in vista', cards.length === 0, cards.join(' | '));

  // Scheda da leggere, Oggi, Cerca e settimana a ore: dati giusti, testo sicuro
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  const newScreens = await evaluate(`(async () => {
    const keep = ['clients', 'apartments', 'quotes', 'payments', 'jobs', 'interventions', 'materialMovements', 'entries', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
    const t = (s) => (document.querySelector(s) || { textContent: '' }).textContent.replace(/\\s+/g, ' ').trim();
    const bad = [];
    const say = (ok, what) => { if (!ok) bad.push(what); };
    const evil = '<img src=x>';
    const mk = (id, time, status) => ({ id, job_id: 'nj', title: 'Att ' + id, date: todayISO(), time, status, notes: '' });
    state.apartments = [];
    state.clients = [{ id: 'nc', name: 'Rossi ' + evil, phones: ['+39 333 1234567'], address: 'Via Roma 1' }];
    state.quotes = [{ id: 'nq', number: 'N/1', client_id: 'nc', job_id: 'nj', status: 'Accettato', date: todayISO(), total: 122, notes: evil,
      lines: [{ description: 'Porta ' + evil, qty: 2, price: 50, vat: 22 }] }];
    state.payments = [{ id: 'np1', quote_id: state.quotes[0].id, amount: 22, date: todayISO() }];
    state.jobs = [{ id: 'nj', title: 'Cucina ' + evil, client_id: 'nc', status: 'In corso', notes: evil, updated_at: todayISO() }];
    state.entries = [{ id: 'ne', kind: 'spesa', amount: 30, date: todayISO(), category: 'Varie', job_id: 'nj' }];
    state.materialMovements = [{ id: 'nm', kind: 'uso', quantity: -2, unit_cost: 10, job_id: 'nj', date: todayISO() }];
    state.interventions = [mk('a', '08:00', 'Completato'), mk('b', '09:00', 'Programmato'), mk('c', '15:00', 'Programmato'), mk('p', '07:00', 'Programmato')];
    const realHour = hourNow;
    hourNow = () => 9.5;
    showView('dashboard');
    say(t('#today-agenda').includes('Adesso, dalle 09:00') && t('#today-agenda').includes('Att b') && t('#today-agenda').includes('Com’è andata?'), 'adesso: ' + t('#today-agenda'));
    say(t('#today-later').includes('Att a') && t('#today-later').includes('Att c') && !t('#today-later').includes('Att b'), 'dopo: ' + t('#today-later'));
    say(t('#today-late').includes('Att p') && t('#today-later').startsWith('Oggi') && t('#today-later').includes('Att p') && t('#today-later').includes('Da confermare'), 'da confermare: ' + t('#today-late') + t('#today-later'));
    hourNow = () => 8.5; refreshPhases();
    say(t('#today-agenda').includes('Prossimo di oggi, ore 09:00') && !t('#today-agenda').includes('Com’è'), 'prima dell’ora: ' + t('#today-agenda'));
    hourNow = () => 9; refreshPhases();
    say(t('#today-agenda').includes('Adesso'), 'non inizia da solo');
    state.interventions = state.interventions.filter((i) => i.id !== 'p'); renderDashboard();
    say(document.querySelector('#today-todo').hidden, 'da sistemare vuoto visibile');
    openQuoteModal(state.quotes[0]);
    const quoteText = t('#quote-modal .view-top') + t('#quote-modal .view-body');
    say(/122,00/.test(quoteText) && /Mancano 100,00/.test(quoteText) && quoteText.includes('Porta <img'), 'preventivo: ' + quoteText);
    state.payments = state.payments.concat({ id: 'np2', quote_id: state.quotes[0].id, amount: 100, date: todayISO() });
    renderCurrentView();
    say(t('#quote-modal .view-top').includes('Pagato tutto'), 'scheda non aggiornata dopo il pagamento');
    document.querySelector('#quote-modal [data-action="edit-card"]').click();
    say(document.querySelector('#quote-lines .line-desc').offsetParent && document.querySelector('#quote-notes').value === evil, 'Modifica non apre il modulo');
    closeModal(document.querySelector('#quote-modal'));
    openJobModal(state.jobs[0]);
    const jobText = t('#job-modal .view-body');
    say(/Materiali 20,00 €, altre spese 30,00 €/.test(jobText) && /50,00/.test(jobText) && document.querySelectorAll('#job-modal .view-steps .now').length === 1, 'lavoro: ' + jobText);
    say(t('#job-modal .view-actions').includes('Concludi lavoro') && !t('#job-modal .modal-tools').includes('Foto') && t('#job-modal .view-status') === 'In corso', 'azione del lavoro');
    hourNow = realHour;
    closeModal(document.querySelector('#job-modal'));
    openSearch();
    const input = document.querySelector('#search-text');
    const find = (v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelectorAll('.search-hit').length; };
    say(find('rossi') === 3 && find('porta') === 1 && find('zzz') === 0 && t('#search-results').includes('Non ho trovato'), 'cerca');
    find('cucina');
    document.querySelector('.search-hit').click();
    await new Promise((r) => setTimeout(r, 200));
    say(document.querySelector('#search-modal').hidden && !document.querySelector('#job-modal').hidden, 'risultato non aperto');
    closeModal(document.querySelector('#job-modal'));
    // Sei attività alla stessa ora e una a tarda sera: niente esce dal giorno
    state.interventions = Array.from({ length: 6 }, (_, n) => mk('s' + n, '10:00', 'Programmato')).concat([mk('sera', '23:30', 'Programmato'), mk('libera', '', 'Programmato')]);
    state.calendarMode = 'week'; state.calendarDate = todayISO(); showView('calendar');
    const box = document.querySelector('.cal-week-day.today .cal-hours');
    const area = box.getBoundingClientRect();
    const rects = [...box.querySelectorAll('.cal-ev')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
    say(rects.length === 4 && rects.every((r) => r.left >= area.left && r.right <= area.right + 1 && r.bottom <= area.bottom + 1), 'settimana: ' + rects.length);
    say(rects.every((r, i) => rects.every((q, j) => i === j || r.right <= q.left + 1 || q.right <= r.left + 1 || r.bottom <= q.top + 1 || q.bottom <= r.top + 1)), 'attività sovrapposte');
    say(t('.cal-more') === '+4' && t('.cal-week-day.today .cal-week-top').includes('Att libera'), 'altre attività: ' + t('.cal-more'));
    say(!document.querySelector('#app img[src="x"], .modal img[src="x"]'), 'testo utente non protetto');
    keep.forEach(([k, v]) => { state[k] = v; });
    showView('settings');
    return bad.join(' | ');
  })()`);
  check('Schermate nuove: Oggi, scheda preventivo e lavoro, Cerca, settimana a ore', newScreens === '', newScreens);
  await send('Emulation.clearDeviceMetricsOverride');
  // Difetti della revisione: la scheda e il modulo partono dagli stessi dati
  const cardFixes = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const keep = ['clients', 'jobs', 'quotes', 'interventions'].map((k) => [k, state[k]]);
    const real = { job: Store.saveJob, visit: Store.saveIntervention };
    const bad = [];
    const say = (ok, what) => { if (!ok) bad.push(what); };
    const job = { id: 'fj', title: 'Porta', client_id: null, status: 'Completato', notes: 'vecchia', photos: [], updated_at: 'v1' };
    const quote = { id: 'fq', number: 'F/1', client_id: 'fc', status: 'Accettato', date: todayISO(), total: 10, notes: 'vecchia', lines: [{ description: 'Voce', qty: 1, price: 10, vat: 0 }], payments: [], updated_at: 'v1' };
    state.clients = [{ id: 'fc', name: 'Cliente' }];
    state.quotes = [quote]; state.jobs = [job]; state.interventions = [];
    const jobModal = document.querySelector('#job-modal');
    const quoteModal = document.querySelector('#quote-modal');

    openJobModal(job);
    state.jobs = [{ ...job, status: 'In corso', notes: 'nuova', updated_at: 'v2' }];
    renderCurrentView();
    editCard('job-modal');
    say(document.querySelector('#job-notes').value === 'nuova' && openedRows.get('fj') === 'v2', 'modulo del lavoro vecchio');
    document.querySelector('#job-notes').value = 'a metà';
    closeModal(jobModal);

    openQuoteModal(quote);
    state.quotes = [{ ...quote, notes: 'nuova', updated_at: 'v2' }];
    renderAll();
    say(quoteModal.querySelector('.view-body').textContent.includes('nuova'), 'scheda ferma dopo Aggiorna');
    editCard('quote-modal');
    say(document.querySelector('#quote-notes').value === 'nuova', 'modulo del preventivo vecchio');
    document.querySelector('#quote-notes').value = 'Sto scrivendo';
    state.quotes = [{ ...quote, notes: 'altra', updated_at: 'v3' }];
    renderAll();
    say(document.querySelector('#quote-notes').value === 'Sto scrivendo' && openedRows.get('fq') === 'v2', 'modulo in modifica toccato');
    closeModal(quoteModal);

    // Rete lenta: "Crea il lavoro" toccato due volte
    quote.apartment_id = 'fa';
    state.quotes = [quote];
    state.jobs = [];
    let created = 0;
    const realFromQuote = Store.createJobFromQuote;
    Store.createJobFromQuote = async (quoteId, j) => {
      created += 1;
      const row = { ...j, id: 'new' + created, client_id: 'fc', status: 'Da iniziare' };
      await wait(200);
      state.jobs = state.jobs.concat(row);
      state.quotes = state.quotes.map((x) => (x.id === quoteId ? { ...x, job_id: row.id } : x));
      return row;
    };
    await Promise.all([handleAction('create-job-from-quote', 'fq'), handleAction('create-job-from-quote', 'fq')]);
    say(created === 1, 'lavori creati: ' + created);
    closeModal(jobModal);
    state.jobs = []; created = 0;
    state.quotes = [quote, { ...quote, id: 'fq2', number: 'F/2' }];
    await Promise.all(['fq', 'fq2', 'fq'].map((q) => handleAction('create-job-from-quote', q)));
    say(created === 2, 'preventivi incrociati, lavori creati: ' + created);
    closeModal(jobModal);

    // Pagamenti: chiusa la finestra il cursore torna sul suo pulsante
    openQuoteModal(state.quotes[0]);
    quoteModal.querySelector('[data-action="new-payment"]').focus();
    openPaymentModal(state.quotes[0]);
    renderCurrentView();
    closeModal(document.querySelector('#payment-modal'));
    say((document.activeElement.dataset || {}).action === 'new-payment', 'cursore perso dopo i pagamenti');
    closeModal(quoteModal);

    Store.createJobFromQuote = realFromQuote; Store.saveIntervention = real.visit;
    keep.forEach(([k, v]) => { state[k] = v; });
    showView('settings');
    return bad.join(' | ');
  })()`);
  check('Schede e moduli sempre sugli stessi dati, niente lavori doppi né doppi tocchi', cardFixes === '', cardFixes);

  // Rete lenta: l'eliminazione finita tardi non chiude la scheda aperta nel frattempo
  const lateDelete = await evaluate(`(async () => {
    const kept = state.quotes;
    const real = Store.deleteQuote;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    state.quotes = ['lenta', 'altra'].map((id) => ({ id, number: id, client_id: null, status: 'Bozza', date: todayISO(), total: 0, lines: [], payments: [] }));
    Store.deleteQuote = async (id) => { await wait(500); state.quotes = state.quotes.filter((q) => q.id !== id); };
    const modal = document.querySelector('#quote-modal');
    const remove = async () => { modal.querySelector('.modal-delete').click(); await wait(100); document.querySelector('#confirm-ok').click(); await wait(100); };
    openQuoteModal(state.quotes[0]);
    await remove();
    closeModal(modal);
    openQuoteModal(state.quotes[1]);
    document.querySelector('#quote-notes').value = 'Sto scrivendo';
    await wait(700);
    const safe = !modal.hidden && document.querySelector('#quote-notes').value === 'Sto scrivendo' && state.quotes.length === 1;
    await remove();
    closeModal(modal);
    document.querySelector('#btn-logout-settings').focus(); // il pulsante da cui si apre la finestra
    openJobModal(null);
    await wait(120); // la finestra appena aperta sposta il cursore da sola
    document.querySelector('#job-client-search').focus();
    await wait(600);
    const cursor = document.activeElement === document.querySelector('#job-client-search');
    closeModal(document.querySelector('#job-modal'));
    state.quotes = [{ id: 'terza', number: 'terza', client_id: null, status: 'Bozza', date: todayISO(), total: 0, lines: [], payments: [] }];
    openQuoteModal(state.quotes[0]);
    await remove();
    await wait(700);
    const closed = modal.hidden && state.quotes.length === 0;
    Store.deleteQuote = real;
    state.quotes = kept;
    showView('settings');
    return [safe, cursor, closed].join(',');
  })()`);
  check('Eliminazione lenta: non chiude la scheda aperta nel frattempo', lateDelete === 'true,true,true', lateDelete);

  // Galleria del lavoro (Fase 3): caricamento, filtri, schermo intero, condivisione
  const galleryRun = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await wait(50); return !!test(); };
    const q = (s) => document.querySelector(s);
    const tiles = () => [...document.querySelectorAll('#job-gallery .photo-tile')];
    const files = window.__fakeFiles;
    const consoleError = console.error;
    console.error = () => {};
    const out = {};
    const picture = (name, day) => new Promise((resolve) => {
      const c = document.createElement('canvas');
      c.width = 40; c.height = 30;
      c.getContext('2d').fillRect(0, 0, 20, 20);
      c.toBlob((b) => resolve(new File([b], name, { type: 'image/png', lastModified: new Date('2026-12-0' + day + 'T10:00:00').getTime() })), 'image/png');
    });
    const before = state.media.map((m) => m.id);
    const home = state.apartments[0];
    const make = (title) => Store.saveRow('jobs', { title, client_id: home.client_id, apartment_id: home.id, status: 'Da iniziare' });
    const job = await make('Galleria');
    const other = await make('Altro lavoro');
    const visit = await Store.saveRow('interventions', { job_id: job.id, title: 'Posa <b>x</b>', date: todayISO(), all_day: true, status: 'Programmato' });
    openJobModal(job);
    out.empty = q('#job-gallery').textContent.includes('Nessuna foto ancora') && tiles().length === 0;
    /* Tre foto, la seconda cade: le altre entrano e Riprova recupera la sua */
    const three = [await picture('a.png', 3), await picture('b.png', 1), await picture('c.png', 2)];
    const realAdd = Store.addMedia;
    let calls = 0;
    Store.addMedia = async function (...args) { calls += 1; if (calls === 2) throw new Error('Failed to fetch'); return realAdd.apply(Store, args); };
    const first = addJobPhotos(job.id, three);
    out.progress = q('#job-gallery').textContent.includes('Carico la foto 1 di 3');
    openJobModal(other);
    await first;
    Store.addMedia = realAdd;
    /* Con una foto in coda, uscire lo dice; Aggiorna non ricarica */
    let leave = null;
    const realAsk = askConfirm;
    askConfirm = async (o) => { leave = o; return false; };
    await logout();
    const queued = photoQueue;
    photoQueue = [];
    const said = leave.message;
    await logout();
    photoQueue = queued;
    askConfirm = realAsk;
    out.leaving = said.includes('Una foto non è ancora stata caricata') && !leave.message.includes('foto') && !!state.user;
    out.right = jobPhotos(job.id).length === 2 && jobPhotos(other.id).length === 0 && tiles().length === 0;
    const stop = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(stop);
    out.warned = stop.defaultPrevented;
    openJobModal(job);
    out.failed = q('#job-gallery .photo-progress.failed').textContent.includes('Una foto non è stata caricata') && /Motivo: \\S/.test(q('#job-gallery .photo-progress.failed').textContent);
    await handleAction('photo-retry', '');
    out.retry = tiles().length === 3 && photoQueue.length === 0 && !q('#job-gallery .photo-progress');
    /* Ordine dello scatto, intervento di oggi collegato da solo */
    const rows = jobPhotos(job.id);
    out.order = rows.map((m) => new Date(m.taken_at).getDate()).join() === '1,2,3' && rows.every((m) => m.intervention_id === visit.id);
    out.thumbs = await until(() => tiles().every((el) => (el.querySelector('img').getAttribute('src') || '').includes('-mini.jpg')));
    /* Una risposta lenta per altre foto non segna «Non disponibile» queste */
    const realUrls = mediaUrls;
    mediaUrls = async () => new Map();
    await showThumbs(q('#job-gallery'), [{ id: 'altra' }]);
    out.slow = !q('#job-gallery .photo-tile.missing');
    await showThumbs(q('#job-gallery'), [rows[0]]);
    out.slow = out.slow && document.querySelectorAll('#job-gallery .photo-tile.missing').length === 1;
    mediaUrls = realUrls;
    await showThumbs(q('#job-gallery'), rows);
    out.slow = out.slow && !q('#job-gallery .photo-tile.missing');
    /* Un file che non è una foto non resta in coda */
    await addJobPhotos(job.id, [new File(['x'], 'rotta.png', { type: 'image/png' })]);
    out.broken = photoQueue.length === 0 && jobPhotos(job.id).length === 3;
    /* Divise per intervento (richiesta del 26 dicembre 2026), senza prima/durante/dopo: la foto nuova va dove si sta guardando */
    const chips = () => [...document.querySelectorAll('#job-gallery .photo-visits .chip')];
    const heads = () => [...document.querySelectorAll('#job-gallery .photo-group')].map((h) => h.textContent);
    const chip = (text) => chips().find((c) => c.textContent.includes(text));
    const later = await Store.saveRow('interventions', { job_id: job.id, title: 'Consegna', date: '2099-01-02', all_day: true, status: 'Programmato' });
    out.none = !/Prima|Durante|Dopo/.test(q('#job-gallery').textContent) && !q('#photo-visit') && !chip('Consegna') && !heads().length;
    await Store.saveRow('media', { ...rows[0], intervention_id: later.id });
    await Store.saveRow('media', { ...rows[1], intervention_id: null });
    renderGallery();
    out.visits = chips().length === 4 && !q('#job-gallery .photo-visits b') && chip('Posa <b>x</b>').textContent.startsWith(fmtDate(todayISO())) &&
      heads().length === 3 && heads()[1].includes('2 gen 2099 · Consegna') && heads()[2] === 'Senza intervento' &&
      tiles().map((el) => el.dataset.id).join() === [rows[2], rows[0], rows[1]].map((m) => m.id).join();
    chip('Consegna').click();
    await addJobPhotos(job.id, [await picture('d.png', 4)]);
    out.filter = tiles().length === 2 && !heads().length && jobPhotos(job.id).filter((m) => m.intervention_id === later.id).length === 2;
    chip('Senza intervento').click();
    out.filter = out.filter && tiles().length === 1;
    chip('Tutte').click();
    for (const m of jobPhotos(job.id)) await Store.saveRow('media', { ...m, intervention_id: visit.id });
    await Store.deleteIntervention(later.id);
    renderGallery();
    /* Schermo intero: frecce, dito, didascalia */
    tiles()[0].click();
    await wait(80);
    const title = () => q('#photo-title').textContent;
    const key = (name) => document.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
    out.open = !q('#photo-modal').hidden && title() === 'Foto 1 di 4' && q('#photo-prev').disabled;
    out.full = await until(() => (q('#photo-image').getAttribute('src') || '').includes(rows[0].storage_path));
    key('ArrowRight');
    out.key = title() === 'Foto 2 di 4';
    key('ArrowLeft'); key('ArrowLeft');
    out.edge = title() === 'Foto 1 di 4';
    const stage = q('#photo-stage');
    const swipe = (from, to) => {
      const touch = (x) => new Touch({ identifier: 1, target: stage, clientX: x, clientY: 100 });
      stage.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(from)], changedTouches: [touch(from)] }));
      stage.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(to)] }));
    };
    swipe(300, 100);
    out.swipe = title() === 'Foto 2 di 4';
    swipe(300, 290);
    out.tap = title() === 'Foto 2 di 4';
    q('#photo-modal [data-action="photo-edit"]').click();
    q('#photo-form-caption').value = 'Porta <i>nuova</i>';
    q('#photo-form-phase').value = 'durante';
    q('#photo-form-visit').value = '';
    key('ArrowRight');
    out.still = title() === 'Foto 2 di 4' && !q('#photo-form').hidden;
    q('#photo-form').requestSubmit();
    out.edit = await until(() => q('#photo-form').hidden) && q('#photo-caption').textContent === 'Porta <i>nuova</i>' && q('#photo-info').textContent.startsWith('Durante');
    const edited = jobPhotos(job.id)[1];
    out.saved = edited.phase === 'durante' && edited.intervention_id === null && edited.storage_path === rows[1].storage_path;
    /* Elimina: resta aperta sulla foto dopo */
    q('#photo-modal [data-action="photo-delete"]').click();
    await wait(80);
    q('#confirm-ok').click();
    out.deleted = await until(() => title() === 'Foto 2 di 3') && jobPhotos(job.id).length === 3 && !files.has(edited.storage_path);
    closeModal(q('#photo-modal'));
    /* Condividi: due foto; annullata resta la scelta; senza condivisione scarica */
    const kept = { share: navigator.share, can: navigator.canShare, down: downloadFile };
    const put = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true, writable: true });
    let shared = [];
    let refuse = 'AbortError';
    put('canShare', () => true);
    put('share', async (data) => { if (refuse) throw new DOMException('no', refuse); shared = data.files; });
    await handleAction('photo-pick', '');
    tiles()[0].click(); tiles()[2].click(); tiles()[1].click(); tiles()[1].click();
    out.picked = q('[data-action="photo-share-picked"]').textContent === 'Condividi (2)' && q('#photo-modal').hidden;
    await handleAction('photo-share-picked', '');
    out.cancelled = gallery.picked.size === 2;
    refuse = 'NotAllowedError';
    await handleAction('photo-share-picked', '');
    out.again = q('#toasts').textContent.includes('tocca di nuovo Condividi') && gallery.picked.size === 2;
    refuse = '';
    await handleAction('photo-share-picked', '');
    out.shared = shared.length === 2 && shared.every((f) => f.type === 'image/jpeg' && f.size > 0) && !gallery.picking;
    const downloaded = [];
    downloadFile = (name) => { downloaded.push(name); };
    put('canShare', undefined);
    await sharePhotos(jobPhotos(job.id).slice(0, 2));
    out.download = downloaded.join() === 'foto-1.jpg,foto-2.jpg';
    downloadFile = kept.down;
    delete navigator.share; delete navigator.canShare;
    /* Vecchio backup: le foto dentro il lavoro entrano nell'archivio */
    const known = new Set(state.jobs.map((j) => j.id));
    const canvas = document.createElement('canvas');
    canvas.width = 8; canvas.height = 8;
    const counts = await importBackupData({ jobs: [{ id: 'v1', title: 'Vecchio backup', status: 'Da iniziare', photos: [{ data_url: canvas.toDataURL('image/png'), caption: 'Una volta' }] }] });
    const old = state.jobs.find((j) => !known.has(j.id));
    out.oldBackup = counts.media === 1 && counts.mediaMissing === 0 && jobPhotos(old.id).length === 1 && jobPhotos(old.id)[0].caption === 'Una volta';
    /* 50 foto: tutte dentro, una richiesta sola di indirizzi e solo miniature */
    const many = await make('Cinquanta foto');
    openJobModal(many);
    const pictures = [];
    for (let i = 0; i < 50; i += 1) pictures.push(await picture('f' + i + '.png', 1 + i % 9));
    await addJobPhotos(many.id, pictures);
    closeModal(q('#job-modal'));
    mediaUrlCache.clear();
    window.__fakeCalls = [];
    openJobModal(many);
    out.fifty = tiles().length === 50 && photoQueue.length === 0 &&
      await until(() => tiles().every((el) => (el.querySelector('img').getAttribute('src') || '').includes('-mini.jpg'))) &&
      window.__fakeCalls.filter((c) => c === 'sign storage').length === 1;
    /* Eliminando il lavoro se ne vanno anche foto e file */
    const realConfirm = askConfirm;
    let asked = '';
    askConfirm = async (o) => { asked = o.message; return true; };
    const gone = jobPhotos(job.id);
    await handleAction('delete-job', job.id);
    out.jobGone = asked.includes('anche le sue 3 foto') && gone.every((m) => !files.has(m.storage_path) && !files.has(m.thumb_path) && !state.media.some((r) => r.id === m.id));
    await handleAction('delete-job', old.id);
    await Store.deleteClient(old.client_id);
    await handleAction('delete-job', other.id);
    await handleAction('delete-job', many.id);
    askConfirm = realConfirm;
    out.clean = state.media.map((m) => m.id).join() === before.join();
    closeModal(q('#job-modal'));
    console.error = consoleError;
    return out;
  })()`);
  const galleryOk = (...keys) => keys.every((k) => galleryRun[k] === true);
  const galleryBad = JSON.stringify(Object.entries(galleryRun).filter(([, v]) => v !== true));
  check('Galleria: più foto insieme, Riprova dopo un errore, mai nel lavoro sbagliato',
    galleryOk('empty', 'progress', 'right', 'leaving', 'warned', 'failed', 'retry', 'broken'), galleryBad);
  check('Galleria: ordine, filtri per momento e intervento, miniature',
    galleryOk('order', 'thumbs', 'slow', 'none', 'filter', 'visits'), galleryBad);
  check('Galleria: 50 foto su un lavoro, solo miniature e una richiesta sola', galleryOk('fifty'), galleryBad);
  check('Galleria: schermo intero con frecce e dito, didascalia, elimina',
    galleryOk('open', 'full', 'key', 'edge', 'swipe', 'tap', 'still', 'edit', 'saved', 'deleted'), galleryBad);
  check('Galleria: condividi una o più foto, altrimenti si scaricano',
    galleryOk('picked', 'cancelled', 'again', 'shared', 'download'), galleryBad);
  check('Galleria: foto dei vecchi backup recuperate, lavoro eliminato con le sue foto',
    galleryOk('oldBackup', 'jobGone', 'clean'), galleryBad);

  // Note con avviso (richiesta del 26 dicembre 2026): alla data e ora compaiono in Oggi
  const noted = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await wait(50); return !!test(); };
    const q = (s) => document.querySelector(s);
    const out = {};
    const view = state.view;
    const realNow = nowMoment;
    const realConfirm = askConfirm;
    const consoleError = console.error;
    console.error = () => {};
    const day = shiftCalendarDate(todayISO(), 'day', 1);
    try {
      out.menu = !!q('.side-nav [data-nav="notes"]') && !!q('#more-sheet-items [data-nav="notes"]') && !!q('#quick-menu [data-action="new-note"]');
      showView('notes');
      out.vuota = q('#notes-list').textContent.includes('Nessuna nota ancora');
      q('#view-notes [data-action="new-note"]').click();
      await wait(50);
      const form = q('#note-form');
      const next = () => form.querySelector('[data-step-next]').click();
      out.tappe = [...form.querySelectorAll('.step-path button')].map((b) => b.textContent).join() === 'Nota,Avviso';
      next();
      out.obbligatoria = formStep(form) === 1 && !q('#note-error').hidden;
      q('#note-body').value = 'Chiamare <b>marmista</b>\\nper il top';
      next();
      q('#note-time').value = '09:30';
      form.requestSubmit();
      out.senzaGiorno = q('#note-error').textContent.includes('anche il giorno') && !state.notes.length;
      q('#note-date').value = '12026-12-30';
      if (!q('#note-date').value) q('#note-date').value = '1026-12-30';
      form.requestSubmit();
      out.anno = q('#note-error').textContent.includes('anno') && !state.notes.length;
      out.giornoRotto = ROW_BUILDERS.notes({ body: 'x', remind_date: '2026-13-45', remind_time: '09:00' }).remind_date === null &&
        ROW_BUILDERS.notes({ body: 'x', remind_date: '2028-02-29' }).remind_date === '2028-02-29';
      q('#note-date').value = day;
      window.__fakeFail = { op: 'insert', table: 'notes', after: true };
      form.requestSubmit();
      await until(() => !q('#note-error').hidden && !q('#note-submit').disabled);
      out.persa = !q('#note-modal').hidden && !state.notes.length;
      window.__fakeFail = null;
      form.requestSubmit();
      out.salvata = await until(() => q('#note-modal').hidden) && state.notes.length === 1;
      const note = state.notes[0];
      out.dati = note.remind_date === day && note.remind_time === '09:30' && note.done === false;
      out.elenco = q('#notes-list').textContent.includes('Chiamare <b>marmista</b>') && !q('#notes-list b');
      /* Un minuto prima non c'è, all'ora giusta arriva da sola */
      showView('dashboard');
      nowMoment = () => day + ' 09:29';
      refreshPhases();
      out.prima = q('#today-notes').hidden;
      nowMoment = () => day + ' 09:30';
      refreshPhases();
      out.arriva = !q('#today-notes').hidden && q('#today-notes').textContent.includes('marmista');
      window.__fakeCalls = [];
      q('#today-notes [data-action="done-note"]').click();
      q('#today-notes [data-action="done-note"]').click();
      out.fatta = await until(() => q('#today-notes').hidden) && state.notes[0].done === true;
      await wait(100);
      out.unaVolta = window.__fakeCalls.filter((c) => c === 'update notes').length === 1;
      /* Con un avviso nuovo torna da fare */
      openNoteModal(state.notes[0]);
      q('#note-time').value = '09:10';
      form.requestSubmit();
      await until(() => q('#note-modal').hidden);
      out.riparte = state.notes[0].done === false && !q('#today-notes').hidden;
      const backup = buildBackupJson(emptyBusinessProfile(), { ...state, media: [] });
      const counts = await importBackupData({ notes: [null].concat(backup.notes) });
      const copy = state.notes.find((n) => n.id !== note.id);
      out.backup = counts.notes === 1 && copy.body === note.body && copy.remind_date === day && copy.remind_time === '09:10';
      let asked = 0;
      askConfirm = async () => { asked += 1; return asked > 1; };
      await handleAction('delete-note', copy.id);
      out.annulla = state.notes.length === 2;
      await handleAction('delete-note', copy.id);
      await handleAction('delete-note', note.id);
      out.elimina = asked === 3 && !state.notes.length && q('#today-notes').hidden;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    nowMoment = realNow;
    askConfirm = realConfirm;
    console.error = consoleError;
    window.__fakeFail = null;
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    showView(view, true);
    return out;
  })()`);
  check('Note: menu, avviso che compare in Oggi all’ora giusta, fatto, backup ed eliminazione',
    !noted.errore && Object.keys(noted).length === 19 && Object.values(noted).every((value) => value === true), JSON.stringify(noted));

  // Elenchi a card (richiesta del 26 dicembre 2026): ogni riga ha il suo bordo e uno spazio dopo
  const rowCards = await evaluate(`(() => {
    const box = document.createElement('div');
    document.querySelector('.main').append(box);
    const names = ['quote-card', 'job-card', 'c-item', 'note-card', 'mini-row', 'other-row', 'reminder-row', 'search-hit', 'view-row', 'apt-row', 'payment-row'];
    const bad = names.filter((name) => {
      box.innerHTML = ('<div class="' + name + '">riga</div>').repeat(2);
      return [...box.children].some((row) => {
        const s = getComputedStyle(row);
        return ['Top', 'Right', 'Bottom', 'Left'].some((side) => s['border' + side + 'Width'] !== '1px') || parseFloat(s.marginBottom) < 8;
      });
    });
    box.remove();
    return bad;
  })()`);
  check('Elenchi: ogni riga è una card, con bordo e spazio', rowCards.length === 0, rowCards.join());

  // Card compatte (richiesta del 26 dicembre 2026): il dato breve sta accanto al titolo, quello lungo sotto
  const compact = await evaluate(`(() => {
    const box = document.createElement('div');
    box.style.width = '320px';
    document.querySelector('.main').append(box);
    const beside = (title, value) => {
      const a = box.querySelector(title).getBoundingClientRect();
      const b = box.querySelector(value).getBoundingClientRect();
      return b.left >= a.right && b.top < a.bottom && b.right <= box.getBoundingClientRect().right;
    };
    const text = (value) => { box.innerHTML = viewCard('Quando', '<p class="view-text">' + value + '</p>'); return beside('h3', 'p'); };
    const out = { breve: text('18 nov 2026'), lungo: !text('Via Washington 18, Milano, 20146, piano 3, interno 7, scala B') && box.scrollWidth <= 320 };
    box.innerHTML = viewCard('Lavori', openRow('edit-job', 'x', 'Cucina', 'In corso'));
    out.riga = beside('.view-name', '.row-sub');
    box.innerHTML = viewCard('A che punto siamo', '<p class="view-status">' + statusBadge('In corso') + '</p><ol class="view-steps"><li>uno</li></ol>');
    out.stato = beside('h3', '.badge') && box.querySelector('ol').getBoundingClientRect().top >= box.querySelector('h3').getBoundingClientRect().bottom;
    box.remove();
    return out;
  })()`);
  /* Sul telefono anche la freccia apre la card: niente deve coprire il tocco */
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
  Object.assign(compact, await evaluate(`(() => {
    const box = document.createElement('div');
    box.style.cssText = 'position: fixed; inset: 0; z-index: 9999; background: #fff';
    document.body.append(box);
    const out = {};
    ['quote-card', 'job-card', 'payment-row money-row'].forEach((name) => {
      box.innerHTML = '<div class="' + name + ' row-open">' + rowTitle('Titolo', 'x', 'x') + ROW_GO + '</div>';
      const r = box.querySelector('.row-go').getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      out[name] = !!hit && hit.classList.contains('row-title');
    });
    box.remove();
    return out;
  })()`));
  await send('Emulation.clearDeviceMetricsOverride');
  check('Card compatte: il dato breve sta accanto al titolo, quello lungo va sotto senza uscire',
    Object.values(compact).every((value) => value === true), JSON.stringify(compact));

  // Misure (richiesta del 26 dicembre 2026): stanno nell'appartamento e si vedono dal lavoro
  const measured = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (test) => { for (let i = 0; i < 60 && !test(); i += 1) await wait(50); return !!test(); };
    const q = (s) => document.querySelector(s);
    const text = (s) => (q(s) || { textContent: '' }).textContent;
    const out = {};
    const mediaBefore = state.media.length;
    const consoleError = console.error;
    console.error = () => {};
    try {
      const client = await Store.saveClient({ name: 'Cliente misure' });
      const home = await Store.saveApartment({ client_id: client.id, label: 'Casa misure', address: 'Via Prova 1', city: 'Milano' });
      const job = await Store.saveRow('jobs', { title: 'Armadio', client_id: client.id, apartment_id: home.id, status: 'Da iniziare' });
      openJobModal(job);
      q('#job-modal [data-action="new-measure"]').click();
      await wait(50);
      const form = q('#measure-form');
      const next = () => form.querySelector('[data-step-next]').click();
      const set = (row, side, value) => { q('#measure-lines .measure-row:nth-child(' + row + ') [data-side="' + side + '"]').value = value; };
      out.tappe = [...form.querySelectorAll('.step-path button')].map((b) => b.textContent).join() === 'Nome,Misure,Foto';
      next();
      out.nome = formStep(form) === 1 && text('#measure-error').includes('Scrivi che cosa');
      q('#measure-name').value = 'Cucina <b>parete</b>';
      next();
      set(1, 'w', '240.55');
      next();
      out.decimali = formStep(form) === 2 && text('#measure-error').includes('un decimale');
      set(1, 'w', '240.5'); set(1, 'h', '270');
      q('#measure-add-line').click();
      q('#measure-lines .measure-row:nth-child(2) .measure-label').value = 'Vano';
      next();
      out.vuota = formStep(form) === 2 && text('#measure-error').includes('Vano');
      set(2, 'd', '60');
      next();
      out.foto = formStep(form) === 3;
      const typed = readMeasureLines();
      q('#measure-lines').insertAdjacentHTML('beforeend', measureRowHtml({ w: 1 }).repeat(99));
      form.requestSubmit();
      out.troppe = formStep(form) === 2 && text('#measure-error').includes('Al massimo 100') && state.measures.length === 0;
      q('#measure-lines').innerHTML = typed.map(measureRowHtml).join('');
      next();
      q('#measure-notes').value = 'fuori squadra';
      const c = document.createElement('canvas');
      c.width = 40; c.height = 30;
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      attachmentsOf('measure-modal').files.push(new File([blob], 'muro.png', { type: 'image/png' }));
      /* La riga è scritta ma la risposta si perde: riprovando resta una sola */
      window.__fakeFail = { op: 'insert', table: 'measures', after: true };
      form.requestSubmit();
      await until(() => !q('#measure-error').hidden && !q('#measure-submit').disabled);
      out.persa = !q('#measure-modal').hidden && state.measures.length === 0;
      window.__fakeFail = null;
      form.requestSubmit();
      out.salvata = await until(() => q('#measure-modal').hidden) && state.measures.length === 1;
      const measure = state.measures[0];
      out.dati = JSON.stringify(measure.lines) === JSON.stringify([{ label: '', w: 240.5, h: 270, d: 0 }, { label: 'Vano', w: 0, h: 0, d: 60 }]) && measure.apartment_id === home.id;
      const card = '#job-modal .view-body';
      out.lavoro = text(card).includes('Cucina <b>parete</b>') && text(card).includes('L 240,5 × H 270 cm · Vano: P 60 cm · fuori squadra · 1 allegato') && !q(card + ' .search-hit b');
      out.galleria = jobPhotos(job.id).length === 0 && state.media.some((m) => m.measure_id === measure.id);
      closeModal(q('#job-modal'));
      openApartmentModal(home);
      out.appartamento = text('#apartment-modal .view-body').includes('Cucina <b>parete</b>');
      q('#apartment-modal [data-action="edit-measure"]').click();
      await wait(50);
      out.modifica = formStep(form) === 2 && !q('#measure-submit').hidden && q('#measure-lines [data-side="w"]').value === '240.5';
      set(1, 'w', '241');
      form.requestSubmit();
      await until(() => q('#measure-modal').hidden);
      out.aggiornata = state.measures.length === 1 && state.measures[0].lines[0].w === 241 && text('#apartment-modal .view-body').includes('L 241');
      closeModal(q('#apartment-modal'));
      /* Backup e ritorno, file per Excel */
      const backup = buildBackupJson(emptyBusinessProfile(), { ...state, media: [] });
      const only = { clients: backup.clients.filter((x) => x.id === client.id), apartments: backup.apartments.filter((x) => x.id === home.id), measures: backup.measures };
      const counts = await importBackupData(only);
      const copy = state.measures.find((m) => m.id !== measure.id);
      out.backup = counts.measures === 1 && copy.apartment_id !== home.id && JSON.stringify(copy.lines) === JSON.stringify(state.measures.find((m) => m.id === measure.id).lines);
      const table = CSV_TABLES.measures;
      const csv = toCsv(table.rows(), table.columns(csvNames()));
      out.excel = table.rows().length === 4 && csv.includes('Vano') && csv.includes('241');
      /* Eliminando il cliente importato la misura se ne va con lui, e lo dice */
      const realConfirm = askConfirm;
      let asked = '';
      askConfirm = async (o) => { asked = o.message; return true; };
      await handleAction('delete-client', apartmentById(copy.apartment_id).client_id);
      out.cliente = asked.includes('Anche la misura') && state.measures.length === 1;
      await handleAction('delete-job', job.id);
      /* L'archivio non risponde: l'appartamento va via, ma la foto rimasta si dice */
      window.__fakeFail = { op: 'remove', table: 'storage' };
      await handleAction('delete-apartment', home.id);
      window.__fakeFail = null;
      const orphans = state.media.filter((m) => String(m.storage_path).includes('/measures/'));
      out.avvisa = orphans.length === 1 && [...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('foto delle misure è rimasta'));
      await deletePhotosOf(orphans);
      out.elimina = asked.includes('Anche la misura') && !state.measures.length && state.media.length === mediaBefore &&
        ![...window.__fakeFiles.keys()].some((p) => p.includes('/measures/'));
      await handleAction('delete-client', client.id);
      askConfirm = realConfirm;
      /* Una misura vera su un appartamento di esempio non sparisce con gli esempi */
      const sample = await Store.saveRow('clients', { name: 'Esempio misure', is_sample: true });
      const place = await Store.saveRow('apartments', { client_id: sample.id, address: 'Via Esempio 1', is_sample: true });
      await Store.saveMeasure({ apartment_id: place.id, name: 'Vera', lines: [{ w: 1 }] });
      await Store.deleteSampleData();
      out.esempi = state.measures.some((m) => m.name === 'Vera') && !!apartmentById(place.id) && !!clientById(sample.id);
      await Store.deleteClient(sample.id);
      out.pulito = !state.measures.length;
    } catch (err) {
      out.errore = String(err && err.stack || err);
    }
    console.error = consoleError;
    window.__fakeFail = null;
    document.querySelectorAll('.modal-backdrop').forEach((m) => { if (!m.hidden) closeModal(m); });
    return out;
  })()`);
  check('Misure: dal lavoro e dall’appartamento, foto, backup, Excel, eliminazioni',
    !measured.errore && Object.keys(measured).length === 21 && Object.values(measured).every((value) => value === true), JSON.stringify(measured));

  // Passo 2.1b: inizio, fine, tutto il giorno e assegnato
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  const realHours = await evaluate(`(async () => {
    const bad = [];
    const say = (ok, text) => { if (!ok) bad.push(text); };
    const keep = ['jobs', 'interventions', 'calendarMode', 'calendarDate'].map((k) => [k, state[k]]);
    const q = (s) => document.querySelector(s);
    const modal = q('#intervention-modal');
    const error = () => (q('#intervention-error').hidden ? '' : q('#intervention-error').textContent);
    const realSave = Store.saveIntervention;
    const saved = [];
    Store.saveIntervention = async (i) => { saved.push(normalizeIntervention(i)); };
    const submit = () => handleInterventionSubmit({ preventDefault() {}, target: q('#intervention-form') });
    state.jobs = [{ id: 'oj', title: 'Cucina', client_id: null, status: 'In corso', photos: [] }];
    openInterventionModal(null, { jobId: 'oj' });
    q('#intervention-end').value = '12:00';
    await submit();
    say(error().includes('ora di inizio'), 'fine senza inizio: ' + error());
    q('#intervention-time').value = '13:00';
    await submit();
    say(error().includes('dopo l’inizio') && !saved.length, 'fine prima dell’inizio: ' + error());
    q('#intervention-time').value = '09:00';
    q('#intervention-assigned').value = ' Luca <b>x</b> ';
    await submit();
    say(modal.hidden && saved[0].start_time === '09:00' && saved[0].end_time === '12:00' && !saved[0].all_day &&
      saved[0].assigned_to === 'Luca <b>x</b>' && !('time' in saved[0]), 'salvato: ' + JSON.stringify(saved[0]));
    // Dal database le ore arrivano con i secondi
    openInterventionModal({ ...saved[0], id: 'o1', start_time: '09:00:00', end_time: '12:00:00' });
    say(q('#intervention-time').value === '09:00' && q('#intervention-end').value === '12:00', 'ore non rilette');
    const before = modalValues(modal);
    q('#intervention-all-day').click();
    say(q('#intervention-hours').hidden && modalValues(modal) !== before, 'tutto il giorno non nasconde le ore');
    say(q('#intervention-time').disabled && q('#intervention-end').disabled, 'ore nascoste ma attive: possono bloccare Salva');
    await submit();
    say(saved[1].all_day && saved[1].start_time === null && saved[1].end_time === null, 'tutto il giorno: ' + JSON.stringify(saved[1]));
    Store.saveIntervention = realSave;
    openInterventionModal(null, { jobId: 'oj' });
    say(!q('#intervention-time').disabled && !q('#intervention-hours').hidden, 'ore spente in un intervento nuovo');
    closeModal(modal);
    const old = normalizeIntervention({ time: '10:30' });
    say(old.start_time === '10:30' && old.end_time === null, 'backup vecchio: ' + JSON.stringify(old));

    // Agenda: alta quanto dura, affiancata solo se si accavalla davvero
    const mk = (id, start_time, end_time, more) => ({ id, job_id: 'oj', title: 'Att ' + id, date: todayISO(), start_time, end_time, all_day: false, assigned_to: '', status: 'Programmato', notes: '', ...more });
    state.interventions = [mk('lunga', '08:00:00', '12:00:00', { assigned_to: 'Luca <img src=x>' }), mk('dentro', '11:00:00', '11:30:00'),
      mk('dopo', '12:00:00', null), mk('tutto', null, null, { all_day: true })];
    state.calendarMode = 'week'; state.calendarDate = todayISO(); showView('calendar');
    const at = (id) => q('.cal-hours [data-id="' + id + '"]').getBoundingClientRect();
    const hour = q('.cal-hours').offsetHeight / Number(getComputedStyle(q('.cal-hours')).getPropertyValue('--span'));
    say(Math.abs(at('lunga').height - 4 * hour) < 6 && Math.abs(at('dopo').height - hour) < 6 && Math.abs(at('dentro').height - hour / 2) < 6, 'altezze');
    const short = q('.cal-hours [data-id="dentro"]');
    say(getComputedStyle(short.querySelector('small')).display === 'none' && short.querySelector('b').offsetHeight >= 15 &&
      short.querySelector('b').getBoundingClientRect().bottom <= at('dentro').bottom, 'attività breve illeggibile');
    say(at('dentro').left > at('lunga').right - 2 && at('dopo').left < at('dentro').left && at('dopo').top >= at('lunga').bottom, 'posizioni');
    say(q('.cal-week-day.today .cal-week-top').textContent.includes('Att tutto'), 'tutto il giorno in alto');
    const realHour = hourNow;
    hourNow = () => 9;
    showView('dashboard');
    say(q('.agenda-now').textContent.includes('dalle 08:00 alle 12:00') && q('.agenda-now').textContent.includes('Assegnato a Luca'), 'Oggi: ' + q('.agenda-now').textContent);
    say(q('#today-later').textContent.includes('Tutto il giorno') && !q('#app img[src="x"]'), 'elenco di Oggi');
    hourNow = realHour;
    keep.forEach(([k, v]) => { state[k] = v; });
    renderAll();
    return bad.join(' | ');
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  check('Orari veri: inizio, fine, tutto il giorno e assegnato; in agenda ogni attività è alta quanto dura', realHours === '', realHours);

  // Al tocco niente rettangolo azzurro del telefono, su nessun elemento
  const tapColors = await evaluate(`(async () => {
    const bad = new Set();
    for (const view of ['dashboard', 'clients', 'quotes', 'jobs', 'calendar', 'money', 'warehouse', 'settings']) {
      showView(view);
      await new Promise((r) => setTimeout(r, 60));
      document.querySelectorAll('button, a, article, select, input, label, summary').forEach((el) => {
        if (getComputedStyle(el).webkitTapHighlightColor !== 'rgba(0, 0, 0, 0)') bad.add(view + ' ' + el.tagName + '.' + el.className);
      });
    }
    return [...bad].slice(0, 5).join(' | ');
  })()`);
  check('Tocco: nessun rettangolo azzurro del telefono sulle schede e sui pulsanti', tapColors === '', tapColors);

  // "Altro": si chiude toccando fuori (senza aprire altro) o scorrendo
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 500, deviceScaleFactor: 1, mobile: true });
  await evaluate(`showView('settings'); window.scrollTo(0, 0)`);
  await sleep(300);
  const moreOpen = `document.querySelector('#bottom-menu').classList.contains('open')`;
  const moreSteps = [];
  await evaluate(`document.querySelector('#more-toggle').click()`);
  await sleep(300);
  moreSteps.push(await evaluate(moreOpen));
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 195, y: 60, button: 'left', clickCount: 1 });
  await sleep(300);
  moreSteps.push(await evaluate(moreOpen));
  await evaluate(`document.querySelector('#more-toggle').click()`);
  await sleep(300);
  moreSteps.push(await evaluate(moreOpen));
  await evaluate(`window.scrollBy(0, 120)`);
  await sleep(300);
  moreSteps.push(await evaluate(moreOpen));
  check('Menu "Altro": si chiude toccando fuori o scorrendo', moreSteps.join(',') === 'true,false,true,false', moreSteps.join(','));
  await send('Emulation.clearDeviceMetricsOverride');

  // Chi aveva scelto un altro tema, o ha il telefono in modalità scura, trova Metro
  await evaluate(`localStorage.setItem('idesk_theme', 'noce')`);
  await openPage('Page.reload', { ignoreCache: true });
  check(
    'Tema Metro anche per chi aveva scelto un altro tema',
    (await evaluate(`document.documentElement.dataset.theme`)) === 'metro'
  );

  await evaluate(`applyTheme('noce')`);
  await sleep(400);
  const themeNoce = await evaluate(`(() => {
    const s = getComputedStyle(document.documentElement);
    return {
      theme: document.documentElement.dataset.theme,
      bg: getComputedStyle(document.body).backgroundColor,
      ink: getComputedStyle(document.body).color,
      scheme: getComputedStyle(document.documentElement).colorScheme,
      radius: s.getPropertyValue('--radius').trim(),
      radiusSm: s.getPropertyValue('--radius-sm').trim(),
      panel: getComputedStyle(document.querySelector('#view-settings .panel')).borderRadius,
      choice: getComputedStyle(document.querySelector('#view-settings .btn')).borderRadius
    };
  })()`);
  check(
    'Tema Noce: fondo scuro e testo chiaro',
    themeNoce.theme === 'noce' && themeNoce.bg === 'rgb(34, 28, 25)' && themeNoce.ink === 'rgb(240, 231, 220)' && themeNoce.scheme === 'dark',
    JSON.stringify(themeNoce)
  );
  check(
    'Tema Noce: angoli morbidi da variabile (20 px riquadri, 12 px controlli)',
    themeNoce.radius === '20px' && themeNoce.radiusSm === '12px' &&
      themeNoce.panel === '20px' && themeNoce.choice === '12px',
    JSON.stringify(themeNoce)
  );

  await evaluate(`localStorage.removeItem('idesk_theme')`);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await openPage('Page.reload', { ignoreCache: true });
  const themeDark = await evaluate(`({
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    theme: document.documentElement.dataset.theme
  })`);
  await send('Emulation.setEmulatedMedia', { features: [] });
  check(
    'Tema Metro anche con il dispositivo in modalità scura',
    themeDark.dark && themeDark.theme === 'metro',
    JSON.stringify(themeDark)
  );

  // Impostazioni cloud: niente testo della vecchia modalità locale
  await evaluate(`showView('settings')`);
  await sleep(300);
  const cloudSettings = await evaluate(`({
    info: document.querySelector('#connection-info').textContent.replace(/\\s+/g, ' ').trim(),
    label: document.querySelector('#btn-delete-account').textContent.trim(),
    desc: document.querySelector('#delete-account-desc').textContent
  })`);
  check(
    'Impostazioni cloud: niente modalità locale nel riepilogo',
    cloudSettings.info.includes('Supabase (online)') &&
      cloudSettings.info.includes('Sincronizzati online') &&
      !/Prova locale/i.test(cloudSettings.info) &&
      cloudSettings.label === 'Elimina il mio account' &&
      !/di prova/i.test(cloudSettings.desc),
    JSON.stringify(cloudSettings)
  );

  // Cancellazione account sul client finto: torna al login e svuota i dati
  await evaluate(`state.payments = [{ id: 'resto', quote_id: 'x', amount: 1 }]; document.querySelector('#btn-delete-account').click()`);
  await sleep(400);
  await evaluate(`document.querySelector('#confirm-ok').click()`);
  await waitForValue(`!document.querySelector('#auth-screen').hidden`, 5000);

  const afterDelete = await evaluate(`(() => {
    const raw = localStorage.getItem('idesk_fake_supabase_v1');
    const db = raw ? JSON.parse(raw) : null;
    const rows = db ? Object.keys(db.tables).reduce((n, t) => n + db.tables[t].length, 0) : -1;
    return {
      auth: !document.querySelector('#auth-screen').hidden,
      memory: Object.values(TABLE_STATE).every(({ key }) => state[key].length === 0),
      cleared: !!db && !db.session && Object.keys(db.users).length === 0 && rows === 0
    };
  })()`);

  check('Eliminazione account: torna al login e svuota i dati dell’utente', afterDelete.auth && afterDelete.cleared && afterDelete.memory);

  // Pulizia e ritorno al login
  await evaluate('localStorage.clear()');
  await openPage('Page.reload', { ignoreCache: true });
  check('Login pulito dopo il test', await evaluate(`!document.querySelector('#auth-screen').hidden`));

  // Passo 0.2: chi ha ancora dati di prova nel browser vede l'avviso,
  // scarica il backup JSON (senza cancellare nulla) e lo importa dopo l'accesso.
  await evaluate(`(() => {
    const legacy = {
      clients: [{ id: 'legacy-c1', name: 'Cliente di prova locale', phone: '333 0000000', email: '', address: 'Via Vecchia 1', notes: '', created_at: new Date().toISOString() }],
      quotes: [{ id: 'legacy-q1', client_id: 'legacy-c1', number: '1/2025', date: todayISO(), status: 'Bozza', lines: [{ description: 'Voce di prova', qty: 1, price: 50, vat: 22 }], subtotal: 50, vat_total: 11, total: 61, payments: [], notes: '' }],
      jobs: [{ id: 'legacy-j1', client_id: 'legacy-c1', title: 'Lavoro di prova locale', status: 'Da iniziare', notes: '', photos: [], created_at: new Date().toISOString() }],
      apartments: [], entries: [], materials: [], materialMovements: [], priceItems: [], interventions: []
    };
    localStorage.setItem('idesk_local_data', JSON.stringify(legacy));
    return true;
  })()`);
  await openPage('Page.reload', { ignoreCache: true });

  const legacyNotice = await evaluate(`({
    visible: !document.querySelector('#local-backup-notice').hidden,
    text: document.querySelector('#local-backup-notice').textContent.replace(/\\s+/g, ' ').trim(),
    button: !!document.querySelector('#btn-download-local-backup'),
    authVisible: !document.querySelector('#auth-screen').hidden
  })`);
  check(
    'Dati di prova vecchi: avviso sul login con pulsante di scaricamento',
    legacyNotice.visible && legacyNotice.authVisible && legacyNotice.button &&
      legacyNotice.text.includes('Hai dati di prova su questo dispositivo: scaricali'),
    legacyNotice.text.slice(0, 160)
  );

  const downloaded = await evaluate(`(async () => {
    const captured = { name: '', text: '' };
    const realCreate = URL.createObjectURL.bind(URL);
    const realRevoke = URL.revokeObjectURL.bind(URL);
    const realClick = HTMLAnchorElement.prototype.click;
    let blob = null;
    URL.createObjectURL = (value) => { blob = value; return realCreate(value); };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) { captured.name = this.download; return; }
      return realClick.call(this);
    };
    try {
      document.querySelector('#btn-download-local-backup').click();
      captured.text = blob ? await blob.text() : '';
    } finally {
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
      HTMLAnchorElement.prototype.click = realClick;
    }
    window.__legacyBackupText = captured.text;
    let data = null;
    try { data = JSON.parse(captured.text); } catch (err) { data = null; }
    return {
      name: captured.name,
      done: !document.querySelector('#local-backup-done').hidden,
      app: data && data.app,
      version: data && data.version,
      clients: data && Array.isArray(data.clients) ? data.clients.length : -1,
      clientName: data && data.clients && data.clients[0] ? data.clients[0].name : '',
      jobs: data && Array.isArray(data.jobs) ? data.jobs.length : -1,
      quotes: data && Array.isArray(data.quotes) ? data.quotes.length : -1,
      hasProfile: !!(data && data.profile && typeof data.profile === 'object'),
      keys: data ? ['apartments', 'interventions', 'entries', 'materials', 'materialMovements', 'priceItems'].every((k) => Array.isArray(data[k])) : false,
      stillStored: !!localStorage.getItem('idesk_local_data')
    };
  })()`);
  check(
    'Backup dei dati di prova scaricato in JSON v2, senza cancellare i dati',
    downloaded.name.startsWith('idesk-backup-') && downloaded.name.endsWith('.json') &&
      downloaded.done && downloaded.app === 'iDesk' && downloaded.version === 3 &&
      downloaded.clients === 1 && downloaded.clientName === 'Cliente di prova locale' &&
      downloaded.jobs === 1 && downloaded.quotes === 1 && downloaded.hasProfile && downloaded.keys && downloaded.stillStored,
    JSON.stringify(downloaded)
  );

  await evaluate(`(() => {
    document.querySelector('[data-auth-tab="signup"]').click();
    document.querySelector('#auth-email').value = 'smoke@example.com';
    document.querySelector('#auth-password').value = 'prova123';
    document.querySelector('#auth-form').requestSubmit();
    return true;
  })()`);
  const enteredAgain = await waitForValue(
    `!document.querySelector('#app').hidden && state.mode === 'cloud' && !!state.user`,
    10000
  );

  if (enteredAgain) {
    await evaluate(`(() => {
      const file = new File([window.__legacyBackupText || ''], 'backup-dati-prova.json', { type: 'application/json' });
      const input = document.querySelector('#import-backup-file');
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    const confirmAsked = await waitForValue(`!document.querySelector('#confirm-modal').hidden`, 5000);
    if (confirmAsked) await evaluate(`document.querySelector('#confirm-ok').click(); true`);
    const importedLegacy = await waitForValue(`(() => {
      const client = state.clients.find((c) => c.name === 'Cliente di prova locale');
      const job = state.jobs.find((j) => j.title === 'Lavoro di prova locale');
      if (!client || !job) return null;
      return { linked: job.client_id === client.id, legacyKept: !!localStorage.getItem('idesk_local_data') };
    })()`, 15000);
    check(
      'Backup dei dati di prova importato dopo l’accesso',
      !!(importedLegacy && importedLegacy.linked && importedLegacy.legacyKept),
      JSON.stringify(importedLegacy || {})
    );
  } else {
    check('Backup dei dati di prova importato dopo l’accesso', false, 'accesso non riuscito');
  }

  // Pulizia e ritorno al login per il recupero password
  await evaluate('localStorage.clear()');
  await openPage('Page.reload', { ignoreCache: true });

  // Passo 0.8c: password nuove di almeno 8 caratteri, quelle vecchie entrano
  const passwordRules = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const field = document.querySelector('#auth-password');
    const errorEl = document.querySelector('#auth-error');
    const inside = () => !document.querySelector('#app').hidden && !!state.user;
    const send = async (tab, email, password) => {
      document.querySelector('[data-auth-tab="' + tab + '"]').click();
      document.querySelector('#auth-email').value = email;
      field.value = password;
      document.querySelector('#auth-form').requestSubmit();
      for (let i = 0; i < 40 && !inside() && errorEl.hidden; i++) await wait(50);
      return { inside: inside(), error: errorEl.hidden ? '' : errorEl.textContent };
    };
    const leave = async () => {
      await state.supa.auth.signOut();
      state.mode = null;
      state.user = null;
      showAuth();
    };
    const out = {};
    out.seven = await send('signup', 'corta@example.com', '1234567');
    out.hint = field.placeholder;
    out.eight = await send('signup', 'giusta@example.com', '12345678');
    await leave();
    await state.supa.auth.signUp({ email: 'vecchia@example.com', password: '123456' });
    await state.supa.auth.signOut();
    out.old = await send('login', 'vecchia@example.com', '123456');
    await leave();
    openModal('reset-password-modal');
    document.querySelector('#reset-password').value = '1234567';
    document.querySelector('#reset-password-confirm').value = '1234567';
    document.querySelector('#reset-password-form').requestSubmit();
    await wait(100);
    out.reset = document.querySelector('#reset-password-error').textContent;
    closeModal(document.querySelector('#reset-password-modal'));
    return out;
  })()`);
  check('Password nuova: 7 caratteri rifiutata, 8 accettata, anche nel recupero',
    !passwordRules.seven.inside && /almeno 8 caratteri/.test(passwordRules.seven.error) &&
      passwordRules.hint === 'Almeno 8 caratteri' && passwordRules.eight.inside &&
      /almeno 8 caratteri/.test(passwordRules.reset),
    JSON.stringify(passwordRules));
  check('Accesso con una vecchia password di 6 caratteri', passwordRules.old.inside, JSON.stringify(passwordRules.old));
  await evaluate('localStorage.clear()');
  await openPage('Page.reload', { ignoreCache: true });

  // Recupero password: la finestra si apre dal login
  await evaluate(`document.querySelector('#btn-forgot').click()`);
  await sleep(400);
  check('Finestra recupero password si apre', await evaluate(`!document.querySelector('#forgot-modal').hidden`));
  await evaluate(`closeModal(document.querySelector('#forgot-modal'))`);
  await sleep(200);

  // Prima dell'accesso, indietro chiude la finestra e resta sulla pagina
  // (pagina aperta da zero: nessun passo rimasto dalle prove precedenti)
  await openPage('Page.navigate', { url: BASE_URL + '?indietro=' + Date.now() });
  await evaluate(`window.__stessaPagina = true`);
  await realTap('#btn-forgot');
  const forgotOpen = await evaluate(`!document.querySelector('#forgot-modal').hidden`);
  await realBack();
  check('Tasto indietro prima dell\'accesso: chiude la finestra e resta sulla pagina',
    forgotOpen && await evaluate(`window.__stessaPagina === true && document.querySelector('#forgot-modal').hidden`));

  // Appena entrati, il primo indietro avvisa e non esce
  await openPage('Page.navigate', { url: BASE_URL + '?entrato=' + Date.now() });
  await evaluate(`(() => {
    window.__stessaPagina = true;
    document.querySelector('[data-auth-tab="signup"]').click();
    document.querySelector('#auth-email').value = 'indietro@example.com';
    document.querySelector('#auth-password').value = 'prova-prova-1';
  })()`);
  await realTap('#auth-submit');
  await waitForValue(`!document.querySelector('#app').hidden && !!state.user`, 10000);
  const backAfterLogin = await realBack();
  check('Tasto indietro appena entrati: avvisa e resta in Oggi',
    backAfterLogin === 'dashboard' && await evaluate(`document.body.textContent.includes('premi di nuovo indietro')`), backAfterLogin);
  await evaluate('localStorage.clear()');
  await openPage('Page.reload', { ignoreCache: true });

  // Recupero password: stessa password rifiutata con messaggio chiaro,
  // password diversa accettata (Supabase simulato, nessun dato vero)
  await evaluate(`(() => {
    window.__pwSame = true;
    state.supa = {
      auth: {
        updateUser: async () => window.__pwSame
          ? { error: { message: 'New password should be different from the old password.', code: 'new_password_same_as_old' } }
          : { error: null },
        getSession: async () => ({ data: { session: null } })
      }
    };
    openModal('reset-password-modal');
    document.querySelector('#reset-password').value = 'nuova123';
    document.querySelector('#reset-password-confirm').value = 'nuova123';
    document.querySelector('#reset-password-form').requestSubmit();
    return true;
  })()`);
  await sleep(600);

  const samePw = await evaluate(`({
    open: !document.querySelector('#reset-password-modal').hidden,
    error: document.querySelector('#reset-password-error').textContent
  })`);

  check(
    'Stessa password: messaggio chiaro, finestra aperta',
    samePw.open && samePw.error.includes('password attuale'),
    samePw.error
  );

  await evaluate(`window.__pwSame = false; document.querySelector('#reset-password-form').requestSubmit()`);
  await sleep(600);
  check(
    'Password diversa: salvataggio simulato riuscito',
    await evaluate(`document.querySelector('#reset-password-modal').hidden`)
  );
  await evaluate(`state.supa = null; delete window.__pwSame;`);

  check('Nessun errore JavaScript', runtimeErrors.length === 0, runtimeErrors.join(' | ').slice(0, 300));

  if (fakeSupabaseScriptId) {
    try { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fakeSupabaseScriptId }); } catch (err) { /* niente */ }
    fakeSupabaseScriptId = null;
  }
}

let exitCode = 0;

try {
  await connect();
  await run();
  await cloudPart();
} catch (err) {
  console.error(`\nERRORE: ${redact(err.message)}`);
  exitCode = 1;
} finally {
  const failed = results.filter((result) => !result.passed);
  console.log(`\n${results.length - failed.length}/${results.length} controlli superati`);

  if (failed.length) {
    console.log('Controlli falliti:');
    failed.forEach((result) => console.log(`- ${result.name}${result.detail ? ': ' + result.detail : ''}`));
    exitCode = 1;
  }

  try {
    if (ws && ws.readyState === WebSocket.OPEN) {
      await evaluate('localStorage.clear()').catch(() => {});
      ws.close();
    }
  } catch (err) {
    /* niente: la pulizia è facoltativa */
  }
}

process.exit(exitCode);
