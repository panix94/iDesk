/* ============================================================
   iDesk - Magazziniere dei dati (Supabase)
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ---------- Dati in memoria: aggiornare solo la riga toccata ----------
   Dopo un salvataggio non si ricarica tutto (PRE-1): si usa la riga
   restituita dal server. Ordini uguali a quelli di loadAll(). */
const TABLE_STATE = {
  clients: { key: 'clients', order: 'name', asc: true },
  apartments: { key: 'apartments', order: 'created_at', asc: false },
  quotes: { key: 'quotes', order: 'date', asc: false },
  jobs: { key: 'jobs', order: 'created_at', asc: false },
  entries: { key: 'entries', order: 'date', asc: false },
  materials: { key: 'materials', order: 'name', asc: true },
  material_movements: { key: 'materialMovements', order: 'date', asc: false },
  price_items: { key: 'priceItems', order: 'description', asc: true },
  interventions: { key: 'interventions', order: 'date', asc: true },
  media: { key: 'media', order: 'created_at', asc: false },
  payments: { key: 'payments', order: 'date', asc: true },
  purchases: { key: 'purchases', order: 'date', asc: false },
  purchase_lines: { key: 'purchaseLines', order: 'created_at', asc: true },
  measures: { key: 'measures', order: 'created_at', asc: true },
  notes: { key: 'notes', order: 'created_at', asc: false }
};

/* Cosa fa il database quando si elimina una riga (supabase/schema.sql):
   "remove" = on delete cascade, "clear" = on delete set null. Un cliente o
   un appartamento con lavori il database non lo elimina. */
const DELETE_EFFECTS = {
  clients: { remove: [['apartments', 'client_id']], clear: [['quotes', 'client_id'], ['entries', 'client_id']] },
  entries: { remove: [], clear: [['media', 'entry_id']] },
  apartments: { remove: [['measures', 'apartment_id']], clear: [['quotes', 'apartment_id']] },
  measures: { remove: [], clear: [['media', 'measure_id']] },
  quotes: { remove: [['payments', 'quote_id']], clear: [['entries', 'quote_id'], ['quotes', 'replaces_id']] },
  jobs: { remove: [['interventions', 'job_id']], clear: [['quotes', 'job_id'], ['payments', 'job_id'], ['material_movements', 'job_id'], ['entries', 'job_id'], ['media', 'job_id'], ['purchase_lines', 'job_id']] },
  interventions: { remove: [], clear: [['media', 'intervention_id'], ['material_movements', 'intervention_id']] },
  materials: { remove: [['material_movements', 'material_id']], clear: [['purchase_lines', 'material_id']] },
  purchases: { remove: [['purchase_lines', 'purchase_id'], ['material_movements', 'purchase_id']], clear: [['media', 'purchase_id']] }
};

/* Che data (updated_at) aveva la riga quando si è aperta la sua finestra:
   i campi a schermo sono quelli di allora, anche se nel frattempo i dati
   in memoria si sono ricaricati. Chiave: id della riga. */
const openedRows = new Map();

function rememberOpened(row) {
  if (row) openedRows.set(row.id, row.updated_at);
}

/* Questo dispositivo ha appena scritto la riga: la finestra aperta resta
   valida solo se partiva dalla stessa versione, cioè se nessun altro
   l'aveva cambiata nel frattempo. */
function advanceOpened(row, previous) {
  if (openedRows.get(row.id) === previous) openedRows.set(row.id, row.updated_at);
}

function putRows(table, rows) {
  const { key, order, asc } = TABLE_STATE[table];
  const fresh = new Map(rows.map((row) => [row.id, row]));
  const known = new Set(state[key].map((row) => row.id));
  state[key] = rows.filter((row) => !known.has(row.id))
    .concat(state[key].map((row) => fresh.get(row.id) || row))
    .sort((a, b) => {
      const cmp = String(a[order] || '').localeCompare(String(b[order] || ''), 'it');
      return asc ? cmp : -cmp;
    });
}

function dropRow(table, id) {
  const { key } = TABLE_STATE[table];
  state[key] = state[key].filter((row) => row.id !== id);
  const effects = DELETE_EFFECTS[table];
  if (!effects) return;
  effects.remove.forEach(([child, column]) => {
    state[TABLE_STATE[child].key].filter((row) => row[column] === id).forEach((row) => dropRow(child, row.id));
  });
  effects.clear.forEach(([child, column]) => {
    const childKey = TABLE_STATE[child].key;
    state[childKey] = state[childKey].map((row) => (row[column] === id ? { ...row, [column]: null } : row));
  });
}

/* Quello che torna dal database dopo un acquisto salvato o eliminato */
function putPurchase(id, result) {
  dropRow('purchases', id);
  if (result.purchase) putRows('purchases', [result.purchase]);
  putRows('purchase_lines', result.lines);
  putRows('material_movements', result.movements);
  putRows('materials', result.materials);
}

/* ---------- Dal modulo alla riga del database ----------
   Usate sia dai salvataggi sia dall'importazione del backup. */
const ROW_BUILDERS = {
  clients(client) {
    const phones = (Array.isArray(client.phones) && client.phones.length
      ? client.phones
      : (client.phone ? [client.phone] : [])).map((p) => String(p || '').trim()).filter(Boolean);
    return {
      name: client.name.trim(),
      phone: phones[0] || '',
      email: String(client.email || '').trim(),
      phones,
      address: (client.address || '').trim(),
      kind: CLIENT_KINDS[client.kind] ? client.kind : 'privato',
      vat_number: String(client.vat_number || '').trim().slice(0, 20),
      contact_name: String(client.contact_name || '').trim().slice(0, 120),
      notes: (client.notes || '').trim()
    };
  },

  apartments(apartment) {
    /* Vuoto = nessuna coordinata: Number('') e Number(null) darebbero zero */
    const point = (value) => (value === '' || value == null ? NaN : Number(value));
    const lat = point(apartment.lat);
    const lng = point(apartment.lng);
    return {
      client_id: apartment.client_id,
      label: String(apartment.label || '').trim(),
      address: String(apartment.address || '').trim(),
      city: String(apartment.city || '').trim(),
      postal_code: String(apartment.postal_code || '').trim(),
      floor: String(apartment.floor || '').trim().slice(0, 20),
      unit: String(apartment.unit || '').trim().slice(0, 20),
      kind: APARTMENT_KINDS[apartment.kind] ? apartment.kind : 'appartamento',
      contact_name: String(apartment.contact_name || '').trim().slice(0, 120),
      contact_phone: String(apartment.contact_phone || '').trim().slice(0, 40),
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      verified: apartment.verified === true,
      source: String(apartment.source || '').trim(),
      notes: String(apartment.notes || '').trim()
    };
  },

  quotes(quote) {
    return {
      client_id: quote.client_id || null,
      job_id: quote.job_id || null,
      replaces_id: quote.replaces_id || null,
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
  },

  /* Solo per importare un backup: dall'app si registrano con savePayment() */
  payments(payment) {
    return { quote_id: payment.quote_id, ...normalizePayments([payment])[0] };
  },

  jobs(job) {
    return {
      client_id: job.client_id || null,
      apartment_id: job.apartment_id || null,
      work_date: job.work_date || null,
      title: job.title.trim(),
      status: job.status,
      notes: (job.notes || '').trim()
    };
  },

  entries(entry) {
    const payload = normalizeEntry(entry);
    if (!(payload.amount > 0)) throw new Error('Scrivi un importo maggiore di zero.');
    return payload;
  },

  materials(material) {
    const payload = {
      name: String(material.name || '').trim(),
      unit: String(material.unit || 'pz').trim().slice(0, 20) || 'pz',
      quantity: round2(Math.max(0, Number(material.quantity) || 0)),
      unit_cost: round2(Math.max(0, Number(material.unit_cost) || 0)),
      supplier: String(material.supplier || '').trim().slice(0, 120),
      reorder_level: round2(Math.max(0, Number(material.reorder_level) || 0)),
      notes: String(material.notes || '').trim().slice(0, 200)
    };
    if (!payload.name) throw new Error('Scrivi il nome del materiale.');
    return payload;
  },

  material_movements(movement) {
    return {
      material_id: movement.material_id || null,
      job_id: movement.job_id || null,
      intervention_id: movement.intervention_id || null,
      kind: MATERIAL_KINDS.includes(movement.kind) ? movement.kind : 'acquisto',
      quantity: round2(Number(movement.quantity) || 0),
      unit_cost: round2(Math.max(0, Number(movement.unit_cost) || 0)),
      date: String(movement.date || '').slice(0, 10) || todayISO(),
      supplier: String(movement.supplier || '').trim().slice(0, 120),
      notes: String(movement.notes || '').trim().slice(0, 200),
      purchase_id: movement.purchase_id || null
    };
  },

  /* Acquisti e righe: solo per importare un backup. Dall'app si salvano con
     savePurchase(). */
  purchases(purchase) {
    const amount = (value) => round2(Math.max(0, Number(value) || 0));
    return {
      supplier: String(purchase.supplier || '').trim().slice(0, 120),
      date: String(purchase.date || '').slice(0, 10) || todayISO(),
      doc_number: String(purchase.doc_number || '').trim().slice(0, 60),
      method: PAYMENT_METHODS.includes(purchase.method) ? purchase.method : 'Altro',
      subtotal: amount(purchase.subtotal),
      vat_total: amount(purchase.vat_total),
      total: amount(purchase.total),
      notes: String(purchase.notes || '').trim().slice(0, 2000)
    };
  },

  purchase_lines(line) {
    return {
      purchase_id: line.purchase_id,
      position: Math.round(Number(line.position)) || 0,
      description: String(line.description || '').trim().slice(0, 500),
      destination: ['magazzino', 'lavoro', 'generale'].includes(line.destination) ? line.destination : 'generale',
      material_id: line.material_id || null,
      job_id: line.job_id || null,
      quantity: Math.max(0.01, round2(Number(line.quantity) || 1)),
      unit_cost: round2(Math.max(0, Number(line.unit_cost) || 0)),
      vat: Math.min(100, Math.max(0, Number(line.vat) || 0))
    };
  },

  price_items(item) {
    const payload = normalizePriceItem(item);
    if (!payload.description) throw new Error('Scrivi la descrizione della voce di listino.');
    return payload;
  },

  notes(note) {
    const body = String(note.body || '').trim().slice(0, 4000);
    if (!body) throw new Error('Scrivi la nota.');
    const day = validNoteDay(note.remind_date) ? note.remind_date : null;
    return { body, remind_date: day, remind_time: day && /^([01]\d|2[0-3]):[0-5]\d$/.test(note.remind_time || '') ? note.remind_time : '', done: note.done === true };
  },

  measures(measure) {
    const size = (value) => Math.round(Math.max(0, Number(value) || 0) * 10) / 10;
    const payload = {
      apartment_id: measure.apartment_id,
      name: String(measure.name || '').trim().slice(0, 120),
      lines: (Array.isArray(measure.lines) ? measure.lines : []).slice(0, MEASURE_LINES)
        .map((l) => ({ label: String((l && l.label) || '').trim().slice(0, 80), w: size(l && l.w), h: size(l && l.h), d: size(l && l.d) }))
        .filter((l) => l.w || l.h || l.d),
      notes: String(measure.notes || '').trim().slice(0, 1000)
    };
    if (!payload.name) throw new Error('Scrivi che cosa stai misurando.');
    return payload;
  },

  interventions(intervention) {
    return normalizeIntervention(intervention);
  },

  media(item) {
    return {
      job_id: item.job_id || null,
      intervention_id: item.intervention_id || null,
      purchase_id: item.purchase_id || null,
      entry_id: item.entry_id || null,
      ...(item.measure_id ? { measure_id: item.measure_id } : {}),
      kind: ['foto', 'ricevuta', 'documento'].includes(item.kind) ? item.kind : 'foto',
      storage_path: item.storage_path,
      thumb_path: item.thumb_path || '',
      mime: item.mime,
      size: item.size,
      width: item.width || null,
      height: item.height || null,
      phase: ['prima', 'durante', 'dopo'].includes(item.phase) ? item.phase : '',
      caption: String(item.caption || '').trim().slice(0, 300),
      taken_at: item.taken_at || null
    };
  }
};

/* Collegamenti fissi (decisione del 23 dicembre 2026): si scelgono alla
   creazione, una modifica non li manda mai al database. */
const FIXED_LINKS = { apartments: 'client_id', jobs: 'client_id', interventions: 'job_id', quotes: ['job_id', 'replaces_id'], measures: 'apartment_id' };

/* Righe per richiesta nell'importazione: poche per i lavori, che possono
   contenere le foto (DT-9). */
const IMPORT_BATCH = { jobs: 10 };
const IMPORT_BATCH_DEFAULT = 200;

/* ---------- Magazziniere dei dati (Supabase) ---------- */
/* Archivio privato: ognuno vede solo la sua cartella (passo 0.7a) */
const MEDIA_BUCKET = 'idesk-files';
const MEDIA_ENDINGS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/* Un giorno che esiste davvero, in questo secolo: il database rifiuta il 2026-13-45 */
function validNoteDay(day) {
  return /^20\d{2}-\d{2}-\d{2}$/.test(day || '') && isoFromDate(new Date(day + 'T00:00:00')) === day;
}

/* Righe di una misura: il modulo si ferma prima di superarle */
const MEASURE_LINES = 100;

/* Supabase dà al massimo 1000 righe per richiesta */
const PAGE_ROWS = 1000;
/* Blocchi chiesti insieme quando la tabella è lunga: uno per volta, con anni di
   dati, sarebbero decine di attese di fila */
const PAGES_TOGETHER = 6;

/* Tutte le righe di una tabella, a blocchi. Ogni blocco riparte dall'ultima
   riga del precedente: se non è più lei, un altro dispositivo ha aggiunto o
   tolto righe nel frattempo e si ricomincia, per non saltarne nessuna. */
async function readTable(table) {
  const { order, asc } = TABLE_STATE[table];
  const readPage = async (from) => {
    const { data, error } = await state.supa.from(table).select('*')
      .order(order, { ascending: asc }).order('id').range(from, from + PAGE_ROWS - 1);
    /* PGRST103 = il blocco comincia oltre l'ultima riga */
    if (error && error.code === 'PGRST103') return [];
    if (error) throw error;
    return data;
  };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let rows = await readPage(0);
    if (rows.length < PAGE_ROWS) return rows;
    let same = true;
    while (same) {
      const first = rows.length - 1;
      const pages = await Promise.all(Array.from({ length: PAGES_TOGETHER }, (_, i) => readPage(first + i * (PAGE_ROWS - 1))));
      for (const page of pages) {
        const last = rows.length - 1;
        same = page.length > 0 && page[0].id === rows[last].id;
        if (!same) break;
        rows = rows.slice(0, last).concat(page);
        if (page.length < PAGE_ROWS) return rows;
      }
    }
  }
  throw new Error('I dati stanno cambiando da un altro dispositivo: riprova tra poco.');
}

const Store = {
  /* Il logo sta in una tabella sua: nei dati dell'accesso viaggerebbe con ogni
     richiesta, e oltre 16 KB l'archivio delle foto la rifiuta */
  async loadLogo() {
    const { data, error } = await state.supa.from('business_logos').select('logo').eq('user_id', state.user.id);
    if (error) throw error;
    return data.length ? data[0].logo : '';
  },
  async saveLogo(logo) {
    /* L'account di adesso, anche se durante l'attesa ne entra un altro */
    const user = state.user.id;
    const table = () => state.supa.from('business_logos');
    const { data, error } = await table().update({ logo }).eq('user_id', user).select('user_id');
    if (error) throw error;
    if (data.length) return;
    const added = await table().insert({ user_id: user, logo });
    if (added.error) throw added.error;
  },
  async loadAll() {
    if (!state.supa) throw new Error('Supabase non collegato');

    const tables = Object.entries(TABLE_STATE);
    const results = await Promise.all(tables.map(([table]) =>
      readTable(table).then((data) => ({ data }), (error) => ({ error }))));

    /* Se manca anche una sola tabella non si tocca niente: meglio i dati di
       prima che elenchi mescolati o vuoti (DAT-8). */
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    tables.forEach(([, { key }], i) => { state[key] = results[i].data; });
  },

  /* Scrive una riga (nuova o esistente) e restituisce la risposta del server.
     Una modifica vale solo se nel database la riga è ancora quella letta:
     updated_at lo scrive il database e si rimanda così com'è, senza
     riformattarlo (una data riscritta perderebbe i microsecondi). Se il
     salvataggio viene da una finestra (fromWindow) vale la data di quando è
     stata aperta, non quella dei dati ricaricati dopo. */
  async writeRow(table, record, payload) {
    const query = state.supa.from(table);
    const known = record.id && state[TABLE_STATE[table].key].find((row) => row.id === record.id);
    if (record.id && !known) throw conflictError();
    const version = known && (record.fromWindow ? openedRows.get(known.id) : known.updated_at);
    const result = await (known
      ? query.update(payload).eq('id', known.id).eq('updated_at', version)
      : query.insert({ ...payload, is_sample: record.is_sample === true, user_id: state.user.id })
    ).select().single();
    /* PGRST116 = nessuna riga aggiornata; 23503 = il cliente o il lavoro
       collegato è stato eliminato da un altro dispositivo */
    if (result.error && ['PGRST116', '23503'].includes(result.error.code)) throw conflictError();
    if (known && result.data) advanceOpened(result.data, version);
    return result;
  },

  async saveRow(table, record) {
    const payload = ROW_BUILDERS[table](record);
    if (record.id) [].concat(FIXED_LINKS[table] || []).forEach((column) => { delete payload[column]; });
    const { data, error } = await this.writeRow(table, record, payload);
    if (error) throw error;
    putRows(table, [data]);
    return data;
  },

  async deleteRow(table, id) {
    const { error } = await state.supa.from(table).delete().eq('id', id).select('id').single();
    /* PGRST116 = nessuna riga: era già stata eliminata da un altro dispositivo */
    if (error && error.code !== 'PGRST116') throw error;
    dropRow(table, id);
  },

  /* Importazione di un backup: inserimenti a gruppi. I record arrivano già
     con giacenze e collegamenti definitivi, quindi qui non si applicano le
     regole dei movimenti (niente doppi conteggi). Restituisce i nuovi id,
     nello stesso ordine dei record. */
  async insertRecords(table, records) {
    const rows = records.map((record) => ({
      ...ROW_BUILDERS[table](record),
      id: record.newId || uid(),
      is_sample: record.is_sample === true,
      user_id: state.user.id
    }));
    const size = IMPORT_BATCH[table] || IMPORT_BATCH_DEFAULT;
    for (let i = 0; i < rows.length; i += size) {
      const { data, error } = await state.supa.from(table).insert(rows.slice(i, i + size)).select();
      if (error) throw error;
      putRows(table, data);
    }
    return rows.map((row) => row.id);
  },

  async saveClient(client) { return this.saveRow('clients', client); },

  async deleteClient(id) { await this.deleteRow('clients', id); },

  async saveApartment(apartment) { return this.saveRow('apartments', apartment); },

  async deleteApartment(id) { await this.deleteRow('apartments', id); },

  async saveQuote(quote) { return this.saveRow('quotes', quote); },

  /* Il database cambia insieme anche le versioni prima e restituisce tutte */
  async updateQuoteStatus(id, status) {
    const known = rowById('quotes', id);
    if (!known) throw conflictError();
    const { data, error } = await state.supa.rpc('set_quote_status', { p_quote: id, p_status: status, p_version: known.updated_at });
    if (error && error.code === 'ID409') throw conflictError();
    if (error) throw error;
    data.forEach((row) => advanceOpened(row, (rowById('quotes', row.id) || {}).updated_at));
    putRows('quotes', data);
  },

  async deleteQuote(id) { await this.deleteRow('quotes', id); },

  /* Quanto manca lo controlla il database: due dispositivi insieme non
     incassano di più. Con lo stesso id, riprovando non nasce un doppione. */
  async savePayment(payment) {
    const { data, error } = await state.supa.rpc('save_payment', { p_data: payment });
    if (error && error.code === 'ID422') throw new Error('Nel frattempo è stato registrato un altro pagamento: tocca «Aggiorna i dati» e controlla quanto manca.');
    if (error && error.code === '23503') throw conflictError();
    if (error) throw error;
    putRows('payments', [data]);
    if (Number(data.amount) !== payment.amount || data.date !== payment.date || data.method !== payment.method) {
      throw new Error('Il pagamento era già stato salvato prima dell’errore, con i dati di allora. Controlla l’elenco qui sopra.');
    }
  },

  async deletePayment(id) { await this.deleteRow('payments', id); },

  async saveJob(job) { await this.saveRow('jobs', job); },

  /* Il numero lo dà il database: due dispositivi insieme non prendono lo stesso */
  async nextQuoteNumber() {
    const { data, error } = await state.supa.rpc('next_quote_number', { p_prefix: quotePrefix() });
    if (error) throw error;
    return data;
  },

  /* Lavoro e collegamento al preventivo insieme, oppure niente. Se il lavoro
     c'è già il database restituisce quello. */
  async createJobFromQuote(quoteId, job) {
    const { data, error } = await state.supa.rpc('create_job_from_quote', {
      p_quote: quoteId, p_apartment: job.apartment_id, p_title: job.title, p_notes: job.notes || ''
    });
    if (error) throw error;
    putRows('jobs', [data.job]);
    putRows('quotes', data.quotes);
    return data.job;
  },

  async updateJobStatus(id, status) {
    const { data, error } = await this.writeRow('jobs', { id }, { status });
    if (error) throw error;
    putRows('jobs', [data]);
  },

  /* Riapre un lavoro completato. Non è una modifica scritta dall'utente:
     tocca solo lo stato e lascia le modifiche fatte da altri dispositivi. */
  async reopenJob(id) {
    const known = state.jobs.find((j) => j.id === id);
    const reopen = () => state.supa.from('jobs').update({ status: 'In corso' })
      .eq('id', id).eq('status', 'Completato');
    /* Prima sulla versione letta: se riesce, nessun altro l'aveva cambiata */
    let { data, error } = await reopen().eq('updated_at', known.updated_at).select().single();
    if (data) advanceOpened(data, known.updated_at);
    else if (error && error.code === 'PGRST116') ({ data, error } = await reopen().select().single());
    if (error && error.code !== 'PGRST116') throw error;
    if (data) putRows('jobs', [data]);
  },

  async deleteJob(id) { await this.deleteRow('jobs', id); },

  /* newId = id scelto aprendo il modulo: se la risposta si perde, riprovando
     non nasce un doppione e valgono gli ultimi dati scritti */
  async saveNewOnce(table, record) {
    if (record.id || !record.newId) return this.saveRow(table, record);
    const { data, error } = await this.writeRow(table, record, { ...ROW_BUILDERS[table](record), id: record.newId });
    if (!error) {
      putRows(table, [data]);
      return data;
    }
    if (error.code !== '23505') throw error;
    const saved = await state.supa.from(table).select('*').eq('id', record.newId).single();
    if (saved.error) throw saved.error;
    putRows(table, [saved.data]);
    return this.saveRow(table, { ...record, id: record.newId, fromWindow: false });
  },

  async saveEntry(entry) { return this.saveNewOnce('entries', entry); },

  async saveMeasure(measure) { return this.saveNewOnce('measures', measure); },

  async saveNote(note) { return this.saveNewOnce('notes', note); },

  async deleteNote(id) { await this.deleteRow('notes', id); },

  async deleteMeasure(id) { await this.deleteRow('measures', id); },

  async deleteEntry(id) { await this.deleteRow('entries', id); },

  async saveMaterial(material) { await this.saveRow('materials', material); },

  async deleteMaterial(id) { await this.deleteRow('materials', id); },

  async saveMovement(movement) {
    const kind = MATERIAL_KINDS.includes(movement.kind) ? movement.kind : 'acquisto';
    let quantity = round2(Number(movement.quantity) || 0);
    if (kind === 'rettifica') {
      if (quantity === 0) throw new Error('Per una rettifica inserisci una quantità diversa da zero.');
    } else {
      quantity = Math.abs(quantity);
      if (!(quantity > 0)) throw new Error('Inserisci una quantità maggiore di zero.');
    }
    if (kind === 'uso' && !movement.job_id) {
      throw new Error('Per registrare un utilizzo scegli il lavoro.');
    }

    const unitCost = round2(Math.max(0, Number(movement.unit_cost) || 0));
    const payload = {
      job_id: movement.job_id || null,
      intervention_id: movement.intervention_id || null,
      kind,
      quantity,
      unit_cost: unitCost,
      date: String(movement.date || '').slice(0, 10) || todayISO(),
      supplier: String(movement.supplier || '').trim().slice(0, 120),
      notes: String(movement.notes || '').trim().slice(0, 200)
    };

    const material = state.materials.find((m) => m.id === movement.material_id);
    if (!material) throw new Error('Materiale non trovato');

    /* Movimento e giacenza insieme, e la giacenza la conta il database: due
       dispositivi insieme non la sbagliano. Con lo stesso id, riprovando non
       nasce un doppione. */
    const { data, error } = await state.supa.rpc('save_movement', {
      p_data: { ...payload, id: movement.id || uid(), material_id: material.id }
    });
    if (error && error.code === 'ID422') throw new Error('Disponibilità insufficiente: in magazzino non ce n’è abbastanza.');
    if (error && error.code === '23503') throw conflictError();
    if (error) throw error;
    putRows('material_movements', [data.movement]);
    putRows('materials', [data.material]);
    if (data.movement.kind !== kind || data.movement.material_id !== material.id || Number(data.movement.quantity) !== quantity) {
      throw new Error('Il movimento era già stato salvato prima dell’errore, con i dati di allora. Chiudi e controlla il magazzino.');
    }
  },

  /* Acquisto, righe, movimenti e giacenze insieme, oppure niente (DAT-3).
     purchase.retry = il primo salvataggio non ha risposto: se però era
     arrivato si modifica quello, così valgono i dati a schermo. */
  async savePurchase(purchase) {
    const { isNew, retry, ...data } = purchase;
    let version = isNew ? null : openedRows.get(purchase.id);
    if (isNew && retry) {
      const found = await state.supa.from('purchases').select('*').eq('id', purchase.id);
      if (found.error) throw found.error;
      if (found.data.length) version = found.data[0].updated_at;
    }
    const { data: result, error } = await state.supa.rpc('save_purchase', { p_data: { ...data, updated_at: version || null } });
    if (error && error.code === 'ID409') throw conflictError();
    if (error && error.code === 'ID422') throw new Error('Il materiale di questo acquisto è già stato usato: non puoi toglierlo dal magazzino.');
    if (error) throw error;
    /* Le ricevute restano dell'acquisto anche mentre la riga si rinfresca */
    const media = state.media;
    putPurchase(purchase.id, result);
    state.media = media;
  },

  async deletePurchase(id) {
    const { data, error } = await state.supa.rpc('delete_purchase', { p_id: id });
    if (error && error.code === 'ID422') throw new Error('Il materiale di questo acquisto è già stato usato: non puoi eliminarlo.');
    if (error) throw error;
    putPurchase(id, data);
  },

  async savePriceItem(item) { await this.saveRow('price_items', item); },

  async deletePriceItem(id) { await this.deleteRow('price_items', id); },

  async saveIntervention(intervention) {
    if (!intervention.job_id) throw new Error('Scegli il lavoro a cui collegare l’intervento.');
    const job = state.jobs.find((j) => j.id === intervention.job_id);
    const title = String(intervention.title || '').trim() || (job && job.title) || '';

    /* Un intervento ancora da fare riapre il lavoro già completato. Prima il
       lavoro: se la rete cade a metà, riprovando non nasce un doppione. */
    const { status } = normalizeIntervention(intervention);
    if (status !== 'Completato' && status !== 'Annullato' && job && job.status === 'Completato') {
      await this.reopenJob(job.id);
    }
    await this.saveRow('interventions', { ...intervention, title });
  },

  /* Copie dello stesso intervento in altri giorni: una richiesta sola, quindi
     o nascono tutte o nessuna. */
  async repeatIntervention(intervention, dates) {
    const job = state.jobs.find((j) => j.id === intervention.job_id);
    if (!job) throw new Error('Il lavoro di questo intervento non c’è più.');
    if (job.status === 'Completato') await this.reopenJob(job.id);
    const { data, error } = await state.supa.from('interventions').insert(dates.map((date) => ({
      ...ROW_BUILDERS.interventions({ ...intervention, date, status: 'Programmato' }),
      is_sample: intervention.is_sample === true,
      user_id: state.user.id
    }))).select();
    if (error) throw error;
    putRows('interventions', data);
  },

  async deleteIntervention(id) { await this.deleteRow('interventions', id); },

  /* ---------- Archivio file (passo 0.7b) ----------
     Percorso: {utente}/{tabella}/{id}/{nome}. Prima i file, poi la riga: se il
     caricamento si interrompe non resta una riga senza foto. */
  async addMedia(ready, info) {
    await lightenAccess();
    const box = state.supa.storage.from(MEDIA_BUCKET);
    const id = uid();
    const owner = info.job_id ? 'jobs/' + info.job_id : (info.intervention_id ? 'interventions/' + info.intervention_id : (info.purchase_id ? 'purchases/' + info.purchase_id : (info.entry_id ? 'entries/' + info.entry_id : (info.measure_id ? 'measures/' + info.measure_id : 'media/' + id))));
    const base = state.user.id + '/' + owner + '/' + id;
    const files = [[base + '.' + MEDIA_ENDINGS[ready.mime], ready.blob, ready.mime]];
    if (ready.thumb) files.push([base + '-mini.jpg', ready.thumb, 'image/jpeg']);
    const paths = files.map(([path]) => path);
    let rowSent = false;
    try {
      for (const [path, blob, contentType] of files) {
        const { error } = await box.upload(path, blob, { contentType });
        if (error) throw error;
      }
      rowSent = true;
      const { data, error } = await state.supa.from('media').insert({
        ...ROW_BUILDERS.media({ ...info, storage_path: paths[0], thumb_path: paths[1], mime: ready.mime, size: ready.blob.size, width: ready.width, height: ready.height }),
        id,
        is_sample: info.is_sample === true,
        user_id: state.user.id
      }).select().single();
      if (error) throw error;
      putRows('media', [data]);
      return data;
    } catch (err) {
      /* La rete può cadere dopo che il database ha scritto la riga: i file si
         tolgono solo se la riga di sicuro non c'è */
      try {
        const undone = rowSent ? await state.supa.from('media').delete().eq('id', id) : {};
        if (!undone.error) await box.remove(paths);
      } catch (e) { /* restano file senza riga: si tolgono con l'account */ }
      throw err;
    }
  },

  async deleteMedia(id) {
    const row = state.media.find((m) => m.id === id);
    if (!row) return;
    const { error } = await state.supa.storage.from(MEDIA_BUCKET).remove([row.storage_path, row.thumb_path].filter(Boolean));
    if (error) throw error;
    await this.deleteRow('media', id);
  },

  /* Map da percorso a indirizzo temporaneo; i file che mancano non ci sono */
  async signMedia(paths, seconds) {
    const { data, error } = await state.supa.storage.from(MEDIA_BUCKET).createSignedUrls(paths, seconds);
    if (error) throw error;
    return new Map(data.filter((d) => !d.error && d.signedUrl).map((d) => [d.path, d.signedUrl]));
  },

  async downloadMedia(path) {
    const { data, error } = await state.supa.storage.from(MEDIA_BUCKET).download(path);
    if (error) throw error;
    return data;
  },

  /* Tutti i file dell'utente, anche quelli rimasti senza riga (SIC-10).
     Restituisce quanti ne ha tolti; onRemoved li conta anche se si interrompe. */
  async deleteAllFiles(onRemoved) {
    const box = state.supa.storage.from(MEDIA_BUCKET);
    const files = [];
    const walk = async (folder) => {
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await box.list(folder, { limit: 100, offset });
        if (error) throw error;
        for (const item of data) {
          /* Le cartelle non hanno id */
          if (item.id) files.push(folder + '/' + item.name);
          else await walk(folder + '/' + item.name);
        }
        if (data.length < 100) return;
      }
    };
    await walk(state.user.id);
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await box.remove(files.slice(i, i + 100));
      if (error) throw error;
      if (onRemoved) onRemoved(Math.min(100, files.length - i));
    }
    return files.length;
  },

  /* Dati di esempio (passo 0.3): inserisce tutte le righe con is_sample = true
     in un colpo solo per tabella, con id generati qui per risolvere i
     collegamenti senza dipendere dall'ordine di risposta del server. */
  async loadSampleData() {
    if (!state.supa || !state.user) throw new Error('Account non collegato.');
    if (sampleDataCount() > 0) throw new Error('I dati di esempio sono già presenti.');

    const data = buildSampleData();
    const idMap = {};
    const makeIds = (rows) => {
      const map = new Map();
      rows.forEach((row) => map.set(row.id, uid()));
      return map;
    };
    idMap.clients = makeIds(data.clients);
    idMap.apartments = makeIds(data.apartments);
    idMap.quotes = makeIds(data.quotes);
    idMap.payments = makeIds(data.payments);
    idMap.jobs = makeIds(data.jobs);
    idMap.interventions = makeIds(data.interventions);
    idMap.entries = makeIds(data.entries);
    idMap.materials = makeIds(data.materials);
    idMap.materialMovements = makeIds(data.materialMovements);
    idMap.priceItems = makeIds(data.priceItems);
    idMap.purchases = makeIds(data.purchases);
    idMap.purchaseLines = makeIds(data.purchaseLines);

    const userId = state.user.id;
    const mapId = (kind, tempId) => (tempId ? idMap[kind].get(tempId) || null : null);
    const base = (kind, row) => ({ ...row, id: idMap[kind].get(row.id), user_id: userId, is_sample: true });

    const batches = [
      ['clients', data.clients.map((c) => base('clients', c))],
      ['apartments', data.apartments.map((a) => ({
        ...base('apartments', a),
        client_id: mapId('clients', a.client_id)
      }))],
      ['jobs', data.jobs.map((j) => ({
        ...base('jobs', j),
        client_id: mapId('clients', j.client_id),
        apartment_id: mapId('apartments', j.apartment_id)
      }))],
      ['quotes', data.quotes.map((q) => ({
        ...base('quotes', q),
        client_id: mapId('clients', q.client_id),
        apartment_id: mapId('apartments', q.apartment_id),
        job_id: mapId('jobs', q.job_id)
      }))],
      ['payments', data.payments.map((p) => ({ ...base('payments', p), quote_id: mapId('quotes', p.quote_id) }))],
      ['interventions', data.interventions.map((i) => ({
        ...base('interventions', i),
        ...normalizeIntervention(i),
        job_id: mapId('jobs', i.job_id)
      }))],
      ['materials', data.materials.map((m) => base('materials', m))],
      ['purchases', data.purchases.map((p) => base('purchases', p))],
      ['purchase_lines', data.purchaseLines.map((l) => ({
        ...base('purchaseLines', l),
        purchase_id: mapId('purchases', l.purchase_id),
        material_id: mapId('materials', l.material_id),
        job_id: mapId('jobs', l.job_id)
      }))],
      ['material_movements', data.materialMovements.map((mv) => ({
        ...base('materialMovements', mv),
        material_id: mapId('materials', mv.material_id),
        job_id: mapId('jobs', mv.job_id),
        purchase_id: mapId('purchases', mv.purchase_id)
      }))],
      ['entries', data.entries.map((e) => ({
        ...base('entries', e),
        client_id: mapId('clients', (data.jobs.find((j) => j.id === e.job_id) || {}).client_id),
        job_id: mapId('jobs', e.job_id),
        quote_id: mapId('quotes', e.quote_id)
      }))],
      ['price_items', data.priceItems.map((p) => base('priceItems', p))]
    ];

    try {
      for (const [table, rows] of batches) {
        const { error } = await state.supa.from(table).insert(rows);
        if (error) throw error;
      }
    } catch (err) {
      /* Se qualcosa va storto, togliamo le righe di esempio già inserite:
         nessun dato vero viene toccato. */
      const cleanupOrder = ['payments', 'material_movements', 'purchases', 'interventions', 'entries', 'jobs', 'quotes', 'materials', 'apartments', 'clients', 'price_items'];
      for (const table of cleanupOrder) {
        try {
          await state.supa.from(table).delete().eq('user_id', userId).eq('is_sample', true);
        } catch (e) { /* proviamo comunque a pulire le altre tabelle */ }
      }
      try { await this.loadAll(); } catch (e) { /* lo stato resta quello che c'è */ }
      throw err;
    }

    await this.loadAll();
    /* Le foto per ultime: se non si caricano, il resto degli esempi resta */
    const day = (delta) => new Date(sampleTimestamp(new Date(), delta, 10)).toISOString();
    const done = await Promise.allSettled(SAMPLE_PHOTOS.map(async (photo) => Store.addMedia(
      await prepareMedia(await drawSamplePhoto(photo, data)), {
        job_id: mapId('jobs', photo.job_id),
        purchase_id: mapId('purchases', photo.purchase_id),
        kind: photo.kind || 'foto',
        phase: photo.phase || '',
        caption: photo.caption || '',
        taken_at: day(photo.day),
        is_sample: true
      })));
    const failed = done.filter((r) => r.status === 'rejected');
    return { missing: failed.length, why: failed.length ? failed[0].reason : null };
  },

  /* Elimina solo le righe con is_sample = true, dai figli verso i padri.
     Se una riga di esempio è collegata a un dato vero (per esempio
     un immobile vero aggiunto a un cliente di esempio), quella riga
     resta per non cancellare o modificare nulla di vero. */
  async deleteSampleData() {
    if (!state.supa || !state.user) throw new Error('Account non collegato.');
    const userId = state.user.id;
    const realRows = (key) => (Array.isArray(state[key]) ? state[key] : []).filter((row) => row && row.is_sample !== true);
    const [realJobs, realMaterials, realClients, realQuotes] = ['jobs', 'materials', 'clients', 'quotes'].map((key) => new Set(realRows(key).map((row) => row.id)));
    const idsOf = (list, field) => new Set(list.map((row) => row && row[field]).filter(Boolean));
    /* Un acquisto di esempio con una ricevuta vera resta, con le sue righe e il suo carico */
    const keptPurchases = new Set([...idsOf(realRows('media'), 'purchase_id'), ...idsOf(realRows('purchaseLines'), 'purchase_id'), ...idsOf(realRows('materialMovements'), 'purchase_id'),
      /* Anche se l'utente ci ha messo un suo lavoro o un suo materiale: le righe restano segnate come esempio */
      ...idsOf(state.purchaseLines.filter((l) => realJobs.has(l.job_id) || realMaterials.has(l.material_id)), 'purchase_id')]);
    const keptLines = state.purchaseLines.filter((l) => keptPurchases.has(l.purchase_id));
    const protectedIds = {
      purchases: keptPurchases,
      /* Un cliente di esempio con un lavoro o un preventivo vero resta */
      clients: new Set(['apartments', 'jobs', 'quotes', 'entries'].flatMap((key) => [...idsOf(realRows(key), 'client_id')])),
      apartments: new Set([
        ...idsOf(realRows('quotes'), 'apartment_id'),
        ...idsOf(realRows('jobs'), 'apartment_id'),
        ...idsOf(realRows('measures'), 'apartment_id')
      ]),
      quotes: new Set([
        /* Il preventivo di esempio di un lavoro vero */
        ...state.quotes.filter((q) => q.job_id && realRows('jobs').some((j) => j.id === q.job_id)).map((q) => q.id),
        ...idsOf(realRows('entries'), 'quote_id'),
        ...idsOf(realRows('payments'), 'quote_id')
      ]),
      jobs: new Set([
        ...idsOf(realRows('quotes'), 'job_id'),
        ...idsOf(realRows('interventions'), 'job_id'),
        ...idsOf(realRows('materialMovements'), 'job_id'),
        ...idsOf(realRows('entries'), 'job_id'),
        ...idsOf(realRows('media'), 'job_id'),
        ...idsOf(realRows('purchaseLines'), 'job_id'),
        ...idsOf(keptLines, 'job_id'),
        /* e il lavoro di un intervento che ha una foto vera (il materiale
           usato in un intervento ha sempre anche il lavoro) */
        ...idsOf(state.interventions.filter((i) => idsOf(realRows('media'), 'intervention_id').has(i.id)), 'job_id')
      ]),
      materials: new Set([...idsOf(realRows('materialMovements'), 'material_id'), ...idsOf(realRows('purchaseLines'), 'material_id'), ...idsOf(keptLines, 'material_id')]),
      material_movements: new Set(state.materialMovements.filter((mv) => keptPurchases.has(mv.purchase_id)).map((mv) => mv.id)),
      interventions: new Set([...idsOf(realRows('media'), 'intervention_id'), ...idsOf(realRows('materialMovements'), 'intervention_id')]),
      entries: new Set([...idsOf(realRows('media'), 'entry_id'),
        /* e la spesa di esempio spostata su un lavoro, un cliente o un preventivo vero */
        ...state.entries.filter((e) => realJobs.has(e.job_id) || realClients.has(e.client_id) || realQuotes.has(e.quote_id)).map((e) => e.id)]),
      price_items: new Set()
    };
    /* Un preventivo che resta tiene i suoi pagamenti */
    protectedIds.payments = new Set(state.payments.filter((p) => protectedIds.quotes.has(p.quote_id)).map((p) => p.id));
    /* Un lavoro che resta tiene il suo cliente e il suo appartamento */
    state.jobs.filter((job) => protectedIds.jobs.has(job.id)).forEach((job) => {
      protectedIds.clients.add(job.client_id);
      protectedIds.apartments.add(job.apartment_id);
    });
    /* e un appartamento che resta tiene il suo cliente: eliminandolo se ne andrebbe con le misure */
    state.apartments.filter((a) => protectedIds.apartments.has(a.id)).forEach((a) => protectedIds.clients.add(a.client_id));
    const order = ['payments', 'material_movements', 'purchases', 'interventions', 'entries', 'jobs', 'quotes', 'materials', 'apartments', 'clients', 'price_items'];
    const stateKey = {
      payments: 'payments',
      material_movements: 'materialMovements',
      purchases: 'purchases',
      interventions: 'interventions',
      entries: 'entries',
      jobs: 'jobs',
      quotes: 'quotes',
      materials: 'materials',
      apartments: 'apartments',
      clients: 'clients',
      price_items: 'priceItems'
    };
    try {
      /* Prima i file delle foto di esempio, poi le loro righe: mai quelle vere */
      const photos = state.media.filter((m) => m.is_sample === true);
      if (photos.length) {
        const { error } = await state.supa.storage.from(MEDIA_BUCKET).remove(photos.flatMap((m) => [m.storage_path, m.thumb_path]).filter(Boolean));
        if (error) throw error;
        const gone = await state.supa.from('media').delete().eq('user_id', userId).eq('is_sample', true);
        if (gone.error) throw gone.error;
      }
      for (const table of order) {
        const protectedIdsForTable = protectedIds[table];
        const sampleRows = (state[stateKey[table]] || []).filter((row) => row && row.is_sample === true);
        if (!protectedIdsForTable.size) {
          if (!sampleRows.length) continue;
          const { error } = await state.supa.from(table).delete().eq('user_id', userId).eq('is_sample', true);
          if (error) throw error;
          continue;
        }
        const toDelete = sampleRows.filter((row) => !protectedIdsForTable.has(row.id));
        for (const row of toDelete) {
          const { error } = await state.supa.from(table).delete()
            .eq('user_id', userId).eq('id', row.id).eq('is_sample', true);
          if (error) throw error;
        }
      }
    } catch (err) {
      try { await this.loadAll(); } catch (e) { /* niente */ }
      throw err;
    }
    await this.loadAll();
    return sampleDataCount();
  }
};

/* Conta le scritture in corso (salvataggi, importazione, dati di esempio):
   finché ce n'è una, "Aggiorna" non ricarica la pagina (PWA-3). */
let writesInProgress = 0;
async function countWrite(write) {
  writesInProgress += 1;
  try { return await write(); } finally { writesInProgress -= 1; }
}
Object.keys(Store).filter((name) => name !== 'loadAll' && name !== 'loadLogo').forEach((name) => {
  const write = Store[name];
  Store[name] = function (...args) { return countWrite(() => write.apply(this, args)); };
});
Store.isWriting = () => writesInProgress > 0;
