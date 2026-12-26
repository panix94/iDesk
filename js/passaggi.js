/* ============================================================
   iDesk — Moduli a card e allegati
   ------------------------------------------------------------
   Richieste dell'utente del 25 dicembre 2026. Un modulo a card mostra
   un passaggio alla volta (.step) con Indietro e Avanti; Salva sta
   nell'ultimo; modificando qualcosa che c'è già sta in tutti, perché di
   solito si corregge un campo solo. Gli allegati sono foto o PDF nell'archivio privato.
   ============================================================ */

'use strict';

/* Per ogni modulo: check(passo) = che cosa manca, skip(passo) = passaggio che
   non serve, enter(passo) = da preparare; true vuol dire che si va altrove,
   about(passo) = che cosa si è già scelto, sotto il percorso */
const STEP_FORMS = {};

/* Fin dove si è arrivati in ogni modulo: nel percorso si torna solo lì */
const stepsReached = new WeakMap();

function formStep(form) { return Number(form.dataset.step || 0); }

/* Il percorso in alto (richiesta del 26 dicembre 2026): i passaggi hanno un nome
   e toccandone uno già fatto ci si torna. All'inizio ci sono tutti: quelli che non
   servono si tolgono quando si è passati oltre. */
function stepPathHtml(form, step, steps, rules) {
  const reached = form.classList.contains('step-free') ? steps.length : stepsReached.get(form);
  return steps.map((box, i) => {
    const at = i + 1;
    if (at !== step && at <= reached && rules.skip && rules.skip(at)) return '';
    const now = at === step;
    const done = !now && at <= reached;
    return '<button type="button" data-step-go="' + at + '" class="' + (now ? 'now' : (done ? 'done' : '')) + '"' +
      (now ? ' aria-current="step"' : '') + (now || done ? '' : ' disabled') + '>' +
      '<span class="step-dot">' + (done ? ICONS.check : '') + '</span><span>' + esc(box.dataset.name) + '</span></button>';
  }).join('');
}

/* free = si modifica qualcosa che c'è già: Salva in ogni passaggio;
   moving = ci si sposta nel modulo aperto, il percorso fatto resta */
function showStep(form, step, free, moving) {
  const steps = [...form.querySelectorAll('.step')];
  const rules = STEP_FORMS[form.id] || {};
  if (free !== undefined) form.classList.toggle('step-free', free);
  const about = rules.about ? rules.about(step) : '';
  form.dataset.step = step;
  stepsReached.set(form, moving ? Math.max(step, stepsReached.get(form) || 0) : step);
  form.querySelector('.step-path').innerHTML = stepPathHtml(form, step, steps, rules);
  steps.forEach((box, i) => { box.hidden = i !== step - 1; });
  form.querySelector('.step-count').textContent = about;
  refreshClientPicks(form);
  form.querySelector('[data-step-back]').hidden = step === 1;
  const next = form.querySelector('[data-step-next]');
  next.hidden = step === steps.length;
  /* Un solo pulsante in evidenza: Salva, se c'è */
  next.classList.toggle('primary', !form.classList.contains('step-free'));
  next.classList.toggle('ghost', form.classList.contains('step-free'));
  form.querySelector('[type="submit"]').hidden = step !== steps.length && !form.classList.contains('step-free');
  /* Mentre si legge la scheda il modulo sotto si aggiorna: la pagina sta ferma */
  if (!form.classList.contains('reading')) form.closest('.modal').scrollTop = 0;
}

/* Un'altra scelta (per esempio il cliente) può far servire un passaggio che prima si
   saltava: quelli dopo vanno rifatti, altrimenti il lavoro resta vuoto senza dirlo */
function stepChoiceChanged(form) {
  const rules = STEP_FORMS[form.id] || {};
  if (!rules.skip || !formStep(form)) return;
  stepsReached.set(form, formStep(form));
  form.querySelector('.step-path').innerHTML = stepPathHtml(form, formStep(form), [...form.querySelectorAll('.step')], rules);
}

/* Il campo da correggere può stare in un'altra card */
function showField(selector) {
  const field = $(selector);
  const form = field.closest('form');
  showStep(form, [...form.querySelectorAll('.step')].indexOf(field.closest('.step')) + 1, undefined, true);
  (field.matches('.pick-source') ? pickBox(field).querySelector('input, button') || field : field).focus();
}

/* Cliente o altro già scelti da dove si è partiti: non sono modifiche */
function startSteps(form, step, free) {
  showStep(form, step, free);
  const modal = form.closest('.modal-backdrop');
  modalOpenedWith.set(modal.id, modalValues(modal));
}

let stepShownAt = 0; // quando è cambiata l'ultima card

function moveStep(form, by) {
  const rules = STEP_FORMS[form.id] || {};
  let step = formStep(form) + by;
  while (rules.skip && rules.skip(step)) step += by;
  goToStep(form, step);
}

/* Andando avanti si controlla ogni passaggio in mezzo: al primo che non va ci si ferma lì */
function goToStep(form, step) {
  const rules = STEP_FORMS[form.id] || {};
  const errorEl = form.querySelector('.form-error');
  const from = formStep(form);
  const by = Math.sign(step - from);
  errorEl.hidden = true;
  for (let at = from; at < step; at += 1) {
    if (at !== from && rules.skip && rules.skip(at)) continue;
    const wrong = clientPickError(form.querySelectorAll('.step')[at - 1]) || (rules.check ? rules.check(at) : '');
    if (!wrong) continue;
    if (at !== from) showStep(form, at, undefined, true);
    errorEl.textContent = wrong;
    errorEl.hidden = false;
    return;
  }
  /* Prima di enter: può aprire un'altra finestra proprio sotto il dito */
  stepShownAt = Date.now();
  if (rules.enter && rules.enter(step, by)) return;
  showStep(form, step, undefined, true);
  /* Il cursore sul titolo: su un campo si aprirebbe subito la tastiera */
  form.querySelectorAll('.step')[step - 1].querySelector('h3').focus();
}

function bindSteps() {
  /* Secondo tocco di un doppio tocco su Avanti: sotto il dito ora c'è Salva, o
     l'Avanti della card dopo, o un pulsante della finestra appena aperta. detail è 0 da tastiera: lì non serve */
  document.addEventListener('click', (event) => {
    if (!event.detail || Date.now() - stepShownAt > 400) return;
    if (!event.target.closest('.modal-backdrop button')) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step-back], [data-step-next]');
    if (button) moveStep(button.closest('form'), button.hasAttribute('data-step-next') ? 1 : -1);
    const point = event.target.closest('[data-step-go]');
    if (point && Number(point.dataset.stepGo) !== formStep(point.closest('form'))) goToStep(point.closest('form'), Number(point.dataset.stepGo));
  });
  /* Per ultimo: prima il modulo riempie gli elenchi che dipendono dalla scelta */
  document.addEventListener('change', (event) => {
    if (event.target.matches('.step-form .step select')) stepChoiceChanged(event.target.closest('form'));
  });
  /* Invio in un campo va avanti, non salva un modulo a metà */
  document.addEventListener('submit', (event) => {
    const form = event.target;
    const wrong = form.dataset.step ? clientSearchError(form) : '';
    if (wrong) {
      event.preventDefault();
      event.stopPropagation();
      form.querySelector('.form-error').textContent = wrong;
      form.querySelector('.form-error').hidden = false;
      return;
    }
    if (!form.dataset.step || form.classList.contains('step-free') || formStep(form) === form.querySelectorAll('.step').length) return;
    event.preventDefault();
    event.stopPropagation();
    moveStep(form, 1);
  }, true);
}

/* I messaggi di rete arrivano in inglese */
function saveErrorText(err) {
  return /fetch|network/i.test(String(err && err.message)) ? friendlyError(err) : storeErrorText(err);
}

/* ---------- Allegati di un modulo ----------
   Dentro la finestra c'è <div class="attachments" data-attach="colonna">.
   files = scelti e non ancora caricati; column = colonna di media. */
const attachments = new Map();

function attachmentsOf(modalId) { return attachments.get(modalId); }

function attachmentRows(column, id) {
  return state.media.filter((m) => id && m[column] === id);
}

function openAttachments(modalId, id) {
  const known = attachments.get(modalId);
  attachments.set(modalId, { modalId, id, files: [], opening: (known ? known.opening : 0) + 1 });
  renderAttachments(modalId);
}

async function renderAttachments(modalId) {
  const box = $('#' + modalId + ' .attachments');
  const own = attachments.get(modalId);
  const saved = attachmentRows(box.dataset.attach, own.id);
  const draw = (urls) => {
    box.querySelector('.attachment-list').innerHTML = saved.map((m, i) => {
      const url = urls && urls.get(m.id);
      const name = (m.mime === 'application/pdf' ? 'PDF' : 'Foto') + ' ' + (i + 1);
      return '<div class="receipt-row">' + (url && /^https?:/.test(url)
        ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(name) + '</a>'
        : '<span>' + esc(name) + (urls ? ' (non si apre: riprova più tardi)' : '…') + '</span>') +
        '<button type="button" class="icon-btn danger" data-action="delete-attachment" data-id="' + esc(m.id) + '" aria-label="Elimina ' + esc(name) + '">' + ICONS.trash + '</button></div>';
    }).join('') + own.files.map((file, i) =>
      '<div class="receipt-row"><span>' + esc(file.name || 'Allegato') + ' <span class="chip wait">Da salvare</span></span>' +
      '<button type="button" class="icon-btn danger" data-remove-file="' + i + '" aria-label="Togli ' + esc(file.name || 'allegato') + '">' + ICONS.trash + '</button></div>').join('');
  };
  draw(null);
  if (!saved.length) return;
  let urls = new Map();
  try { urls = await mediaUrls(saved, false); } catch (err) { console.error(err); }
  const now = attachments.get(modalId);
  if (now === own && attachmentRows(box.dataset.attach, own.id).length === saved.length) draw(urls);
}

/* Carica i file scelti, uno per volta. Restituisce l'errore, vuoto se è andata */
async function uploadAttachments(own, id, kind) {
  own.id = id;
  const column = $('#' + own.modalId + ' .attachments').dataset.attach;
  while (own.files.length) {
    try {
      await uploadMedia(own.files[0], { [column]: id, kind });
      own.files.shift();
    } catch (err) {
      console.error(err);
      return saveErrorText(err);
    }
  }
  return '';
}

async function deleteAttachment(id) {
  if (!await askConfirm({ title: 'Eliminare l’allegato?', message: 'Il file sarà tolto dall’archivio. L’operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })) return;
  try {
    await Store.deleteMedia(id);
    $$('.modal-backdrop').filter((m) => !m.hidden && attachments.has(m.id)).forEach((m) => renderAttachments(m.id));
    toast('Allegato eliminato.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  }
}

function bindAttachments() {
  $$('.attachments').forEach((box) => {
    const modal = box.closest('.modal-backdrop');
    box.addEventListener('change', (event) => {
      if (event.target.type !== 'file') return;
      attachments.get(modal.id).files.push(...event.target.files);
      event.target.value = '';
      renderAttachments(modal.id);
    });
    box.addEventListener('click', (event) => {
      const button = event.target.closest('[data-remove-file]');
      /* Durante il salvataggio l'elenco è in uso */
      if (!button || modal.querySelector('[type="submit"]').disabled) return;
      attachments.get(modal.id).files.splice(Number(button.dataset.removeFile), 1);
      renderAttachments(modal.id);
    });
  });
}
