/* ============================================================
   iDesk — Foto di esempio
   ------------------------------------------------------------
   Disegni fatti al momento: nessuna foto di case vere e nessun file
   da scaricare. Ogni foto porta la scritta «ESEMPIO».
   Le usa Store.loadSampleData (js/store.js).
   ============================================================ */

'use strict';

/* job_id e purchase_id sono quelli provvisori di buildSampleData */
const SAMPLE_PHOTOS = [
  { job_id: 'j1', phase: 'prima', caption: 'Cucina vecchia da smontare', scene: 'cucina', day: -38 },
  { job_id: 'j1', phase: 'durante', caption: 'Basi montate, mancano i pensili', scene: 'cucina', day: -1 },
  { job_id: 'j2', phase: 'prima', caption: 'Bancone esistente', scene: 'bancone', day: -15 },
  { job_id: 'j2', phase: 'durante', caption: 'Struttura del bancone nuovo', scene: 'bancone', day: -8 },
  { job_id: 'j6', phase: 'prima', caption: 'Parete da riempire', scene: 'libreria', day: -72 },
  { job_id: 'j6', phase: 'dopo', caption: 'Libreria consegnata', scene: 'libreria', day: -30 },
  { purchase_id: 'ac1', kind: 'ricevuta', scene: 'ricevuta', day: -45 },
  { purchase_id: 'ac5', kind: 'ricevuta', scene: 'ricevuta', day: -3 }
];

const SAMPLE_SCENES = {
  cucina(box, phase) {
    const wood = phase === 'prima' ? '#8d7b68' : '#c99a5b';
    for (let i = 0; i < 5; i += 1) {
      box(90 + i * 125, 370, 118, 150, wood);
      box(135 + i * 125, 385, 30, 6, '#4a4a4a');
      if (phase !== 'durante') box(90 + i * 125, 90, 118, 130, wood);
    }
    box(80, 350, 640, 20, phase === 'prima' ? '#6b6b6b' : '#f4f1ea');
    if (phase === 'durante') box(330, 150, 140, 4, '#7a7a7a');
  },
  bancone(box, phase) {
    if (phase === 'prima') {
      box(130, 300, 540, 220, '#7d5a48');
      box(110, 280, 580, 22, '#54382b');
      return;
    }
    box(110, 280, 580, 14, '#c99a5b');
    for (let i = 0; i < 10; i += 1) box(130 + i * 58, 294, 16, 226, '#a9743d');
    box(130, 400, 540, 10, '#a9743d');
  },
  libreria(box, phase) {
    if (phase === 'prima') { box(80, 470, 640, 14, '#d5cec2'); return; }
    box(120, 70, 560, 450, '#ead9b8');
    const books = ['#b3261e', '#1f6f43', '#2f4b7c', '#f5bd1f', '#6b4e71'];
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        box(132 + x * 137, 82 + y * 109, 125, 97, '#c9b48b');
        for (let b = 0; b < 5; b += 1) box(140 + x * 137 + b * 16, 110 + y * 109 + (b % 3) * 7, 13, 69 - (b % 3) * 7, books[(x + y + b) % 5]);
      }
    }
    box(600, 60, 8, 470, '#5b3b20');
    box(640, 60, 8, 470, '#5b3b20');
    for (let i = 0; i < 8; i += 1) box(600, 90 + i * 55, 48, 7, '#5b3b20');
  }
};

function drawSampleReceipt(pen, purchase, lines) {
  pen.fillStyle = '#fffdf7';
  pen.fillRect(190, 20, 420, 560);
  pen.fillStyle = '#222';
  pen.font = 'bold 26px sans-serif';
  pen.fillText(purchase.supplier, 220, 80);
  pen.font = '18px sans-serif';
  pen.fillText('Documento ' + purchase.doc_number + ' del ' + fmtDate(purchase.date), 220, 115);
  lines.forEach((l, i) => {
    pen.fillText(l.description.slice(0, 36), 220, 175 + i * 60);
    pen.fillText(formatQty(l.quantity) + ' x ' + fmtMoney(l.unit_cost), 240, 200 + i * 60);
  });
  pen.fillText('IVA ' + fmtMoney(purchase.vat_total), 220, 470);
  pen.font = 'bold 26px sans-serif';
  pen.fillText('Totale ' + fmtMoney(purchase.total), 220, 510);
}

/* Restituisce il disegno come file, pronto per prepareMedia */
function drawSamplePhoto(photo, data) {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  const pen = canvas.getContext('2d');
  const box = (x, y, w, h, color) => { pen.fillStyle = color; pen.fillRect(x, y, w, h); };
  if (photo.scene === 'ricevuta') {
    box(0, 0, 800, 600, '#8a6f4e');
    drawSampleReceipt(pen, data.purchases.find((p) => p.id === photo.purchase_id),
      data.purchaseLines.filter((l) => l.purchase_id === photo.purchase_id));
  } else {
    box(0, 0, 800, 600, '#ece7de');
    box(0, 520, 800, 80, '#b89f80');
    SAMPLE_SCENES[photo.scene](box, photo.phase);
  }
  box(650, 556, 150, 44, 'rgba(0, 0, 0, .6)');
  pen.fillStyle = '#fff';
  pen.font = 'bold 22px sans-serif';
  pen.fillText('ESEMPIO', 672, 586);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob
    ? resolve(blob) : reject(new Error('Foto di esempio non disegnata.'))), 'image/jpeg', .85));
}
