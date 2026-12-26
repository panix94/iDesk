/* ============================================================
   iDesk — Misure di un appartamento
   ------------------------------------------------------------
   Richiesta dell'utente del 26 dicembre 2026. Una scheda per ogni
   cosa misurata (muro, mobile, vano), con righe di larghezza,
   altezza e profondità in centimetri, una nota e le foto. Sta
   nell'appartamento: si vede e si aggiunge anche dai suoi lavori.
   ============================================================ */

'use strict';

const MEASURE_SIDES = [['w', 'L', 'Larghezza'], ['h', 'H', 'Altezza'], ['d', 'P', 'Profondità']];

/* newId = scelto aprendo il modulo: riprovando non nasce un doppione */
let measureForm = { id: null, newId: '', apartment: '' };

/* ---------- Riquadro nelle schede ---------- */
function measureLineText(line) {
  const sides = MEASURE_SIDES.filter(([key]) => line[key]).map(([key, short]) => short + ' ' + String(line[key]).replace('.', ',')).join(' × ');
  return (line.label ? line.label + ': ' : '') + (sides ? sides + ' cm' : '');
}

function measuresCard(apartmentId) {
  const rows = rowsOf('measures', 'apartment_id', apartmentId);
  return viewCard('Misure', rows.map((m) => {
    const photos = attachmentRows('measure_id', m.id).length;
    const sub = m.lines.map(measureLineText).concat(m.notes || [], photos ? photos + (photos === 1 ? ' allegato' : ' allegati') : []);
    return openRow('edit-measure', m.id, m.name, sub.join(' · '));
  }).join('') + '<div class="step-tools">' + viewButton('new-measure', apartmentId, 'plus', 'Aggiungi misura', 'small ghost') + '</div>');
}

/* ---------- Modulo ---------- */
function measureRowHtml(line) {
  const l = line || {};
  return '<div class="buy-row measure-row">' +
    '<div class="field"><label>Che cosa (facoltativo)<input type="text" class="measure-label" maxlength="80" placeholder="Es. Vano finestra" value="' + esc(l.label || '') + '"></label></div>' +
    '<div class="measure-fields">' + MEASURE_SIDES.map(([key, , name]) =>
      '<div class="field"><label>' + name + '<input type="number" data-side="' + key + '" min="0" step="0.1" inputmode="decimal" placeholder="cm" value="' + esc(l[key] || '') + '"></label></div>').join('') +
      '<button type="button" class="icon-btn danger" data-remove-measure aria-label="Rimuovi riga">' + ICONS.trash + '</button></div>' +
  '</div>';
}

function readMeasureLines() {
  return $$('#measure-lines .measure-row').map((row) => {
    const line = { label: row.querySelector('.measure-label').value.trim() };
    row.querySelectorAll('[data-side]').forEach((input) => { line[input.dataset.side] = numVal(input.value); });
    return line;
  });
}

/* Una misura sbagliata non si aggiusta di nascosto: si dice */
function measureLinesError() {
  const inputs = $$('#measure-lines [data-side]');
  if (inputs.some((input) => input.validity.badInput)) return 'Una misura non è un numero: correggila.';
  const lines = readMeasureLines();
  if (lines.length > MEASURE_LINES) return 'Al massimo ' + MEASURE_LINES + ' righe: per le altre crea una seconda misura.';
  const values = lines.flatMap((line) => MEASURE_SIDES.map(([key]) => line[key]));
  if (values.some((value) => value < 0)) return 'Una misura non può essere sotto zero.';
  if (values.some((value) => value > 100000)) return 'Una misura è troppo grande: si scrive in centimetri.';
  if (values.some((value) => Math.abs(value * 10 - Math.round(value * 10)) > 1e-6)) return 'Le misure sono in centimetri, con al massimo un decimale: 240,5.';
  const empty = lines.find((line) => line.label && !MEASURE_SIDES.some(([key]) => line[key]));
  return empty ? 'Manca la misura di «' + empty.label + '».' : '';
}

STEP_FORMS['measure-form'] = {
  about: (step) => [apartmentName(measureForm.apartment), step > 1 ? $('#measure-name').value.trim() : ''].filter(Boolean).join(' · '),
  check: (step) => (step === 1 && !$('#measure-name').value.trim() ? 'Scrivi che cosa stai misurando.' : (step === 2 ? measureLinesError() : ''))
};

function openMeasureModal(measure, apartmentId) {
  rememberOpened(measure);
  measureForm = { id: measure ? measure.id : null, newId: uid(), apartment: measure ? measure.apartment_id : apartmentId };
  $('#measure-form').reset();
  $('#measure-name').value = measure ? measure.name : '';
  $('#measure-notes').value = measure ? measure.notes : '';
  $('#measure-lines').innerHTML = (measure && measure.lines.length ? measure.lines : [null]).map(measureRowHtml).join('');
  $('#measure-modal-title').textContent = measure ? 'Modifica misura' : 'Nuova misura';
  $('#measure-error').hidden = true;
  $('#measure-submit').disabled = false;
  openAttachments('measure-modal', measureForm.id);
  setModalTools('measure-modal', measureForm.id || '', []);
  openModal('measure-modal');
  showStep($('#measure-form'), measure ? 2 : 1, !!measure);
}

async function handleMeasureSubmit(event) {
  event.preventDefault();
  const form = measureForm;
  const modal = $('#measure-modal');
  const files = attachmentsOf('measure-modal');
  const button = $('#measure-submit');
  if (button.disabled) return;
  const say = (text) => {
    if (form !== measureForm || modal.hidden) { toast(text, 'error'); return; }
    $('#measure-error').textContent = text;
    $('#measure-error').hidden = false;
  };
  $('#measure-error').hidden = true;
  for (const step of [1, 2]) {
    const wrong = STEP_FORMS['measure-form'].check(step);
    if (wrong) { showStep($('#measure-form'), step, undefined, true); say(wrong); return; }
  }
  const isNew = !form.id;
  button.disabled = true;
  try {
    const saved = await Store.saveMeasure({
      id: form.id,
      newId: form.newId,
      apartment_id: form.apartment,
      name: $('#measure-name').value,
      lines: readMeasureLines(),
      notes: $('#measure-notes').value,
      fromWindow: true
    });
    /* Da qui c'è: se una foto non si carica, riprovando si modifica questa */
    form.id = saved.id;
    rememberOpened(saved);
  } catch (err) {
    console.error(err);
    say(saveErrorText(err));
    if (form === measureForm) button.disabled = false;
    return;
  }
  const failed = await uploadAttachments(files, form.id, 'foto');
  renderCurrentView();
  if (failed) {
    say('La misura è salvata, ma manca una foto: ' + failed + ' Tocca Salva per riprovare.');
    if (form === measureForm) {
      setModalTools('measure-modal', form.id, []);
      renderAttachments('measure-modal');
      button.disabled = false;
    }
    return;
  }
  if (form === measureForm) {
    closeModal(modal);
    button.disabled = false;
  }
  toast(isNew ? 'Misura salvata.' : 'Misura aggiornata.', 'success');
}

async function handleMeasureAction(action, id) {
  if (action === 'new-measure') { if (apartmentById(id)) openMeasureModal(null, id); return; }
  const measure = rowById('measures', id);
  if (!measure) return;
  if (action === 'edit-measure') { openMeasureModal(measure); return; }
  const files = attachmentRows('measure_id', id);
  if (!await askConfirm({
    title: 'Eliminare la misura?',
    message: 'Vuoi eliminare “' + measure.name + '”?' + (files.length ? ' Anche le sue foto saranno eliminate.' : '') + ' L’operazione non si può annullare.',
    confirmLabel: 'Elimina',
    danger: true
  })) return;
  try {
    await Store.deleteMeasure(id);
    const left = await deletePhotosOf(files);
    closeDeletedCard('measure-modal', id);
    renderCurrentView();
    toast(left ? 'Misura eliminata, ma una foto è rimasta nell’archivio.' : 'Misura eliminata.', left ? 'error' : 'success');
  } catch (err) {
    console.error(err);
    toast(friendlyError(err), 'error');
  }
}

/* Con un appartamento se ne vanno le sue misure: qui le loro foto e l'avviso */
function measurePhotosOf(apartments) {
  return apartments.flatMap((a) => rowsOf('measures', 'apartment_id', a.id)).flatMap((m) => attachmentRows('measure_id', m.id));
}

function measuresWarning(apartments) {
  const count = apartments.reduce((sum, a) => sum + rowsOf('measures', 'apartment_id', a.id).length, 0);
  return count ? (count === 1 ? ' Anche la misura salvata sarà eliminata.' : ' Anche le ' + count + ' misure salvate saranno eliminate.') : '';
}

function bindMeasures() {
  $('#measure-form').addEventListener('submit', handleMeasureSubmit);
  $('#measure-add-line').addEventListener('click', () => {
    $('#measure-lines').insertAdjacentHTML('beforeend', measureRowHtml(null));
    $('#measure-lines .measure-row:last-child .measure-label').focus();
  });
  $('#measure-lines').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-measure]');
    if (!button) return;
    button.closest('.measure-row').remove();
    if (!$('#measure-lines').children.length) $('#measure-lines').innerHTML = measureRowHtml(null);
  });
}
