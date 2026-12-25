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

/* Parole dopo le quali un numero (o "scala", "piano") fa parte del nome della
   via: "Via 7 Fratelli Cervi", "Via dei 1000", "Via della Scala" */
const ROAD_WORDS = /(?:^|\s)(?:via|viale|corso|piazza|piazzale|vico|vicolo|largo|strada|statale|provinciale|contrada|ss|sp|sr|dei|degli|delle|del|della|di|i|le|gli)\.?\s+$/i;
const AFTER_ROAD_NUMBER = /^\s*(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/i;
const plainText = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const ROAD_TYPES = ['via', 'viale', 'vico', 'vicolo', 'corso', 'piazza', 'piazzale', 'largo', 'strada', 'localita', 'contrada', 'salita'];

/* Interno, appartamento, km e "snc" la mappa non li conosce: si tolgono dalla
   domanda e si rimettono dopo l'indirizzo scelto. Scala, piano, palazzina e
   lotto possono essere il nome della via ("Via Bartolomeo Scala 5"): si tolgono
   solo se resta un altro numero, che è il civico. */
const EXTRA_VALUE = String.raw`\b\.?\s*(?:n\.?\s*)?(?:\d+(?:[.,+\/][a-z0-9]{1,4})?[a-z]?\b|(?:terra|rialzato)\b|[a-z]\b(?!['’]))`;
const EXTRAS = new RegExp(String.raw`[\s,\/-]*\b(?:(interno|int|appartamento|app|apt|km)` + EXTRA_VALUE +
  String.raw`|(snc)\b|(?:scala|sc|piano|palazzina|pal|lotto)` + EXTRA_VALUE +
  String.raw`|\d{1,2}\s?[°º^]?\s?piano\b(?!\s*(?:\d|terra|rialzato|di\s)))`, 'gi');

function splitExtras(text) {
  const whole = String(text || '');
  const others = /(?:^|\D)\d{1,4}(?!\d)/.test(whole.replace(EXTRAS, ' '));
  const extras = [];
  const query = whole.replace(EXTRAS, (found, sure, snc, at) => {
    const word = found.replace(/^[\s,\/-]+/, '');
    if (ROAD_WORDS.test(whole.slice(0, at + found.length - word.length)) || (!sure && !snc && !others)) return found;
    extras.push(word.trim());
    return ' ';
  }).replace(/\s+/g, ' ').trim();
  return { query, extras: extras.join(', ') };
}

/* I numeri scritti, tolti quelli che fanno parte del nome della via. number è
   il civico: molte vie sulla mappa non ce l'hanno e senza questo andrebbe
   perso. lost: ce n'è un altro che non si sa dove mettere. */
function typedNumbers(query, road) {
  const text = String(query || '');
  const inRoad = String(road || '').match(/\d+/g) || [];
  const wordsOf = (value) => plainText(value).split(/[^a-z]+/).filter((word) => word.length > 2 && !ROAD_TYPES.includes(word));
  const roadWords = wordsOf(road);
  const use = (digits) => { const i = inRoad.indexOf(digits); if (i >= 0) inRoad.splice(i, 1); return i >= 0; };
  const found = [];
  let lost = false;
  /* Lettera staccata ("12 B"): non la "a" o la "e" minuscola di "12 a Milano" */
  const pattern = /(^|[^\da-z]|\bnr?)((\d{1,4})(?!\d)([°º^])?((?:\s?\/\s?[a-z0-9]{1,4}|\s?(?:bis|ter|quater|rosso)|[a-z]|\s?-\s?(?:[a-z]|\d{1,4})|\s[a-z](?!['’]))(?![a-z0-9]))?)/gi;
  for (const m of text.matchAll(pattern)) {
    const at = m.index + m[1].length;
    let raw = m[2];
    if (/\s[ae]$/.test(raw) && /^\s+[a-z]/i.test(text.slice(at + raw.length))) { raw = raw.slice(0, -2); lost = true; }
    const before = text.slice(0, at);
    const rest = text.slice(at + raw.length);
    if (/^[a-z\d]/i.test(rest)) lost = true;
    const nextWord = plainText((rest.match(/^\s+([a-zà-ù]{3,})/i) || [])[1]);
    const wordBefore = plainText((before.match(/([a-zà-ù]+)\.?\s*$/i) || [])[1]);
    /* "Località 7 Fratelli" sì, "Via San Donato 5 San Donato Milanese" no: lì
       prima del numero c'è già il nome della via */
    const insideName = at > 0 && roadWords.includes(nextWord) && !wordsOf(before).length;
    if (m[4] || AFTER_ROAD_NUMBER.test(rest) || ROAD_WORDS.test(before) || insideName) use(m[3]);
    else if (/^(scala|sc|piano|palazzina|pal|lotto)$/.test(wordBefore) && !roadWords.includes(wordBefore)) lost = true;
    else found.push({ digits: m[3], raw, at });
  }
  const free = found.filter((f) => !use(f.digits));
  /* In fondo alla via; un numero all'inizio ("12 Via Roma") solo se è l'unico */
  const last = free[free.length - 1];
  return {
    number: last ? last.raw.replace(/\s?([\/-])\s?/, '$1') : '',
    at: last ? last.at : -1,
    length: last ? last.raw.length : 0,
    /* Meno liberi che trovati: un numero uguale a quello nel nome della via
       ("Via IV Novembre 4") può essere il civico */
    lost: lost || free.length > 1 || free.length < found.length
  };
}

/* Controllo finale: ogni numero scritto si ritrova nell'indirizzo proposto, e
   non c'è una precisazione che la mappa non conosce. I CAP e le date delle vie
   ("25 Aprile", sulla mappa "Venticinque Aprile") non contano. */
const PRECISION = /\b(?:barrato|nero|edificio|dx|sx|destra|sinistra|scala|piano|palazzina|pal|lotto|km|snc|sn|s\.\s?n|senza numero)\b/gi;

function allFound(text, address) {
  const left = address.match(/\d+/g) || [];
  const numbers = String(text).replace(/\d{5,}/g, ' ')
    .replace(/(\d{1,2})\s?[°º^]?(\s+[a-z]+)/gi, (whole, day, word) => (AFTER_ROAD_NUMBER.test(word) && !left.includes(day) ? word : whole)).match(/\d+/g) || [];
  const road = plainText(address);
  return numbers.every((n) => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); return i >= 0; }) &&
    (plainText(text).match(PRECISION) || []).every((word) => !/^(km|sn|s\.|senza)/.test(word) && road.includes(word));
}

/* Un risultato di Photon nella forma dei nostri appartamenti */
function photonToAddress(feature, query) {
  const p = (feature && feature.properties) || {};
  const point = feature && feature.geometry && feature.geometry.coordinates;
  const road = String(p.street || p.name || '').trim();
  if (p.countrycode !== 'IT' || !road || !Array.isArray(point)) return null;
  const { number: typed, lost } = typedNumbers(query, road);
  /* "12/b" e "12 B" sono lo stesso civico, "12/3" e "123" no */
  const plain = (number) => String(number || '').toLowerCase().replace(/[\s\/-]+(?=[a-z])/g, '').replace(/\s/g, '');
  const known = String(p.housenumber || '').trim();
  /* La mappa ha il 12 ma è scritto 12/B, 12/3 o 12-14: vale quello scritto */
  const cut = !!known && plain(typed) !== plain(known) && typed.toLowerCase().startsWith(known.toLowerCase()) && !/^\d/.test(typed.slice(known.length));
  const numberTyped = !!typed && (!known || cut);
  return {
    address: [road, numberTyped ? typed : known].filter(Boolean).join(' '),
    city: String(p.city || p.locality || p.district || '').trim(),
    postal_code: String(p.postcode || '').trim(),
    district: String(p.district || '').trim(),
    county: String(p.county || '').trim(),
    lat: point[1],
    lng: point[0],
    /* Verificato solo se la mappa conosce tutto quello che è stato scritto */
    exact: !numberTyped && !lost && (!typed || plain(typed) === plain(known)),
    sameNumber: !!typed && plain(typed) === plain(known)
  };
}

/* Quante parole scritte mancano nel risultato: prima la via e il comune
   giusti, poi il numero. Altrimenti vincerebbe un'altra via con lo stesso
   civico, o un paese della provincia al posto del capoluogo. */
function missingWords(query, places) {
  const words = plainText(places.join(' ')).split(/[^a-z]+/);
  return plainText(query).split(/[^a-z]+/).filter((word) => word.length > 2 && !words.some((w) => w.startsWith(word))).length;
}

/* "Pavia" scritto da solo non è "Pavia di Udine": parole in più nel comune */
function otherTown(query, city) {
  const typed = plainText(query).split(/[^a-z]+/).filter((word) => word.length > 2);
  const town = plainText(city).split(/[^a-z]+/).filter((word) => word.length > 2);
  const extra = town.filter((word) => !typed.some((t) => word.startsWith(t))).length;
  return extra < town.length ? extra : 0;
}

/* asked è ciò che si chiede al servizio, query ciò che ha scritto l'artigiano */
async function askPhoton(asked, query) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ADDRESS_TIMEOUT_MS);
  try {
    const response = await fetch(PHOTON_SEARCH_URL + '?q=' + encodeURIComponent(asked) + PHOTON_FILTERS, { signal: stop.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    return (data && Array.isArray(data.features) ? data.features : [])
      .map((feature) => photonToAddress(feature, query))
      .filter(Boolean)
      .map((hit) => ({ hit, other: otherTown(query, hit.city), missing: missingWords(query, [hit.address, hit.city, hit.district]),
        far: missingWords(query, [hit.address, hit.city, hit.district, hit.county]) }));
  } finally {
    clearTimeout(timer);
  }
}

/* city è la città già scritta nel suo campo: vale se nel testo non ce n'è un'altra */
async function fetchAddresses(text, city) {
  const { query, extras } = splitExtras(text);
  const right = (list) => list.some((f) => !f.missing && !f.other);
  /* Una domanda in più che non riesce non butta ciò che si è già trovato */
  const more = async (asked) => { try { return await askPhoton(asked, query); } catch (err) { if (!found.length) throw err; console.error(err); return []; } };
  let found = [];
  const inText = !city || !missingWords(city, [query]);
  if (!inText) found = (await more(query + ' ' + city)).filter((f) => !missingWords(city, [f.hit.city, f.hit.district]));
  if (!right(found)) found = found.concat(await more(query));
  /* Se quel civico non è sulla mappa Photon può non dare la via: si richiede
     la via da sola, il civico resta quello scritto */
  const number = typedNumbers(query, '');
  if (number.number && !right(found)) {
    const alone = (query.slice(0, number.at) + ' ' + query.slice(number.at + number.length)).replace(/\s+/g, ' ').trim();
    found = found.concat(await more(alone));
  }
  const seen = new Set();
  return found
    .sort((a, b) => a.missing - b.missing || a.other - b.other || a.far - b.far || Number(b.hit.sameNumber) - Number(a.hit.sameNumber))
    .map(({ hit }) => ({ ...hit, address: [hit.address, extras].filter(Boolean).join(', ') }))
    .map((hit) => ({ ...hit, exact: hit.exact && allFound(text, hit.address) }))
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

/* A ogni lettera l'elenco sparisce: toccando quello di prima si salverebbe un
   indirizzo diverso da quello scritto */
function typeAddress(input) {
  stopAddressSearch();
  if (input.value.trim().length < ADDRESS_MIN_CHARS) return;
  addressTimer = setTimeout(() => searchAddresses(input), ADDRESS_PAUSE_MS);
}

async function searchAddresses(input) {
  const box = addressBox(input);
  const run = ++addressRun;
  try {
    const hits = await fetchAddresses(input.value.trim(), input.id === 'apt-address' ? $('#apt-city').value.trim() : '');
    if (run !== addressRun) return;
    addressHits = hits;
    box.innerHTML = hits.length
      ? hits.map((hit, i) => '<button type="button" class="apt-result" data-address-hit="' + i + '">' +
          '<strong>' + esc(hit.address) + '</strong> ' +
          '<span>' + esc([[hit.postal_code, hit.city].filter(Boolean).join(' '), ...new Set([hit.district, hit.county].filter((x) => x !== hit.city))].filter(Boolean).join(', ')) + '</span></button>').join('')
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
