/* ============================================================
   iDesk — Rapporto del lavoro da stampare (stampa o PDF)
   ------------------------------------------------------------
   Due versioni: per il cliente, senza soldi e senza note; per
   l'artigiano, con costi e note. Come si entra in casa (note
   dell'appartamento) non si stampa mai. L'intestazione è in js/print.js.
   ============================================================ */

'use strict';

const REPORT_PHOTO_WAIT = 30000;
let reportTurn = 0; // chi tocca due volte stampa solo l'ultimo

function reportTable(title, heads, rows) {
  if (!rows.length) return '';
  const cell = (tag, value, i) => '<' + tag + (heads[i].startsWith('€') ? ' class="num"' : '') + '>' + esc(tag === 'th' ? value.replace('€', '') : value) + '</' + tag + '>';
  return '<h3 class="print-section">' + esc(title) + '</h3><table class="print-table"><thead><tr>' + heads.map((h, i) => cell('th', h, i)).join('') + '</tr></thead><tbody>' +
    rows.map((row) => '<tr>' + row.map((value, i) => cell('td', value, i)).join('') + '</tr>').join('') + '</tbody></table>';
}

function reportVisits(job, costs) {
  const words = { Completato: 'Fatto', 'Da confermare': '' };
  const rows = interventionsForJob(job.id).filter((i) => i.status !== 'Annullato').map((i) => {
    const phase = interventionPhase(i);
    return [fmtDate(i.date), interventionHours(i), i.title || 'Intervento', costs || !(phase in words) ? phase : words[phase]].concat(costs ? [i.notes || ''] : []);
  });
  return reportTable('Interventi', ['Data', 'Ore', 'Che cosa', 'Stato'].concat(costs ? ['Note'] : []), rows);
}

/* Le stesse voci che somma allJobAccounts(), da cui arrivano i totali */
function reportCosts(job) {
  const purchases = new Map(state.purchases.map((p) => [p.id, p]));
  const entries = state.entries.filter((e) => e.job_id === job.id).map(normalizeEntry);
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const line = (r) => [fmtDate(r.date), r.kind, r.what, fmtMoney(r.amount)];
  const spent = state.purchaseLines.filter((l) => l.job_id === job.id).map((l) => {
    const p = purchases.get(l.purchase_id) || {};
    return { date: String(p.date || ''), kind: 'Acquisto', what: [l.description, p.supplier].filter(Boolean).join(', '), amount: purchaseLineTotals(l).net };
  }).concat(state.materialMovements.filter((m) => m.job_id === job.id && m.kind === 'uso').map((m) => {
    const material = materialById(m.material_id) || {};
    const quantity = Math.abs(Number(m.quantity || 0));
    return { date: String(m.date || ''), kind: 'Materiale', what: (material.name || 'Materiale eliminato') + ', ' + formatQty(quantity) + ' ' + (material.unit || 'pz'), amount: round2(quantity * Number(m.unit_cost || 0)) };
  })).concat(entries.filter((e) => e.kind === 'spesa').map((e) => ({ date: e.date, kind: 'Spesa', what: [e.category, e.description].filter(Boolean).join(', '), amount: e.amount })));
  const received = jobQuotes(job.id).flatMap((q) => quotePayments(q.id).map((p) => ({ date: String(p.date || ''), kind: 'Preventivo n. ' + (q.number || '—'), what: p.method || '', amount: Number(p.amount || 0) })))
    .concat(entries.filter((e) => e.kind === 'entrata').map((e) => ({ date: e.date, kind: 'Entrata', what: [e.contact_name, e.description].filter(Boolean).join(', '), amount: e.amount })));
  const a = allJobAccounts().get(job.id);
  const total = (label, amount) => '<div class="row"><span>' + esc(label) + '</span><span>' + esc(fmtMoney(amount)) + '</span></div>';
  return reportTable('Speso', ['Data', 'Tipo', 'Voce', '€Importo'], spent.sort(byDate).map(line)) +
    reportTable('Incassato', ['Data', 'Da', 'Dettaglio', '€Importo'], received.sort(byDate).map(line)) +
    '<h3 class="print-section">Conti del lavoro</h3><div class="print-totals">' +
      (a.quote ? total('Preventivato, senza IVA', a.quoted) : '') + total('Speso (acquisti senza IVA)', a.spent) +
      (a.quote ? total('Margine', a.margin) : '') + total('Incassato', a.received) +
      (a.left !== null ? total('Ti restano', a.left) : '') + (a.quote ? total('Ancora da incassare', quoteDue(a.quote)) : '') + '</div>';
}

function reportPhotos(photos, urls) {
  return PHOTO_PHASES.concat([['', 'Altre foto']]).map(([phase, label]) => {
    const rows = photos.filter((m) => (m.phase || '') === phase && urls.has(m.id));
    return !rows.length ? '' : '<h3 class="print-section">' + label + '</h3><div class="print-photos">' + rows.map((m) =>
      '<figure><img src="' + esc(urls.get(m.id)) + '" alt="">' + (m.caption ? '<figcaption>' + esc(m.caption) + '</figcaption>' : '') + '</figure>').join('') + '</div>';
  }).join('');
}

/* Si stampa quando le foto ci sono. Quelle che non arrivano si tolgono: restituisce quante */
async function waitReportPhotos(box) {
  const images = [...box.querySelectorAll('.print-photos img')];
  const late = new Promise((resolve) => setTimeout(resolve, REPORT_PHOTO_WAIT));
  await Promise.race([late, Promise.all(images.map((img) => (img.complete ? null : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; }))))]);
  const lost = images.filter((img) => !img.complete || !img.naturalWidth);
  lost.forEach((img) => img.closest('figure').remove());
  return lost.length;
}

async function printJob(id, costs) {
  const job = jobById(id);
  if (!job) return;
  const turn = ++reportTurn;
  const photos = jobPhotos(job.id);
  let urls = new Map();
  if (photos.length) {
    toast('Preparo il rapporto con le foto…', 'info');
    try { urls = await mediaUrls(photos, false); } catch (err) { console.error(err); }
    if (turn !== reportTurn) return;
    if (!jobById(id)) { toast('Questo lavoro non c’è più.', 'error'); return; }
  }
  const client = clientById(job.client_id);
  const apartment = apartmentById(job.apartment_id);
  const place = [interventionAddress(job), apartmentInside(apartment)].filter(Boolean).join(', ');
  const box = $('#print-area');
  box.innerHTML = '<div class="print-doc">' + printHeadHtml('Rapporto del lavoro', [fmtDate(todayISO())]) +
    '<h2 class="print-job">' + esc(job.title || 'Lavoro') + '</h2>' +
    '<div class="print-parties"><div class="print-block"><h4>Cliente</h4><p><strong>' + esc(client ? client.name : 'Cliente eliminato') + '</strong>' + (place ? '\n' + esc(place) : '') + '</p></div>' +
      '<div class="print-block"><h4>Stato</h4><p>' + esc(jobStatus(job)) + '</p></div></div>' +
    reportVisits(job, costs) + (costs ? reportCosts(job) : '') +
    (costs && job.notes ? '<div class="print-notes"><strong>Note:</strong>\n' + esc(job.notes) + '</div>' : '') +
    reportPhotos(photos, urls) +
    '<div class="print-foot">' + (costs ? 'Copia per te, con i costi: non darla al cliente · ' : '') + 'Rapporto generato con iDesk</div></div>';
  const missing = photos.length - urls.size + await waitReportPhotos(box);
  if (turn !== reportTurn) return;
  if (missing) toast((missing === 1 ? 'Una foto non è entrata' : missing + ' foto non sono entrate') + ' nel rapporto: controlla la rete e riprova.', 'error');
  window.print();
}
