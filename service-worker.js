/* ============================================================
   iDesk — Service worker
   Serve a far funzionare l'app anche senza connessione
   e a renderla installabile su PC e telefono.
   ============================================================ */

const CACHE_NAME = 'idesk-v73';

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
  'js/store.js',
  'js/auth.js',
  'js/render.js',
  'js/home.js',
  'js/schede.js',
  'js/modals.js',
  'js/actions.js',
  'js/print.js',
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

/* Quando installo l'app, salvo una copia dei file. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(
        /* Con il controllo di integrità una copia rovinata non si installa */
        FILES.map((file) => (file === LIBRARY
          ? new Request(LIBRARY, { integrity: LIBRARY_INTEGRITY })
          : new URL(file, self.registration.scope).toString()))
      ))
      .then(() => self.skipWaiting())
  );
});

/* Quando aggiorno l'app, cancello le vecchie copie. */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

/* Prima provo internet (per avere sempre l'ultima versione),
   se non c'è uso la copia salvata. I dati di Supabase passano
   direttamente dalla rete e non vengono salvati qui. */
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  /* La libreria ha una versione fissa, quindi non cambia mai: prima la copia
     salvata. Il controllo di integrità lo fa comunque il browser. */
  if (request.url === LIBRARY) {
    event.respondWith(caches.match(LIBRARY).then((cached) => cached || fetch(request)));
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match(new URL('index.html', self.registration.scope).toString());
          }
          return Response.error();
        })
      )
  );
});
