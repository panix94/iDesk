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
  interventions: { key: 'interventions', order: 'date', asc: true }
};

/* Cosa fa il database quando si elimina una riga (supabase/schema.sql):
   "remove" = on delete cascade, "clear" = on delete set null. */
const DELETE_EFFECTS = {
  clients: { remove: [['apartments', 'client_id']], clear: [['quotes', 'client_id'], ['jobs', 'client_id']] },
  apartments: { remove: [], clear: [['quotes', 'apartment_id'], ['jobs', 'apartment_id']] },
  quotes: { remove: [], clear: [['jobs', 'quote_id'], ['entries', 'quote_id']] },
  jobs: { remove: [['interventions', 'job_id']], clear: [['material_movements', 'job_id'], ['entries', 'job_id']] },
  materials: { remove: [['material_movements', 'material_id']], clear: [] }
};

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
      notes: (client.notes || '').trim()
    };
  },

  apartments(apartment) {
    const lat = Number(apartment.lat);
    const lng = Number(apartment.lng);
    return {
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
  },

  quotes(quote) {
    return {
      client_id: quote.client_id || null,
      apartment_id: quote.apartment_id || null,
      number: quote.number,
      date: quote.date,
      status: quote.status,
      lines: quote.lines,
      subtotal: quote.subtotal,
      vat_total: quote.vat_total,
      total: quote.total,
      payments: normalizePayments(quote.payments),
      notes: quote.notes || ''
    };
  },

  jobs(job) {
    return {
      client_id: job.client_id || null,
      apartment_id: job.apartment_id || null,
      quote_id: job.quote_id || null,
      photos: normalizePhotos(job.photos),
      work_date: job.work_date || null,
      title: job.title.trim(),
      status: job.status,
      notes: (job.notes || '').trim(),
      updated_at: new Date().toISOString()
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
      notes: String(material.notes || '').trim().slice(0, 200),
      updated_at: new Date().toISOString()
    };
    if (!payload.name) throw new Error('Scrivi il nome del materiale.');
    return payload;
  },

  material_movements(movement) {
    return {
      material_id: movement.material_id || null,
      job_id: movement.job_id || null,
      kind: MATERIAL_KINDS.includes(movement.kind) ? movement.kind : 'acquisto',
      quantity: round2(Number(movement.quantity) || 0),
      unit_cost: round2(Math.max(0, Number(movement.unit_cost) || 0)),
      date: String(movement.date || '').slice(0, 10) || todayISO(),
      supplier: String(movement.supplier || '').trim().slice(0, 120),
      notes: String(movement.notes || '').trim().slice(0, 200)
    };
  },

  price_items(item) {
    const payload = { ...normalizePriceItem(item), updated_at: new Date().toISOString() };
    if (!payload.description) throw new Error('Scrivi la descrizione della voce di listino.');
    return payload;
  },

  interventions(intervention) {
    return { ...normalizeIntervention(intervention), updated_at: new Date().toISOString() };
  }
};

/* Righe per richiesta nell'importazione: poche per i lavori, che possono
   contenere le foto (DT-9). */
const IMPORT_BATCH = { jobs: 10 };
const IMPORT_BATCH_DEFAULT = 200;

/* ---------- Magazziniere dei dati (Supabase) ---------- */
const Store = {
  async loadAll() {
    if (!state.supa) throw new Error('Supabase non collegato');

    const [clients, apartmentsRes, quotes, jobs, entriesRes, materialsRes, movementsRes, priceItemsRes, interventionsRes] = await Promise.all([
      state.supa.from('clients').select('*').order('name', { ascending: true }),
      state.supa.from('apartments').select('*').order('created_at', { ascending: false }),
      state.supa.from('quotes').select('*').order('date', { ascending: false }),
      state.supa.from('jobs').select('*').order('created_at', { ascending: false }),
      state.supa.from('entries').select('*').order('date', { ascending: false }),
      state.supa.from('materials').select('*').order('name', { ascending: true }),
      state.supa.from('material_movements').select('*').order('date', { ascending: false }),
      state.supa.from('price_items').select('*').order('description', { ascending: true }),
      state.supa.from('interventions').select('*').order('date', { ascending: true })
    ]);

    if (clients.error) throw clients.error;
    if (quotes.error) throw quotes.error;
    if (jobs.error) throw jobs.error;

    state.clients = clients.data || [];
    state.quotes = quotes.data || [];
    state.jobs = jobs.data || [];

    const isTableMissing = (error) => {
      if (!error) return false;
      const msg = String(error.message || '').toLowerCase();
      const code = String(error.code || '');
      return msg.includes('does not exist') || msg.includes('schema cache') ||
        code === '42P01' || code === 'PGRST205';
    };
    if (entriesRes.error && !isTableMissing(entriesRes.error)) throw entriesRes.error;
    state.entriesUnavailable = !!entriesRes.error;
    state.entries = entriesRes.data || [];

    if (materialsRes.error && !isTableMissing(materialsRes.error)) throw materialsRes.error;
    if (movementsRes.error && !isTableMissing(movementsRes.error)) throw movementsRes.error;
    state.materialsUnavailable = !!materialsRes.error || !!movementsRes.error;
    state.materials = materialsRes.data || [];
    state.materialMovements = movementsRes.data || [];

    if (priceItemsRes.error && !isTableMissing(priceItemsRes.error)) throw priceItemsRes.error;
    state.priceItemsUnavailable = !!priceItemsRes.error;
    state.priceItems = priceItemsRes.data || [];

    if (interventionsRes.error && !isTableMissing(interventionsRes.error)) throw interventionsRes.error;
    state.interventionsUnavailable = !!interventionsRes.error;
    state.interventions = interventionsRes.data || [];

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

    try {
      const [quotePay, jobQuote, jobPhotos, jobDate, clientMail, clientPhonesRes] = await Promise.all([
        state.supa.from('quotes').select('payments').limit(1),
        state.supa.from('jobs').select('quote_id').limit(1),
        state.supa.from('jobs').select('photos').limit(1),
        state.supa.from('jobs').select('work_date').limit(1),
        state.supa.from('clients').select('email').limit(1),
        state.supa.from('clients').select('phones').limit(1)
      ]);
      state.paymentsUnavailable = isMissingColumnError(quotePay.error, 'payments');
      state.quoteJobLinkUnavailable = isMissingColumnError(jobQuote.error, 'quote_id');
      state.jobPhotosUnavailable = isMissingColumnError(jobPhotos.error, 'photos');
      state.jobWorkDateUnavailable = isMissingColumnError(jobDate.error, 'work_date');
      state.clientExtraUnavailable =
        isMissingColumnError(clientMail.error, 'email') ||
        isMissingColumnError(clientPhonesRes.error, 'phones');
    } catch (e) {
      state.paymentsUnavailable = false;
      state.quoteJobLinkUnavailable = false;
      state.jobPhotosUnavailable = false;
      state.jobWorkDateUnavailable = false;
      state.clientExtraUnavailable = false;
    }
  },

  /* Scrive una riga (nuova o esistente) e restituisce la risposta del server. */
  writeRow(table, record, payload) {
    const query = state.supa.from(table);
    return (record.id
      ? query.update(payload).eq('id', record.id)
      : query.insert({ ...payload, is_sample: record.is_sample === true, user_id: state.user.id })
    ).select().single();
  },

  async saveRow(table, record) {
    const { data, error } = await this.writeRow(table, record, ROW_BUILDERS[table](record));
    if (error) throw error;
    putRows(table, [data]);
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
      id: uid(),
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

  async saveClient(client) {
    const payload = ROW_BUILDERS.clients(client);
    if (state.clientExtraUnavailable) {
      delete payload.email;
      delete payload.phones;
    }

    let { data, error } = await this.writeRow('clients', client, payload);
    if (error && (isMissingColumnError(error, 'email') || isMissingColumnError(error, 'phones'))) {
      /* Colonne non ancora attive sul server: salva senza, come gli altri extra */
      state.clientExtraUnavailable = true;
      delete payload.email;
      delete payload.phones;
      ({ data, error } = await this.writeRow('clients', client, payload));
    }
    if (error) throw error;
    putRows('clients', [data]);
  },

  async deleteClient(id) { await this.deleteRow('clients', id); },

  async saveApartment(apartment) { await this.saveRow('apartments', apartment); },

  async deleteApartment(id) { await this.deleteRow('apartments', id); },

  async saveQuote(quote) {
    const payload = ROW_BUILDERS.quotes(quote);
    if (state.apartmentLinksUnavailable) delete payload.apartment_id;
    if (state.paymentsUnavailable) delete payload.payments;

    let { data, error } = await this.writeRow('quotes', quote, payload);
    if (error && isMissingApartmentIdError(error) && 'apartment_id' in payload) {
      delete payload.apartment_id;
      state.apartmentLinksUnavailable = true;
      ({ data, error } = await this.writeRow('quotes', quote, payload));
    }
    if (error && isMissingColumnError(error, 'payments') && 'payments' in payload) {
      delete payload.payments;
      state.paymentsUnavailable = true;
      ({ data, error } = await this.writeRow('quotes', quote, payload));
    }
    if (error) throw error;
    putRows('quotes', [data]);
  },

  async deleteQuote(id) { await this.deleteRow('quotes', id); },

  async saveJob(job) {
    const payload = ROW_BUILDERS.jobs(job);
    if (state.apartmentLinksUnavailable) delete payload.apartment_id;
    if (state.quoteJobLinkUnavailable) delete payload.quote_id;
    if (state.jobPhotosUnavailable) delete payload.photos;
    if (state.jobWorkDateUnavailable) delete payload.work_date;

    let { data, error } = await this.writeRow('jobs', job, payload);
    if (error && isMissingApartmentIdError(error) && 'apartment_id' in payload) {
      delete payload.apartment_id;
      state.apartmentLinksUnavailable = true;
      ({ data, error } = await this.writeRow('jobs', job, payload));
    }
    if (error && isMissingColumnError(error, 'quote_id') && 'quote_id' in payload) {
      delete payload.quote_id;
      state.quoteJobLinkUnavailable = true;
      ({ data, error } = await this.writeRow('jobs', job, payload));
    }
    if (error && isMissingColumnError(error, 'photos') && 'photos' in payload) {
      delete payload.photos;
      state.jobPhotosUnavailable = true;
      ({ data, error } = await this.writeRow('jobs', job, payload));
    }
    if (error && isMissingColumnError(error, 'work_date') && 'work_date' in payload) {
      delete payload.work_date;
      state.jobWorkDateUnavailable = true;
      ({ data, error } = await this.writeRow('jobs', job, payload));
    }
    if (error) throw error;
    putRows('jobs', [data]);
  },

  async updateJobStatus(id, status) {
    const { data, error } = await this.writeRow('jobs', { id }, { status, updated_at: new Date().toISOString() });
    if (error) throw error;
    putRows('jobs', [data]);
  },

  async deleteJob(id) { await this.deleteRow('jobs', id); },

  async saveEntry(entry) {
    if (state.entriesUnavailable) throw new Error('Soldi non ancora attivi sul server: ricarica più tardi.');
    await this.saveRow('entries', entry);
  },

  async deleteEntry(id) { await this.deleteRow('entries', id); },

  async saveMaterial(material) {
    if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server: ricarica più tardi.');
    await this.saveRow('materials', material);
  },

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

    const now = new Date().toISOString();
    const unitCost = round2(Math.max(0, Number(movement.unit_cost) || 0));
    const payload = {
      job_id: movement.job_id || null,
      kind,
      quantity,
      unit_cost: unitCost,
      date: String(movement.date || '').slice(0, 10) || todayISO(),
      supplier: String(movement.supplier || '').trim().slice(0, 120),
      notes: String(movement.notes || '').trim().slice(0, 200)
    };

    if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server: ricarica più tardi.');
    const material = state.materials.find((m) => m.id === movement.material_id);
    if (!material) throw new Error('Materiale non trovato');
    const delta = kind === 'acquisto' ? quantity : (kind === 'uso' ? -quantity : quantity);
    const newQty = round2(Number(material.quantity || 0) + delta);
    if (newQty < 0) throw new Error('Disponibilità insufficiente: in magazzino ce ne sono ' + formatQty(material.quantity) + '.');

    const { data: inserted, error: insError } = await state.supa
      .from('material_movements')
      .insert({ ...payload, material_id: material.id, user_id: state.user.id })
      .select().single();
    if (insError) throw insError;

    const materialUpdate = { quantity: newQty, updated_at: now };
    if (kind === 'acquisto') materialUpdate.unit_cost = unitCost;
    const { data: updated, error: updError } = await this.writeRow('materials', material, materialUpdate);
    if (updError) {
      await state.supa.from('material_movements').delete().eq('id', inserted.id);
      throw updError;
    }

    putRows('material_movements', [inserted]);
    putRows('materials', [updated]);
  },

  async savePriceItem(item) {
    if (state.priceItemsUnavailable) throw new Error('Listino non ancora attivo sul server: ricarica più tardi.');
    await this.saveRow('price_items', item);
  },

  async deletePriceItem(id) { await this.deleteRow('price_items', id); },

  async saveIntervention(intervention) {
    if (state.interventionsUnavailable) throw new Error('Interventi non ancora attivi sul server: ricarica più tardi.');
    if (!intervention.job_id) throw new Error('Scegli il lavoro a cui collegare l’intervento.');
    const job = state.jobs.find((j) => j.id === intervention.job_id);
    const title = String(intervention.title || '').trim() || (job && job.title) || '';
    await this.saveRow('interventions', { ...intervention, title });

    /* Un intervento ancora da fare riapre il lavoro già completato */
    const { status } = normalizeIntervention(intervention);
    if (status !== 'Completato' && status !== 'Annullato' && job && job.status === 'Completato') {
      await this.updateJobStatus(job.id, 'In corso');
    }
  },

  async deleteIntervention(id) { await this.deleteRow('interventions', id); },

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
    idMap.jobs = makeIds(data.jobs);
    idMap.interventions = makeIds(data.interventions);
    idMap.entries = makeIds(data.entries);
    idMap.materials = makeIds(data.materials);
    idMap.materialMovements = makeIds(data.materialMovements);
    idMap.priceItems = makeIds(data.priceItems);

    const userId = state.user.id;
    const mapId = (kind, tempId) => (tempId ? idMap[kind].get(tempId) || null : null);
    const base = (kind, row) => ({ ...row, id: idMap[kind].get(row.id), user_id: userId, is_sample: true });

    const batches = [
      ['clients', data.clients.map((c) => base('clients', c))],
      ['apartments', data.apartments.map((a) => ({
        ...base('apartments', a),
        client_id: mapId('clients', a.client_id)
      }))],
      ['quotes', data.quotes.map((q) => ({
        ...base('quotes', q),
        client_id: mapId('clients', q.client_id),
        apartment_id: mapId('apartments', q.apartment_id),
        payments: (q.payments || []).map((p) => ({ ...p }))
      }))],
      ['jobs', data.jobs.map((j) => ({
        ...base('jobs', j),
        client_id: mapId('clients', j.client_id),
        apartment_id: mapId('apartments', j.apartment_id),
        quote_id: mapId('quotes', j.quote_id)
      }))],
      ['interventions', data.interventions.map((i) => ({
        ...base('interventions', i),
        job_id: mapId('jobs', i.job_id)
      }))],
      ['materials', data.materials.map((m) => base('materials', m))],
      ['material_movements', data.materialMovements.map((mv) => ({
        ...base('materialMovements', mv),
        material_id: mapId('materials', mv.material_id),
        job_id: mapId('jobs', mv.job_id)
      }))],
      ['entries', data.entries.map((e) => ({
        ...base('entries', e),
        job_id: mapId('jobs', e.job_id),
        quote_id: mapId('quotes', e.quote_id)
      }))],
      ['price_items', data.priceItems.map((p) => base('priceItems', p))]
    ];

    const unavailable = {
      apartments: state.apartmentsUnavailable,
      entries: state.entriesUnavailable,
      materials: state.materialsUnavailable,
      material_movements: state.materialsUnavailable,
      price_items: state.priceItemsUnavailable,
      interventions: state.interventionsUnavailable
    };

    try {
      for (const [table, rows] of batches) {
        if (unavailable[table]) continue;
        const { error } = await state.supa.from(table).insert(rows);
        if (error) throw error;
      }
    } catch (err) {
      /* Se qualcosa va storto, togliamo le righe di esempio già inserite:
         nessun dato vero viene toccato. */
      const cleanupOrder = ['material_movements', 'interventions', 'entries', 'jobs', 'quotes', 'materials', 'apartments', 'clients', 'price_items'];
      for (const table of cleanupOrder) {
        if (unavailable[table]) continue;
        try {
          await state.supa.from(table).delete().eq('user_id', userId).eq('is_sample', true);
        } catch (e) { /* proviamo comunque a pulire le altre tabelle */ }
      }
      try { await this.loadAll(); } catch (e) { /* lo stato resta quello che c'è */ }
      throw err;
    }

    await this.loadAll();
  },

  /* Elimina solo le righe con is_sample = true, dai figli verso i padri.
     Se una riga di esempio è collegata a un dato vero (per esempio
     un immobile vero aggiunto a un cliente di esempio), quella riga
     resta per non cancellare o modificare nulla di vero. */
  async deleteSampleData() {
    if (!state.supa || !state.user) throw new Error('Account non collegato.');
    const userId = state.user.id;
    const unavailable = {
      apartments: state.apartmentsUnavailable,
      entries: state.entriesUnavailable,
      materials: state.materialsUnavailable,
      material_movements: state.materialsUnavailable,
      price_items: state.priceItemsUnavailable,
      interventions: state.interventionsUnavailable
    };
    const realRows = (key) => (Array.isArray(state[key]) ? state[key] : []).filter((row) => row && row.is_sample !== true);
    const idsOf = (list, field) => new Set(list.map((row) => row && row[field]).filter(Boolean));
    const protectedIds = {
      clients: idsOf(realRows('apartments'), 'client_id'),
      apartments: new Set([
        ...idsOf(realRows('quotes'), 'apartment_id'),
        ...idsOf(realRows('jobs'), 'apartment_id')
      ]),
      quotes: new Set([
        ...idsOf(realRows('jobs'), 'quote_id'),
        ...idsOf(realRows('entries'), 'quote_id')
      ]),
      jobs: new Set([
        ...idsOf(realRows('interventions'), 'job_id'),
        ...idsOf(realRows('materialMovements'), 'job_id'),
        ...idsOf(realRows('entries'), 'job_id')
      ]),
      materials: idsOf(realRows('materialMovements'), 'material_id'),
      material_movements: new Set(),
      interventions: new Set(),
      entries: new Set(),
      price_items: new Set()
    };
    const order = ['material_movements', 'interventions', 'entries', 'jobs', 'quotes', 'materials', 'apartments', 'clients', 'price_items'];
    const stateKey = {
      material_movements: 'materialMovements',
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
      for (const table of order) {
        if (unavailable[table]) continue;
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
