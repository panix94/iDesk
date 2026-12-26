/* ============================================================
   iDesk — File per Excel (CSV), uno per archivio
   ------------------------------------------------------------
   Ogni archivio è una voce di CSV_TABLES: nome, file, righe e colonne.
   I numeri escono con la virgola: con il punto l'Excel italiano li
   legge come testo o come date. Il backup JSON sta in js/auth.js.
   ============================================================ */

'use strict';

/* Un testo che inizia come una formula Excel lo eseguirebbe: l'apostrofo
   lo tiene testo. I telefoni con il + e i numeri negativi restano come sono. */
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value === 'number') text = Number.isFinite(value) ? text.replace('.', ',') : '';
  else if (/^\s*[=@+-]/.test(text) && !/^\s*[+-][\d\s().,/|+-]*$/.test(text)) text = "'" + text;
  /* Partita IVA, CAP e telefoni che iniziano con zero: Excel lo toglierebbe */
  if (typeof value === 'string' && /^0\d+$/.test(text)) text = '="' + text + '"';
  return '"' + text.replace(/"/g, '""') + '"';
}

function toCsv(rows, columns) {
  const lines = [columns.map(([label]) => csvCell(label)).join(';')];
  rows.forEach((row) => { lines.push(columns.map(([, read]) => csvCell(read(row))).join(';')); });
  return '\ufeff' + lines.join('\r\n');
}

const csvNumber = (value) => Number(value || 0);
const csvYes = (value) => (value === true ? 'Sì' : 'No');
const csvDay = (stamp) => (stamp ? localDay(stamp) : '');

/* Nomi collegati, preparati una volta sola (PRE-4) */
function csvNames() {
  const map = (rows, name) => new Map(rows.map((row) => [row.id, name(row)]));
  const visits = new Map();
  state.interventions.forEach((i) => {
    if (!visits.has(i.job_id)) visits.set(i.job_id, []);
    visits.get(i.job_id).push(i);
  });
  return {
    client: map(state.clients, (c) => c.name),
    apartment: map(state.apartments, (a) => [String(a.label || '').trim(), a.address, a.city].filter(Boolean).join(', ')),
    job: map(state.jobs, (j) => j.title),
    jobClient: map(state.jobs, (j) => j.client_id),
    quote: map(state.quotes, (q) => q),
    material: map(state.materials, (m) => m),
    purchase: map(state.purchases, (p) => p),
    visits
  };
}

/* n = i nomi preparati da csvNames() */
const CSV_TABLES = {
  clients: { label: 'Clienti', file: 'clienti', rows: () => state.clients, columns: () => [
    ['Nome', (c) => c.name],
    ['Tipo', (c) => CLIENT_KINDS[c.kind] || CLIENT_KINDS.privato],
    ['Partita IVA', (c) => c.vat_number],
    ['Persona di riferimento', (c) => c.contact_name],
    ['Telefono', (c) => c.phone],
    ['Telefoni (tutti)', (c) => clientPhones(c).join(' | ')],
    ['Email', (c) => c.email],
    ['Indirizzo', (c) => c.address],
    ['Note', (c) => c.notes],
    ['Creato il', (c) => csvDay(c.created_at)]
  ] },
  apartments: { label: 'Appartamenti', file: 'appartamenti', rows: () => state.apartments, columns: (n) => [
    ['Cliente', (a) => n.client.get(a.client_id)],
    ['Nome', (a) => a.label],
    ['Tipo', (a) => APARTMENT_KINDS[a.kind] || ''],
    ['Indirizzo', (a) => a.address],
    ['Città', (a) => a.city],
    ['CAP', (a) => a.postal_code],
    ['Piano', (a) => a.floor],
    ['Interno', (a) => a.unit],
    ['Referente', (a) => a.contact_name],
    ['Telefono referente', (a) => a.contact_phone],
    ['Note', (a) => a.notes]
  ] },
  quotes: { label: 'Preventivi', file: 'preventivi', rows: () => state.quotes, columns: (n) => [
    ['Numero', (q) => q.number],
    ['Data', (q) => q.date],
    ['Cliente', (q) => n.client.get(q.client_id)],
    ['Appartamento', (q) => n.apartment.get(q.apartment_id)],
    ['Lavoro', (q) => n.job.get(q.job_id)],
    ['Stato', (q) => q.status],
    ['Subtotale', (q) => csvNumber(q.subtotal)],
    ['IVA', (q) => csvNumber(q.vat_total)],
    ['Totale', (q) => csvNumber(q.total)],
    ['Pagato', (q) => quotePaidTotal(q)],
    ['Note', (q) => q.notes],
    ['Righe', (q) => (Array.isArray(q.lines) ? q.lines : [])
      .map((l) => [l.description || '', formatQty(l.qty), fmtMoney(l.price), 'IVA ' + formatQty(l.vat) + '%'].join(' x ')).join(' | ')]
  ] },
  payments: { label: 'Pagamenti dei preventivi', file: 'pagamenti', rows: () => state.payments, columns: (n) => [
    ['Data', (p) => p.date],
    ['Preventivo', (p) => (n.quote.get(p.quote_id) || {}).number],
    ['Cliente', (p) => n.client.get((n.quote.get(p.quote_id) || {}).client_id)],
    ['Importo', (p) => csvNumber(p.amount)],
    ['Metodo', (p) => p.method],
    ['Note', (p) => p.note]
  ] },
  jobs: { label: 'Lavori', file: 'lavori', rows: () => state.jobs, columns: (n) => [
    ['Titolo', (j) => j.title],
    ['Cliente', (j) => n.client.get(j.client_id)],
    ['Appartamento', (j) => n.apartment.get(j.apartment_id)],
    ['Stato', (j) => jobStatus(j, n.visits.get(j.id) || [])],
    ['Note', (j) => j.notes],
    ['Creato il', (j) => csvDay(j.created_at)],
    ['Aggiornato il', (j) => csvDay(j.updated_at)]
  ] },
  interventions: { label: 'Interventi', file: 'interventi', rows: () => state.interventions, columns: (n) => [
    ['Data', (i) => i.date],
    ['Inizio', (i) => (i.all_day ? '' : interventionStart(i))],
    ['Fine', (i) => (i.all_day ? '' : hourText(i.end_time))],
    ['Tutto il giorno', (i) => csvYes(i.all_day)],
    ['Titolo', (i) => i.title],
    ['Lavoro', (i) => n.job.get(i.job_id)],
    ['Cliente', (i) => n.client.get(n.jobClient.get(i.job_id))],
    ['Assegnato a', (i) => i.assigned_to],
    ['Stato', (i) => interventionPhase(i)],
    ['Note', (i) => i.notes]
  ] },
  entries: { label: 'Entrate e spese', file: 'entrate-e-spese', rows: () => state.entries, columns: (n) => [
    ['Data', (e) => e.date],
    ['Tipo', (e) => (e.kind === 'entrata' ? 'Entrata' : 'Spesa')],
    ['Importo', (e) => csvNumber(e.amount)],
    ['Categoria', (e) => e.category],
    ['Descrizione', (e) => e.description],
    ['Contatto', (e) => e.contact_name],
    ['Metodo', (e) => e.method],
    ['Cliente', (e) => n.client.get(e.client_id)],
    ['Lavoro', (e) => n.job.get(e.job_id)],
    ['Note', (e) => e.notes]
  ] },
  purchases: { label: 'Acquisti (una riga per voce)', file: 'acquisti', rows: () => state.purchaseLines, columns: (n) => {
    const of = (l) => n.purchase.get(l.purchase_id) || {};
    return [
      ['Data', (l) => of(l).date],
      ['Fornitore', (l) => of(l).supplier],
      ['Documento', (l) => of(l).doc_number],
      ['Metodo', (l) => of(l).method],
      ['Voce', (l) => l.description],
      ['Per', (l) => PURCHASE_TARGETS[l.destination] || ''],
      ['Lavoro', (l) => n.job.get(l.job_id)],
      ['Quantità', (l) => csvNumber(l.quantity)],
      ['Prezzo senza IVA', (l) => csvNumber(l.unit_cost)],
      ['IVA %', (l) => csvNumber(l.vat)],
      ['Totale senza IVA', (l) => purchaseLineTotals(l).net],
      ['Note', (l) => of(l).notes]
    ];
  } },
  materials: { label: 'Magazzino', file: 'magazzino', rows: () => state.materials, columns: () => [
    ['Materiale', (m) => m.name],
    ['Unità', (m) => m.unit],
    ['Quantità', (m) => csvNumber(m.quantity)],
    ['Costo', (m) => csvNumber(m.unit_cost)],
    ['Fornitore', (m) => m.supplier],
    ['Scorta minima', (m) => csvNumber(m.reorder_level)],
    ['Note', (m) => m.notes]
  ] },
  materialMovements: { label: 'Movimenti di magazzino', file: 'movimenti', rows: () => state.materialMovements, columns: (n) => [
    ['Data', (m) => m.date],
    ['Materiale', (m) => (n.material.get(m.material_id) || {}).name],
    ['Tipo', (m) => m.kind],
    ['Quantità', (m) => csvNumber(m.quantity)],
    ['Unità', (m) => (n.material.get(m.material_id) || {}).unit],
    ['Costo', (m) => csvNumber(m.unit_cost)],
    ['Lavoro', (m) => n.job.get(m.job_id)],
    ['Fornitore', (m) => m.supplier],
    ['Note', (m) => m.notes]
  ] },
  notes: { label: 'Note', file: 'note', rows: () => state.notes, columns: () => [
    ['Nota', (x) => x.body],
    ['Giorno avviso', (x) => x.remind_date || ''],
    ['Ora avviso', (x) => x.remind_time],
    ['Fatta', (x) => csvYes(x.done)],
    ['Creata il', (x) => csvDay(x.created_at)]
  ] },
  measures: { label: 'Misure (una riga per misura)', file: 'misure', rows: () => state.measures.flatMap((m) => (m.lines.length ? m.lines : [{}]).map((line) => ({ ...m, line }))), columns: (n) => [
    ['Appartamento', (m) => n.apartment.get(m.apartment_id)],
    ['Nome', (m) => m.name],
    ['Che cosa', (m) => m.line.label],
    ['Larghezza cm', (m) => (m.line.w ? csvNumber(m.line.w) : '')],
    ['Altezza cm', (m) => (m.line.h ? csvNumber(m.line.h) : '')],
    ['Profondità cm', (m) => (m.line.d ? csvNumber(m.line.d) : '')],
    ['Note', (m) => m.notes]
  ] },
  priceItems: { label: 'Listino', file: 'listino', rows: () => state.priceItems, columns: () => [
    ['Voce', (p) => p.description],
    ['Prezzo', (p) => csvNumber(p.price)],
    ['IVA %', (p) => csvNumber(p.vat)],
    ['Note', (p) => p.notes]
  ] }
};

function exportCsv(kind) {
  const table = CSV_TABLES[kind];
  if (!table) return;
  const rows = table.rows();
  if (!rows.length) {
    toast(table.label + ': non c’è ancora niente da scaricare.', 'info');
    return;
  }
  const columns = table.columns(csvNames()).concat([['Di esempio', (row) => csvYes(row.is_sample)]]);
  downloadFile('idesk-' + table.file + '-' + todayISO() + '.csv', toCsv(rows, columns), 'text/csv;charset=utf-8');
  toast('File scaricato: si apre con Excel.', 'success');
}

function fillExportTables() {
  /* Clienti, preventivi e lavori hanno già il loro pulsante */
  $('#export-table').innerHTML = Object.entries(CSV_TABLES).filter(([key]) => !$('[data-export="' + key + '"]'))
    .map(([key, table]) => '<option value="' + key + '">' + esc(table.label) + '</option>').join('');
}
