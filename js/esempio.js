/* ============================================================
   iDesk — Dati di esempio (passo 0.3)
   ------------------------------------------------------------
   Stessa logica di tests/dati-esempio/genera.py, riscritta in JS.
   Le date sono relative a oggi. Acquisti solo qui; foto in esempio-foto.js.
   Ogni riga ha is_sample: true e viene inserita da Store.
   ============================================================ */

'use strict';

const SAMPLE_TABLE_KEYS = [
  'clients', 'apartments', 'quotes', 'payments', 'jobs', 'interventions',
  'entries', 'materials', 'materialMovements', 'priceItems', 'purchases', 'purchaseLines'
];

function sampleRound2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function sampleDayISO(base, delta) {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function sampleTimestamp(base, delta, hour) {
  return sampleDayISO(base, delta) + 'T' + String(hour === undefined ? 9 : hour).padStart(2, '0') + ':00:00Z';
}

function buildSampleData(baseDate) {
  const base = baseDate instanceof Date ? baseDate : new Date();
  const d = (delta) => sampleDayISO(base, delta);
  const ts = (delta, hour) => sampleTimestamp(base, delta, hour);

  /* ---------- clienti ---------- */
  const clients = [
    { id: 'c1', name: 'Giulia Conti', phones: ['+39 347 112 3344', '+39 02 4455 6677'], email: 'giulia.conti@esempio.it',
      address: 'Via Washington 18, 20146 Milano', notes: 'Due figli piccoli: lavorare dopo le 9. Il marito Paolo decide sui colori.' },
    { id: 'c2', name: 'Bar Centrale snc', phones: ['+39 039 223 1188'], email: 'barcentrale@esempio.it',
      address: 'Corso Garibaldi 45, 20900 Monza', notes: 'Referente: Sig. Bruno. Chiusura il lunedì: lavori solo quel giorno.' },
    { id: 'c3', name: 'Studio Dentistico Ferri', phones: ['+39 0341 36 52 10'], email: 'segreteria@studioferri.esempio.it',
      address: 'Via Manzoni 10, 23900 Lecco', notes: 'Fattura intestata a Ferri Andrea. Chiedere sempre della segretaria Laura.' },
    { id: 'c4', name: 'Hotel Bellavista', phones: ['+39 0344 32 001', '+39 335 700 8899'], email: 'manutenzione@bellavista.esempio.it',
      address: 'Via Lungolago 22, 22017 Menaggio', notes: 'Contatto manutenzione: Davide (secondo numero). Interventi solo tra ottobre e marzo.' },
    { id: 'c5', name: 'Marco Galli', phones: ['+39 348 902 1122'], email: '',
      address: 'Via Dante 3, 24122 Bergamo', notes: 'Paga in due rate. Saldo ancora da ricevere.' },
    { id: 'c6', name: 'Elena Russo', phones: ['+39 333 765 4321'], email: 'elena.russo@esempio.it',
      address: 'Viale Monza 120, 20127 Milano', notes: "Ha anche un bilocale in affitto da sistemare tra un inquilino e l'altro." },
    { id: 'c7', name: 'Condominio Le Querce', phones: ['+39 02 8899 1100'], email: 'studio.rinaldi@esempio.it',
      address: 'Via dei Pini 7, 20900 Monza', notes: 'Amministratore: Studio Rinaldi. Ogni lavoro va approvato in assemblea.' },
    { id: 'c8', name: 'Panificio Mariani', phones: ['+39 039 601 2233'], email: '',
      address: 'Piazza Roma 2, 20862 Arcore', notes: 'Apre alle 6: si può lavorare solo dalle 14 alle 18.' }
  ];
  clients.forEach((c, i) => {
    c.phone = c.phones[0];
    /* Partite IVA inventate, che non superano il controllo ufficiale */
    const company = { c2: ['12345678901', 'Sig. Bruno'], c3: ['12345678902', 'Laura, segretaria'], c4: ['12345678904', 'Davide, manutenzione'], c7: ['12345678905', 'Studio Rinaldi'], c8: ['12345678906', ''] }[c.id];
    c.kind = company ? 'azienda' : 'privato';
    c.vat_number = company ? company[0] : '';
    c.contact_name = company ? company[1] : '';
    c.created_at = ts(-80 + i * 3);
    c.is_sample = true;
  });

  /* ---------- immobili ---------- */
  const apartments = [
    { id: 'a1', client_id: 'c1', label: 'Casa', floor: '3', unit: '7', address: 'Via Washington 18', city: 'Milano', postal_code: '20146', notes: 'Citofono Conti-Riva. Ascensore stretto: pannelli max 2,40 m.' },
    { id: 'a2', contact_name: 'Sig. Tosi', contact_phone: '333 000 0002', client_id: 'c1', label: 'Casa al lago', address: 'Via Lungolago 4', city: 'Menaggio', postal_code: '22017', notes: 'Chiavi dal vicino, Sig. Tosi.' },
    { id: 'a3', kind: 'negozio', client_id: 'c2', label: 'Locale bar', address: 'Corso Garibaldi 45', city: 'Monza', postal_code: '20900', notes: 'Carico/scarico dal retro, Via Carlo Alberto.' },
    { id: 'a4', kind: 'ufficio', client_id: 'c3', label: 'Studio', floor: '1', address: 'Via Manzoni 10', city: 'Lecco', postal_code: '23900', notes: 'Parcheggio riservato pazienti: chiedere il permesso.' },
    { id: 'a5', kind: 'struttura', client_id: 'c4', label: 'Corpo principale (32 camere)', address: 'Via Lungolago 22', city: 'Menaggio', postal_code: '22017', notes: 'Montacarichi sul retro.' },
    { id: 'a6', kind: 'struttura', client_id: 'c4', label: 'Dependance Villa Glicine', address: 'Via Lungolago 24', city: 'Menaggio', postal_code: '22017', notes: '8 camere, piano terra e primo.' },
    { id: 'a7', client_id: 'c5', label: 'Appartamento', address: 'Via Dante 3', city: 'Bergamo', postal_code: '24122', notes: 'ZTL: permesso da chiedere al cliente.' },
    { id: 'a8', client_id: 'c6', label: 'Casa', address: 'Viale Monza 120', city: 'Milano', postal_code: '20127', notes: '' },
    { id: 'a9', client_id: 'c6', label: 'Bilocale in affitto', address: 'Via Padova 61', city: 'Milano', postal_code: '20127', notes: 'Inquilino nuovo dal 1° febbraio.' },
    { id: 'a10', kind: 'altro', client_id: 'c7', label: 'Parti comuni (portone e androne)', address: 'Via dei Pini 7', city: 'Monza', postal_code: '20900', notes: 'Portineria aperta 8-12.' },
    { id: 'a11', kind: 'negozio', client_id: 'c8', label: 'Negozio e laboratorio', address: 'Piazza Roma 2', city: 'Arcore', postal_code: '20862', notes: 'Il laboratorio è sul retro, pavimento in pendenza.' }
  ];
  apartments.forEach((a, i) => {
    /* Tutte le righe con gli stessi campi: in un inserimento a gruppi quello che
       manca diventa NULL, e il database lo rifiuta */
    a.floor = a.floor || '';
    a.unit = a.unit || '';
    a.kind = a.kind || 'appartamento';
    a.contact_name = a.contact_name || '';
    a.contact_phone = a.contact_phone || '';
    a.lat = null;
    a.lng = null;
    a.verified = false;
    a.source = '';
    a.created_at = ts(-78 + i * 3);
    a.is_sample = true;
  });

  /* ---------- preventivi ---------- */
  const L = (description, qty, price, vat) => ({
    description, qty, price, vat: vat === undefined ? 22 : vat
  });
  const tot = (lines) => {
    const sub = sampleRound2(lines.reduce((sum, l) => sum + sampleRound2(l.qty * l.price), 0));
    const iva = sampleRound2(lines.reduce((sum, l) => sum + sampleRound2(l.qty * l.price * l.vat / 100), 0));
    return { sub, iva, total: sampleRound2(sub + iva) };
  };

  const quotesDef = [
    ['q1', 'c1', 'a1', '2026/101', -40, 'Accettato',
      [L('Cucina su misura in rovere naturale, basi e pensili (6,20 m lineari)', 1, 7800, 10), L('Top in quarzo bianco con alzatina', 1, 1650, 10), L('Montaggio e posa elettrodomestici', 1, 950, 10), L('Smontaggio e smaltimento cucina esistente', 1, 380, 10)],
      [{ date: d(-35), amount: 3500, method: 'Bonifico', notes: 'Acconto 30%' }],
      'Consegna entro metà dicembre. Prezzi con IVA agevolata 10% (ristrutturazione).'],
    ['q2', 'c1', 'a2', '2026/108', -12, 'Inviato',
      [L('Cabina armadio angolare in nobilitato olmo', 1, 2900), L('Ante scorrevoli con specchio', 2, 420), L('Illuminazione LED interna', 1, 180)],
      [], 'Validità 30 giorni.'],
    ['q3', 'c2', 'a3', '2026/098', -55, 'Accettato',
      [L('Bancone bar 4,5 m con fronte in listelli di noce', 1, 6200), L('Retrobanco con mensole in vetro e luci', 1, 2800), L('Smontaggio bancone esistente', 1, 450)],
      [{ date: d(-50), amount: 4000, method: 'Bonifico', notes: 'Acconto' }, { date: d(-10), amount: 2000, method: 'Assegno', notes: 'Secondo acconto' }],
      'Lavori il lunedì (giorno di chiusura).'],
    ['q4', 'c2', 'a3', '2026/090', -70, 'Accettato',
      [L('Riparazione e rinforzo sgabelli', 12, 35), L('Riverniciatura gambe', 12, 18)],
      [{ date: d(-60), amount: 775.92, method: 'Contanti', notes: 'Saldo' }], ''],
    ['q5', 'c3', 'a4', '2026/110', -2, 'Bozza',
      [L("Panca sala d'attesa con contenitori", 2, 980), L('Parete attrezzata con riviste e TV', 1, 1750), L('Bancone reception curvo', 1, 3400)],
      [], 'Da rivedere con il dottore la finitura del bancone.'],
    ['q6', 'c4', 'a5', '2026/095', -60, 'Accettato',
      [L('Manutenzione porte camere: registrazione, cerniere, guarnizioni', 32, 65), L("Sostituzione maniglie (fornite dall'hotel)", 32, 15)],
      [{ date: d(-30), amount: 1500, method: 'Bonifico', notes: 'Primo SAL' }],
      'Si lavora a blocchi di 8 camere.'],
    ['q7', 'c4', 'a6', '2026/104', -25, 'Accettato',
      [L('Testiere letto imbottite su misura', 8, 540), L('Comodini sospesi in rovere', 16, 190)],
      [], 'Inizio a gennaio, a hotel chiuso.'],
    ['q8', 'c5', 'a7', '2026/087', -75, 'Accettato',
      [L('Libreria a muro in multistrato di betulla laccato (3,6 x 2,7 m)', 1, 4300), L('Scala scorrevole su binario', 1, 690)],
      [{ date: d(-70), amount: 3000, method: 'Bonifico', notes: 'Prima rata' }], 'Saldo alla consegna.'],
    ['q9', 'c6', 'a9', '2026/106', -18, 'Accettato',
      [L('Riparazione ante cucina e sostituzione 4 cassetti', 1, 520), L('Armadio a muro camera: nuove ante', 1, 860)],
      [{ date: d(-3), amount: 1683.6, method: 'Bonifico', notes: 'Saldo' }], 'Da finire prima del 31 gennaio.'],
    ['q10', 'c7', 'a10', '2026/093', -50, 'Rifiutato',
      [L("Restauro portone d'ingresso in legno massello", 1, 3800), L('Verniciatura protettiva esterna', 1, 650)],
      [], 'Assemblea ha scelto un portone nuovo in alluminio.'],
    ['q11', 'c8', 'a11', '2026/109', -3, 'Inviato',
      [L("Scaffalature laboratorio in faggio, resistenti all'umidità", 6, 340), L('Bancone vendita con vetrina per pane', 1, 2600)],
      [], 'Possibile inizio a fine gennaio.'],
    ['q12', 'c6', 'a8', '2026/111', -1, 'Bozza',
      [L('Scarpiera ingresso su misura', 1, 640)], [], '']
  ];

  const quotes = quotesDef.map(([id, clientId, apartmentId, number, day, status, lines, , notes]) => {
    const totals = tot(lines);
    return {
      id, client_id: clientId, apartment_id: apartmentId, number, date: d(day), status,
      lines, subtotal: totals.sub, vat_total: totals.iva, total: totals.total,
      job_id: { q1: 'j1', q3: 'j2', q4: 'j3', q6: 'j4', q7: 'j5', q8: 'j6', q9: 'j7' }[id] || null,
      notes, created_at: ts(day), is_sample: true
    };
  });
  const payments = quotesDef.flatMap((def) => def[7].map((p, k) => ({
    id: 'pg-' + def[0] + '-' + k, quote_id: def[0], ...p, created_at: ts(def[4]), is_sample: true
  })));

  /* ---------- lavori (senza foto disegnate) ---------- */
  const jobs = [
    { id: 'j1', client_id: 'c1', apartment_id: 'a1', title: 'Cucina su misura in rovere', status: 'In corso',
      notes: 'Basi montate. Pensili e top da completare. Elettricista del cliente il 19/12.',
      work_date: d(0), created_at: ts(-38) },
    { id: 'j2', client_id: 'c2', apartment_id: 'a3', title: 'Bancone bar nuovo', status: 'In corso',
      notes: 'Fronte in noce pronto in laboratorio. Retrobanco da montare il prossimo lunedì.',
      work_date: d(5), created_at: ts(-52) },
    { id: 'j3', client_id: 'c2', apartment_id: 'a3', title: 'Riparazione 12 sgabelli', status: 'Completato',
      notes: 'Consegnati e pagati.', work_date: null, created_at: ts(-68) },
    { id: 'j4', client_id: 'c4', apartment_id: 'a5', title: 'Manutenzione porte 32 camere', status: 'In corso',
      notes: 'Fatte camere 101-116. Mancano 201-216.', work_date: d(1), created_at: ts(-58) },
    { id: 'j5', client_id: 'c4', apartment_id: 'a6', title: 'Testiere e comodini Dependance', status: 'Da iniziare',
      notes: 'Tessuto scelto: velluto salvia. Ordine tessuto da fare entro il 20/12.', work_date: d(22), created_at: ts(-24) },
    { id: 'j6', client_id: 'c5', apartment_id: 'a7', title: 'Libreria a muro con scala', status: 'Completato',
      notes: 'Consegnata. Saldo 2.988 € da incassare: sollecitare.', work_date: null, created_at: ts(-72) },
    { id: 'j7', client_id: 'c6', apartment_id: 'a9', title: 'Sistemazione cucina e armadio bilocale', status: 'Completato',
      notes: 'Tutto fatto, pagato con bonifico.', work_date: null, created_at: ts(-16) },
    { id: 'j8', client_id: 'c3', apartment_id: 'a4', title: "Sopralluogo arredo sala d'attesa", status: 'Da iniziare',
      notes: 'Rilievo misure fatto. Preventivo in bozza da mandare.', work_date: null, created_at: ts(-6) },
    { id: 'j9', client_id: 'c1', apartment_id: 'a1', title: 'Regolazione ante armadio camera (garanzia)', status: 'Da iniziare',
      notes: 'Intervento in garanzia, nessun costo.', work_date: null, created_at: ts(-2) }
  ];
  jobs.forEach((j) => {
    j.updated_at = j.created_at;
    j.is_sample = true;
  });

  /* ---------- interventi ---------- */
  const interventions = [];
  const iv = (jobId, title, day, time, status, notes) => {
    const created = ts(day - 3);
    /* Mezza giornata scarsa per i montaggi, un'ora e mezza per il resto */
    const minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + (/^(Montaggio|Smontaggio|Camere|Posa)/.test(title) ? 210 : 90);
    const end = String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
    interventions.push({
      id: 'i' + (interventions.length + 1), job_id: jobId, title, date: d(day), start_time: time, end_time: end, status,
      notes: notes || '', created_at: created, updated_at: created, is_sample: true
    });
  };
  iv('j1', 'Rilievo misure e foto', -38, '09:30', 'Completato', 'Misure confermate dal cliente.');
  iv('j1', 'Smontaggio vecchia cucina', -6, '08:30', 'Completato');
  iv('j1', 'Montaggio basi', -1, '08:30', 'Completato', 'Tutte le basi a livello.');
  iv('j1', 'Montaggio pensili e cappa', 0, '09:00', 'Programmato', 'Portare la staffa lunga per la cappa.');
  iv('j1', 'Posa top in quarzo (con marmista)', 2, '14:00', 'Programmato', 'Il marmista arriva alle 14:30.');
  iv('j1', 'Collaudo e consegna', 6, '10:00', 'Programmato');
  iv('j2', 'Smontaggio bancone esistente', -15, '07:30', 'Completato');
  iv('j2', 'Montaggio struttura bancone', -8, '07:30', 'Completato');
  iv('j2', 'Montaggio retrobanco e luci', 5, '07:30', 'Programmato', 'Lunedì: bar chiuso.');
  iv('j2', 'Rifiniture e consegna', 12, '07:30', 'Programmato');
  iv('j3', 'Ritiro sgabelli', -66, '15:00', 'Completato');
  iv('j3', 'Consegna sgabelli', -60, '15:00', 'Completato');
  iv('j4', 'Camere 101-108', -20, '09:00', 'Completato');
  iv('j4', 'Camere 109-116', -13, '09:00', 'Completato');
  iv('j4', 'Camere 201-208', 1, '09:00', 'Programmato', 'Chiedere a Davide le chiavi passpartout.');
  iv('j4', 'Camere 209-216', 8, '09:00', 'Programmato');
  iv('j4', 'Camere 301-316', 0, '14:30', 'Annullato', 'Rinviato: hotel pieno per evento.');
  iv('j5', 'Prova testiera campione', 21, '10:00', 'Programmato');
  iv('j5', 'Montaggio testiere e comodini', 27, '08:30', 'Programmato');
  iv('j6', 'Montaggio libreria', -35, '08:00', 'Completato');
  iv('j6', 'Montaggio scala e consegna', -30, '09:00', 'Completato');
  iv('j7', 'Sostituzione cassetti e ante', -7, '14:00', 'Completato');
  iv('j8', 'Sopralluogo e misure', -6, '18:30', 'Completato', "Dopo l'orario dello studio.");
  iv('j8', 'Presentazione proposta al dottore', 3, '13:00', 'Programmato');
  iv('j9', 'Regolazione ante', 0, '17:30', 'Programmato', 'Passare dopo il montaggio pensili.');
  iv('j9', 'Controllo dopo una settimana', -9, '17:00', 'Programmato', 'Dimenticato: da riprogrammare.');

  /* ---------- magazzino ---------- */
  const materials = [
    { id: 'm1', name: 'Pannelli multistrato betulla 18 mm', unit: 'pz', unit_cost: 58, supplier: 'Legnami Brianza', reorder_level: 6, notes: '2500 x 1250 mm' },
    { id: 'm2', name: 'Viti truciolare 4x40', unit: 'conf', unit_cost: 7.5, supplier: 'Ferramenta Colombo', reorder_level: 5, notes: 'Confezione da 500' },
    { id: 'm3', name: 'Cerniere a scatto 110°', unit: 'pz', unit_cost: 3.2, supplier: 'Ferramenta Colombo', reorder_level: 40, notes: '' },
    { id: 'm4', name: 'Guide cassetti estrazione totale 50 cm', unit: 'paio', unit_cost: 21, supplier: 'Ferramenta Colombo', reorder_level: 8, notes: '' },
    { id: 'm5', name: 'Colla vinilica D3', unit: 'kg', unit_cost: 9.8, supplier: 'Legnami Brianza', reorder_level: 3, notes: '' },
    { id: 'm6', name: 'Bordo ABS rovere 22 mm', unit: 'm', unit_cost: 0.9, supplier: 'Legnami Brianza', reorder_level: 50, notes: 'Rotolo da 100 m' },
    { id: 'm7', name: "Vernice all'acqua trasparente opaca", unit: 'l', unit_cost: 24, supplier: 'Colorificio Sala', reorder_level: 4, notes: '' },
    { id: 'm8', name: 'Guarnizioni porte (rotolo)', unit: 'm', unit_cost: 1.6, supplier: 'Ferramenta Colombo', reorder_level: 30, notes: 'Per hotel' }
  ];
  const movements = [
    { material_id: 'm1', job_id: null, kind: 'acquisto', quantity: 20, unit_cost: 58, date: d(-45), supplier: 'Legnami Brianza', notes: 'Scorta' },
    { material_id: 'm1', job_id: 'j6', kind: 'uso', quantity: 9, unit_cost: 58, date: d(-36), supplier: '', notes: 'Libreria Galli' },
    { material_id: 'm1', job_id: 'j1', kind: 'uso', quantity: 8, unit_cost: 58, date: d(-2), supplier: '', notes: 'Fianchi cucina' },
    { material_id: 'm2', job_id: null, kind: 'acquisto', quantity: 10, unit_cost: 7.5, date: d(-45), supplier: 'Ferramenta Colombo', notes: '' },
    { material_id: 'm2', job_id: 'j1', kind: 'uso', quantity: 3, unit_cost: 7.5, date: d(-1), supplier: '', notes: '' },
    { material_id: 'm3', job_id: null, kind: 'acquisto', quantity: 100, unit_cost: 3.2, date: d(-45), supplier: 'Ferramenta Colombo', notes: '' },
    { material_id: 'm3', job_id: 'j1', kind: 'uso', quantity: 38, unit_cost: 3.2, date: d(-1), supplier: '', notes: '' },
    { material_id: 'm3', job_id: 'j7', kind: 'uso', quantity: 8, unit_cost: 3.2, date: d(-7), supplier: '', notes: '' },
    { material_id: 'm4', job_id: null, kind: 'acquisto', quantity: 12, unit_cost: 21, date: d(-20), supplier: 'Ferramenta Colombo', notes: '' },
    { material_id: 'm4', job_id: 'j7', kind: 'uso', quantity: 4, unit_cost: 21, date: d(-7), supplier: '', notes: '' },
    { material_id: 'm4', job_id: 'j1', kind: 'uso', quantity: 6, unit_cost: 21, date: d(-1), supplier: '', notes: '' },
    { material_id: 'm5', job_id: null, kind: 'acquisto', quantity: 5, unit_cost: 9.8, date: d(-30), supplier: 'Legnami Brianza', notes: '' },
    { material_id: 'm6', job_id: null, kind: 'acquisto', quantity: 100, unit_cost: 0.9, date: d(-30), supplier: 'Legnami Brianza', notes: '' },
    { material_id: 'm6', job_id: 'j1', kind: 'uso', quantity: 42, unit_cost: 0.9, date: d(-2), supplier: '', notes: '' },
    { material_id: 'm7', job_id: null, kind: 'acquisto', quantity: 4, unit_cost: 24, date: d(-50), supplier: 'Colorificio Sala', notes: '' },
    { material_id: 'm7', job_id: 'j3', kind: 'uso', quantity: 2, unit_cost: 24, date: d(-62), supplier: '', notes: 'Sgabelli' },
    { material_id: 'm8', job_id: null, kind: 'acquisto', quantity: 200, unit_cost: 1.6, date: d(-22), supplier: 'Ferramenta Colombo', notes: '' },
    { material_id: 'm8', job_id: 'j4', kind: 'uso', quantity: 176, unit_cost: 1.6, date: d(-13), supplier: '', notes: 'Camere 101-116' }
  ];
  materials.forEach((m) => {
    let q = 0;
    movements.forEach((mv) => {
      if (mv.material_id !== m.id) return;
      q += mv.kind === 'acquisto' ? mv.quantity : -mv.quantity;
    });
    m.quantity = q;
    m.created_at = ts(-46);
    m.updated_at = ts(-46);
    m.is_sample = true;
  });
  movements.forEach((mv, k) => {
    mv.id = 'mv' + (k + 1);
    mv.purchase_id = null;
    mv.created_at = mv.date + 'T12:00:00Z';
    mv.is_sample = true;
  });

  /* ---------- acquisti ---------- */
  /* Le righe di magazzino sono i carichi qui sopra, collegati al loro acquisto */
  const purchases = [];
  const purchaseLines = [];
  [['ac1', 'Legnami Brianza', -45, '412', 'Bonifico', [['m1', 20, 58]]],
    ['ac2', 'Ferramenta Colombo', -45, '1088', 'Carta', [['m2', 10, 7.5], ['m3', 100, 3.2]]],
    ['ac3', 'Legnami Brianza', -30, '455', 'Bonifico', [['m5', 5, 9.8], ['m6', 100, 0.9]]],
    ['ac4', 'Ferramenta Colombo', -22, '1131', 'Carta', [['m8', 200, 1.6], ['j4', 1, 38, 'Lubrificante e punte per le porte']]],
    ['ac5', 'Ferramenta Colombo', -3, '1190', 'Contanti', [['j1', 2, 12, 'Staffe lunghe per la cappa'], ['', 3, 6.5, 'Tasselli e nastro per il furgone']]]
  ].forEach(([id, supplier, day, number, method, rows]) => {
    const own = rows.map(([target, quantity, cost, text], k) => {
      const material = materials.find((m) => m.id === target);
      if (material) {
        movements.find((mv) => mv.material_id === target && mv.kind === 'acquisto' && mv.date === d(day)).purchase_id = id;
      }
      return {
        id: id + '-' + k, purchase_id: id, position: k, description: material ? material.name : text,
        destination: material ? 'magazzino' : (target ? 'lavoro' : 'generale'),
        material_id: material ? target : null, job_id: !material && target ? target : null,
        quantity, unit_cost: cost, vat: 22, created_at: ts(day, 12), is_sample: true
      };
    });
    const totals = tot(own.map((l) => ({ qty: l.quantity, price: l.unit_cost, vat: l.vat })));
    purchases.push({
      id, supplier, date: d(day), doc_number: number, method, subtotal: totals.sub, vat_total: totals.iva, total: totals.total,
      notes: '', created_at: ts(day, 12), updated_at: ts(day, 12), is_sample: true
    });
    purchaseLines.push(...own);
  });

  /* ---------- soldi (entrate/spese manuali) ---------- */
  const entries = [
    { kind: 'spesa', amount: 1240.00, date: d(-28), category: 'Materiali', description: 'Listelli di noce per fronte bancone', contact_name: 'Legnami Brianza', method: 'Bonifico', job_id: 'j2' },
    { kind: 'spesa', amount: 380.00, date: d(-9), category: 'Materiali', description: 'Vetri temperati retrobanco', contact_name: 'Vetreria Monzese', method: 'Bonifico', job_id: 'j2' },
    { kind: 'spesa', amount: 1310.00, date: d(-21), category: 'Materiali', description: 'Ante e frontali cucina laccati', contact_name: 'Laccatura Brianza', method: 'Bonifico', job_id: 'j1' },
    { kind: 'spesa', amount: 86.50, date: d(-1), category: 'Materiali', description: 'Maniglie in ottone (12 pz)', contact_name: 'Ferramenta Colombo', method: 'Carta', job_id: 'j1' },
    { kind: 'spesa', amount: 640.00, date: d(-8), category: 'Materiali', description: 'Tessuto velluto salvia (anticipo)', contact_name: 'Tessuti Como', method: 'Bonifico', job_id: 'j5' },
    { kind: 'spesa', amount: 210.00, date: d(-31), category: 'Subappalti', description: 'Trasporto libreria con furgone grande', contact_name: 'Trasporti Rota', method: 'Contanti', job_id: 'j6' },
    { kind: 'spesa', amount: 95.40, date: d(-4), category: 'Carburante', description: 'Gasolio furgone', contact_name: '', method: 'Carta', job_id: null },
    { kind: 'spesa', amount: 88.20, date: d(-18), category: 'Carburante', description: 'Gasolio furgone', contact_name: '', method: 'Carta', job_id: null },
    { kind: 'spesa', amount: 349.00, date: d(-26), category: 'Attrezzatura', description: 'Lama nuova per sega circolare', contact_name: 'Utensileria Fumagalli', method: 'Carta', job_id: null },
    { kind: 'spesa', amount: 180.00, date: d(-15), category: 'Varie', description: 'Commercialista (rata dicembre)', contact_name: 'Studio Brambilla', method: 'Bonifico', job_id: null },
    { kind: 'spesa', amount: 42.00, date: d(-11), category: 'Varie', description: 'Parcheggio e ZTL Bergamo', contact_name: '', method: 'Contanti', job_id: 'j6' },
    { kind: 'entrata', amount: 150.00, date: d(-12), category: 'Varie', description: 'Piccola riparazione sedia (vicina di casa)', contact_name: 'Sig.ra Pozzi', method: 'Contanti', job_id: null },
    { kind: 'entrata', amount: 320.00, date: d(-40), category: 'Varie', description: 'Vendita avanzi di legno massello', contact_name: 'Hobby Legno', method: 'Contanti', job_id: null }
  ];
  entries.forEach((e, k) => {
    e.id = 'e' + (k + 1);
    e.quote_id = null;
    e.notes = '';
    e.created_at = e.date + 'T18:00:00Z';
    e.is_sample = true;
  });

  /* ---------- listino ---------- */
  const priceItems = [
    { description: 'Ora di lavoro in cantiere', price: 42, vat: 22, notes: '' },
    { description: 'Uscita e sopralluogo (entro 20 km)', price: 45, vat: 22, notes: 'Gratis se il lavoro viene confermato' },
    { description: 'Montaggio mobile componibile (a modulo)', price: 55, vat: 22, notes: '' },
    { description: 'Registrazione ante e cassetti (a mobile)', price: 35, vat: 22, notes: '' },
    { description: 'Sostituzione cerniera', price: 12, vat: 22, notes: 'Materiale incluso' },
    { description: 'Mensola su misura in rovere (al metro)', price: 95, vat: 22, notes: '' },
    { description: 'Smaltimento mobili vecchi (a viaggio)', price: 120, vat: 22, notes: '' },
    { description: "Verniciatura all'acqua (al m²)", price: 28, vat: 22, notes: '' }
  ];
  priceItems.forEach((p, k) => {
    p.id = 'p' + (k + 1);
    p.created_at = ts(0);
    p.updated_at = ts(0);
    p.is_sample = true;
  });

  return { clients, apartments, quotes, payments, jobs, interventions, entries, materials, materialMovements: movements, priceItems, purchases, purchaseLines };
}

function sampleDataSummary() {
  const summary = { total: 0 };
  SAMPLE_TABLE_KEYS.forEach((key) => {
    const list = Array.isArray(state[key]) ? state[key] : [];
    const count = list.filter((row) => row && row.is_sample === true).length;
    summary[key] = count;
    summary.total += count;
  });
  return summary;
}

function sampleDataCount() {
  return sampleDataSummary().total;
}

function accountIsEmpty() {
  return SAMPLE_TABLE_KEYS.every((key) => !Array.isArray(state[key]) || state[key].length === 0);
}
