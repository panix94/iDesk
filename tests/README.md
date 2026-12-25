# Test automatico — iDesk

`smoke.mjs` verifica i flussi principali dell'app in un browser Chrome
headless. Non installa pacchetti: usa solo Node 22+ e Chrome.

## Requisiti

- Node.js 22 o superiore
- Google Chrome
- Python 3 (per il server locale) oppure un altro server statico

## Avvio

### 1. Server locale

Dalla cartella del progetto:

```bash
python -m http.server 8765
```

### 2. Chrome con debug remoto

Windows (PowerShell):

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
  --headless=new --disable-gpu --remote-debugging-port=9222 `
  --user-data-dir="$env:TEMP\idesk-smoke" about:blank
```

macOS:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --disable-gpu --remote-debugging-port=9222 \
  --user-data-dir=/tmp/idesk-smoke about:blank
```

Linux:

```bash
google-chrome --headless=new --disable-gpu --remote-debugging-port=9222 \
  --user-data-dir=/tmp/idesk-smoke about:blank
```

### 3. Test

```bash
node tests/smoke.mjs
```

Lo stesso test gira anche in automatico su GitHub a ogni push/PR (job
«Test automatico (Chrome)» in `.github/workflows/checks.yml`). Su GitHub
il lavoro `smoke` riceve i due segreti del database di prova; se sulla
`main` la parte cloud viene saltata il controllo fallisce. Il flusso mette
i test in coda (`concurrency`) così ne gira uno solo alla volta.

## Variabili opzionali

| Variabile | Default | Significato |
|---|---|---|
| `IDESK_URL` | `http://127.0.0.1:8765/` | Indirizzo dell'app |
| `IDESK_CDP` | `http://127.0.0.1:9222` | Indirizzo del debug Chrome |
| `IDESK_TEST_URL` | (nessuna) | Indirizzo del database di prova |
| `IDESK_TEST_KEY` | (nessuna) | Chiave pubblica del database di prova |

Esempio:

```bash
IDESK_URL=https://panix94.github.io/iDesk/ node tests/smoke.mjs
```

## Parte cloud (database di prova)

I controlli principali usano un client Supabase finto iniettato nel browser:
i dati restano nel `localStorage` del profilo di prova, ma l'app segue lo
stesso percorso cloud (accesso, `Store`, letture e scritture). La parte cloud
gira solo se sono impostate **entrambe** le variabili `IDESK_TEST_URL` e
`IDESK_TEST_KEY`. Senza di esse il test fa tutti i controlli locali e poi
scrive `Parte cloud saltata` (non la conta come superata). Se ne manca una, l'indirizzo punta al database vero
(`brnmxombgeaxcdtubfcr`) o la chiave sembra `service_role`, il test si
ferma con errore prima di qualsiasi accesso.

Con le due variabili il test:

- toglie il client finto e sostituisce indirizzo e chiave solo nel proprio
  browser con `Page.addScriptToEvaluateOnNewDocument`, prima che
  `js/config.js` venga letto (`js/config.js` non viene modificato);
- crea due utenti finti con email e password casuali, mai stampate; se
  Supabase rifiuta un dominio finto prova i successivi domini riservati
  (`example.com`, `example.org`, `example.net`, `idesk-prova.example`);
- controlla registrazione, uscita e nuovo accesso dell'utente A;
- carica i dati di esempio con `is_sample`, verifica i conteggi e li
  elimina senza residui sul database di prova;
- salva cliente, preventivo, lavoro e intervento e li rilegge dopo una
  ricarica della pagina;
- controlla che ogni modifica aggiorni `updated_at` e che un'eliminazione
  collegata non lo cambi;
- controlla che l'utente B non veda i dati di A;
- alla fine elimina entrambi gli utenti con `delete_my_account()`, anche
  se un controllo fallisce, e verifica che non possano più accedere.

Le email, le password e la chiave non compaiono mai nei messaggi stampati.
Non usare mai email vere: sono tutti indirizzi inventati.

## Cosa controlla

1. Login visibile, nessun avviso di database mancante e nessun pulsante “Prova locale”.
2. Nessun pulsante per cambiare la configurazione Supabase.
3. Account di prova sul client Supabase finto: apre l'app sul percorso cloud simulato.
4. Creazione cliente.
5. Creazione preventivo (2 × 100 + IVA 22%).
6. Totali: subtotale 200, IVA 44, totale 244.
7. Creazione lavoro e cambio stato.
8. Riepilogo: preventivi in attesa, lavori in corso, incassi.
9. Promemoria preventivi inviati da più di 7 giorni (compare e sparisce).
10. Accettazione preventivo e aggiornamento incassi.
11. Persistenza dopo ricarica.
12. Generazione del documento di stampa con dati attività e logo.
13. Salvataggio dei dati attività (IVA predefinita e prefisso numeri).
14. Pagine pubbliche raggiungibili (presentazione, Privacy, Termini).
15. Eliminazione dell'account finto con dati svuotati e ritorno al login.
16. Checklist primi passi aggiornata (3 passi su 4).
17. Modalità invito (scheda registrazione nascosta e riaperta).
18. Duplicazione preventivo (bozza copia creata ed editor aperto).
19. Scheda cliente con dati e storico collegato.
20. Ricerche in Preventivi e Lavori (filtri per stato e titolo).
21. Duplicazione lavoro (copia “Da iniziare”, editor aperto).
22. Appartamenti del cliente: salvataggio e verifica online con coordinate.
23. Ricerca indirizzi automatica su Photon: civico, interni, comune giusto, risposte in ritardo.
24. Collegamento appartamento salvato su preventivo e lavoro; immobile in stampa.
25. Schermo telefono (375px): campi attività e righe preventivo in una colonna;
    Impostazioni sta nello schermo a 390 e 360 px nei tre temi.
26. Aspetto e navigazione: solo Metro per tutti, nessuna scelta in Impostazioni (Betulla e Noce restano controllati nel codice), il logo Armadio (marchio, scheda Chrome, manifest), la barra del telefono (Oggi, Clienti, “+”, Preventivi, Altro) con la tendina, le azioni rapide del “+” e il tasto indietro (chiude il modulo, poi torna alla schermata prima).
27. Pulizia finale e ritorno al login.
28. Recupero password: stessa password rifiutata con messaggio chiaro,
    password diversa accettata (Supabase simulato).
29. Icona euro della dashboard disegnata correttamente (arco aperto a destra).
30. Pagamenti: da incassare/incassi in dashboard e registrazione dalla finestra.
31. Preventivo accettato convertito in lavoro collegato, con foto salvata.
32. Soldi e magazzino: entrate/spese con filtri, materiale, acquisto e
    utilizzo su un lavoro (giacenza e costo materiali in scheda).
33. Sollecito WhatsApp precompilato e pannello “Prossimi interventi”.
34. Listino prezzi: voce creata e inserita in un preventivo.
35. Interventi schedulati nel lavoro e calendario mese/settimana/giorno
    (completa/riapri dal dettaglio).
36. Menu con Soldi e Magazzino separati nelle proprie schermate.
37. Pulsante + delle quantità: scatti di 1 (importi a centesimi).
38. Etichette cliente: “Senza cliente” se non c'è, “Cliente eliminato” se
    il riferimento punta a un cliente rimosso.
39. Eliminazione cliente dalla scheda, bloccata con messaggio chiaro se ha
    lavori o preventivi collegati; dopo l'eliminazione si torna alla rubrica.
40. Importazione backup: conferma richiesta e dati importati con
    collegamenti rimappati.
41. Importi con punto delle migliaia (`1.000,00 €`, `27.577,20 €`,
    `0,00 €`, `-5,00 €`).
42. Promemoria preventivi: senza frase esplicativa, nome e importo sopra,
    numero/data e pulsanti sotto, riga compatta e pulsante “Sollecita”
    intero a 360 px.
43. Telefono (390×844): scorrendo in fondo, il pulsante “+” non copre le
    schede né i loro pulsanti.
44. Calendario mese a 1366 px: sette colonne dentro lo schermo e titoli
    lunghi accorciati con “…”.
45. Calendario, dettaglio del giorno: titolo e lavoro su righe separate;
    a 360 px la riga sta nello schermo e i pulsanti sono alti almeno 44 px.
46. Rubrica clienti: riga chiusa, tocco per aprire Chiama/WhatsApp/Apri la
    scheda, un solo nome aperto alla volta, lettere e ordine alfabetico,
    etichette preventivi/lavori, ricerca e stato “nessun cliente trovato”.
47. Home "Oggi": interventi in ritardo e prossimi, senza conclusi e annullati.
48. Home "Oggi": percentuale pagata dei preventivi accettati (mesi passati,
    altre entrate, quasi saldato).
49. Home "Oggi": pulsanti "Nuovo…" su PC; a 360 px tutto è alto almeno 44 px.
50. Calendario: titolo e filtri in alto, attività nel giorno che apre la
    scheda dell'intervento, giorno che apre la vista giorno.
51. Configurazione dell'app: solo il database vero, nessun indirizzo o
    chiave di prova in `js/config.js` e nessuna chiave `service_role`.
52. Controlli GitHub: il lavoro `smoke` riceve i due segreti del database
    di prova, `concurrency` mette i test in coda e su `main` la parte cloud
    saltata vale come errore.
53. Passo 0.2: nessun pulsante “Prova locale” e nessun ramo locale nel codice;
    avviso “Hai dati di prova su questo dispositivo: scaricali”, backup JSON
    scaricato senza cancellare i dati e importato dopo l'accesso.
54. Passo 0.3: invito dati di esempio in Oggi e pannello in Impostazioni;
    caricamento di 113 righe con `is_sample = true` e collegamenti;
    backup JSON e CSV con il segno di esempio; eliminazione con conferma
    che lascia intatti i dati veri (anche collegati a un esempio);
    importazione che conserva `is_sample`.
55. Passo 0.4: tante righe senza perdite, richieste contate, eliminazioni a
    catena, errori simulati, tasto indietro, “Aggiorna i dati” e importazione
    a gruppi.
56. Passo 0.5: caricamento in 9 richieste, un solo tentativo per salvataggio,
    caricamento interrotto senza perdere i dati già mostrati.
57. Lavori delicati: la revisione è richiesta su GitHub e prima di pubblicare.
58. Collegamenti fissi: in modifica il cliente del lavoro, il lavoro
    dell'intervento e il cliente dell'appartamento non cambiano mai.
59. Righe di Soldi, Magazzino, Listino e finestra del lavoro dentro lo schermo
    a 360, 390 e 1366 px, con nome e dettaglio staccati.
60. Nuovo aspetto a 1366, 1024, 390 e 360 px: un titolo solo, niente
    menu "…" nelle righe, Salva sempre in vista, nomi lunghi e importi grandi dentro lo schermo.
61. Tasto indietro vero del browser, sei volte di fila senza toccare la
    pagina: chiude il modulo, ripercorre le schermate, non ricarica l'app.
62. Tasto indietro dopo 50 schermate visitate.
63. Schede: la riga si apre ovunque con tocchi veri, azioni dentro, X e Salva
    in vista anche in fondo, niente stampa con modifiche non salvate.
64. Tocco: nessun rettangolo azzurro. Menu "Altro": si chiude toccando fuori
    o scorrendo.
65. Passo 0.8a: libreria Supabase a versione esatta, integra e salvata per
    l'uso senza rete; senza dati caricati un avviso con “Riprova”, mai l'app vuota.
    Con la sessione scaduta Riprova ricarica la pagina e fa rientrare.
66. Passo 0.8c: password nuove di almeno 8 caratteri; una vecchia di 6 entra.
67. Passo 0.8b: script e indirizzi estranei bloccati; nessun blocco inatteso
    durante il test.
68. Passo 0.6b: una riga cambiata da un altro dispositivo non si sovrascrive,
    in nessuna tabella; due salvataggi di fila riescono.
69. Scheda da leggere e modulo sempre sugli stessi dati, anche dopo “Aggiorna
    i dati”; un solo lavoro per preventivo e nessun effetto dei doppi tocchi.
70. Salva premuto mentre le foto si preparano: le aspetta e le salva tutte.
71. Pagine pubbliche: aspetto dell'app, immagini presenti, nessuno script,
    niente che esce dallo schermo a 360 px.
72. Passo 2.1b: inizio, fine, tutto il giorno e assegnato; valori sbagliati
    fermati; in agenda ogni attività è alta quanto dura.
73. Passo 0.8d: apertura dalla copia salvata anche se internet non risponde;
    la versione nuova si annuncia e parte solo con “Aggiorna”, mai durante un
    salvataggio o con una finestra aperta. I file salvati per l'uso senza rete
    cambiano solo con una versione nuova (confronto con `origin/main`).
74. Passo 2.2: agenda del giorno a ore su PC e telefono; pallini nel mese;
    primo intervento in vista e clic vero su “Inizia”.
75. Passo 2.3: avviso quando due interventi si accavallano, senza bloccare.
76. Passo 2.4: sposta e ripeti; trascinamento con il mouse in settimana,
    giorno e mese; le copie nascono tutte insieme o nessuna.
77. Passo 2.6: file per il calendario del telefono, per intervento e settimana.
78. Nessun errore JavaScript.
79. Parte cloud (solo con `IDESK_TEST_URL` e `IDESK_TEST_KEY`): il browser
    usa il database di prova; utente A registrato, uscita e nuovo accesso;
    dati di esempio caricati ed eliminati senza residui; cliente,
    preventivo, lavoro e intervento salvati e riletti dopo la ricarica;
    utente B registrato e senza i dati di A; entrambi gli utenti finti
    eliminati con `delete_my_account()` e non più accessibili.

Il test usa e poi cancella `localStorage`: **usa un profilo Chrome dedicato**,
non il tuo profilo personale.
