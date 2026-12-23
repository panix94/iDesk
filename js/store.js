/* ============================================================
   iDesk - Magazziniere dei dati (Supabase)
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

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
    if (entriesRes.error) throw entriesRes.error;
    state.entries = entriesRes.data || [];

    if (materialsRes.error) throw materialsRes.error;
    state.materials = materialsRes.data || [];
    state.materialMovements = movementsRes.data || [];

    if (priceItemsRes.error) throw priceItemsRes.error;
    state.priceItems = priceItemsRes.data || [];

    if (interventionsRes.error) throw interventionsRes.error;
    state.interventions = interventionsRes.data || [];

    if (apartmentsRes.error) throw apartmentsRes.error;
    state.apartments = apartmentsRes.data || [];

    try {
      const [quoteLink, jobLink] = await Promise.all([
        state.supa.from('quotes').select('apartment_id').limit(1),
        state.supa.from('jobs').select('apartment_id').limit(1)
      ]);
    } catch (e) {
      /* ignored */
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
    } catch (e) {
      /* ignored */
    }
  },

  async saveClient(client) {
    const phones = (Array.isArray(client.phones) && client.phones.length
      ? client.phones
      : (client.phone ? [client.phone] : [])).map((p) => String(p || '').trim()).filter(Boolean);
    const payload = {
      name: client.name.trim(),
      phone: phones[0] || '',
      email: String(client.email || '').trim(),
      phones,
      address: (client.address || '').trim(),
      notes: (client.notes || '').trim()
    };
    if (state.clientExtraUnavailable) {
      delete payload.email;
      delete payload.phones;
    }

    const write = () => (client.id
      ? state.supa.from('clients').update(payload).eq('id', client.id).select().single()
      : state.supa.from('clients').insert({ ...payload, is_sample: client.is_sample === true, user_id: state.user.id }).select().single());
    let { error, data: updated } = await write();
    if (error && (isMissingColumnError(error, 'email') || isMissingColumnError(error, 'phones'))) {
      /* Colonne non ancora attive sul server: salva senza, come gli altri extra */
      state.clientExtraUnavailable = true;
      delete payload.email;
      delete payload.phones;
      ({ error, data: updated } = await write());
    }
    if (error) throw error;

    if (client.id) {
      /* Sostituisce la riga esistente nello stato */
      const idx = state.clients.findIndex((c) => c.id === client.id);
      if (idx >= 0) state.clients[idx] = updated || client;
    } else {
      /* Nuova riga: aggiunta in cima, mantenendo l'ordine ordinato di loadAll */
      state.clients.unshift(updated || { ...payload, id: client.id, is_sample: client.is_sample === true, user_id: state.user.id, created_at: new Date().toISOString() });
      /* Mantiene max 8 righe clientiSample + dati veri; loadAll ordina per name ASC */
      if (state.clients.length > 8) state.clients.pop();
    }

    /* Non chiama loadAll(): la vista si aggiorna da sola grazie a .select().single() */
  },

  async deleteClient(id) {
    const { error, data: deleted } = await state.supa.from('clients').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove la riga dallo stato locale (se presente) */
    const idx = state.clients.findIndex((c) => c.id === id);
    if (idx >= 0) state.clients.splice(idx, 1);

    /* Non chiama loadAll(): la vista si aggiorna grazie al dato restituito */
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

    const write = () => (apartment.id
      ? state.supa.from('apartments').update(payload).eq('id', apartment.id).select().single()
      : state.supa.from('apartments').insert({ ...payload, is_sample: apartment.is_sample === true, user_id: state.user.id }).select().single());
    let { error, data: updated } = await write();
    if (error) throw error;

    if (apartment.id) {
      const idx = state.apartments.findIndex((a) => a.id === apartment.id);
      if (idx >= 0) state.apartments[idx] = updated || apartment;
    } else {
      state.apartments.unshift(updated || { ...payload, is_sample: apartment.is_sample === true, user_id: state.user.id });
      if (state.apartments.length > 11) state.apartments.pop();
    }

    /* Non chiama loadAll() */
  },

  async deleteApartment(id) {
    const { error, data: deleted } = await state.supa.from('apartments').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.apartments.findIndex((a) => a.id === id);
    if (idx >= 0) state.apartments.splice(idx, 1);

    /* Non chiama loadAll() */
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
      payments: normalizePayments(quote.payments),
      notes: quote.notes || ''
    };

    const write = () => quote.id
      ? state.supa.from('quotes').update(payload).eq('id', quote.id).select().single()
      : state.supa.from('quotes').insert({ ...payload, is_sample: quote.is_sample === true, user_id: state.user.id }).select().single();
    let { error, data: updated } = await write();

    if (quote.id) {
      const idx = state.quotes.findIndex((q) => q.id === quote.id);
      if (idx >= 0) state.quotes[idx] = updated || quote;
    } else {
      state.quotes.unshift(updated || { ...payload, is_sample: quote.is_sample === true, user_id: state.user.id });
      if (state.quotes.length > 12) state.quotes.pop();
    }

    /* Non chiama loadAll() */
  },

  async deleteQuote(id) {
    const { error, data: deleted } = await state.supa.from('quotes').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.quotes.findIndex((q) => q.id === id);
    if (idx >= 0) state.quotes.splice(idx, 1);

    /* Non chiama loadAll() */
  },

  async saveJob(job) {
    const now = new Date().toISOString();
    const payload = {
      client_id: job.client_id || null,
      apartment_id: job.apartment_id || null,
      quote_id: job.quote_id || null,
      photos: normalizePhotos(job.photos),
      work_date: job.work_date || null,
      title: job.title.trim(),
      status: job.status,
      notes: (job.notes || '').trim(),
      updated_at: now
    };

    const write = () => job.id
      ? state.supa.from('jobs').update(payload).eq('id', job.id).select().single()
      : state.supa.from('jobs').insert({ ...payload, is_sample: job.is_sample === true, user_id: state.user.id }).select().single();
    let { error, data: updated } = await write();

    if (job.id) {
      const idx = state.jobs.findIndex((j) => j.id === job.id);
      if (idx >= 0) state.jobs[idx] = updated || job;
    } else {
      state.jobs.unshift(updated || { ...payload, is_sample: job.is_sample === true, user_id: state.user.id });
      if (state.jobs.length > 9) state.jobs.pop();
    }

    /* Non chiama loadAll() */
  },

  async updateJobStatus(id, status) {
    const now = new Date().toISOString();
    const { error, data: updated } = await state.supa.from('jobs').update({ status, updated_at: now }).eq('id', id).select().single();
    if (error) throw error;

    /* Sostituisce la riga nello stato locale */
    const idx = state.jobs.findIndex((j) => j.id === id);
    if (idx >= 0) state.jobs[idx] = updated || { id, status, updated_at: now };

    /* Non chiama loadAll() */
  },

  async deleteJob(id) {
    const { error, data: deleted } = await state.supa.from('jobs').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.jobs.findIndex((j) => j.id === id);
    if (idx >= 0) state.jobs.splice(idx, 1);

    /* Non chiama loadAll() */
  },

  async saveEntry(entry) {
    const payload = normalizeEntry(entry);
    if (!(payload.amount > 0)) throw new Error('Scrivi un importo maggiore di zero.');

    if (state.entriesUnavailable) throw new Error('Soldi non ancora attivi sul server: ricarica più tardi.');
    const { error, data: updated } = entry.id
      ? await state.supa.from('entries').update(payload).eq('id', entry.id).select().single()
      : await state.supa.from('entries').insert({ ...payload, is_sample: entry.is_sample === true, user_id: state.user.id }).select().single();
    if (error) throw error;

    if (entry.id) {
      const idx = state.entries.findIndex((e) => e.id === entry.id);
      if (idx >= 0) state.entries[idx] = updated || entry;
    } else {
      state.entries.unshift(updated || { ...payload, is_sample: entry.is_sample === true, user_id: state.user.id });
      if (state.entries.length > 13) state.entries.pop();
    }

    /* Non chiama loadAll() */
  },

  async deleteEntry(id) {
    const { error, data: deleted } = await state.supa.from('entries').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.entries.findIndex((e) => e.id === id);
    if (idx >= 0) state.entries.splice(idx, 1);

    /* Non chiama loadAll() */
  },

  async saveMaterial(material) {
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

    if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server: ricarica più tardi.');
    const { error, data: updated } = material.id
      ? await state.supa.from('materials').update(payload).eq('id', material.id).select().single()
      : await state.supa.from('materials').insert({ ...payload, is_sample: material.is_sample === true, user_id: state.user.id }).select().single();
    if (error) throw error;

    if (material.id) {
      const idx = state.materials.findIndex((m) => m.id === material.id);
      if (idx >= 0) state.materials[idx] = updated || material;
    } else {
      state.materials.unshift(updated || { ...payload, is_sample: material.is_sample === true, user_id: state.user.id });
      if (state.materials.length > 8) state.materials.pop();
    }

    /* Non chiama loadAll() */
  },

  async deleteMaterial(id) {
    const { error, data: deleted } = await state.supa.from('materials').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.materials.findIndex((m) => m.id === id);
    if (idx >= 0) state.materials.splice(idx, 1);

    /* Non chiama loadAll() */
  },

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

    const material = state.materials.find((m) => m.id === movement.material_id);
    if (!material) throw new Error('Materiale non trovato');
    const delta = kind === 'acquisto' ? quantity : (kind === 'uso' ? -quantity : quantity);
    const newQty = round2(Number(material.quantity || 0) + delta);
    if (newQty < 0) throw new Error('Disponibilità insufficiente: in magazzino ce ne sono ' + formatQty(material.quantity) + '.');

    /* Inserisce il movimento e restituisce la riga inserita */
    const { data: inserted, error: insError } = await state.supa
      .from('material_movements')
      .insert({ ...payload, material_id: material.id, user_id: state.user.id })
      .select().single();
    if (insError) throw insError;

    /* Aggiorna il materiale e restituisce la riga aggiornata */
    const materialUpdate = { quantity: newQty, updated_at: now };
    if (kind === 'acquisto') materialUpdate.unit_cost = unitCost;
    const { data: matUpdated, error: updError } = await state.supa
      .from('materials').update(materialUpdate).eq('id', material.id).select().single();
    if (updError) {
      /* Rollback: elimina il movimento inserito e rilancia errore */
      try { await state.supa.from('material_movements').delete().eq('id', inserted.id); } catch (e) { /* niente */ }
      throw updError;
    }

    /* Aggiorna stato locale: movimento in cima, materiale sostituito */
    state.materialMovements.unshift(inserted || { ...payload, material_id: material.id, user_id: state.user.id });
    if (state.materialMovements.length > 18) state.materialMovements.pop();

    const matIdx = state.materials.findIndex((m) => m.id === material.id);
    if (matIdx >= 0) state.materials[matIdx] = matUpdated || { ...material, quantity: newQty, updated_at: now };

    /* Non chiama loadAll() */
  },

  async savePriceItem(item) {
    const payload = { ...normalizePriceItem(item), updated_at: new Date().toISOString() };
    if (!payload.description) throw new Error('Scrivi la descrizione della voce di listino.');

    const { error, data: updated } = item.id
      ? await state.supa.from('price_items').update(payload).eq('id', item.id).select().single()
      : await state.supa.from('price_items').insert({ ...payload, is_sample: item.is_sample === true, user_id: state.user.id }).select().single();
    if (error) throw error;

    if (item.id) {
      const idx = state.priceItems.findIndex((p) => p.id === item.id);
      if (idx >= 0) state.priceItems[idx] = updated || item;
    } else {
      state.priceItems.unshift(updated || { ...payload, is_sample: item.is_sample === true, user_id: state.user.id });
      if (state.priceItems.length > 8) state.priceItems.pop();
    }

    /* Non chiama loadAll() */
  },

  async deletePriceItem(id) {
    const { error, data: deleted } = await state.supa.from('price_items').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.priceItems.findIndex((p) => p.id === id);
    if (idx >= 0) state.priceItems.splice(idx, 1);

    /* Non chiama loadAll() */
  },

  async saveIntervention(intervention) {
    const normalized = normalizeIntervention(intervention);
    if (!normalized.job_id) throw new Error('Scegli il lavoro a cui collegare l’intervento.');
    const jobTitle = (state.jobs.find((j) => j.id === normalized.job_id) || {}).title || '';
    if (!normalized.title && jobTitle) normalized.title = jobTitle;

    const now = new Date().toISOString();
    const payload = { ...normalized, updated_at: now };
    const reopensJob = normalized.status !== 'Completato' && normalized.status !== 'Annullato';

    const { error, data: updated } = intervention.id
      ? await state.supa.from('interventions').update(payload).eq('id', intervention.id).select().single()
      : await state.supa.from('interventions').insert({ ...payload, is_sample: intervention.is_sample === true, user_id: state.user.id }).select().single();
    if (error) throw error;

    if (reopensJob) {
      const job = state.jobs.find((j) => j.id === normalized.job_id);
      if (job && job.status === 'Completato') {
        const { error: jobError, data: jobUpdated } = await state.supa.from('jobs')
          .update({ status: 'In corso', updated_at: now }).eq('id', job.id).select().single();
        if (jobError) throw jobError;
        /* Sostituisce il lavoro nello stato locale */
        const jIdx = state.jobs.findIndex((j) => j.id === job.id);
        if (jIdx >= 0) state.jobs[jIdx] = jobUpdated || { id: job.id, status: 'In corso', updated_at: now };
      }
    }

    if (intervention.id) {
      const idx = state.interventions.findIndex((i) => i.id === intervention.id);
      if (idx >= 0) state.interventions[idx] = updated || intervention;
    } else {
      state.interventions.unshift(updated || { ...normalized, is_sample: intervention.is_sample === true, user_id: state.user.id });
      if (state.interventions.length > 26) state.interventions.pop();
    }

    /* Non chiama loadAll() */
  },

  async deleteIntervention(id) {
    const { error, data: deleted } = await state.supa.from('interventions').delete().eq('id', id).select().single();
    if (error) throw error;

    /* Rimuove dalla stato locale */
    const idx = state.interventions.findIndex((i) => i.id === id);
    if (idx >= 0) state.interventions.splice(idx, 1);

    /* Non chiama loadAll() */
  },

  /* Inserimenti diretti per l'importazione di un backup: i record
     arrivano già con giacenze e collegamenti definitivi, quindi qui
     non si applicano le regole dei movimenti (niente doppi conteggi). */
  async insertInterventionRecord(record) {
    const payload = normalizeIntervention(record);
    payload.job_id = record.job_id || null;

    const { error, data: inserted } = await state.supa.from('interventions')
      .insert({ ...payload, is_sample: record.is_sample === true, user_id: state.user.id }).select().single();
    if (error) throw error;

    if (inserted) {
      state.interventions.unshift(inserted);
      if (state.interventions.length > 26) state.interventions.pop();
    }

    /* Non chiama loadAll() */
  },

  async insertMovementRecord(record) {
    const kind = MATERIAL_KINDS.includes(record.kind) ? record.kind : 'acquisto';
    const payload = {
      material_id: record.material_id || null,
      job_id: record.job_id || null,
      kind,
      quantity: round2(Number(record.quantity) || 0),
      unit_cost: round2(Math.max(0, Number(record.unit_cost) || 0)),
      date: String(record.date || '').slice(0, 10) || todayISO(),
      supplier: String(record.supplier || '').trim().slice(0, 120),
      notes: String(record.notes || '').trim().slice(0, 200)
    };

    if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server.');
    const { error, data: inserted } = await state.supa.from('material_movements')
      .insert({ ...payload, is_sample: record.is_sample === true, user_id: state.user.id }).select().single();
    if (error) throw error;

    if (inserted) {
      state.materialMovements.unshift(inserted);
      if (state.materialMovements.length > 18) state.materialMovements.pop();
    }

    /* Non chiama loadAll() */
  },

  /* Dati di esempio (passo 0.3): inserisce tutte le righe con is_sample = true
     in un colpo solo per tabella, con id generati qui per risolvere i
     collegamenti senza dipendere dall'ordine di risposta del server.
     Dopo l'inserimento aggiorna `state` dalle righe costruite, evitando
     il costoso loadAll() con 9 query parallele. */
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
      throw err;
    }

    /* Aggiorna stato locale dalle righe costruite (sostituisce/aggiunge/rimuove)
       mantenendo gli ordinamenti di loadAll: clients name asc, apartments created_at desc, etc. */
    state.clients = data.clients.map((c) => ({ ...c, is_sample: true, user_id: userId })).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')) || 0);
    state.apartments = data.apartments.map((a) => ({ ...a, is_sample: true, user_id: userId })).sort((a, b) => {
      const ca = Number(a.created_at || 0), cb = Number(b.created_at || 0);
      return ca === cb ? 0 : ca > cb ? -1 : 1;
    });
    state.quotes = data.quotes.map((q) => ({ ...q, is_sample: true, user_id: userId })).sort((a, b) => {
      const da = String(a.date || ''), db = String(b.date || '');
      return da === db ? 0 : da > db ? -1 : 1;
    });
    state.jobs = data.jobs.map((j) => ({ ...j, is_sample: true, user_id: userId })).sort((a, b) => {
      const da = String(a.created_at || ''), db = String(b.created_at || '');
      return da === db ? 0 : da > db ? -1 : 1;
    });
    state.entries = data.entries.map((e) => ({ ...e, is_sample: true, user_id: userId })).sort((a, b) => {
      const da = String(a.date || ''), db = String(b.date || '');
      return da === db ? 0 : da > db ? -1 : 1;
    });
    state.materials = data.materials.map((m) => ({ ...m, is_sample: true, user_id: userId })).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')) || 0);
    state.materialMovements = data.materialMovements.map((mv) => ({ ...mv, is_sample: true, user_id: userId })).sort((a, b) => {
      const da = String(a.date || ''), db = String(b.date || '');
      return da === db ? 0 : da > db ? -1 : 1;
    });
    state.priceItems = data.priceItems.map((p) => ({ ...p, is_sample: true, user_id: userId })).sort((a, b) => String(a.description || '').localeCompare(String(b.description || '')) || 0);
    state.interventions = data.interventions.map((i) => ({ ...i, is_sample: true, user_id: userId })).sort((a, b) => {
      const da = String(a.date || ''), db = String(b.date || '');
      return da === db ? 0 : da > db ? -1 : 1;
    });

    /* Assicura che le flag unavailable siano false dopo il caricamento campioni */
    state.apartmentsUnavailable = false;
    state.entriesUnavailable = false;
    state.materialsUnavailable = false;
    state.paymentsUnavailable = false;
    state.priceItemsUnavailable = false;
    state.interventionsUnavailable = false;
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
          /* Rimuove dalle stato locale tutte le righe sample di questa tabella */
          state[stateKey[table]] = (state[stateKey[table]] || []).filter((row) => !(row && row.is_sample === true));
          continue;
        }
        const toDelete = sampleRows.filter((row) => !protectedIdsForTable.has(row.id));
        for (const row of toDelete) {
          const { error } = await state.supa.from(table).delete()
            .eq('user_id', userId).eq('id', row.id).eq('is_sample', true);
          if (error) throw error;
        }
        /* Rimuove dalle stato locale solo le righe cancellate, mantiene le protezioni */
        if (toDelete.length > 0) {
          const deletedIds = new Set(toDelete.map((r) => r.id));
          state[stateKey[table]] = (state[stateKey[table]] || []).filter((row) => !(row && row.is_sample === true && deletedIds.has(row.id)));
        }
      }
    } catch (err) {
      try { await this.loadAll(); } catch (e) { /* niente */ }
      throw err;
    }
    return sampleDataCount();
  }
};
