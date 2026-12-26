/* ============================================================
   iDesk — Stampa del preventivo
   ------------------------------------------------------------
   Parte della vecchia js/app.js, divisa il 15 dicembre 2026
   seguendo ADR-010. I file si caricano in quest ordine:
   utils, store, auth, render, modals, actions, print, events.
   ============================================================ */

'use strict';

/* ============================================================
   STAMPA DEL PREVENTIVO (stampa o salva in PDF)
   ============================================================ */

/* Sui documenti niente iDesk né indirizzo del sito (richiesta del 26 dicembre 2026).
   Data, titolo e indirizzo li scrive il browser nei margini del foglio: i margini
   sono a zero e lo spazio lo danno le righe vuote in testa e in coda, che si
   ripetono a ogni pagina. */
function fillPrint(html) {
  $('#print-area').innerHTML = '<table class="print-sheet"><thead><tr><td></td></tr></thead>' +
    '<tbody><tr><td><div class="print-doc">' + html + '</div></td></tr></tbody>' +
    '<tfoot><tr><td></td></tr></tfoot></table>';
}

/* Il titolo della pagina diventa il nome proposto per il PDF */
const APP_TITLE = document.title;
window.addEventListener('afterprint', () => { document.title = APP_TITLE; });

function printNow(name) {
  document.title = name;
  window.print();
}

/* Intestazione comune: la tua attività a sinistra, il documento a destra */
function printHeadHtml(title, meta) {
  const profile = state.profile || emptyBusinessProfile();
  const business = profile.name || 'La mia attività';
  const contactLines = [];
  if (profile.address) contactLines.push(profile.address);
  if (profile.vatNumber) contactLines.push('P.IVA/C.F. ' + profile.vatNumber);
  if (profile.phone) contactLines.push(profile.phone);
  if (profile.email) contactLines.push(profile.email);
  const contactsHtml = contactLines.length
    ? '<div class="print-contacts">' + contactLines.map((line) => esc(line)).join('<br>') + '</div>'
    : '';
  const logoSrc = safeLogoSrc(profile.logo);
  const logoHtml = logoSrc
    ? '<img class="print-logo" src="' + esc(logoSrc) + '" alt="">'
    : '';

  return '<div class="print-head">' +
      '<div>' +
        logoHtml +
        '<div class="print-business">' + esc(business) + '</div>' +
        contactsHtml +
      '</div>' +
      '<div class="print-title">' +
        '<h1>' + esc(title) + '</h1>' +
        '<div class="print-meta">' + meta.map(esc).join('<br>') + '</div>' +
      '</div>' +
    '</div>';
}

function printQuote(id) {
  const quote = state.quotes.find((q) => q.id === id);
  if (!quote) {
    toast('Preventivo non trovato.', 'error');
    return;
  }

  const client = clientById(quote.client_id);
  const apartment = apartmentById(quote.apartment_id);
  const apartmentBlock = apartment
    ? 'Appartamento: ' + [
        (apartment.label || '').trim() || apartment.address || 'Appartamento',
        apartment.address && (apartment.label || '').trim() ? apartment.address : '',
        [apartment.postal_code, apartment.city].filter(Boolean).join(' '),
        apartmentInside(apartment)
      ].filter(Boolean).join(' · ')
    : '';
  const lines = Array.isArray(quote.lines) ? quote.lines : [];
  const rows = lines.map((line) => {
    const qty = numVal(line.qty);
    const price = numVal(line.price);
    const vat = numVal(line.vat);
    const net = round2(qty * price);
    const lineTotal = round2(net + round2(net * vat / 100));

    return '<tr>' +
      '<td>' + esc(line.description || '—') + '</td>' +
      '<td class="num">' + esc(String(qty).replace('.', ',')) + '</td>' +
      '<td class="num">' + esc(fmtMoney(price)) + '</td>' +
      '<td class="num">' + esc(vat) + '%</td>' +
      '<td class="num">' + esc(fmtMoney(lineTotal)) + '</td>' +
    '</tr>';
  }).join('');

  const clientBlock = client
    ? '<strong>' + esc(client.name) + '</strong>' +
      (client.kind === 'azienda' && client.vat_number ? '\nP.IVA ' + esc(client.vat_number) : '') +
      (client.address ? '\n' + esc(client.address) : '') +
      (apartmentBlock ? '\n' + esc(apartmentBlock) : '') +
      (client.phone ? '\n' + esc(client.phone) : '')
    : '<strong>Cliente eliminato</strong>' +
      (apartmentBlock ? '\n' + esc(apartmentBlock) : '');

  fillPrint(
      printHeadHtml('Preventivo', ['N. ' + (quote.number || '—'), fmtDate(quote.date)]) +
      '<div class="print-parties">' +
        '<div class="print-block"><h4>Cliente</h4><p>' + clientBlock + '</p></div>' +
        '<div class="print-block"><h4>Stato</h4><p>' + esc(quote.status) + '</p></div>' +
      '</div>' +
      '<table class="print-table">' +
        '<thead><tr>' +
          '<th>Descrizione</th><th class="num">Qtà</th><th class="num">Prezzo</th><th class="num">IVA</th><th class="num">Totale riga</th>' +
        '</tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="5">Nessuna riga</td></tr>') + '</tbody>' +
      '</table>' +
      '<div class="print-totals">' +
        '<div class="row"><span>Subtotale</span><span>' + esc(fmtMoney(quote.subtotal)) + '</span></div>' +
        '<div class="row"><span>IVA</span><span>' + esc(fmtMoney(quote.vat_total)) + '</span></div>' +
        '<div class="row grand"><span>Totale</span><span>' + esc(fmtMoney(quote.total)) + '</span></div>' +
      '</div>' +
      (quote.notes ? '<div class="print-notes"><strong>Note:</strong>\n' + esc(quote.notes) + '</div>' : '')
  );

  try { localStorage.setItem(LS.printed, '1'); } catch (e) { /* niente */ }
  renderOnboarding();

  reportTurn += 1; // un rapporto che aspetta le foto non stampa sopra questo
  setTimeout(() => printNow(['Preventivo', quote.number, client && client.name].filter(Boolean).join(' ')), 80);
}

