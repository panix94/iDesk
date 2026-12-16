# Standard tecnici — iDesk

> Il regolamento tecnico del progetto. **Obbligatorio** per ogni modifica,
> insieme ad [`AGENTS.md`](../AGENTS.md).
>
> - Ogni regola ha un codice (es. `SIC-3`) da citare nei commit, nel diario
>   e nelle revisioni.
> - Le regole valgono per il **codice nuovo o modificato**. Il codice vecchio
>   che non le rispetta è elencato in §10 "Difetti noti": si corregge solo
>   quando il compito lo prevede, **mai di nascosto** dentro un altro lavoro.
> - "Deve" = obbligatorio. "Preferibilmente" = salvo buon motivo scritto
>   nel diario.

---

## 0. Obiettivi misurabili

iDesk deve restare veloce e sicuro per **un artigiano con 5 anni di dati**.
Ogni scelta va pensata per questi numeri, non per i 3 clienti di prova:

| Dato | Quantità di riferimento |
|---|---|
| Clienti | 2.000 |
| Preventivi (con righe) | 10.000 |
| Lavori | 5.000 (con foto) |
| Interventi in calendario | 20.000 |
| Movimenti di magazzino | 50.000 |
| Entrate/spese | 20.000 |

Obiettivi di velocità, misurati su telefono medio con rete 4G lenta
(in Chrome: DevTools → Network "Slow 4G", CPU rallentata 4×):

| Momento | Obiettivo |
|---|---|
| Apertura app (già installata) fino a schermata usabile | ≤ 3 s |
| Salvataggio di un modulo fino a conferma a schermo | ≤ 1 s |
| Cambio sezione dal menu | ≤ 300 ms |
| Ricerca mentre si scrive | nessun blocco percepibile (≤ 100 ms) |
| Richieste al server per **un** salvataggio | ≤ 2 |

---

## 1. Sicurezza (`SIC`)

**SIC-1 — Nessun segreto nel codice.** Nel repository c'è solo la chiave
pubblica Supabase (`js/config.js`). Chiavi segrete e token vivono solo nei
**Secrets di GitHub Actions** o nel pannello Supabase.
*Controllo:* cerca `service_role`, `secret`, `token`, `password=` nel diff.

**SIC-2 — RLS su ogni tabella, sempre.** Ogni tabella nuova nasce, **nella
stessa migrazione**, con:
```sql
alter table public.X enable row level security;
create policy "X_owner_all" on public.X for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```
e con `user_id uuid not null references auth.users(id) on delete cascade`.

**SIC-3 — I collegamenti devono appartenere allo stesso utente.** Una
chiave esterna (es. `quotes.client_id`) controlla solo che la riga esista,
non che sia **dello stesso account**. Per le tabelle nuove o modificate,
la policy di scrittura deve verificarlo, ad esempio:
```sql
with check (
  auth.uid() = user_id
  and (client_id is null or exists (
    select 1 from public.clients c where c.id = client_id and c.user_id = auth.uid()))
)
```

**SIC-4 — Funzioni del database sicure.** Ogni funzione `security definer`
deve: usare `set search_path = public`, controllare `auth.uid()` all'inizio,
toccare solo le righe di quell'utente, e avere `revoke execute ... from anon`.

**SIC-5 — Testo dell'utente sempre ripulito.** Ogni dato scritto
dall'utente o arrivato da un file importato passa da `esc()` prima di
entrare in `innerHTML`. Meglio ancora `textContent` quando non serve HTML.
```js
// SBAGLIATO
box.innerHTML = '<h3>' + client.name + '</h3>';
// GIUSTO
box.innerHTML = '<h3>' + esc(client.name) + '</h3>';
```

**SIC-6 — Indirizzi controllati.** Nei link e nelle immagini sono ammessi
solo `https:`, `tel:`, `mailto:`, `https://wa.me/` e, per le immagini,
`data:image/(png|jpeg|webp)`. Un valore diverso (es. `javascript:`) viene
scartato **prima** di salvarlo o mostrarlo.

**SIC-7 — Librerie esterne bloccate.** Ogni script da CDN ha **versione
esatta** e controllo di integrità:
```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.X.Y/dist/umd/supabase.min.js"
        integrity="sha384-..." crossorigin="anonymous"></script>
```
Mai `@2` o `@latest`: un aggiornamento fatto da altri potrebbe rompere
l'app o inserire codice ostile. Aggiornare la versione è un compito a sé,
con smoke test completo.

**SIC-8 — Niente codice dinamico.** Vietati `eval`, `new Function`,
`setTimeout('stringa')` e attributi `onclick="..."` nel codice nuovo.
I comandi si collegano con `data-action` e il gestore in `js/events.js`.

**SIC-9 — Limiti sui dati in ingresso.** Ogni campo di testo ha una
lunghezza massima, sia nell'app (`maxlength` / `.slice()`) sia nel database
(`check (char_length(campo) <= N)` per le colonne nuove). Riferimento:
nomi 120, indirizzi 200, note 2.000, righe preventivo 500 caratteri.

**SIC-10 — Password e account.** Password minima 8 caratteri. I messaggi
di errore del login non dicono se un'email esiste o no. La cancellazione
account elimina davvero tutti i dati (verificato con un test).

**SIC-11 — Nessun dato personale nei log.** `console.log` non stampa nomi,
telefoni, email, importi di clienti. Nel codice pubblicato restano solo
`console.error` utili a capire un errore.

**SIC-12 — Pagina protetta (Content-Security-Policy).** `index.html` ha un
`<meta http-equiv="Content-Security-Policy">` che permette script solo dal
sito stesso e dalla CDN usata, e connessioni solo a Supabase e ai servizi
di ricerca indirizzi. Ogni nuovo servizio esterno va aggiunto lì, apposta.

---

## 2. Dati e database (`DAT`)

**DAT-1 — Tutto passa da `Store`.** Nessuna chiamata a Supabase o a
`localStorage` dei dati fuori da `js/store.js`. Le schermate leggono da
`state`, scrivono tramite `Store`.

**DAT-2 — Il database fa rispettare le regole, non solo l'app.** Ogni
regola importante è anche un vincolo SQL: `not null`, `check` (stati,
importi ≥ 0, lunghezze), `unique`. Esempio obbligatorio per i documenti:
```sql
alter table public.quotes add constraint quotes_user_number_unique unique (user_id, number);
```
L'app gestisce l'errore di duplicato con un messaggio chiaro in italiano.

**DAT-3 — Operazioni che devono riuscire "tutte o niente" stanno nel
database.** Se un'azione modifica più righe che devono restare coerenti
(giacenza + movimento, numero progressivo, conversione preventivo → lavoro),
si fa con **una** funzione SQL (`supabase.rpc(...)`), non con più chiamate
dal telefono. Due dispositivi insieme non devono poter sbagliare i conti.

**DAT-4 — Nessuna sovrascrittura silenziosa tra dispositivi.** Ogni tabella
modificabile ha `updated_at`. Salvando una modifica, l'app invia anche
l'`updated_at` che aveva letto:
```js
.update(payload).eq('id', id).eq('updated_at', vecchioUpdatedAt).select('id')
```
Se non viene aggiornata nessuna riga, qualcun altro ha cambiato il dato:
l'app avvisa ("Questo preventivo è stato modificato su un altro dispositivo")
e non sovrascrive.

**DAT-5 — Soldi con precisione.** Importi in `numeric(12,2)` nel database.
In JS ogni calcolo di riga passa da `round2()`, e i totali si calcolano
sommando le righe già arrotondate. Mai confrontare importi con `===` su
numeri non arrotondati.

**DAT-6 — Migrazioni sicure.** Regole complete in
[`supabase/migrations/README.md`](../supabase/migrations/README.md).
In sintesi: solo aggiunte compatibili, mai cancellare colonne usate, prima
il database e poi il codice che lo usa, `schema.sql` sempre allineato.

**DAT-7 — Niente codice "di emergenza" per colonne mancanti.** Una volta
applicata una migrazione, il codice la dà per scontata. Non si aggiungono
nuovi tentativi del tipo "se la colonna non esiste riprova senza".

**DAT-8 — Mai perdere dati in silenzio.** Se i dati locali risultano
illeggibili, l'app **non** riparte da zero: salva una copia del contenuto
rovinato, avvisa l'utente e propone di esportarlo. Ogni eliminazione chiede
conferma e dice cosa verrà eliminato.

**DAT-9 — File e foto fuori dalle tabelle.** Foto, loghi e allegati nuovi
vanno in **Supabase Storage** (cartella per utente, protetta da policy),
nella tabella si salva solo il percorso. Prima del caricamento si riducono
a lato lungo ≤ 1600 px, JPEG/WebP qualità ~0,8, ≤ 300 KB.

**DAT-10 — Prova locale e cloud si comportano uguale.** Ogni metodo di
`Store` ha la parte locale e la parte cloud con le stesse regole e gli
stessi messaggi d'errore. Lo smoke test copre entrambe dove possibile.

**DAT-11 — Backup sempre completo.** Ogni tabella o campo nuovo entra
nell'esportazione JSON, nell'importazione e, se utile, nel CSV. Il test di
esportazione/importazione deve dimostrarlo.

---

## 3. Prestazioni (`PRE`)

**PRE-1 — Un salvataggio = al massimo 2 richieste.** Dopo un salvataggio
**non** si ricarica tutto: si usa la riga restituita dal server
(`.select().single()`) per aggiornare solo quell'elemento in `state`, poi si
ridisegna solo la sezione visibile.

**PRE-2 — Liste lunghe a pagine.** Ogni lista mostra al massimo 50 elementi,
con "Mostra altri". Le ricerche lavorano sui dati già caricati per
dimensioni piccole; quando una tabella supera ~1.000 righe per utente la
ricerca va fatta dal database con filtro e `limit`.

**PRE-3 — Scaricare solo le colonne che servono.** Nelle liste niente
`select('*')` su tabelle con campi pesanti (foto, righe, note lunghe):
si elencano le colonne. I dettagli completi si caricano aprendo la scheda.

**PRE-4 — Niente ricerche dentro le ricerche.** Dentro un ciclo su una
lista non si fa `.filter()`/`.find()` su un'altra lista intera. Si prepara
prima una mappa:
```js
// SBAGLIATO: per ogni cliente scorre tutti i lavori
clients.map((c) => jobs.filter((j) => j.client_id === c.id).length);
// GIUSTO: un solo passaggio
const jobsPerClient = countBy(jobs, 'client_id');
clients.map((c) => jobsPerClient[c.id] || 0);
```

**PRE-5 — Ricerca mentre si scrive con pausa.** Il ridisegno parte 150 ms
dopo l'ultimo tasto (debounce), non a ogni lettera.

**PRE-6 — Indici per ogni filtro.** Ogni colonna usata per filtrare o
ordinare nel database (`user_id`, chiavi esterne, `date`) ha un indice.
Gli indici nuovi vanno nella stessa migrazione della colonna.

**PRE-7 — Peso dell'app sotto controllo.** Nessuna libreria nuova senza
permesso. Immagini dell'interfaccia in SVG o ≤ 50 KB. Caratteri (font)
solo dentro il progetto (`fonts/`, formato `woff2`, solo la parte
"latin", `font-display: swap`), mai da servizi esterni: oggi 5 file per
3 temi, ~300 KB in tutto. Un carattere nuovo va chiesto all'utente.

---

## 4. Crescita del codice (`COD`)

**COD-1 — File di dimensione gestibile.** Soglie (da ADR-010): un file JS
oltre ~900 righe o un file CSS oltre ~1.600 righe si divide per sezione
**prima** di aggiungere nuove funzioni. La divisione è un compito a sé.

**COD-2 — Funzioni corte e con un compito.** Preferibilmente ≤ 60 righe.
Una funzione che costruisce una scheda non salva dati; una che salva non
disegna.

**COD-3 — Mai copiare lo stesso codice due volte.** Se lo stesso blocco
serve in due posti, diventa una funzione. Esempio da evitare: lo stesso
"riprova il salvataggio" ripetuto quattro volte.

**COD-4 — Valori con nome.** Stati, categorie, limiti e indirizzi esterni
stanno in costanti (es. `QUOTE_STATUSES`) dichiarate una volta in
`js/utils.js`, uguali ai vincoli SQL. Niente nuove stringhe `'Accettato'`
sparse nel codice.

**COD-5 — Colori e misure solo dal tema.** Nessun colore scritto a mano in
`style.css` o nel JS: si usano le variabili di `css/theme.css`. Niente
`style="..."` nell'HTML generato e niente `!important` nuovi.
Per testi, icone e bordi nel colore principale si usa `--primary-ink`;
`--primary` solo per i riempimenti (pulsanti pieni). Una variabile nuova
va definita in **tutti e tre** i temi.

**COD-6 — Codice morto si toglie.** Funzioni non più chiamate, variabili
"tenute per compatibilità", commenti che descrivono codice che non c'è più:
si rimuovono (in un commit dedicato).

**COD-7 — Convenzioni.** 2 spazi, punto e virgola, virgolette singole,
`'use strict'`, `function nome()` per la logica, commenti brevi in italiano
che spiegano il **perché**, non il cosa.

**COD-8 — Errori gestiti sempre.** Ogni `await` verso il server sta in un
`try/catch` che: mostra un messaggio chiaro in italiano (`toast`), lascia
aperto il modulo con i dati già scritti, riattiva il pulsante.
Mai un errore che "sparisce" senza che l'utente lo sappia.

---

## 5. Uso senza rete e aggiornamenti (`PWA`)

**PWA-1 — Cache aggiornata.** Ogni modifica a `css/`, `js/`, `index.html`,
`manifest.json`, `icons/` aumenta `CACHE_NAME` in `service-worker.js`
(la CI lo controlla).

**PWA-2 — L'app si apre anche offline.** Tutti i file dell'app, **compresa
la libreria Supabase** (versione bloccata, SIC-7), sono nella cache. Senza
rete l'app si apre, mostra un avviso "Sei offline" ben visibile e non
perde mai un modulo già compilato: se il salvataggio fallisce per la rete,
il modulo resta aperto con il messaggio "Riprova quando torna la rete".

**PWA-3 — Aggiornamento senza sorprese.** Quando è pronta una nuova
versione, l'app lo dice ("Nuova versione disponibile — Aggiorna") invece
di cambiare a metà lavoro.

---

## 6. Interfaccia e grafica (`UI`)

**UI-1 — Numeri, soldi e date in un formato solo.** Gli importi passano
**solo** da `fmtMoney()`, sempre con il punto delle migliaia
(`1.000,00 €`, mai `1000,00 €`). Date solo da `fmtDate()`. Quantità solo
da `formatQty()`. Mai formattare a mano.

**UI-2 — Bersagli comodi da toccare.** Ogni pulsante o link toccabile è
almeno **44×44 px** sul telefono, con almeno 8 px di spazio dal vicino.

**UI-3 — Niente coperto.** Il pulsante tondo "+" e la barra in basso non
coprono mai testo o pulsanti: le pagine hanno spazio in fondo sufficiente.
*Controllo:* foto a 360×740 scorrendo fino in fondo.

**UI-4 — Pulsanti comprensibili.** Un pulsante con solo icona è ammesso
solo per azioni universali (matita = modifica, ×  = chiudi). Tutti gli
altri hanno anche la scritta. Ogni pulsante-icona ha `aria-label` e
`title`.

**UI-5 — Azioni pericolose separate.** Eliminare non sta mai accanto a
"Modifica" o al pulsante principale: va in fondo alla scheda o in un menu
"…", in rosso, con conferma che dice cosa si perde.

**UI-6 — Un solo pulsante principale per schermata** (quello pieno, color
rovere). Gli altri sono secondari (bordo) o testuali.

**UI-7 — Niente doppioni e niente rumore.** Un titolo compare una volta.
Le informazioni che servono solo in un caso (es. "non eliminabile") si
mostrano quando servono, non su ogni scheda.

**UI-8 — Testi che non si rompono.** Provare sempre il testo più lungo
realistico (nome "Studio Tecnico Associato Bianchi & Figli Srl", importo
`123.456,78 €`) a 360 px di larghezza: niente parole tagliate, sovrapposte
o attaccate ("Laura BianchiN." è un errore).

**UI-9 — Ogni lista ha tre stati curati:** caricamento, lista vuota (con
cosa fare), errore (con cosa fare). Tutti in italiano semplice.

**UI-10 — Telefono prima di tutto.** Sul telefono: nessun campo che apre
la tastiera da solo all'apertura di un modulo; tastiera giusta per il campo
(`inputmode="decimal"` per importi, `type="tel"`, `type="email"`); le
informazioni più importanti della schermata nel primo schermo visibile.

**UI-11 — Accessibilità minima.** Contrasto testo/sfondo almeno 4,5:1;
ogni campo ha la sua `<label>`; le finestre si chiudono con Esc e tengono
il cursore della tastiera al loro interno; l'app è usabile solo con la
tastiera su PC; rispetta "riduci animazioni".

**UI-13 — Tre temi, tutti curati.** L'app ha tre temi (Betulla, Metro,
Noce scuro) più "Automatico" (ADR-012). Ogni modifica che si vede va
controllata in tutti e tre: niente macchie chiare nel tema scuro,
contrasto ≥ 4,5:1 in ciascuno. Il preventivo stampato resta sempre su
carta bianca con `--print-accent`.

**UI-12 — Documenti stampati professionali.** Il preventivo stampato
riporta: dati completi dell'attività (nome, indirizzo, P.IVA, contatti),
dati del cliente, numero e data, righe con IVA, totali, validità
dell'offerta e condizioni. Va controllato salvandolo in PDF a ogni
modifica della stampa.

---

## 7. Test (`TST`)

**TST-1 — Smoke test sempre verde.** Prima di ogni commit: `node --check`
su tutti i file JS e smoke test completo al 100%. La CI li ripete.

**TST-2 — Ogni correzione porta il suo test.** Un bug corretto aggiunge allo
smoke test il controllo che lo avrebbe scoperto. Una funzione nuova aggiunge
almeno: il caso normale, il caso vuoto, un caso sbagliato (dato non valido).

**TST-3 — Prova con tanti dati.** Le modifiche a liste, ricerche, riepilogo
o calendario si provano anche con i dati di riferimento del §0 (generati in
Prova locale da uno script di test), controllando i tempi del §0.

**TST-4 — Prova visiva.** Ogni modifica che si vede si controlla con foto
a 1366×800, 390×844 e 360×740, **in tutti e tre i temi** (almeno PC e
telefono per ciascuno; il tema si cambia con
`localStorage.setItem('idesk_theme', 'metro')` e ricarica), guardandole
davvero, prima di dire "fatto".

**TST-5 — Non si aggiusta il test per farlo passare.** Se un test fallisce
si corregge il codice. Si cambia il test solo se il comportamento voluto è
cambiato, scrivendolo nel diario.

---

## 8. Pubblicazione (`PUB`)

**PUB-1 —** Si pubblica solo con CI verde.
**PUB-2 —** Dopo ogni push: attendere GitHub Pages, aprire il sito, provare
accesso, Prova locale, un salvataggio e la vista telefono.
**PUB-3 —** Le migrazioni del database si applicano **prima** di pubblicare
il codice che le usa, tramite il flusso GitHub Actions
([`docs/ADMIN-SETUP.md`](ADMIN-SETUP.md)).
**PUB-4 — Come tornare indietro.** Se il sito pubblicato ha un problema
grave: `git revert` del commit colpevole, nuovo `CACHE_NAME`, push. Mai
correggere "al volo" direttamente sul sito senza test.

---

## 9. Revisione del codice (prima di ogni commit)

La lista di controllo da usare è in [`CONTRIBUTING.md`](../CONTRIBUTING.md) §6.
Per una revisione completa del progetto (periodica, o prima di una
versione da vendere), ripassare tutte le regole di questo file e
aggiornare il §10.

---

## 10. Difetti noti (debito tecnico)

Elenco aggiornato alla revisione del 16 dicembre 2026. Ogni voce si
corregge con un compito dedicato; quando è risolta, si **cancella da qui**
e si scrive nel diario. Non copiare questi schemi nel codice nuovo.

| Codice | Dove | Problema | Regola | Priorità |
|---|---|---|---|---|
| DT-1 | `js/utils.js` `fmtMoney` | `1000,00 €` senza punto delle migliaia (in italiano il browser lo omette sotto 10.000): serve `useGrouping: 'always'` o formattazione propria | UI-1 | Alta |
| DT-2 | `js/render.js` promemoria preventivi | Nome cliente attaccato al numero ("Laura BianchiN."); riga schiacciata e "Sollecita" tagliato sul telefono | UI-8 | Alta |
| DT-3 | `css/style.css` | Il pulsante "+" copre il fondo delle schede sul telefono | UI-3 | Alta |
| DT-4 | Barra in alto + intestazione sezione | Titolo della sezione ripetuto due volte | UI-7 | Media |
| DT-5 | Schede preventivo e cliente | Pulsanti solo-icona poco chiari (valigetta, €); cestino accanto a Modifica; "non eliminabile" su ogni scheda | UI-4, UI-5, UI-7 | Media |
| DT-6 | `index.html` | Supabase da CDN come `@2` senza versione esatta né `integrity`; non in cache offline | SIC-7, PWA-2 | Alta |
| DT-7 | `js/store.js` | Ogni salvataggio richiama `loadAll()`: ~17 richieste (9 tabelle + 8 controlli colonne) | PRE-1, PRE-3 | Alta |
| DT-8 | `js/store.js` | Codice di ripiego per colonne mancanti ripetuto (fino a 5 tentativi in `saveJob`) | DAT-7, COD-3 | Media |
| DT-9 | Tabella `jobs.photos` | Foto salvate come testo dentro la riga: scaricate a ogni caricamento | DAT-9, PRE-3 | Media |
| DT-10 | `Store.saveMovement` | Giacenza calcolata dal telefono in due passi: conti sbagliati con due dispositivi | DAT-3 | Media |
| DT-11 | `quotes.number` | Nessun vincolo di unicità: numeri duplicabili | DAT-2 | Alta |
| DT-12 | Tutte le tabelle | Nessun controllo di modifiche contemporanee (manca `updated_at` su clienti/preventivi) | DAT-4 | Media |
| DT-13 | `js/utils.js` `localData` | Dati locali illeggibili → ripartenza da zero in silenzio, poi sovrascritti | DAT-8 | Alta |
| DT-14 | Policy RLS | Non verificano che cliente/lavoro collegati siano dello stesso utente | SIC-3 | Bassa |
| DT-15 | `index.html` | Manca la Content-Security-Policy; password minima 6 caratteri | SIC-12, SIC-10 | Media |
| DT-16 | `js/render.js`, `js/modals.js` | Oltre 1.200 righe ciascuno; liste costruite con ricerche annidate | COD-1, PRE-4 | Bassa |
| DT-17 | `js/modals.js` `openModal` | Il cursore va nel primo campo: sul telefono si apre subito la tastiera; le finestre non trattengono il cursore | UI-10, UI-11 | Media |
| DT-18 | Liste | Nessuna paginazione: tutte le righe vengono disegnate | PRE-2 | Bassa (finché i dati sono pochi) |
| DT-19 | Riepilogo | "Preventivi in attesa" conta anche le bozze | — (correttezza) | Bassa |
| DT-20 | `css/theme.css` | Variabili storiche `--blue`, `--blue-soft`, `--wood-*` tenute per compatibilità | COD-6 | Bassa |
| DT-21 | `css/style.css` | Raggi degli angoli scritti a mano (10–16 px) invece che da variabile: in Metro alcuni angoli restano morbidi | COD-5 | Bassa |
| DT-22 | Calendario, vista mese su PC | Con interventi lunghi la griglia esce a destra (1366 px: venerdì tagliato, weekend fuori schermo) | UI-8 | Alta |
| DT-23 | Calendario, dettaglio del giorno | Titolo intervento attaccato al nome del lavoro ("cappaCucina") | UI-8 | Media |
| DT-24 | Importazione backup | Ogni elemento importato ricarica tutto (DT-7): con ~100 elementi in cloud servono minuti | PRE-1 | Media |
