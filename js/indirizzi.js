/* ============================================================
   iDesk — Ricerca indirizzi
   ------------------------------------------------------------
   Mentre si scrive un indirizzo (appartamento o cliente) compaiono
   gli indirizzi veri che gli somigliano. Il servizio è Photon,
   gratuito, sui dati OpenStreetMap: Nominatim non permette la
   ricerca a ogni lettera, quindi non si usa.
   ============================================================ */

'use strict';

/* Unico punto da toccare se il servizio cambia (con la CSP di index.html) */
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api/';
/* Nomi in italiano anche con il browser in un'altra lingua; il riquadro
   contiene l'Italia, gli altri Paesi si scartano dopo */
const PHOTON_FILTERS = '&lang=default&limit=10&bbox=6.6,35.4,18.6,47.1&layer=house&layer=street&layer=locality';
const ADDRESS_MIN_CHARS = 5;
const ADDRESS_PAUSE_MS = 400;
const ADDRESS_TIMEOUT_MS = 8000;
const ADDRESS_MAX_HITS = 6;

let addressHits = [];
let addressTimer = null;
let addressRun = 0;

/* Il civico scritto dall'artigiano: molte vie sulla mappa non hanno i numeri,
   e senza questo andrebbe perso. Non sono civici il CAP, le date ("Via 25
   Aprile") e i numeri che fanno parte del nome della via. */
function typedHouseNumber(query, road) {
  const months = /^\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/i;
  const inRoad = String(road || '').match(/\d+/g) || [];
  const found = [...String(query || '').matchAll(/[^\d/](\d{1,4}(?!\d)(?:\s?\/\s?[a-z0-9]{1,3}\b|\s?(?:bis|ter|rosso)\b|[a-z]\b)?)/gi)]
    .filter((m) => !months.test(query.slice(m.index + m[0].length)) && !inRoad.includes(m[1].match(/\d+/)[0]));
  return found.length ? found[0][1].replace(/\s?\/\s?/, '/') : '';
}

/* Un risultato di Photon nella forma dei nostri appartamenti */
function photonToAddress(feature, query) {
  const p = (feature && feature.properties) || {};
  const point = feature && feature.geometry && feature.geometry.coordinates;
  const road = String(p.street || p.name || '').trim();
  if (p.countrycode !== 'IT' || !road || !Array.isArray(point)) return null;
  const typed = typedHouseNumber(query, road);
  const number = String(p.housenumber || typed).trim();
  return {
    address: [road, number].filter(Boolean).join(' '),
    city: String(p.city || p.locality || p.district || '').trim(),
    postal_code: String(p.postcode || '').trim(),
    area: [p.district, p.county].filter((x) => x && x !== p.city).join(', '),
    lat: point[1],
    lng: point[0],
    /* La via c'è, il civico no: vale quello scritto */
    numberTyped: !p.housenumber && !!typed,
    sameNumber: !!typed && !!p.housenumber && String(p.housenumber).toLowerCase() === typed.toLowerCase()
  };
}

/* Quante parole scritte mancano nel risultato: prima la via giusta, poi il
   numero giusto. Altrimenti vincerebbe un'altra via con lo stesso civico. */
function missingWords(query, hit) {
  const plain = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const text = plain([hit.address, hit.city, hit.area].join(' '));
  return plain(query).split(/[^a-z]+/).filter((word) => word.length > 2 && !text.includes(word)).length;
}

/* asked è ciò che si chiede al servizio, query ciò che ha scritto l'artigiano */
async function askPhoton(asked, query) {
  const response = await fetch(PHOTON_SEARCH_URL + '?q=' + encodeURIComponent(asked) + PHOTON_FILTERS,
    { signal: AbortSignal.timeout(ADDRESS_TIMEOUT_MS) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const data = await response.json();
  return (data && Array.isArray(data.features) ? data.features : [])
    .map((feature) => photonToAddress(feature, query))
    .filter(Boolean)
    .map((hit) => ({ hit, missing: missingWords(query, hit) }));
}

async function fetchAddresses(query) {
  let found = await askPhoton(query, query);
  /* Se quel civico non è sulla mappa Photon può non dare la via: si richiede
     la via da sola, il civico resta quello scritto */
  const number = typedHouseNumber(query, '');
  if (number && !found.some((f) => !f.missing)) {
    found = found.concat(await askPhoton(query.replace(/\s?\/\s?/g, '/').replace(number, ' ').replace(/\s+/g, ' ').trim(), query));
  }
  const seen = new Set();
  return found
    .sort((a, b) => a.missing - b.missing || Number(b.hit.sameNumber) - Number(a.hit.sameNumber))
    .map(({ hit }) => hit)
    .filter((hit) => {
      const key = [hit.address, hit.city, hit.postal_code].join('|').toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, ADDRESS_MAX_HITS);
}

function addressBox(input) {
  return input.closest('.field').querySelector('.apt-suggestions');
}

/* Ferma la ricerca in corso: una risposta in ritardo non deve più comparire */
function stopAddressSearch() {
  clearTimeout(addressTimer);
  addressRun += 1;
  addressHits = [];
  $$('.apt-suggestions').forEach((box) => { box.innerHTML = ''; });
}

function typeAddress(input) {
  clearTimeout(addressTimer);
  addressRun += 1;
  if (input.value.trim().length < ADDRESS_MIN_CHARS) { stopAddressSearch(); return; }
  addressTimer = setTimeout(() => searchAddresses(input), ADDRESS_PAUSE_MS);
}

async function searchAddresses(input) {
  const box = addressBox(input);
  const run = ++addressRun;
  try {
    const hits = await fetchAddresses(input.value.trim());
    if (run !== addressRun) return;
    addressHits = hits;
    box.innerHTML = hits.length
      ? hits.map((hit, i) => '<button type="button" class="apt-result" data-address-hit="' + i + '">' +
          '<strong>' + esc(hit.address) + '</strong> ' +
          '<span>' + esc([[hit.postal_code, hit.city].filter(Boolean).join(' '), hit.area].filter(Boolean).join(', ')) + '</span></button>').join('')
      : '<p class="apt-suggest-msg">Nessun indirizzo trovato: aggiungi la città, oppure lascialo scritto così.</p>';
  } catch (err) {
    if (run !== addressRun) return;
    console.error(err);
    addressHits = [];
    box.innerHTML = '<p class="apt-suggest-msg">Ricerca non disponibile adesso: puoi scrivere l’indirizzo a mano.</p>';
  }
}

/* Toccato un indirizzo dell'elenco */
function pickAddress(button) {
  const hit = addressHits[Number(button.dataset.addressHit)];
  const input = button.closest('.field').querySelector('input');
  if (!hit) return;
  stopAddressSearch();
  if (input.id === 'client-address') {
    input.value = [hit.address, [hit.postal_code, hit.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    clientAddressPick = { text: input.value, hit };
  } else {
    fillApartmentAddress(hit);
  }
  /* Sul telefono il cursore riaprirebbe la tastiera */
  if (window.matchMedia('(min-width: 960px)').matches) input.focus();
}
