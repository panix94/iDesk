/* ============================================================
   iDesk — Azioni dei pulsanti
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ============================================================
   AZIONI DEI PULSANTI
   ============================================================ */

let duplicatingQuote = false; // un doppio tocco non fa due copie

/* ---------- Passaggi e versioni dei preventivi ---------- */
const QUOTE_STEPS = {
  'quote-send': { from: ['Bozza'], to: 'Inviato' },
  'quote-accept': { from: ['Inviato'], to: 'Accettato' },
  'quote-refuse': { from: ['Inviato'], to: 'Rifiutato' },
  'quote-cancel': { from: ['Inviato', 'Accettato'], to: 'Annullato' },
  'quote-reopen': { from: ['Rifiutato', 'Annullato', 'Sostituito'], to: 'Inviato' }
};

function quoteStepQuestion(action, quote, href) {
  const name = 'Il preventivo n. ' + (quote.number || '—');
  const older = quotesBefore(quote);
  const accepted = older.some((q) => q.status === 'Accettato');
  const waiting = older.some((q) => q.status === 'Inviato');
  if (action === 'quote-send') {
    const effect = (waiting ? ' La versione prima diventa “Sostituito”.' : '') +
      (accepted ? ' La versione già accettata resta valida finché il cliente non accetta questa.' : '');
    return href
      ? { title: 'Inviare il preventivo?', message: 'Si apre WhatsApp con il testo pronto. ' + name + ' diventa “Inviato”.' + effect, confirmLabel: 'Invia' }
      : { title: 'Segnare come inviato?', message: 'Il cliente non ha un telefono per WhatsApp: consegna il preventivo con “Stampa”, anche in PDF.' + effect, confirmLabel: 'Segna inviato' };
  }
  if (action === 'quote-accept') {
    return { title: 'Il cliente ha accettato?', message: name + ' diventa “Accettato”.' + (accepted || waiting ? ' La versione prima diventa “Sostituito”.' : ''), confirmLabel: 'Accettato' };
  }
  if (action === 'quote-refuse') return { title: 'Il cliente ha rifiutato?', message: name + ' diventa “Rifiutato”.', confirmLabel: 'Rifiutato' };
  if (action === 'quote-reopen') return { title: 'Riaprire il preventivo?', message: name + ' torna “Inviato”.', confirmLabel: 'Riapri' };
  return {
    title: 'Annullare il preventivo?',
    message: name + ' diventa “Annullato”: lo ritiri tu.' + (jobFromQuote(quote.id) ? ' Il lavoro collegato resta.' : '') +
      (quotePaidTotal(quote) ? ' I pagamenti registrati restano.' : ''),
    confirmLabel: 'Annulla preventivo',
    cancelLabel: 'Lascia com’è',
    danger: true
  };
}

/* Una bozza già compilata: indipendente (Duplica) oppure la versione dopo */
async function copyQuote(source, asVersion) {
  if (duplicatingQuote || (asVersion && (quoteAfter(source) || !['Inviato', 'Accettato'].includes(source.status)))) return;
  duplicatingQuote = true;
  try {
    if (asVersion && !await askConfirm({
      title: 'Il cliente chiede modifiche?',
      message: 'Nasce la versione ' + (quotesBefore(source).length + 2) + ', una bozza già compilata da correggere e inviare. Il preventivo n. ' + (source.number || '—') +
        (source.status === 'Accettato' ? ' resta valido finché il cliente non accetta la nuova.' : ' resta e si può rileggere.'),
      confirmLabel: 'Crea la nuova versione'
    })) return;
    const lines = (Array.isArray(source.lines) ? source.lines : []).map((l) => ({
      description: l.description || '',
      qty: Number(l.qty) || 0,
      price: Number(l.price) || 0,
      vat: Number(l.vat) || 0
    }));
    const totals = calculateTotals(lines);
    const saved = await Store.saveQuote({
      id: null,
      client_id: source.client_id || null,
      job_id: asVersion ? source.job_id || null : null,
      replaces_id: asVersion ? source.id : null,
      is_sample: asVersion && source.is_sample === true,
      apartment_id: source.apartment_id || null,
      number: await Store.nextQuoteNumber(),
      date: todayISO(),
      status: 'Bozza',
      lines,
      subtotal: totals.subtotal,
      vat_total: totals.vatTotal,
      total: totals.total,
      notes: source.notes || ''
    });
    renderCurrentView();
    toast((asVersion ? 'Nuova versione: bozza n. ' : 'Preventivo duplicato: nuova bozza n. ') + saved.number + '.', 'success');
    openQuoteModal(saved);
    editCard('quote-modal');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  } finally {
    duplicatingQuote = false;
  }
}

async function handleAction(action, id) {
  if (action.startsWith('photo-')) { await handlePhotoAction(action, id); return; }

  if (action === 'refresh-data') {
    const btn = $('#btn-refresh-data');
    btn.disabled = true;
    try {
      await Store.loadAll();
      renderAll();
      toast('Dati aggiornati.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      btn.disabled = false;
    }
    return;
  }

  if (action === 'load-sample-data') {
    if (state.sampleBusy) return;
    if (sampleDataCount() > 0) {
      toast('I dati di esempio sono già presenti.', 'info');
      return;
    }
    state.sampleBusy = true;
    renderAll();
    try {
      const photos = await Store.loadSampleData();
      toast('Dati di esempio caricati: 8 clienti, 12 preventivi, 9 lavori, 5 acquisti' + (photos.missing ? '' : ', foto') + ' e altro ancora.', 'success');
      if (photos.missing) toast((photos.missing === 1 ? 'Una foto di esempio non si è caricata.' : photos.missing + ' foto di esempio non si sono caricate.') + ' Motivo: ' + photoErrorText(photos.why), 'error');
    } catch (err) {
      console.error(err);
      toast('Caricamento dei dati di esempio non riuscito. ' + friendlyError(err), 'error');
    } finally {
      state.sampleBusy = false;
      renderAll();
    }
    return;
  }

  if (action === 'delete-sample-data') {
    if (state.sampleBusy) return;
    if (sampleDataCount() === 0) {
      toast('Non ci sono dati di esempio da eliminare.', 'info');
      return;
    }
    const ok = await askConfirm({
      title: 'Eliminare i dati di esempio?',
      message: 'Verranno eliminati solo i clienti, i preventivi, i lavori e gli altri dati segnati come esempio. I tuoi dati veri restano. Continuare?',
      confirmLabel: 'Elimina esempi',
      danger: true
    });
    if (!ok) return;
    state.sampleBusy = true;
    renderAll();
    try {
      const remaining = await Store.deleteSampleData();
      if (remaining > 0) {
        toast('Eliminati i dati di esempio non collegati ai tuoi dati. Ne restano ' + remaining + ' collegati a dati veri, che non sono stati toccati.', 'info');
      } else {
        toast('Dati di esempio eliminati.', 'success');
      }
    } catch (err) {
      console.error(err);
      toast('Eliminazione dei dati di esempio non riuscita. ' + friendlyError(err), 'error');
    } finally {
      state.sampleBusy = false;
      renderAll();
    }
    return;
  }

  if (['new-note', 'edit-note', 'done-note', 'undo-note', 'delete-note'].includes(action)) { await handleNoteAction(action, id); return; }
  if (['new-measure', 'edit-measure', 'delete-measure'].includes(action)) { await handleMeasureAction(action, id); return; }
  if (action === 'open-search') { openSearch(); return; }
  if (action === 'edit-card') { editCard(id); return; }
  if (action === 'new-client') { openClientModal(null); return; }

  if (action === 'toggle-client') {
    if (!state.clients.find((c) => c.id === id)) return;
    const opening = state.openClientId !== id;
    state.openClientId = opening ? id : null;
    renderClients();
    /* Sul telefono la barra fissa copre il fondo: se il nome è in basso,
       si scorre quanto basta perché le azioni appena aperte si vedano. */
    if (opening) {
      const openItem = document.querySelector('#clients-list .c-item.open');
      if (openItem) openItem.scrollIntoView({ block: 'nearest' });
    }
    return;
  }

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
    startNewQuote();
    return;
  }

  if (action === 'new-quote-for-job') {
    const job = jobById(id);
    if (!job) return;
    openQuoteModal(null);
    $('#quote-job-id').value = job.id;
    $('#quote-client').value = job.client_id;
    $('#quote-client').disabled = true;
    fillApartmentSelect($('#quote-apartment'), job.client_id, job.apartment_id);
    startNewQuote();
    return;
  }

  if (action === 'new-job-for-apartment') {
    const apartment = apartmentById(id);
    if (!apartment) return;
    openJobModal(null);
    $('#job-client').value = apartment.client_id;
    fillJobApartment(apartment.client_id, apartment.id);
    startNewJob();
    return;
  }

  if (action === 'new-job-for-client') {
    openJobModal(null);
    const sel = $('#job-client');
    if (sel) sel.value = id;
    fillJobApartment(id, '');
    startNewJob();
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
    /* Un lavoro ha sempre il suo appartamento (richiesta del 24 dicembre 2026) */
    const jobs = state.jobs.filter((j) => j.apartment_id === id).length;
    if (jobs) {
      toast('Non puoi eliminare questo appartamento: ' + (jobs === 1 ? 'c’è un lavoro collegato.' : 'ci sono ' + jobs + ' lavori collegati.'), 'error');
      return;
    }
    const ok = await askConfirm({
      title: 'Eliminare l’appartamento?',
      message: 'Vuoi eliminare “' + (apartment.label || apartment.address || 'Appartamento') + '”?' + measuresWarning([apartment]) + ' L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    const files = measurePhotosOf([apartment]);
    try {
      await Store.deleteApartment(id);
      const left = await deletePhotosOf(files);
      closeDeletedCard('apartment-modal', id);
      renderCurrentView();
      toast(left ? 'Appartamento eliminato, ma una foto delle misure è rimasta nell’archivio.' : 'Appartamento eliminato.', left ? 'error' : 'success');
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

    /* Regola (segnalata anche sulla scheda cliente): un cliente con lavori
       o preventivi collegati non si elimina. Prima vanno eliminati
       lavori e preventivi collegati. */
    const links = clientLinkParts(id, true);
    if (links.blocked) {
      toast('Non puoi eliminare “' + client.name + '”: ha ' + links.parts.join(' e ') + '. Elimina prima lavori e preventivi collegati, poi potrai eliminarlo.', 'error');
      return;
    }

    const ok = await askConfirm({
      title: 'Eliminare il cliente?',
      message: 'Vuoi eliminare “' + client.name + '”?' + measuresWarning(clientApartments(id)),
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    const files = measurePhotosOf(clientApartments(id));
    try {
      const fromDetail = state.view === 'client-detail';
      if (fromDetail) {
        const last = state.navHistory[state.navHistory.length - 1];
        if (last && last.view === 'clients') state.navHistory.pop();
      }
      await Store.deleteClient(id);
      const left = await deletePhotosOf(files);
      if (state.selectedClientId === id) state.selectedClientId = null;
      if (state.openClientId === id) state.openClientId = null;
      renderCurrentView();
      if (fromDetail) showView('clients', true);
      toast(left ? 'Cliente eliminato, ma una foto delle misure è rimasta nell’archivio.' : 'Cliente eliminato.', left ? 'error' : 'success');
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

  if (action === 'duplicate-quote' || action === 'quote-revise') {
    const source = state.quotes.find((q) => q.id === id);
    if (source) await copyQuote(source, action === 'quote-revise');
    return;
  }

  /* Stato del preventivo: solo passaggi, sempre con una conferma */
  if (QUOTE_STEPS[action]) {
    const quote = state.quotes.find((q) => q.id === id);
    const step = QUOTE_STEPS[action];
    if (!quote || !step.from.includes(quote.status)) return;
    if (action === 'quote-reopen' && quoteAfter(quote)) return;
    const versions = quoteVersions(quote);
    const other = action === 'quote-accept' && quote.job_id && jobQuotes(quote.job_id).find((q) => q.status === 'Accettato' && !versions.includes(q));
    if (other) {
      toast('Il lavoro ha già il preventivo n. ' + (other.number || '—') + ' accettato: prima annulla quello.', 'error');
      return;
    }
    state.savingQuotes = state.savingQuotes || new Set();
    if (state.savingQuotes.has(id)) return;
    state.savingQuotes.add(id);
    try {
      const href = action === 'quote-send' ? quoteSendHref(quote) : '';
      if (!await askConfirm(quoteStepQuestion(action, quote, href))) return;
      if (href) window.open(href, '_blank', 'noopener');
      await Store.updateQuoteStatus(id, step.to);
      renderCurrentView();
      toast('Preventivo segnato come “' + step.to + '”.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      state.savingQuotes.delete(id);
    }
    return;
  }

  if (action === 'print-quote') { printQuote(id); return; }
  if (action === 'print-job' || action === 'print-job-costs') { await printJob(id, action === 'print-job-costs'); return; }

  if (action === 'delete-quote') {
    const quote = state.quotes.find((q) => q.id === id);
    if (!quote) return;
    /* Tolta una versione in mezzo, le altre non saprebbero più dei suoi pagamenti */
    if (quoteAfter(quote)) {
      toast('C’è una versione più nuova, la n. ' + (quoteAfter(quote).number || '—') + ': prima elimina quella.', 'error');
      return;
    }
    const ok = await askConfirm({
      title: 'Eliminare il preventivo?',
      message: 'Vuoi eliminare il preventivo n. ' + (quote.number || '—') + '?' + (quotePaidTotal(quote) ? ' Si eliminano anche i pagamenti registrati, ' + fmtMoney(quotePaidTotal(quote)) + '.' : '') + ' L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteQuote(id);
      closeDeletedCard('quote-modal', id);
      renderCurrentView();
      toast('Preventivo eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'new-job') { openJobModal(null); return; }

  if (action === 'edit-job') {
    /* Dall'intervento si torna al lavoro già aperto sotto: riaprirlo
       cancellerebbe foto e note non ancora salvate */
    if (!$('#job-modal').hidden && $('#job-id').value === id) { raiseModal($('#job-modal')); return; }
    openJobModal(state.jobs.find((j) => j.id === id) || null);
    return;
  }

  if (action === 'duplicate-job') {
    const source = state.jobs.find((j) => j.id === id);
    if (!source) return;

    /* Un vecchio lavoro senza appartamento: la copia nasce solo dopo averlo scelto */
    const known = clientById(source.client_id) ? clientApartments(source.client_id) : [];
    if (!apartmentById(source.apartment_id) && known.length !== 1) {
      openPrefilledJob({ client_id: source.client_id, title: source.title || '', notes: source.notes });
      toast('Indica l’appartamento e salva la copia.', 'info');
      return;
    }

    // Copia nuova: stesso titolo/cliente/appartamento/note, da ricominciare
    const copy = {
      id: null,
      client_id: source.client_id || null,
      apartment_id: apartmentById(source.apartment_id) ? source.apartment_id : known[0].id,
      title: source.title || '',
      status: 'Da iniziare',
      notes: source.notes || ''
    };
    const before = new Set(state.jobs.map((j) => j.id));

    try {
      await Store.saveJob(copy);
      renderCurrentView();
      toast('Lavoro duplicato: pronto da modificare.', 'success');

      const saved = state.jobs.find((j) => !before.has(j.id));
      if (saved) { openJobModal(saved); editCard('job-modal'); }
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  /* Dal magazzino a un lavoro o a un intervento */
  if (action === 'use-material') {
    const visit = state.interventions.find((i) => i.id === id) || null;
    const job = jobById(visit ? visit.job_id : id);
    if (!job) return;
    if (!state.materials.length) {
      toast('Il magazzino è vuoto: aggiungi prima il materiale.', 'info');
      return;
    }
    openMovementModal('uso', '', { job, visit });
    return;
  }

  if (action === 'job-expense') {
    openEntryModal(null, 'spesa', jobById(id));
    return;
  }

  /* Con un preventivo mandato il pagamento è lo stesso che si vede lì: si conta
     una volta. Su una bozza o un rifiutato no: resta un pagamento del lavoro */
  if (action === 'job-payment') {
    const job = jobById(id);
    if (!job) return;
    const quote = jobQuote(job.id);
    if (quote && ['Accettato', 'Inviato'].includes(quote.status)) openPaymentModal(quote);
    else openEntryModal(null, 'entrata', job);
    return;
  }

  if (action === 'close-job' || action === 'reopen-job') {
    const job = jobById(id);
    if (!job) return;
    const closing = action === 'close-job';
    const open = interventionsForJob(id).filter((i) => i.status === 'Programmato' || i.status === 'In corso').length;
    if (closing && !await askConfirm({
      title: 'Concludere il lavoro?',
      message: '“' + job.title + '” risulterà chiuso.' + (open ? ' Ha ancora ' + (open === 1 ? 'un intervento non completato' : open + ' interventi non completati') + '.' : '') + ' Se serve lo potrai riaprire.',
      confirmLabel: 'Concludi lavoro'
    })) return;
    /* Doppio tocco: il secondo sembrerebbe una modifica da un altro dispositivo */
    state.savingJobs = state.savingJobs || new Set();
    if (state.savingJobs.has(id)) return;
    state.savingJobs.add(id);
    try {
      await Store.updateJobStatus(id, closing ? 'Completato' : 'In corso');
      renderCurrentView();
      toast(closing ? 'Lavoro concluso.' : 'Lavoro riaperto.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      state.savingJobs.delete(id);
    }
    return;
  }

  if (action === 'create-job-from-quote') {
    const quote = state.quotes.find((q) => q.id === id);
    if (!quote) return;

    const linked = jobFromQuote(quote.id);
    if (linked) { openJobModal(linked); return; }
    if (!clientById(quote.client_id)) {
      toast('Prima scegli il cliente del preventivo, poi crea il lavoro.', 'error');
      return;
    }
    const apartments = clientApartments(quote.client_id);
    const apartmentId = quote.apartment_id || (apartments.length === 1 ? apartments[0].id : null);
    /* Con la rete lenta un secondo tocco creerebbe un secondo lavoro */
    state.creatingJobFor = state.creatingJobFor || new Set();
    if (state.creatingJobFor.has(quote.id)) {
      toast('Sto già creando il lavoro: aspetta un momento.', 'info');
      return;
    }
    const title = ((quote.number ? 'Preventivo n. ' + quote.number + ' — ' : '') + clientName(quote.client_id)).trim();
    /* Manca solo l'appartamento: il resto è già scritto, si sceglie e si salva */
    if (!apartmentId) {
      openPrefilledJob({ client_id: quote.client_id, title, notes: quote.notes, quote_id: quote.id });
      toast('Indica l’appartamento e salva: il lavoro resta collegato al preventivo.', 'info');
      return;
    }
    state.creatingJobFor.add(quote.id);

    const job = {
      apartment_id: apartmentId,
      title: title || 'Lavoro da preventivo',
      notes: quote.notes || ''
    };
    try {
      const saved = await Store.createJobFromQuote(quote.id, job);
      renderCurrentView();
      toast('Lavoro creato dal preventivo.', 'success');
      openJobModal(saved);
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      state.creatingJobFor.delete(quote.id);
    }
    return;
  }

  if (action === 'new-payment') {
    openPaymentModal(state.quotes.find((q) => q.id === id) || null);
    return;
  }

  if (action === 'delete-payment') {
    const payment = state.payments.find((p) => p.id === id);
    if (!payment) return;

    const ok = await askConfirm({
      title: 'Eliminare il pagamento?',
      message: 'Vuoi eliminare il pagamento di ' + fmtMoney(payment.amount) + ' del ' + fmtDate(payment.date) + '? L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;

    try {
      await Store.deletePayment(id);
      renderCurrentView();
      toast('Pagamento eliminato.', 'success');
      const quote = state.quotes.find((q) => q.id === payment.quote_id);
      if (quote && paymentQuoteId === quote.id && !$('#payment-modal').hidden) renderPaymentList(quote);
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (['new-purchase', 'edit-purchase', 'delete-purchase'].includes(action)) {
    await handlePurchaseAction(action, id);
    return;
  }

  if (action === 'delete-attachment') {
    await deleteAttachment(id);
    return;
  }

  if (action.startsWith('more-') && LONG_LISTS[action.slice(5)]) {
    showMoreRows(action.slice(5));
    return;
  }

  if (action === 'new-entry') {
    openEntryModal(null, id === 'spesa' ? 'spesa' : 'entrata');
    return;
  }

  if (action === 'edit-entry') {
    openEntryModal(state.entries.find((e) => e.id === id) || null);
    return;
  }

  if (action === 'delete-entry') {
    const entry = state.entries.find((e) => e.id === id);
    if (!entry) return;
    const normalized = normalizeEntry(entry);
    const ok = await askConfirm({
      title: 'Eliminare la registrazione?',
      message: 'Vuoi eliminare la registrazione di ' + fmtMoney(normalized.amount) + ' del ' + fmtDate(normalized.date) + '?' + (attachmentRows('entry_id', id).length ? ' Anche i suoi allegati saranno eliminati.' : '') + ' L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    const files = attachmentRows('entry_id', id);
    try {
      await Store.deleteEntry(id);
      const left = await deletePhotosOf(files);
      closeDeletedCard(entryPrefix(normalized.kind) + '-modal', id);
      renderCurrentView();
      toast(left ? 'Registrazione eliminata, ma un allegato è rimasto nell’archivio.' : 'Registrazione eliminata.', left ? 'error' : 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'new-material') {
    openMaterialModal(null);
    return;
  }

  if (action === 'edit-material') {
    openMaterialModal(materialById(id));
    return;
  }

  if (action === 'delete-material') {
    const material = materialById(id);
    if (!material) return;
    const ok = await askConfirm({
      title: 'Eliminare il materiale?',
      message: 'Vuoi eliminare “' + material.name + '”? Anche i suoi movimenti registrati verranno eliminati. L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteMaterial(id);
      closeDeletedCard('material-modal', id);
      renderCurrentView();
      toast('Materiale eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'new-movement') {
    const [kind, materialId] = String(id || '').split('|');
    openMovementModal(kind, materialId || '');
    return;
  }

  if (action === 'new-price-item') {
    openPriceItemModal(null);
    return;
  }

  if (action === 'edit-price-item') {
    openPriceItemModal(priceItemById(id));
    return;
  }

  if (action === 'delete-price-item') {
    const item = priceItemById(id);
    if (!item) return;
    const ok = await askConfirm({
      title: 'Eliminare la voce di listino?',
      message: 'Vuoi eliminare “' + (item.description || 'questa voce') + '” dal listino? L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deletePriceItem(id);
      closeDeletedCard('price-item-modal', id);
      renderCurrentView();
      toast('Voce di listino eliminata.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'new-intervention') {
    openInterventionModal(null, { jobId: id || '' });
    return;
  }

  if (action === 'new-intervention-day') {
    openInterventionModal(null, { date: id || undefined });
    return;
  }

  if (action === 'edit-intervention') {
    openInterventionModal(state.interventions.find((i) => i.id === id) || null);
    return;
  }

  if (action === 'intervention-to-calendar' || action === 'week-to-calendar') {
    const week = action === 'week-to-calendar';
    const list = week ? weekInterventions(state.calendarDate) : state.interventions.filter((i) => i.id === id);
    if (!list.length) return;
    downloadFile('idesk-' + (week ? 'settimana' : 'intervento') + '-' + String(list[0].date).slice(0, 10) + '.ics', calendarFile(list), 'text/calendar;charset=utf-8');
    toast('File per il calendario scaricato: aprilo per aggiungere ' + (list.length === 1 ? 'l’intervento.' : list.length + ' interventi.'), 'success');
    return;
  }

  if (action === 'move-intervention' || action === 'repeat-intervention') {
    const intervention = state.interventions.find((i) => i.id === id);
    if (!intervention) return;
    closeModal($('#intervention-modal'));
    closeModal($('#skip-modal'));
    openMoveModal(intervention, action === 'repeat-intervention');
    return;
  }

  /* "Saltato": si chiede se va in un altro giorno o se è da programmare */
  if (action === 'skip-intervention') {
    const intervention = state.interventions.find((i) => i.id === id);
    if (!intervention) return;
    $('#skip-what').textContent = (intervention.title || 'Intervento') + ' · ' + fmtDate(intervention.date);
    $$('#skip-modal [data-action]').forEach((button) => { button.dataset.id = id; });
    openModal('skip-modal');
    return;
  }

  /* L'esito di un intervento lo dice l'artigiano, dalla scheda */
  const outcome = { 'complete-intervention': 'Completato', 'cancel-intervention': 'Annullato', 'undo-intervention': 'Programmato' }[action];
  if (outcome) {
    closeModal($('#skip-modal'));
    const jobClosed = () => {
      const row = state.interventions.find((i) => i.id === id);
      const job = row && jobById(row.job_id);
      return !!job && job.status === 'Completato';
    };
    if (outcome === 'Programmato' && !await askConfirm({
      title: 'Tornare indietro?',
      message: 'L’intervento non sarà più segnato come completato' + (jobClosed() ? ' e il lavoro, ora chiuso, torna aperto.' : '.'),
      confirmLabel: 'Torna indietro'
    })) return;
    const intervention = state.interventions.find((i) => i.id === id);
    if (!intervention) return;
    /* Doppio tocco: il secondo aspetta, altrimenti sembrerebbe una modifica altrove */
    state.savingInterventions = state.savingInterventions || new Set();
    if (state.savingInterventions.has(id)) return;
    state.savingInterventions.add(id);
    try {
      await Store.saveIntervention({ ...intervention, status: outcome });
      refreshInterventions();
      toast({ Completato: 'Intervento completato.', Annullato: jobClosed() ? 'Intervento annullato.' : 'Intervento annullato: lo trovi in Oggi, fra quelli da programmare.', Programmato: 'Intervento non più completato.' }[outcome], 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      state.savingInterventions.delete(id);
    }
    return;
  }

  if (action === 'delete-intervention') {
    const intervention = state.interventions.find((i) => i.id === id);
    if (!intervention) return;
    const ok = await askConfirm({
      title: 'Eliminare l’intervento?',
      message: 'Vuoi eliminare “' + (intervention.title || 'questo intervento') + '” del ' + fmtDate(intervention.date) + '? L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      await Store.deleteIntervention(id);
      closeDeletedCard('intervention-modal', id);
      renderCurrentView();
      const jobIdEl = $('#job-id');
      if (jobIdEl) renderJobInterventions(jobIdEl.value || '');
      toast('Intervento eliminato.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }

  if (action === 'cal-prev' || action === 'cal-next') {
    const dir = action === 'cal-next' ? 1 : -1;
    state.calendarDate = shiftCalendarDate(state.calendarDate || todayISO(), state.calendarMode, dir);
    renderCalendar();
    return;
  }

  if (action === 'cal-today') {
    state.calendarDate = todayISO();
    renderCalendar();
    return;
  }

  if (action === 'delete-job') {
    const job = state.jobs.find((j) => j.id === id);
    if (!job) return;
    let photos = jobPhotos(id);
    let left = 0;
    const ok = await askConfirm({
      title: 'Eliminare il lavoro?',
      message: 'Vuoi eliminare “' + job.title + '”?' + (photos.length ? ' Si elimina' + (photos.length === 1 ? ' anche la sua foto.' : 'no anche le sue ' + photos.length + ' foto.') : '') + ' L’operazione non si può annullare.',
      confirmLabel: 'Elimina',
      danger: true
    });
    if (!ok) return;
    try {
      photos = jobPhotos(id);
      await Store.deleteJob(id);
      left = await deletePhotosOf(photos);
      closeDeletedCard('job-modal', id);
      renderCurrentView();
      if (left) toast('Lavoro eliminato, ma ' + left + ' delle sue foto sono rimaste nell’archivio: la rete non rispondeva.', 'error');
      else toast('Lavoro eliminato.', 'success');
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

