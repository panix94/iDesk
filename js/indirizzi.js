/* ============================================================
   iDesk — Ricerca indirizzi
   ------------------------------------------------------------
   Mentre si scrive una via (appartamento o cliente) compaiono le vie
   vere che le somigliano: si tocca quella giusta e il numero civico si
   scrive nella sua casella. Un indirizzo non scelto dall'elenco si
   salva solo dopo una conferma. Il servizio è Photon,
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

const plainText = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* ---------- Le quattro caselle: via, civico, città, CAP ----------
   where è 'apt' o 'client'. L'indirizzo salvato è "Via Roma, 12": la virgola
   dice dove finisce la via, quindi "Via 25 Aprile, 12" non si confonde. */
const ADDRESS_PARTS = ['address', 'number', 'city', 'postal'];
let addressPicks = {};
let addressOpened = {};

function readAddress(where) {
  return Object.fromEntries(ADDRESS_PARTS.map((part) => {
    const text = $('#' + where + '-' + part).value.replace(/\s+/g, ' ').trim();
    return [part, part === 'number' ? text : text.replace(/\s*,\s*/g, ' ').trim()];
  }));
}

function writeAddress(where, parts) {
  ADDRESS_PARTS.forEach((part) => { $('#' + where + '-' + part).value = parts[part] || ''; });
}

/* Gli indirizzi scritti prima di questa regola non hanno la virgola */
function splitRoad(text) {
  const road = String(text || '').trim();
  const m = road.match(/^([^,]+), ?((?:\d|snc\b|km\b).*)$/i) ||
    road.match(/^([^,]*[a-zà-ù]{2} [^,]*?[a-zà-ù.'’]) (\d{1,4}(?: ?\/? ?[a-z])?|snc)$/i);
  return m && !/\s(?:dei|degli|delle|del|della|di)$/i.test(m[1]) ? { address: m[1], number: m[2] } : { address: road, number: '' };
}

/* L'indirizzo del cliente è un testo solo: "Via Roma, 12, 20121 Milano" */
function splitClientAddress(text) {
  const m = String(text || '').trim().match(/^(.+), (?!snc$)(?:(\d{5}) )?([^,\d]+)$/i);
  /* Senza CAP è una città solo dopo il civico: "Via Roma 12, scala B" no */
  return m && (m[2] || /, ?(?:\d|snc\b|km\b)/i.test(m[1])) ? { ...splitRoad(m[1]), city: m[3], postal: m[2] || '' } : splitRoad(text);
}

const joinRoad = (parts) => [parts.address, parts.number].filter(Boolean).join(', ');
const joinClientAddress = (parts) => [joinRoad(parts), [parts.postal, parts.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/* All'apertura della finestra: finché non cambia niente, l'indirizzo resta com'è */
function openAddress(where, parts) {
  writeAddress(where, parts);
  addressPicks[where] = null;
  addressOpened[where] = JSON.stringify(readAddress(where));
}

const addressUnchanged = (where) => JSON.stringify(readAddress(where)) === addressOpened[where];

/* Via, città e CAP sono ancora quelli toccati nell'elenco. Se la mappa non dà
   il CAP lo scrive l'artigiano; se non dà la città si chiede conferma. */
function addressFromList(where) {
  const pick = addressPicks[where];
  const now = readAddress(where);
  return !!pick && now.address === pick.address && now.city === pick.city && (!pick.postal || now.postal === pick.postal);
}

/* Che cosa manca nell'indirizzo: [campo, messaggio], niente se va bene */
function addressProblem(where) {
  if (addressUnchanged(where)) return null;
  const now = readAddress(where);
  if (where === 'client' && !Object.values(now).some(Boolean)) return null;
  if (!now.address) return ['address', 'Scrivi la via e toccala nell’elenco.'];
  if (!now.number) return ['number', 'Scrivi il numero civico, oppure snc se non c’è.'];
  if (!/^(?:\d|snc$|km\b)/i.test(now.number)) return ['number', 'Il numero civico comincia con un numero (es. 12 o 12/B). Se non c’è, scrivi snc.'];
  if (!now.city) return ['city', 'Scrivi la città.'];
  if (now.postal && !/^\d{5}$/.test(now.postal)) return ['postal', 'Il CAP ha 5 cifre.'];
  return null;
}

/* Prima di salvare: true se l'indirizzo va bene */
async function checkAddress(where) {
  const wrong = addressProblem(where);
  if (wrong) {
    toast(wrong[1], 'error');
    showField('#' + where + '-' + wrong[0]);
    return false;
  }
  const now = readAddress(where);
  if (addressUnchanged(where) || addressFromList(where) || (where === 'client' && !Object.values(now).some(Boolean))) return true;
  return askConfirm({
    title: 'Indirizzo non scelto dall’elenco',
    message: '“' + joinClientAddress(now) + '” può contenere un errore. Meglio annullare e toccare la via giusta nell’elenco. Se la via non c’è, controlla come è scritta e usala lo stesso.',
    confirmLabel: 'Usa lo stesso'
  });
}

/* Un risultato di Photon: solo la via e il comune, mai il civico */
function photonToAddress(feature) {
  const p = (feature && feature.properties) || {};
  const road = String(p.street || (p.type === 'house' ? '' : p.name) || '').replace(/\s*,\s*/g, ' ').trim();
  if (p.countrycode !== 'IT' || !road) return null;
  return {
    address: road,
    city: String(p.city || p.locality || p.district || '').replace(/\s*,\s*/g, ' ').trim(),
    postal: /^\d{5}$/.test(p.postcode || '') ? p.postcode : '',
    district: String(p.district || '').trim(),
    county: String(p.county || '').trim()
  };
}

/* Quante parole scritte mancano nel risultato: prima la via e il comune
   giusti. Altrimenti vincerebbe un'altra via, o un paese della provincia al
   posto del capoluogo. */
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
      .map((feature) => photonToAddress(feature))
      .filter(Boolean)
      .map((hit) => ({ hit, other: otherTown(query, hit.city), missing: missingWords(query, [hit.address, hit.city, hit.district]),
        far: missingWords(query, [hit.address, hit.city, hit.district, hit.county]) }));
  } finally {
    clearTimeout(timer);
  }
}

/* city è la città già scritta nel suo campo: vale se nel testo non ce n'è un'altra */
async function fetchAddresses(query, city) {
  const right = (list) => list.some((f) => !f.missing && !f.other);
  /* Una domanda in più che non riesce non butta ciò che si è già trovato */
  const more = async (asked) => { try { return await askPhoton(asked, query); } catch (err) { if (!found.length) throw err; console.error(err); return []; } };
  let found = [];
  const inText = !city || !missingWords(city, [query]);
  if (!inText) found = (await more(query + ' ' + city)).filter((f) => !missingWords(city, [f.hit.city, f.hit.district]));
  if (!right(found)) found = found.concat(await more(query));
  /* Con un civico che la mappa non ha, Photon può non dare la via: si richiede
     senza numeri */
  const alone = query.replace(/\d+(?:\s?\/\s?[a-z0-9]+|[a-z])?(?![a-z])/gi, ' ').replace(/\s+/g, ' ').trim();
  if (alone !== query && !right(found)) found = found.concat(await more(alone));
  const seen = new Set();
  return found
    .sort((a, b) => a.missing - b.missing || a.other - b.other || a.far - b.far)
    .map(({ hit }) => hit)
    .filter((hit) => {
      const key = [hit.address, hit.city, hit.postal].join('|').toLowerCase();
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
    const hits = await fetchAddresses(input.value.trim(), $(input.id === 'apt-address' ? '#apt-city' : '#client-city').value.trim());
    if (run !== addressRun) return;
    addressHits = hits;
    box.innerHTML = hits.length
      ? hits.map((hit, i) => '<button type="button" class="apt-result" data-address-hit="' + i + '">' +
          '<strong>' + esc(hit.address) + '</strong> ' +
          '<span>' + esc([[hit.postal, hit.city].filter(Boolean).join(' '), ...new Set([hit.district, hit.county].filter((x) => x !== hit.city))].filter(Boolean).join(', ')) + '</span></button>').join('')
      : '<p class="apt-suggest-msg">Nessuna via trovata: controlla come è scritta e aggiungi la città.</p>';
  } catch (err) {
    if (run !== addressRun) return;
    console.error(err);
    addressHits = [];
    box.innerHTML = '<p class="apt-suggest-msg">Ricerca non disponibile adesso: puoi scrivere l’indirizzo a mano, ti chiederò conferma.</p>';
  }
}

/* Toccata una via dell'elenco: manca solo il civico */
function pickAddress(button) {
  const hit = addressHits[Number(button.dataset.addressHit)];
  if (!hit) return;
  const where = button.closest('.field').querySelector('input').id.split('-')[0];
  stopAddressSearch();
  /* Con un'altra città il CAP di prima non vale più */
  const now = readAddress(where);
  const postal = hit.postal || (hit.city && hit.city !== now.city ? '' : now.postal);
  /* Il civico di un'altra via, o scritto per abitudine nella casella della via,
     non vale più: si svuota e il salvataggio lo chiede */
  const opened = JSON.parse(addressOpened[where]);
  const inRoad = hit.address.match(/\d+/g) || [];
  const again = (now.address.match(/\d+/g) || []).some((n) => !inRoad.includes(n)) ||
    (now.number === opened.number && [hit.address, hit.city].join('|') !== [opened.address, opened.city].join('|'));
  writeAddress(where, { address: hit.address, number: again ? '' : now.number, city: hit.city || now.city, postal });
  addressPicks[where] = hit;
  $('#' + where + '-number').focus();
}
