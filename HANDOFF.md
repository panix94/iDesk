# HANDOFF — iDesk

> Fotografia del progetto per riprendere il lavoro con poco contesto.
> **Ultimo aggiornamento:** 15 dicembre 2026

## Come riprendere

1. Leggi questo file.
2. Leggi le **ultime 2 voci** di [`DIARIO.md`](DIARIO.md).
3. Apri solo i file che servono davvero al compito.

---

## In una frase

iDesk è una **PWA per artigiani**: clienti, preventivi con IVA e stampa,
lavori e riepilogo. È online su GitHub Pages ed è collegata a Supabase.

## Stato attuale

- **Sito online:** https://panix94.github.io/iDesk/
- **Repository:** https://github.com/panix94/iDesk (pubblico)
- **Database:** progetto Supabase `brnmxombgeaxcdtubfcr`
- **Collegamento database:** fisso in `js/config.js`; nessun pulsante nell'app per cambiarlo
- **Ultimo intervento sull'app:** commit `bb5f126` — configurazione Supabase bloccata (solo amministratore). I documenti di lavoro non modificano l'app.
- **Bug noti:** nessuno

### Cosa funziona

- Login con email e password; creazione account con Supabase Auth
- **Prova locale** senza account (dati solo su quel dispositivo)
- **Clienti:** ricerca, telefono cliccabile (Chiama/WhatsApp), indirizzo, note, modifica, elimina
- **Preventivi:** righe con descrizione/quantità/prezzo/IVA, totali automatici,
  stati Bozza/Inviato/Accettato/Rifiutato, stampa o PDF
- **Lavori:** collegati al cliente, stato di avanzamento, note
- **Riepilogo:** incassi da preventivi accettati, preventivi in attesa, lavori in corso
- **Impostazioni:** nome attività, installazione app, esci
- **PWA installabile** su PC e telefono (manifest + service worker)
- **Sicurezza:** regole RLS; ogni account vede e modifica solo i propri dati

### Cosa non è stato verificato

- Primo accesso reale dell'artigiano su PC e telefono (dipende dal suo account)
- Eventuale disattivazione delle registrazioni su Supabase

## Prossimi passi possibili

1. Confermare l'accesso reale dell'utente su PC e telefono.
2. Se l'app deve essere solo sua: disattivare la creazione di nuovi account in Supabase.
3. Concordare eventuali miglioramenti futuri (backup, numerazione automatica, ecc.).

## File importanti

```
index.html            schermate e struttura
css/style.css         grafica responsive e stampa
js/app.js             logica completa (clienti, preventivi, lavori, login)
js/config.js          URL + chiave pubblica Supabase (unico punto da modificare)
supabase/schema.sql   tabelle + regole di sicurezza RLS
service-worker.js     cache offline (versione attuale: idesk-v3)
manifest.json         installazione PWA
README.md             istruzioni per l'utente
AGENTS.md             regole di lavoro
DIARIO.md             cronologia delle sessioni
```

## Come provare

- **In locale:** apri `index.html`, oppure dalla cartella lancia
  `python -m http.server 8765` e apri http://127.0.0.1:8765/
- **Prova locale:** premi “Prova locale (senza account)”.
- **Cloud:** accedi con l'account dell'artigiano.
- **Controllo sintassi:** `node --check js/app.js`
- **Pubblicazione:** commit + push su `main`; attendere GitHub Pages e verificare il sito.

## Decisioni e vincoli

- Solo **HTML, CSS e JavaScript**, Supabase via CDN, nessun sistema di build.
- Deve funzionare su **GitHub Pages** con percorsi relativi.
- **PC:** menu laterale. **Telefono:** barra in basso e pulsanti grandi.
- La configurazione del database si cambia **solo** in `js/config.js`.
- Usare solo la **chiave pubblica**; mai la chiave segreta (`service_role`).
- `HANDOFF.md` e `DIARIO.md` sono pubblici: **niente password o dati personali**.

## Domande aperte

- L'artigiano vuole impedire la creazione di nuovi account?
- Ci sono altri miglioramenti da fare dopo il primo uso reale?
