/* ============================================================
   iDesk — Magazziniere dei dati (locale o Supabase)
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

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
      state.entries = (d.entries || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      state.materials = (d.materials || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it'));
      state.materialMovements = (d.materialMovements || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      state.entriesUnavailable = false;
      state.materialsUnavailable = false;
      state.priceItems = (d.priceItems || []).slice().sort((a, b) => String(a.description || '').localeCompare(String(b.description || ''), 'it'));
      state.priceItemsUnavailable = false;
      state.jobWorkDateUnavailable = false;
      state.interventions = (d.interventions || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      state.interventionsUnavailable = false;
      state.apartmentsUnavailable = false;
      state.apartmentLinksUnavailable = false;
      state.quoteJobLinkUnavailable = false;
      state.paymentsUnavailable = false;
      state.jobPhotosUnavailable = false;
      state.clientExtraUnavailable = false;
      return;
    }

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
      const write = () => (client.id
        ? state.supa.from('clients').update(payload).eq('id', client.id)
        : state.supa.from('clients').insert({ ...payload, user_id: state.user.id }));
      let { error } = await write();
      if (error && (isMissingColumnError(error, 'email') || isMissingColumnError(error, 'phones'))) {
        /* Colonne non ancora attive sul server: salva senza, come gli altri extra */
        state.clientExtraUnavailable = true;
        delete payload.email;
        delete payload.phones;
        ({ error } = await write());
      }
      if (error) throw error;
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
      payments: normalizePayments(quote.payments),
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
      if (state.paymentsUnavailable) delete payload.payments;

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
      if (error && isMissingColumnError(error, 'payments') && 'payments' in payload) {
        delete payload.payments;
        state.paymentsUnavailable = true;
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
      quote_id: job.quote_id || null,
      photos: normalizePhotos(job.photos),
      work_date: job.work_date || null,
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
      if (state.quoteJobLinkUnavailable) delete payload.quote_id;
      if (state.jobPhotosUnavailable) delete payload.photos;
      if (state.jobWorkDateUnavailable) delete payload.work_date;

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
      if (error && isMissingColumnError(error, 'quote_id') && 'quote_id' in payload) {
        delete payload.quote_id;
        state.quoteJobLinkUnavailable = true;
        ({ error } = job.id
          ? await state.supa.from('jobs').update(payload).eq('id', job.id)
          : await state.supa.from('jobs').insert({ ...payload, user_id: state.user.id }));
      }
      if (error && isMissingColumnError(error, 'photos') && 'photos' in payload) {
        delete payload.photos;
        state.jobPhotosUnavailable = true;
        ({ error } = job.id
          ? await state.supa.from('jobs').update(payload).eq('id', job.id)
          : await state.supa.from('jobs').insert({ ...payload, user_id: state.user.id }));
      }
      if (error && isMissingColumnError(error, 'work_date') && 'work_date' in payload) {
        delete payload.work_date;
        state.jobWorkDateUnavailable = true;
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
      d.interventions = (d.interventions || []).filter((i) => i.job_id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('jobs').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },
  async saveEntry(entry) {
    const payload = normalizeEntry(entry);
    if (!(payload.amount > 0)) throw new Error('Scrivi un importo maggiore di zero.');

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.entries)) d.entries = [];
      if (entry.id) {
        const i = d.entries.findIndex((e) => e.id === entry.id);
        if (i === -1) throw new Error('Registrazione non trovata');
        d.entries[i] = { ...d.entries[i], ...payload };
      } else {
        d.entries.push({ id: uid(), created_at: new Date().toISOString(), ...payload });
      }
      saveLocalData(d);
    } else {
      if (state.entriesUnavailable) throw new Error('Soldi non ancora attivi sul server: ricarica più tardi.');
      const { error } = entry.id
        ? await state.supa.from('entries').update(payload).eq('id', entry.id)
        : await state.supa.from('entries').insert({ ...payload, user_id: state.user.id });
      if (error) throw error;
    }
    await this.loadAll();
  },

  async deleteEntry(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.entries = (d.entries || []).filter((e) => e.id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('entries').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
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

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.materials)) d.materials = [];
      if (material.id) {
        const i = d.materials.findIndex((m) => m.id === material.id);
        if (i === -1) throw new Error('Materiale non trovato');
        d.materials[i] = { ...d.materials[i], ...payload };
      } else {
        d.materials.push({ id: uid(), created_at: payload.updated_at, ...payload });
      }
      saveLocalData(d);
    } else {
      if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server: ricarica più tardi.');
      const { error } = material.id
        ? await state.supa.from('materials').update(payload).eq('id', material.id)
        : await state.supa.from('materials').insert({ ...payload, user_id: state.user.id });
      if (error) throw error;
    }
    await this.loadAll();
  },

  async deleteMaterial(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.materials = (d.materials || []).filter((m) => m.id !== id);
      d.materialMovements = (d.materialMovements || []).filter((m) => m.material_id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('materials').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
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

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.materials)) d.materials = [];
      if (!Array.isArray(d.materialMovements)) d.materialMovements = [];
      const material = d.materials.find((m) => m.id === movement.material_id);
      if (!material) throw new Error('Materiale non trovato');
      const delta = kind === 'acquisto' ? quantity : (kind === 'uso' ? -quantity : quantity);
      const newQty = round2(Number(material.quantity || 0) + delta);
      if (newQty < 0) throw new Error('Disponibilità insufficiente: in magazzino ce ne sono ' + formatQty(material.quantity) + '.');
      material.quantity = newQty;
      if (kind === 'acquisto') material.unit_cost = unitCost;
      material.updated_at = now;
      d.materialMovements.unshift({ id: uid(), created_at: now, material_id: material.id, ...payload });
      saveLocalData(d);
    } else {
      if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server: ricarica più tardi.');
      const material = state.materials.find((m) => m.id === movement.material_id);
      if (!material) throw new Error('Materiale non trovato');
      const delta = kind === 'acquisto' ? quantity : (kind === 'uso' ? -quantity : quantity);
      const newQty = round2(Number(material.quantity || 0) + delta);
      if (newQty < 0) throw new Error('Disponibilità insufficiente: in magazzino ce ne sono ' + formatQty(material.quantity) + '.');

      const { data: inserted, error: insError } = await state.supa
        .from('material_movements')
        .insert({ ...payload, material_id: material.id, user_id: state.user.id })
        .select('id').single();
      if (insError) throw insError;

      const materialUpdate = { quantity: newQty, updated_at: now };
      if (kind === 'acquisto') materialUpdate.unit_cost = unitCost;
      const { error: updError } = await state.supa
        .from('materials').update(materialUpdate).eq('id', material.id);
      if (updError) {
        await state.supa.from('material_movements').delete().eq('id', inserted.id);
        throw updError;
      }
    }
    await this.loadAll();
  },

  async savePriceItem(item) {
    const payload = { ...normalizePriceItem(item), updated_at: new Date().toISOString() };
    if (!payload.description) throw new Error('Scrivi la descrizione della voce di listino.');

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.priceItems)) d.priceItems = [];
      if (item.id) {
        const i = d.priceItems.findIndex((p) => p.id === item.id);
        if (i === -1) throw new Error('Voce di listino non trovata');
        d.priceItems[i] = { ...d.priceItems[i], ...payload };
      } else {
        d.priceItems.push({ id: uid(), created_at: payload.updated_at, ...payload });
      }
      saveLocalData(d);
    } else {
      if (state.priceItemsUnavailable) throw new Error('Listino non ancora attivo sul server: ricarica più tardi.');
      const { error } = item.id
        ? await state.supa.from('price_items').update(payload).eq('id', item.id)
        : await state.supa.from('price_items').insert({ ...payload, user_id: state.user.id });
      if (error) throw error;
    }
    await this.loadAll();
  },

  async deletePriceItem(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.priceItems = (d.priceItems || []).filter((p) => p.id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('price_items').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },

  async saveIntervention(intervention) {
    const normalized = normalizeIntervention(intervention);
    if (!normalized.job_id) throw new Error('Scegli il lavoro a cui collegare l’intervento.');
    const jobTitle = (state.jobs.find((j) => j.id === normalized.job_id) || {}).title || '';
    if (!normalized.title && jobTitle) normalized.title = jobTitle;

    const now = new Date().toISOString();
    const payload = { ...normalized, updated_at: now };
    const reopensJob = normalized.status !== 'Completato' && normalized.status !== 'Annullato';

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.interventions)) d.interventions = [];
      if (intervention.id) {
        const i = d.interventions.findIndex((x) => x.id === intervention.id);
        if (i === -1) throw new Error('Intervento non trovato');
        d.interventions[i] = { ...d.interventions[i], ...payload };
      } else {
        d.interventions.push({ id: uid(), created_at: now, ...payload });
      }
      if (reopensJob) {
        const job = (d.jobs || []).find((j) => j.id === normalized.job_id);
        if (job && job.status === 'Completato') {
          job.status = 'In corso';
          job.updated_at = now;
        }
      }
      saveLocalData(d);
    } else {
      if (state.interventionsUnavailable) throw new Error('Interventi non ancora attivi sul server: ricarica più tardi.');
      const { error } = intervention.id
        ? await state.supa.from('interventions').update(payload).eq('id', intervention.id)
        : await state.supa.from('interventions').insert({ ...payload, user_id: state.user.id });
      if (error) throw error;

      if (reopensJob) {
        const job = state.jobs.find((j) => j.id === normalized.job_id);
        if (job && job.status === 'Completato') {
          const { error: jobError } = await state.supa.from('jobs')
            .update({ status: 'In corso', updated_at: now }).eq('id', job.id);
          if (jobError) throw jobError;
        }
      }
    }
    await this.loadAll();
  },

  async deleteIntervention(id) {
    if (state.mode === 'local') {
      const d = localData();
      d.interventions = (d.interventions || []).filter((i) => i.id !== id);
      saveLocalData(d);
    } else {
      const { error } = await state.supa.from('interventions').delete().eq('id', id);
      if (error) throw error;
    }
    await this.loadAll();
  },

  /* Inserimenti diretti per l'importazione di un backup: i record
     arrivano già con giacenze e collegamenti definitivi, quindi qui
     non si applicano le regole dei movimenti (niente doppi conteggi). */
  async insertInterventionRecord(record) {
    const payload = normalizeIntervention(record);
    payload.job_id = record.job_id || null;
    const now = new Date().toISOString();

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.interventions)) d.interventions = [];
      d.interventions.push({ id: uid(), created_at: now, updated_at: now, ...payload });
      saveLocalData(d);
    } else {
      if (state.interventionsUnavailable) throw new Error('Interventi non ancora attivi sul server.');
      const { error } = await state.supa.from('interventions')
        .insert({ ...payload, user_id: state.user.id });
      if (error) throw error;
    }
    await this.loadAll();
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
    const now = new Date().toISOString();

    if (state.mode === 'local') {
      const d = localData();
      if (!Array.isArray(d.materialMovements)) d.materialMovements = [];
      d.materialMovements.push({ id: uid(), created_at: now, ...payload });
      saveLocalData(d);
    } else {
      if (state.materialsUnavailable) throw new Error('Magazzino non ancora attivo sul server.');
      const { error } = await state.supa.from('material_movements')
        .insert({ ...payload, user_id: state.user.id });
      if (error) throw error;
    }
    await this.loadAll();
  }
};

