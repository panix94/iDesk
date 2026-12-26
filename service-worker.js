/* ============================================================
   iDesk — Service worker
   Serve a far funzionare l'app anche senza connessione
   e a renderla installabile su PC e telefono.
   ============================================================ */

const CACHE_NAME = 'idesk-v164';

/* Unico file che arriva da fuori: la libreria Supabase, a versione esatta
   (lo stesso indirizzo di index.html). Serve per aprire l'app senza rete. */
const LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
const LIBRARY_INTEGRITY = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';

const FILES = [
  LIBRARY,
  'index.html',
  'landing.html',
  'privacy.html',
  'termini.html',
  'aiuto.html',
  'css/theme.css',
  'css/public.css',
  'css/style.css',
  'css/home.css',
  'css/schede.css',
  'js/theme.js',
  'js/config.js',
  'js/utils.js',
  'js/esempio.js',
  'js/esempio-foto.js',
  'js/store.js',
  'js/media.js',
  'js/auth.js',
  'js/render.js',
  'js/home.js',
  'js/schede.js',
  'js/galleria.js',
  'js/scegli-cliente.js',
  'js/passaggi.js',
  'js/soldi.js',
  'js/acquisti.js',
  'js/misure.js',
  'js/note.js',
  'js/indirizzi.js',
  'js/modals.js',
  'js/actions.js',
  'js/print.js',
  'js/rapporto.js',
  'js/esporta.js',
  'js/events.js',
  'manifest.json',
  'fonts/instrument-sans.woff2',
  'fonts/bricolage-grotesque.woff2',
  'fonts/hanken-grotesk.woff2',
  'fonts/newsreader.woff2',
  'fonts/figtree.woff2',
  'icons/logo-armadio.svg',
  'icons/icon-maskable-512.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

const fileUrl = (file) => new URL(file, self.registration.scope).toString();

/* Una copia nuova di un file. La versione nell'indirizzo evita le copie vecchie
   rimaste in giro (browser e GitHub Pages): qui resterebbero salvate. */
async function download(cache, file) {
  if (file === LIBRARY) {
    /* Con il controllo di integrità una copia rovinata non si installa */
    await cache.add(new Request(LIBRARY, { integrity: LIBRARY_INTEGRITY }));
    return;
  }
  const response = await fetch(fileUrl(file) + '?v=' + CACHE_NAME, { cache: 'reload' });
  if (!response.ok) throw new Error(file + ': ' + response.status);
  await cache.put(fileUrl(file), new Response(await response.blob(), {
    headers: { 'Content-Type': response.headers.get('Content-Type') || '' }
  }));
}

/* Scarico tutti i file della versione. Se ne manca uno non si installa niente
   e resta la versione di prima. Poi la versione nuova aspetta: parte quando
   l'utente preme "Aggiorna" o quando iDesk è stata chiusa del tutto. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(FILES.map((file) => download(cache, file))))
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'aggiorna') self.skipWaiting();
});

/* Numero della versione di una copia salvata; 0 se il nome è un altro */
const versionOf = (name) => Number((/^idesk-v(\d+)$/.exec(name) || [])[1]) || 0;

/* Quando aggiorno l'app, cancello le vecchie copie. Quella con un numero più
   alto resta: è una versione ancora più nuova che si sta scaricando. */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => versionOf(key) < versionOf(CACHE_NAME)).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

/* Prima la copia salvata, così l'app si apre subito anche con poco segnale;
   internet solo per i file che non sono nell'elenco. I dati di Supabase
   passano direttamente dalla rete e non vengono salvati qui. */
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  /* Il controllo di integrità della libreria lo fa comunque il browser */
  if (request.url === LIBRARY) {
    event.respondWith(saved(LIBRARY).then((cached) => cached || fetch(request)));
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* I collegamenti delle email aggiungono qualcosa dopo "?": la pagina è la stessa */
  const page = url.origin + url.pathname;
  const address = request.mode === 'navigate' ? (page === self.registration.scope ? fileUrl('index.html') : page) : request.url;
  event.respondWith(saved(address).then((cached) => cached || fetch(request).catch(async (err) => {
    const home = request.mode === 'navigate' && await saved(fileUrl('index.html'));
    if (home) return home;
    throw err;
  })));
});

/* Solo dalla copia di questa versione, mai da quella nuova che aspetta */
function saved(address) {
  return caches.open(CACHE_NAME).then((cache) => cache.match(address));
}
