/* ============================================================
   iDesk — Acquisti con righe e ricevuta (passi 4.1-4.3)
   ------------------------------------------------------------
   Un acquisto ha più righe: per il magazzino, per un lavoro o per
   l'attività. Salva e toglie tutto insieme la funzione del database
   (Store.savePurchase); le ricevute stanno nell'archivio privato.
   ============================================================ */

'use strict';

const PURCHASE_VATS = [0, 4, 5, 10, 22];
const PURCHASE_TARGETS = { generale: 'Attività', magazzino: 'Magazzino', lavoro: 'Lavoro' };

/* L'acquisto nella finestra. retry = un salvataggio non ha risposto, forse
   però era arrivato */
let purchaseForm = { id: '', isNew: true, retry: false };

STEP_FORMS['purchase-form'] = { check: (step) => (step === 2 ? purchaseDecimalsError() || purchaseLinesError(readPurchaseLines()) : '') };

function purchaseLineTotals(line) {
  /* In centesimi interi, come il database: con i decimali 18,90 × 76,75
     perderebbe un centesimo */
  const net = Math.round(Math.round(Number(line.quantity || 0) * 100) * Math.round(Number(line.unit_cost || 0) * 100) / 100);
  const vat = Math.round(net * Number(line.vat || 0) / 100);
  return { net: net / 100, vat: vat / 100, total: (net + vat) / 100 };
}

/* Gli elenchi delle righe, uguali per tutte: si preparano una volta sola */
function purchaseLists() {
  const names = new Map(state.clients.map((c) => [c.id, c.name]));
  return {
    materials: state.materials.map((m) => [m.id, m.name + ' (' + (m.unit || 'pz') + ')']),
    jobs: state.jobs.map((j) => [j.id, (j.title || 'Lavoro') + ' — ' + (names.get(j.client_id) || clientName(j.client_id))])
  };
}

function purchaseLineHtml(line, lists) {
  const l = line || {};
  const options = (list, selected) => list.map(([value, text]) =>
    '<option value="' + esc(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + esc(text) + '</option>').join('');
  const target = PURCHASE_TARGETS[l.destination] ? l.destination : 'generale';
  const vat = l.vat === undefined ? 22 : Number(l.vat);
  const vats = PURCHASE_VATS.includes(vat) ? PURCHASE_VATS : PURCHASE_VATS.concat(vat);
  const { materials, jobs } = lists;
  return '<div class="buy-row">' +
    '<div class="field"><label>Che cosa</label><input type="text" class="buy-desc" maxlength="500" placeholder="Es. Tubo rame 22 mm" value="' + esc(l.description || '') + '"></div>' +
    '<div class="line-fields">' +
      '<div class="field"><label>Quantità</label><input type="number" class="buy-qty" min="0" step="1" inputmode="decimal" value="' + esc(l.quantity === undefined ? 1 : l.quantity) + '"></div>' +
      '<div class="field"><label>Costo € senza IVA</label><input type="number" class="buy-cost" min="0" step="0.01" inputmode="decimal" value="' + esc(l.unit_cost === undefined ? '' : l.unit_cost) + '"></div>' +
      '<div class="field"><label>IVA %</label><select class="buy-vat">' + options(vats.map((v) => [v, v + '%']), vat) + '</select></div>' +
      '<button type="button" class="icon-btn danger" data-remove-buy aria-label="Rimuovi riga">' + ICONS.trash + '</button>' +
    '</div>' +
    '<div class="buy-where">' +
      '<div class="field"><label>Per</label><select class="buy-target">' + options(Object.entries(PURCHASE_TARGETS), target) + '</select></div>' +
      '<div class="field" data-for="magazzino"' + (target === 'magazzino' ? '' : ' hidden') + '><label>Materiale</label><select class="buy-material">' + options([['', state.materials.length ? 'Scegli il materiale…' : 'Aggiungi prima un materiale']].concat(materials), l.material_id || '') + '</select></div>' +
      '<div class="field" data-for="lavoro"' + (target === 'lavoro' ? '' : ' hidden') + '><label>Lavoro</label><select class="buy-job">' + options([['', 'Scegli il lavoro…']].concat(jobs), l.job_id || '') + '</select></div>' +
    '</div>' +
    '<p class="line-total">Totale riga: <strong class="buy-total">0,00 €</strong></p>' +
  '</div>';
}

function readPurchaseLines() {
  return $$('#purchase-lines .buy-row').map((row) => {
    const destination = row.querySelector('.buy-target').value;
    return {
      description: row.querySelector('.buy-desc').value.trim(),
      quantity: round2(numVal(row.querySelector('.buy-qty').value)),
      unit_cost: round2(numVal(row.querySelector('.buy-cost').value)),
      vat: numVal(row.querySelector('.buy-vat').value),
      destination,
      material_id: destination === 'magazzino' ? row.querySelector('.buy-material').value || null : null,
      job_id: destination === 'lavoro' ? row.querySelector('.buy-job').value || null : null
    };
  });
}

function refreshPurchaseTotals() {
  const lines = readPurchaseLines();
  let net = 0;
  let vat = 0;
  $$('#purchase-lines .buy-row').forEach((row, i) => {
    const totals = purchaseLineTotals(lines[i]);
    net = round2(net + totals.net);
    vat = round2(vat + totals.vat);
    row.querySelector('.buy-total').textContent = fmtMoney(totals.total);
    row.querySelectorAll('[data-for]').forEach((box) => { box.hidden = box.dataset.for !== lines[i].destination; });
  });
  $('#purchase-subtotal').textContent = fmtMoney(net);
  $('#purchase-vat').textContent = fmtMoney(vat);
  $('#purchase-total').textContent = fmtMoney(round2(net + vat));
}

/* Un costo di 0,035 diventerebbe 0,04 senza dirlo: si contano i centesimi */
function purchaseDecimalsError() {
  const rows = $$('#purchase-lines .buy-row');
  const wrong = rows.findIndex((row) => ['.buy-qty', '.buy-cost'].some((sel) => round2(numVal(row.querySelector(sel).value)) !== numVal(row.querySelector(sel).value)));
  if (wrong < 0) return '';
  return (rows.length > 1 ? 'Riga ' + (wrong + 1) + ': q' : 'Q') + 'uantità e costo possono avere al massimo due decimali. Per prezzi più piccoli conta le confezioni invece dei pezzi.';
}

/* Che cosa non va nelle righe, detto con il numero della riga */
function purchaseLinesError(lines) {
  if (!lines.length) return 'Aggiungi almeno una riga.';
  for (const [i, l] of lines.entries()) {
    const at = lines.length > 1 ? 'Riga ' + (i + 1) + ': ' : '';
    if (l.destination === 'magazzino' && !l.material_id) return at + 'scegli il materiale del magazzino.';
    if (l.destination === 'lavoro' && !l.job_id) return at + 'scegli il lavoro.';
    if (l.destination !== 'magazzino' && !l.description) return at + 'scrivi che cosa hai comprato.';
    if (!(l.quantity > 0)) return at + 'la quantità deve essere maggiore di zero.';
    if (!(l.unit_cost > 0)) return at + 'scrivi il costo.';
  }
  return '';
}

function openPurchaseModal(purchase) {
  rememberOpened(purchase);
  purchaseForm = { id: purchase ? purchase.id : uid(), isNew: !purchase, retry: false };
  $('#purchase-form').reset();
  $('#purchase-modal-title').textContent = purchase ? 'Acquisto' + (purchase.supplier ? ' da ' + purchase.supplier : '') : 'Nuovo acquisto';
  $('#purchase-supplier').value = purchase ? purchase.supplier : '';
  $('#purchase-date').value = purchase ? purchase.date : todayISO();
  $('#purchase-number').value = purchase ? purchase.doc_number : '';
  $('#purchase-method').value = purchase ? purchase.method : 'Carta';
  $('#purchase-notes').value = purchase ? purchase.notes : '';
  $('#purchase-suppliers').innerHTML = [...new Set(state.purchases.map((p) => p.supplier).concat(state.materials.map((m) => m.supplier)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'it')).map((name) => '<option value="' + esc(name) + '"></option>').join('');
  const lines = purchase ? purchaseLinesOf(purchase.id) : [];
  const lists = purchaseLists();
  $('#purchase-lines').innerHTML = (lines.length ? lines : [{}]).map((line) => purchaseLineHtml(line, lists)).join('');
  $('#purchase-error').hidden = true;
  $('#purchase-submit').disabled = false;
  refreshPurchaseTotals();
  openAttachments('purchase-modal', purchaseForm.id);
  setModalTools('purchase-modal', purchase ? purchase.id : '', []);
  openModal('purchase-modal');
  showStep($('#purchase-form'), 1);
}

async function handlePurchaseSubmit(event) {
  event.preventDefault();
  const form = purchaseForm;
  const files = attachmentsOf('purchase-modal');
  const errorEl = $('#purchase-error');
  const button = $('#purchase-submit');
  if (button.disabled) return;
  const say = (text) => {
    if (form !== purchaseForm) { toast(text, 'error'); return; }
    errorEl.textContent = text;
    errorEl.hidden = false;
  };
  errorEl.hidden = true;

  const lines = readPurchaseLines();
  const wrong = purchaseDecimalsError() || purchaseLinesError(lines);
  if (wrong) { showStep($('#purchase-form'), 2, undefined, true); say(wrong); return; }

  button.disabled = true;
  try {
    await Store.savePurchase({
      id: form.id,
      isNew: form.isNew,
      retry: form.retry,
      supplier: $('#purchase-supplier').value.trim(),
      date: $('#purchase-date').value || todayISO(),
      doc_number: $('#purchase-number').value.trim(),
      method: $('#purchase-method').value,
      notes: $('#purchase-notes').value.trim(),
      lines
    });
    /* Da qui l'acquisto c'è: riprovando si modifica, non se ne crea un altro */
    form.isNew = false;
    form.retry = false;
    rememberOpened(state.purchases.find((p) => p.id === form.id));
  } catch (err) {
    console.error(err);
    form.retry = form.isNew;
    say(saveErrorText(err));
    if (form === purchaseForm) button.disabled = false;
    return;
  }

  const failed = await uploadAttachments(files, form.id, 'ricevuta');
  renderCurrentView();
  if (failed) {
    say('L’acquisto è salvato, ma manca la ricevuta: ' + failed + ' Tocca Salva per riprovare.');
    if (form === purchaseForm) {
      setModalTools('purchase-modal', form.id, []);
      renderAttachments('purchase-modal');
      button.disabled = false;
    }
    return;
  }
  if (form === purchaseForm) {
    closeModal($('#purchase-modal'));
    button.disabled = false;
  }
  toast('Acquisto salvato.', 'success');
}

async function handlePurchaseAction(action, id) {
  if (action === 'new-purchase') { openPurchaseModal(null); return; }
  if (action === 'edit-purchase') {
    const purchase = state.purchases.find((p) => p.id === id);
    if (purchase) openPurchaseModal(purchase);
    return;
  }
  const purchase = state.purchases.find((p) => p.id === id);
  if (!purchase) return;
  const receipts = attachmentRows('purchase_id', id);
  const toStock = purchaseLinesOf(id).some((l) => l.destination === 'magazzino');
  const ok = await askConfirm({
    title: 'Eliminare l’acquisto?',
    message: 'Vuoi eliminare l’acquisto di ' + fmtMoney(purchase.total) + ' del ' + fmtDate(purchase.date) + '?' +
      (toStock ? ' Il materiale comprato sarà tolto dal magazzino.' : '') +
      (receipts.length ? ' Anche la ricevuta sarà eliminata.' : '') + ' L’operazione non si può annullare.',
    confirmLabel: 'Elimina',
    danger: true
  });
  if (!ok) return;
  try {
    await Store.deletePurchase(id);
  } catch (err) {
    console.error(err);
    toast(saveErrorText(err), 'error');
    return;
  }
  const left = await deletePhotosOf(receipts);
  closeDeletedCard('purchase-modal', id);
  renderCurrentView();
  toast(left ? 'Acquisto eliminato, ma la ricevuta è rimasta nell’archivio.' : 'Acquisto eliminato.', left ? 'error' : 'success');
}

function bindPurchases() {
  $('#purchase-form').addEventListener('submit', handlePurchaseSubmit);
  $('#purchase-form').addEventListener('input', refreshPurchaseTotals);
  $('#purchase-form').addEventListener('change', refreshPurchaseTotals);
  $('#purchase-add-line').addEventListener('click', () => {
    $('#purchase-lines').insertAdjacentHTML('beforeend', purchaseLineHtml(null, purchaseLists()));
    refreshPurchaseTotals();
    $('#purchase-lines .buy-row:last-child .buy-desc').focus();
  });
  $('#purchase-lines').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-buy]');
    if (!button) return;
    if ($$('#purchase-lines .buy-row').length === 1) {
      toast('L’acquisto deve avere almeno una riga.', 'error');
      return;
    }
    button.closest('.buy-row').remove();
    refreshPurchaseTotals();
  });
}
