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

/* L'acquisto nella finestra. files = ricevute scelte e non ancora caricate;
   retry = un salvataggio non ha risposto, forse però era arrivato */
let purchaseForm = { id: '', isNew: true, retry: false, files: [], opening: 0 };

function purchaseLineTotals(line) {
  const net = round2(Number(line.quantity || 0) * Number(line.unit_cost || 0));
  const vat = round2(net * Number(line.vat || 0) / 100);
  return { net, vat, total: round2(net + vat) };
}

/* I messaggi di rete arrivano in inglese */
function purchaseErrorText(err) {
  return /fetch|network/i.test(String(err && err.message)) ? friendlyError(err) : storeErrorText(err);
}

function purchaseReceipts(purchaseId) {
  return state.media.filter((m) => m.purchase_id === purchaseId);
}

function purchaseLineHtml(line) {
  const l = line || {};
  const options = (list, selected) => list.map(([value, text]) =>
    '<option value="' + esc(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + esc(text) + '</option>').join('');
  const target = PURCHASE_TARGETS[l.destination] ? l.destination : 'generale';
  const vat = l.vat === undefined ? 22 : Number(l.vat);
  const vats = PURCHASE_VATS.includes(vat) ? PURCHASE_VATS : PURCHASE_VATS.concat(vat);
  const materials = state.materials.map((m) => [m.id, m.name + ' (' + (m.unit || 'pz') + ')']);
  const jobs = state.jobs.map((j) => [j.id, (j.title || 'Lavoro') + ' — ' + clientName(j.client_id)]);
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

/* Ricevute già salvate (si aprono) e quelle scelte da caricare */
async function renderPurchaseReceipts() {
  const box = $('#purchase-receipts');
  const opening = purchaseForm.opening;
  const saved = purchaseReceipts(purchaseForm.id);
  const draw = (urls) => {
    box.innerHTML = saved.map((m, i) => {
      const url = urls && urls.get(m.id);
      const name = (m.mime === 'application/pdf' ? 'PDF' : 'Foto') + ' ' + (i + 1);
      return '<div class="receipt-row">' + (url && /^https?:/.test(url)
        ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(name) + '</a>'
        : '<span>' + esc(name) + (urls ? ' (non si apre: riprova più tardi)' : '…') + '</span>') +
        '<button type="button" class="icon-btn danger" data-action="delete-receipt" data-id="' + esc(m.id) + '" aria-label="Elimina ' + esc(name) + '">' + ICONS.trash + '</button></div>';
    }).join('') + purchaseForm.files.map((file, i) =>
      '<div class="receipt-row"><span>' + esc(file.name || 'Ricevuta') + ' <span class="chip wait">Da salvare</span></span>' +
      '<button type="button" class="icon-btn danger" data-remove-receipt="' + i + '" aria-label="Togli ' + esc(file.name || 'ricevuta') + '">' + ICONS.trash + '</button></div>').join('');
  };
  draw(null);
  if (!saved.length) return;
  let urls = new Map();
  try { urls = await mediaUrls(saved, false); } catch (err) { console.error(err); }
  if (opening === purchaseForm.opening && saved.length === purchaseReceipts(purchaseForm.id).length) draw(urls);
}

function openPurchaseModal(purchase) {
  rememberOpened(purchase);
  purchaseForm = { id: purchase ? purchase.id : uid(), isNew: !purchase, retry: false, files: [], opening: purchaseForm.opening + 1 };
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
  $('#purchase-lines').innerHTML = (lines.length ? lines : [{}]).map(purchaseLineHtml).join('');
  $('#purchase-error').hidden = true;
  $('#purchase-submit').disabled = false;
  refreshPurchaseTotals();
  renderPurchaseReceipts();
  setModalTools('purchase-modal', purchase ? purchase.id : '', []);
  openModal('purchase-modal');
}

async function handlePurchaseSubmit(event) {
  event.preventDefault();
  const form = purchaseForm;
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
  const wrong = purchaseLinesError(lines);
  if (wrong) { say(wrong); return; }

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
    say(purchaseErrorText(err));
    if (form === purchaseForm) button.disabled = false;
    return;
  }

  let failed = '';
  while (form.files.length && !failed) {
    try {
      await uploadMedia(form.files[0], { purchase_id: form.id, kind: 'ricevuta' });
      form.files.shift();
    } catch (err) {
      console.error(err);
      failed = purchaseErrorText(err);
    }
  }
  renderCurrentView();
  if (failed) {
    say('L’acquisto è salvato, ma manca la ricevuta: ' + failed + ' Tocca Salva per riprovare.');
    if (form === purchaseForm) {
      setModalTools('purchase-modal', form.id, []);
      renderPurchaseReceipts();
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
  if (action === 'delete-receipt') {
    if (!await askConfirm({ title: 'Eliminare la ricevuta?', message: 'Il file sarà tolto dall’archivio. L’operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })) return;
    try {
      await Store.deleteMedia(id);
      renderPurchaseReceipts();
      toast('Ricevuta eliminata.', 'success');
    } catch (err) {
      console.error(err);
      toast(friendlyError(err), 'error');
    }
    return;
  }
  const purchase = state.purchases.find((p) => p.id === id);
  if (!purchase) return;
  const receipts = purchaseReceipts(id);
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
    toast(purchaseErrorText(err), 'error');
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
    $('#purchase-lines').insertAdjacentHTML('beforeend', purchaseLineHtml());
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
  $('#purchase-files').addEventListener('change', (event) => {
    purchaseForm.files.push(...event.target.files);
    event.target.value = '';
    renderPurchaseReceipts();
  });
  $('#purchase-receipts').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-receipt]');
    if (!button || $('#purchase-submit').disabled) return;
    purchaseForm.files.splice(Number(button.dataset.removeReceipt), 1);
    renderPurchaseReceipts();
  });
}
