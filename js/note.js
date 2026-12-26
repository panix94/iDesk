/* ============================================================
   iDesk — Note con avviso
   ------------------------------------------------------------
   Richiesta dell'utente del 26 dicembre 2026. Appunti liberi, con
   un giorno e un'ora facoltativi: da quel momento la nota compare
   in Oggi, finché non si tocca «Fatto».
   ============================================================ */

'use strict';

/* newId = scelto aprendo il modulo: riprovando non nasce un doppione */
let noteForm = { id: null, newId: '' };
const savingNotes = new Set(); // un doppio tocco su «Fatto» conta una volta

function noteMoment(note) { return note.remind_date ? note.remind_date + ' ' + (note.remind_time || '00:00') : ''; }

function nowMoment() {
  const now = new Date();
  return todayISO() + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
}

/* Quelle da mostrare in Oggi: avviso arrivato e non ancora fatte */
function dueNotes() {
  const now = nowMoment();
  return state.notes.filter((n) => !n.done && n.remind_date && noteMoment(n) <= now)
    .sort((a, b) => noteMoment(a).localeCompare(noteMoment(b)));
}

function noteWhen(note) {
  return note.remind_date ? fmtDate(note.remind_date) + (note.remind_time ? ' alle ' + note.remind_time : '') : '';
}

function noteCard(note, today) {
  const lines = note.body.split('\n');
  const rest = lines.slice(1).join(' ').trim();
  const due = !note.done && note.remind_date && noteMoment(note) <= nowMoment();
  const label = note.done ? 'Fatta' : (note.remind_date ? 'Avviso ' + noteWhen(note) : '');
  return '<article class="note-card row-open' + (note.done ? ' note-done' : '') + '">' +
    '<div class="row-main">' + rowTitle(lines[0], 'edit-note', note.id) +
      (rest ? '<p class="note-text">' + esc(rest) + '</p>' : '') +
      (label ? '<p class="row-sub' + (due ? ' note-due' : '') + '">' + esc(label) + '</p>' : '') + '</div>' +
    (today ? '<span class="card-tools"><button type="button" class="btn small ghost" data-action="done-note" data-id="' + esc(note.id) + '">' + ICONS.check + ' Fatto</button></span>' : ROW_GO) +
  '</article>';
}

/* ---------- Schermata Note e riquadro in Oggi ---------- */
function renderNotes() {
  const list = $('#notes-list');
  if (!list) return;
  const query = normalizeText($('#note-search').value);
  const found = state.notes.filter((n) => !query || normalizeText(n.body).includes(query));
  $('#note-count').textContent = found.length + (found.length === 1 ? ' nota' : ' note');
  if (!found.length) {
    list.innerHTML = query ? '<p class="mini-empty">Nessuna nota con queste parole.</p>'
      : emptyState('Nessuna nota ancora', 'Scrivi un appunto. Se metti giorno e ora, a quel momento compare in Oggi.', 'Nuova nota', 'new-note');
    return;
  }
  /* Prima quelle con l'avviso più vicino, poi le altre dalla più recente, in fondo le fatte */
  const rank = (n) => (n.done ? 2 : (n.remind_date ? 0 : 1));
  const sorted = found.slice().sort((a, b) => rank(a) - rank(b) ||
    (rank(a) === 0 ? noteMoment(a).localeCompare(noteMoment(b)) : 0) ||
    String(b.created_at).localeCompare(String(a.created_at)));
  const visible = listPage('notes', query, sorted);
  list.innerHTML = visible.map((n) => noteCard(n, false)).join('') + moreRowsButton('notes', sorted, visible);
}

function renderTodayNotes() {
  const due = dueNotes();
  $('#today-notes').hidden = !due.length;
  $('#today-notes-list').innerHTML = due.map((n) => noteCard(n, true)).join('');
}

/* ---------- Modulo ---------- */
function noteStepError(step) {
  if (step === 1) return $('#note-body').value.trim() ? '' : 'Scrivi la nota.';
  if ($('#note-date').validity.badInput || $('#note-time').validity.badInput) return 'Data o ora non complete: correggile o cancellale.';
  if ($('#note-date').value && !validNoteDay($('#note-date').value)) return 'Controlla l’anno dell’avviso.';
  return $('#note-time').value && !$('#note-date').value ? 'Per l’avviso serve anche il giorno.' : '';
}

STEP_FORMS['note-form'] = {
  about: (step) => (step > 1 ? $('#note-body').value.trim().split('\n')[0] : ''),
  check: noteStepError
};

function openNoteModal(note) {
  rememberOpened(note);
  noteForm = { id: note ? note.id : null, newId: uid() };
  $('#note-form').reset();
  $('#note-body').value = note ? note.body : '';
  $('#note-date').value = (note && note.remind_date) || '';
  $('#note-time').value = note ? note.remind_time : '';
  $('#note-modal-title').textContent = note ? 'Modifica nota' : 'Nuova nota';
  $('#note-error').hidden = true;
  $('#note-submit').disabled = false;
  setModalTools('note-modal', noteForm.id || '', !note ? [] : [
    note.done ? { action: 'undo-note', id: note.id, icon: 'check', label: 'Non è fatta' } : { action: 'done-note', id: note.id, icon: 'check', label: 'Fatto' }
  ]);
  openModal('note-modal');
  showStep($('#note-form'), 1, !!note);
}

async function handleNoteSubmit(event) {
  event.preventDefault();
  const form = noteForm;
  const modal = $('#note-modal');
  const button = $('#note-submit');
  if (button.disabled) return;
  const say = (text) => {
    if (form !== noteForm || modal.hidden) { toast(text, 'error'); return; }
    $('#note-error').textContent = text;
    $('#note-error').hidden = false;
  };
  $('#note-error').hidden = true;
  for (const step of [1, 2]) {
    const wrong = noteStepError(step);
    if (wrong) { showStep($('#note-form'), step, undefined, true); say(wrong); return; }
  }
  const before = rowById('notes', form.id);
  const next = { body: $('#note-body').value, remind_date: $('#note-date').value || null, remind_time: $('#note-time').value };
  /* Un avviso nuovo su una nota già fatta la rimette fra quelle da fare */
  const moved = before && noteMoment(before) !== noteMoment(next);
  button.disabled = true;
  try {
    await Store.saveNote({ ...next, id: form.id, newId: form.newId, done: !!(before && before.done && !(moved && next.remind_date)), fromWindow: true });
  } catch (err) {
    console.error(err);
    say(saveErrorText(err));
    if (form === noteForm) button.disabled = false;
    return;
  }
  renderCurrentView();
  if (form === noteForm) {
    closeModal(modal);
    button.disabled = false;
  }
  toast(next.remind_date ? 'Nota salvata: comparirà in Oggi il ' + noteWhen(next) + '.' : 'Nota salvata.', 'success');
}

async function handleNoteAction(action, id) {
  if (action === 'new-note') { openNoteModal(null); return; }
  const note = rowById('notes', id);
  if (!note) return;
  if (action === 'edit-note') { openNoteModal(note); return; }
  const modal = $('#note-modal');
  const isOpen = !modal.hidden && noteForm.id === id;
  if (action !== 'delete-note') {
    if (savingNotes.has(id)) return;
    savingNotes.add(id);
    try {
      await Store.saveNote({ ...note, done: action === 'done-note' });
      if (isOpen) closeModal(modal);
      renderCurrentView();
      toast(action === 'done-note' ? 'Nota fatta.' : 'Nota rimessa fra quelle da fare.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    } finally {
      savingNotes.delete(id);
    }
    return;
  }
  if (!await askConfirm({ title: 'Eliminare la nota?', message: 'L’operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })) return;
  try {
    await Store.deleteNote(id);
    closeDeletedCard('note-modal', id);
    renderCurrentView();
    toast('Nota eliminata.', 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  }
}

function bindNotes() {
  $('#note-form').addEventListener('submit', handleNoteSubmit);
  $('#note-search').addEventListener('input', renderNotes);
}
