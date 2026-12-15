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
      state.apartmentsUnavailable = false;
      state.apartmentLinksUnavailable = false;
      state.quoteJobLinkUnavailable = false;
      state.paymentsUnavailable = false;
      state.jobPhotosUnavailable = false;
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

    try {
      const [quotePay, jobQuote, jobPhotos] = await Promise.all([
        state.supa.from('quotes').select('payments').limit(1),
        state.supa.from('jobs').select('quote_id').limit(1),
        state.supa.from('jobs').select('photos').limit(1)
      ]);
      state.paymentsUnavailable = isMissingColumnError(quotePay.error, 'payments');
      state.quoteJobLinkUnavailable = isMissingColumnError(jobQuote.error, 'quote_id');
      state.jobPhotosUnavailable = isMissingColumnError(jobPhotos.error, 'photos');
    } catch (e) {
      state.paymentsUnavailable = false;
      state.quoteJobLinkUnavailable = false;
      state.jobPhotosUnavailable = false;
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

