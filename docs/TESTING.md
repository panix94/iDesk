# Test — iDesk

> Come verificare che l'app funzioni prima di pubblicare una modifica.

## 1. Requisiti

- Un browser moderno (Chrome, Edge, Firefox, Safari).
- Per il server locale: Python 3 (già disponibile su molti PC) oppure apertura
  diretta di `index.html`.
- Per il test automatico: Node.js 22+ e Google Chrome.

## 2. Avvio in locale

Dalla cartella del progetto:

```bash
python -m http.server 8765
```

Poi apri http://127.0.0.1:8765/

In alternativa, apri direttamente `index.html`: alcune funzioni PWA
(service worker, installazione) richiedono però http/https.

## 3. Controlli di sintassi

```bash
for f in js/*.js; do node --check "$f"; done
node --check js/config.js
node --check service-worker.js
node --check tests/smoke.mjs
```

## 4. Checklist manuale

Segna ogni voce prima di considerare finita una modifica.

### Avvio e login

- [ ] La schermata di login appare senza errori.
- [ ] Non c'è l'avviso giallo “database non configurato”.
- [ ] Non ci sono pulsanti o campi per cambiare Supabase.
- [ ] Non c'è più “Prova locale”: si entra solo con un account.
- [ ] Con dati della vecchia Prova locale nel browser, la schermata di accesso mostra “Hai dati di prova su questo dispositivo: scaricali” e il pulsante scarica un backup JSON senza cancellarli.
- [ ] Le credenziali sbagliate mostrano un messaggio chiaro.
- [ ] “Password dimenticata?” apre la finestra e invia il link via email.
- [ ] Il link email permette di scegliere la nuova password.
- [ ] Il login corretto entra nell'app (serve un account Supabase).

### Dati attività ed esportazione

- [ ] Salvo nome, telefono, indirizzo, P.IVA ed email; si sincronizzano su PC e telefono.
- [ ] L'IVA predefinita viene proposta nelle nuove righe di preventivo.
- [ ] Il prefisso personalizza il numero dei nuovi preventivi.
- [ ] Il preventivo stampato/PDF mostra nome, indirizzo, P.IVA, telefono ed email.
- [ ] Carico il logo: l'anteprima si aggiorna e il logo compare sul preventivo.
- [ ] Il backup JSON si scarica e contiene clienti, preventivi e lavori.
- [ ] I file CSV si aprono correttamente con Excel.
- [ ] La pagina pubblica, la Privacy e i Termini si aprono e sono leggibili da telefono.
- [ ] “Vedi scheda” apre la scheda cliente con i suoi preventivi e lavori.
- [ ] La ricerca in Preventivi trova numero, cliente, stato e righe.
- [ ] La ricerca in Lavori trova titolo, cliente e stato.
- [ ] Dopo l'accesso, il backup dei vecchi dati di prova si importa da Impostazioni → I tuoi dati.
- [ ] “Elimina il mio account” elimina account e dati e torna al login.
- [ ] La checklist “primi passi” si aggiorna e sparisce a passi completati.
- [ ] La pagina Guida/Aiuto si apre e le istruzioni sono chiare.
- [ ] Con `allowPublicSignup: false` la scheda “Crea account” sparisce.

### Clienti (con account)

- [ ] Creo un cliente con nome, telefono, indirizzo e note.
- [ ] Il cliente appare nella lista.
- [ ] La ricerca lo trova.
- [ ] Modifico il cliente e le modifiche restano.
- [ ] I pulsanti Chiama/WhatsApp compaiono col telefono.
- [ ] Elimino il cliente e i suoi preventivi/lavori restano senza nome.
- [ ] Creo due appartamenti per lo stesso cliente e li vedo in scheda.
- [ ] Cerco un indirizzo online: scelgo il risultato e risulta verificato.
- [ ] Modifico a mano un indirizzo verificato: torna non verificato.
- [ ] Nel preventivo scelgo un appartamento del cliente: resta collegato e compare in stampa come “Immobile”.
- [ ] Nel lavoro scelgo un appartamento: compare sulla scheda del lavoro.
- [ ] Cambio cliente nel modulo: la tendina appartamenti si aggiorna.

### Preventivi (con account)

- [ ] Creo un preventivo scegliendo il cliente.
- [ ] Aggiungo una riga con quantità 2, prezzo 100, IVA 22%.
- [ ] L'anteprima mostra subtotale 200, IVA 44, totale 244.
- [ ] Gli importi sopra 1.000 € mostrano il punto delle migliaia (es. `1.000,00 €`).
- [ ] Aggiungo/rimuovo righe e i totali si aggiornano.
- [ ] Quantità/prezzi negativi non producono totali negativi.
- [ ] Salvo e il preventivo appare nella lista.
- [ ] Cambio stato dalla scheda: Invia, Accettato o Rifiutato, Torna indietro.
- [ ] I filtri funzionano.
- [ ] “Stampa / PDF” genera un foglio leggibile.
- [ ] “Duplica” crea una bozza copia con nuovo numero e la apre in modifica.
- [ ] Dalla scheda cliente creo un preventivo già collegato a quel cliente.

### Lavori (con account)

- [ ] Creo un lavoro collegato a un cliente.
- [ ] Cambio stato in “In corso” e poi “Completato”.
- [ ] La barra di avanzamento e il badge si aggiornano.
- [ ] Le note vengono salvate.

### Riepilogo

- [ ] Gli incassi sommano solo i preventivi “Accettato”.
- [ ] I preventivi in attesa escludono gli accettati.
- [ ] Il promemoria dei preventivi in attesa separa nome e numero; sul telefono “Sollecita” è intero.
- [ ] Sul telefono, scorrendo in fondo, il “+” non copre l’ultima scheda.
- [ ] I lavori in corso contano solo “In corso”.
- [ ] Le righe “ultimi preventivi” e “lavori attivi” sono corrette.

### Persistenza

- [ ] Ricarico la pagina dopo l'accesso: i dati restano.
- [ ] Dopo “Esci” il login è pulito e la password è vuota.

### Telefono

- [ ] Layout a 390×844 senza scroll orizzontale.
- [ ] Barra di navigazione in basso visibile.
- [ ] Pulsanti e modali facili da toccare.
- [ ] Il form preventivo è utilizzabile.

### Calendario

- [ ] A 1366 px la vista mese sta nello schermo e i titoli lunghi finiscono con “…”.
- [ ] Nel dettaglio del giorno titolo e lavoro sono separati; sul telefono la riga non esce dallo schermo e i pulsanti sono grandi.

### PWA

- [ ] Il manifest viene caricato.
- [ ] Il service worker si registra (DevTools → Application).
- [ ] L'app è installabile (icona nella barra degli indirizzi o menu browser).
- [ ] Dopo una modifica ai file, la nuova versione arriva (cache aggiornata).

### Cloud e sicurezza

- [ ] Con un account A vedo solo i dati di A.
- [ ] Con un account B vedo solo i dati di B.
- [ ] Senza login l'API non restituisce righe.
- [ ] Le operazioni CRUD funzionano in modalità cloud.
- [ ] La chiave `service_role` non compare da nessuna parte nel repository.

## 5. Test automatico (smoke test)

Il test `tests/smoke.mjs` usa Chrome in modalità headless e il protocollo CDP.
Non installa nulla: usa solo Node e Chrome.

### Avvio

Terminale 1:

```bash
python -m http.server 8765
```

Terminale 2 (Windows):

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
  --headless=new --disable-gpu --remote-debugging-port=9222 `
  --user-data-dir="$env:TEMP\idesk-smoke" about:blank
```

Terminale 3:

```bash
node tests/smoke.mjs
```

Variabili opzionali:

- `IDESK_URL` - indirizzo dell'app (default `http://127.0.0.1:8765/`).
- `IDESK_CDP` - indirizzo CDP (default `http://127.0.0.1:9222`).
- `IDESK_TEST_URL`, `IDESK_TEST_KEY` - indirizzo e chiave pubblica del
  database di prova: attivano la parte cloud. Se mancano, il test locale
  resta uguale e stampa `Parte cloud saltata`. Con una sola variabile, con
  l'indirizzo del database vero o con una chiave `service_role` si ferma
  con errore prima di ogni accesso.

La parte cloud sostituisce indirizzo e chiave solo nel browser del test
(`Page.addScriptToEvaluateOnNewDocument`, senza toccare `js/config.js`),
crea due utenti finti con email e password casuali mai stampate, controlla
registrazione, uscita e nuovo accesso, carica e poi elimina i dati di
esempio segnati con `is_sample`, salva e rilegge dopo ricarica cliente,
preventivo, lavoro e intervento, verifica che l'utente B non veda i dati
di A e alla fine elimina entrambi gli utenti con `delete_my_account()`
anche se un controllo fallisce. Se Supabase rifiuta un dominio finto prova
i successivi domini riservati; non usa mai email vere.

I controlli principali usano un client Supabase finto iniettato nel browser del
test: i dati restano nel `localStorage` del profilo di prova, ma l'app segue lo
stesso percorso del cloud (accesso, `Store`, letture e scritture). Il client
finto viene tolto prima della parte cloud vera.

Il test:

1. pulisce `localStorage` e installa il client Supabase finto;
2. crea un account finto e apre l'app sul percorso cloud simulato;
3. crea cliente, preventivo (2 × 100 + IVA 22%) e lavoro;
4. verifica i totali (200 / 44 / 244);
5. cambia stato al lavoro e accetta il preventivo;
6. controlla il Riepilogo (incassi 244, in attesa 0);
7. ricarica e verifica la persistenza;
8. salva i dati attività e verifica IVA predefinita e prefisso numeri;
9. verifica che la stampa contenga i dati attività (nome, P.IVA e logo);
10. verifica le pagine pubbliche (presentazione, Privacy, Termini);
11. elimina l'account finto, verifica il ritorno al login e i dati svuotati, poi prova l'avviso dei vecchi dati di prova: backup JSON scaricato senza cancellarli e importato dopo un nuovo accesso;
12. apre la finestra di recupero password dal login;
13. verifica checklist primi passi e modalità invito;
14. duplica un preventivo e verifica la bozza copia;
15. apre la scheda cliente e prova le ricerche in Preventivi e Lavori;
16. salva un appartamento a mano e applica un risultato online verificato;
17. collega l'appartamento a preventivo e lavoro e lo vede in stampa;
18. verifica il promemoria dei preventivi inviati da più di 7 giorni;
19. verifica la ricerca indirizzi con i due motori (fetch simulato);
20. verifica la duplicazione di un lavoro;
21. simula uno schermo telefono (375px) e verifica i campi in una colonna;
    Impostazioni sta nello schermo a 390 e 360 px nei tre temi;
22. verifica che l'app usi solo Metro, senza scelta in Impostazioni (Betulla e Noce restano controllati nel codice), il logo Armadio (marchio, scheda Chrome, manifest), la barra del telefono (Oggi, Clienti, “+”, Preventivi, Altro) con la tendina, le azioni rapide del “+” e il tasto indietro (chiude il modulo, poi torna alla schermata prima);
23. verifica il recupero password: stessa password rifiutata con messaggio
    chiaro, password diversa accettata (Supabase simulato);
24. verifica il disegno dell'icona euro nella dashboard;
25. verifica pagamenti: da incassare dopo accettazione, pagamento completo
    registrato dalla finestra, incassi/netto in dashboard;
26. verifica conversione preventivo→lavoro e foto salvata sul lavoro;
27. verifica soldi e magazzino: entrata/spesa collegate, filtro del
    registro, materiale, acquisto con giacenza/costo, utilizzo su un
    lavoro e costo materiali sulla scheda;
28. verifica il sollecito WhatsApp precompilato sul preventivo inviato;
29. verifica il pannello “Prossimi interventi” con la data di domani;
30. verifica il listino: voce creata in Impostazioni e inserita in un
    preventivo (riempie la prima riga vuota);
31. verifica gli interventi: creato dentro il lavoro convertito;
32. verifica il calendario in mese, settimana e giorno, con
    completamento e riapertura di un intervento;
33. verifica menu separati Soldi/Magazzino e la schermata Magazzino;
34. verifica gli incrementi dei campi quantità (scatti di 1, importi a
    centesimi);
35. verifica le etichette cliente (Senza cliente vs Cliente eliminato);
36. verifica l'eliminazione bloccata di un cliente con lavori collegati;
37. verifica l'importazione di un backup simulato (conferma richiesta e
    collegamenti rimappati su clienti, preventivi, lavori, interventi,
    materiali, movimenti, entrate e listino);
38. verifica gli importi con il punto delle migliaia (`1.000,00 €`,
    `27.577,20 €`, `0,00 €`, `-5,00 €`);
39. verifica il promemoria preventivi a 360 px (nome e numero separati,
    “Sollecita” intero);
40. verifica a 390×844 che scorrendo in fondo il “+” non copra le schede;
41. verifica il calendario mese a 1366 px: sette colonne dentro lo schermo
    e titoli lunghi accorciati con “…”.
42. verifica il dettaglio del giorno del calendario: titolo e lavoro
    separati e, a 360 px, riga nello schermo con pulsanti alti almeno 44 px.
43. verifica che `js/config.js` contenga solo il database vero, senza
    indirizzi o chiavi di prova né la chiave `service_role`.
44. controlla il flusso GitHub: il lavoro `smoke` riceve i due segreti del
    database di prova, `concurrency` mette i test in coda e su `main` la
    parte cloud saltata vale come errore.
45. passo 0.3 — dati di esempio: account vuoto con invito in Oggi e
    pannello in Impostazioni; caricamento di 120 righe tutte con
    `is_sample = true` e collegamenti risolti (8 clienti, 11 immobili,
    12 preventivi, 9 lavori, 26 interventi, 13 soldi, 8 materiali,
    18 movimenti, 8 voci listino); backup JSON e CSV con il segno di
    esempio; eliminazione con conferma che lascia intatti i dati veri,
    compreso un dato vero collegato a un esempio; importazione che
    conserva `is_sample`.
46. passo 0.4: 30 righe per tabella senza che ne sparisca una, al massimo 2
    richieste per salvataggio, elenchi uguali al database dopo modifiche ed
    eliminazioni, errore simulato con dati invariati e modulo aperto, tasto
    indietro con dati nuovi, «Aggiorna i dati», importazione a gruppi.
47. passo 0.5: nessun codice di ripiego, caricamento in 9 richieste, un solo
    tentativo per salvataggio; caricamento interrotto con dati conservati.
48. parte cloud (solo con `IDESK_TEST_URL` e `IDESK_TEST_KEY`): database di
    prova usato dal browser; utente A registrato, uscita e nuovo accesso;
    dati di esempio caricati con `is_sample` ed eliminati senza residui;
    cliente, preventivo, lavoro e intervento salvati e riletti dopo la
    ricarica; utente B registrato e senza i dati di A; nessun utente finto
    rimasto nel database di prova (`delete_my_account()`).

Esce con codice 1 se un controllo fallisce. Totale attuale: 150 controlli
in locale; con la parte cloud attiva sono 167. Senza le due variabili di
prova stampa «Parte cloud saltata» e non la conta come superata. Gira
anche in automatico su GitHub a ogni push/PR (job «Test automatico
(Chrome)» in [`checks.yml`](../.github/workflows/checks.yml): server
locale + Chrome headless sul runner, stesso comando `node tests/smoke.mjs`).
Su GitHub il lavoro `smoke` riceve i due segreti del database di prova; se
sulla `main` la parte cloud viene saltata il controllo è un errore, e
`concurrency` mette i run in coda (un solo test alla volta).

## 6. Test su GitHub Pages

Dopo il push:

1. Attendi che il build di GitHub Pages sia `built`.
2. Apri il sito online.
3. Ripeti almeno: login, creazione cliente, preventivo, stampa, vista mobile.
4. Se hai cambiato il service worker, verifica che la cache sia la nuova.

## 7. Definition of Done

Una modifica è finita solo quando ha superato **tutto** il passo 5 di
[`AGENTS.md`](../AGENTS.md) e la lista di autocontrollo di
[`CONTRIBUTING.md`](../CONTRIBUTING.md) §6. In sintesi:

- [ ] `node --check` passa su tutti i file JS;
- [ ] smoke test al 100%, **con un controllo nuovo** per questa modifica (TST-2);
- [ ] funziona in cloud (PC e telefono), se tocca i dati;
- [ ] foto controllate a 1366×800, 390×844 e 360×740 (se si vede) (TST-4);
- [ ] provata con tanti dati se tocca liste, ricerche o riepilogo (TST-3);
- [ ] documenti aggiornati secondo `CONTRIBUTING.md` §7;
- [ ] commit chiaro; se pubblicato, CI verde e sito verificato (PUB-2).

## 8. Controlli di velocità

Da fare quando si toccano caricamento, salvataggi, liste o ricerche
(obiettivi in [`STANDARD.md`](STANDARD.md) §0):

1. Chrome → DevTools → scheda **Network**: rete "Slow 4G"; scheda
   **Performance**: CPU rallentata 4×.
2. Ricarica l'app: misura il tempo fino alla schermata usabile (≤ 3 s).
3. Salva un cliente: conta le richieste verso `supabase.co` (≤ 2) e il
   tempo fino alla conferma (≤ 1 s).
4. Scrivi nella ricerca clienti: nessun blocco percepibile.
5. Scrivi i numeri ottenuti nel diario.
