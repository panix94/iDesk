/* ============================================================
   iDesk — Entrate e spese: due moduli a card
   ------------------------------------------------------------
   Richiesta dell'utente del 25 dicembre 2026: prima il cliente, poi se
   serve un suo lavoro, poi il resto. Ogni modulo ha i suoi campi
   (income-... per le entrate, expense-... per le spese).
   ============================================================ */

'use strict';

/* La registrazione nella finestra aperta */
let entryForm = { kind: 'entrata', id: null, newId: '' };

function entryPrefix(kind) { return kind === 'spesa' ? 'expense' : 'income'; }

/* I lavori del cliente scelto. Se non ce ne sono il passaggio si salta. */
function fillEntryJobs(prefix, jobId) {
  const jobs = state.jobs.filter((j) => j.client_id && j.client_id === $('#' + prefix + '-client').value);
  $('#' + prefix + '-job').innerHTML = '<option value="">Nessun lavoro in particolare</option>' + jobs.map((j) =>
    '<option value="' + esc(j.id) + '"' + (j.id === jobId ? ' selected' : '') + '>' + esc((j.title || 'Lavoro') + (apartmentName(j.apartment_id) ? ' — ' + apartmentName(j.apartment_id) : '')) + '</option>').join('');
}

function entryJobsCount(prefix) { return $('#' + prefix + '-job').options.length - 1; }

/* Che cosa si è scelto nelle prime due card */
function showEntryChoice(prefix) {
  const client = clientById($('#' + prefix + '-client').value);
  const job = jobById($('#' + prefix + '-job').value);
  $('#' + prefix + '-about').textContent = client ? client.name + (job ? ' · ' + (job.title || 'Lavoro') : '')
    : (prefix === 'expense' ? 'Spesa dell’attività' : 'Senza cliente');
  /* Se ha pagato un altro (per esempio l'amministratore) il nome si vede e resta */
  if (prefix === 'income') $('#income-payer-field').hidden = !!client && !$('#income-contact').value.trim();
}

/* Con un preventivo mandato il pagamento è lo stesso che si vede lì: si
   registra sul preventivo, così «quanto manca» torna e si conta una volta */
function incomeGoesToQuote() {
  if (entryForm.id) return false;
  const quote = jobQuote($('#income-job').value);
  if (!quote || !['Accettato', 'Inviato'].includes(quote.status)) return false;
  const go = () => {
    const text = (name) => $('#income-' + name).value.trim();
    const payer = text('contact');
    const draft = { amount: text('amount'), date: text('date'), method: text('method'),
      notes: [text('description'), payer ? 'Da ' + payer : '', text('notes')].filter(Boolean).join(' · ') };
    closeModal($('#income-modal'));
    /* Anche qui un doppio tocco cadrebbe su Registra */
    stepShownAt = Date.now();
    openPaymentModal(quote, draft);
  };
  if (attachmentsOf('income-modal').files.length) {
    askConfirm({ title: 'Lasciare gli allegati?', message: 'Questo lavoro ha un preventivo: il pagamento si registra lì, senza allegati. Importo e note restano, i file scelti no.', confirmLabel: 'Continua senza allegati', cancelLabel: 'Resta qui' })
      .then((ok) => { if (ok) go(); });
  } else go();
  return true;
}

['income', 'expense'].forEach((prefix) => {
  STEP_FORMS[prefix + '-form'] = {
    skip: (step) => step === 2 && !entryJobsCount(prefix),
    enter: (step, by) => {
      if (step !== 3) return false;
      if (prefix === 'income' && by > 0 && incomeGoesToQuote()) return true;
      showEntryChoice(prefix);
      return false;
    },
    check: () => ''
  };
});

function openEntryModal(entry, presetKind, job) {
  rememberOpened(entry);
  const known = entry ? normalizeEntry(entry) : null;
  const kind = known ? known.kind : (presetKind === 'spesa' ? 'spesa' : 'entrata');
  const prefix = entryPrefix(kind);
  const field = (name) => $('#' + prefix + '-' + name);
  entryForm = { kind, id: entry ? entry.id : null, newId: uid() };
  field('form').reset();

  const from = job || (known && jobById(known.job_id));
  fillClientSelect(field('client'), from ? from.client_id : (known ? known.client_id : ''), kind === 'spesa' ? 'Nessuno: spesa dell’attività' : 'Nessun cliente', kind === 'spesa' || !!known);
  fillEntryJobs(prefix, from ? from.id : '');
  field('amount').value = known ? String(known.amount) : '';
  field('date').value = known ? known.date : todayISO();
  field('method').value = known ? known.method : (kind === 'spesa' ? 'Carta' : 'Bonifico');
  field('description').value = known ? known.description : '';
  field('notes').value = known ? known.notes : '';
  field('contact').value = known ? known.contact_name : '';
  /* Il nome del cliente è già nella prima card: «Da chi» serve se è un altro */
  if (kind === 'entrata' && known && known.contact_name === (clientById(field('client').value) || {}).name) field('contact').value = '';
  if (kind === 'spesa') field('category').value = known ? known.category : '';

  field('modal-title').textContent = known ? (kind === 'spesa' ? 'Modifica spesa' : 'Modifica entrata')
    : (job ? (kind === 'spesa' ? 'Spesa del lavoro' : 'Pagamento del lavoro') : (kind === 'spesa' ? 'Nuova spesa' : 'Nuova entrata'));
  field('error').hidden = true;
  field('submit').disabled = false;
  showEntryChoice(prefix);
  openAttachments(prefix + '-modal', entryForm.id);
  setModalTools(prefix + '-modal', entryForm.id || '', []);
  openModal(prefix + '-modal');
  /* Cliente e lavoro già noti: si parte dall'importo */
  showStep(field('form'), known || job ? 3 : 1);
}

async function handleEntrySubmit(event) {
  event.preventDefault();
  const form = entryForm;
  const prefix = entryPrefix(form.kind);
  const field = (name) => $('#' + prefix + '-' + name);
  const modal = field('modal');
  const files = attachmentsOf(prefix + '-modal');
  const button = field('submit');
  if (button.disabled) return;
  const say = (text) => {
    if (form !== entryForm || modal.hidden) { toast(text, 'error'); return; }
    field('error').textContent = text;
    field('error').hidden = false;
  };
  field('error').hidden = true;

  const amount = round2(numVal(field('amount').value));
  if (!(amount > 0)) { say('Scrivi un importo maggiore di zero.'); return; }

  const existing = form.id ? state.entries.find((e) => e.id === form.id) : null;
  const client = clientById(field('client').value);
  const contact = field('contact').value.trim();
  const isNew = !form.id;
  button.disabled = true;
  try {
    const saved = await Store.saveEntry({
      id: form.id,
      newId: form.newId,
      kind: form.kind,
      amount,
      date: field('date').value || todayISO(),
      category: form.kind === 'spesa' ? field('category').value.trim() || 'Varie' : (existing && existing.category) || (client ? 'Pagamenti' : 'Varie'),
      description: field('description').value.trim(),
      contact_name: contact || (form.kind === 'entrata' && client ? client.name : ''),
      method: field('method').value,
      client_id: client ? client.id : null,
      job_id: field('job').value || null,
      quote_id: existing ? existing.quote_id || null : null,
      notes: field('notes').value.trim(),
      fromWindow: true
    });
    /* Da qui c'è: se un allegato non si carica, riprovando si modifica questa */
    form.id = saved && saved.id;
    rememberOpened(saved);
  } catch (err) {
    console.error(err);
    say(saveErrorText(err));
    if (form === entryForm) button.disabled = false;
    return;
  }

  const failed = await uploadAttachments(files, form.id, 'documento');
  renderCurrentView();
  if (failed) {
    say('La registrazione è salvata, ma manca un allegato: ' + failed + ' Tocca Salva per riprovare.');
    if (form === entryForm) {
      setModalTools(prefix + '-modal', form.id, []);
      renderAttachments(prefix + '-modal');
      button.disabled = false;
    }
    return;
  }
  if (form === entryForm) {
    closeModal(modal);
    button.disabled = false;
  }
  toast(isNew ? (form.kind === 'spesa' ? 'Spesa salvata.' : 'Entrata salvata.') : 'Registrazione aggiornata.', 'success');
}

function bindEntries() {
  ['income', 'expense'].forEach((prefix) => {
    $('#' + prefix + '-form').addEventListener('submit', handleEntrySubmit);
    $('#' + prefix + '-client').addEventListener('change', () => fillEntryJobs(prefix, ''));
  });
}
