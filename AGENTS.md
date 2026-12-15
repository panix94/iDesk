# AGENTS.md — Regole per lavorare sul progetto iDesk

Queste regole valgono per tutte le sessioni di lavoro su questo progetto.
Vanno lette e rispettate prima di qualsiasi modifica.

## 1. Linguaggio semplice

L'utente **non è un programmatore**.
- Parla sempre in **italiano semplice, chiaro e senza gergo tecnico difficile**.
- Se serve usare un termine tecnico, spiegalo subito con parole comuni.
- Evita paroloni inutili: meglio "salvare i dati online" che "persistenza su backend".

## 2. Spiegare prima di agire

Prima di creare file o eseguire azioni:
- Spiega **brevemente in parole semplici cosa stai per fare**.
- Spiega **a cosa serve** e che effetto avrà per l'utente.
- Solo dopo procedi con l'azione.

## 3. iDesk è una Web App installabile (PWA)

Progetta "iDesk" come una **Web App installabile (PWA)** con `manifest.json`, ottimizzata per due schermi:

- **PC / schermo grande**: layout con **menu laterale** (sidebar) per navigare tra le sezioni.
- **Smartphone**: layout con **barra di navigazione in basso** e **pulsanti grandi, facili da toccare**.
- Deve funzionare bene in entrambi i casi, adattandosi automaticamente alla dimensione dello schermo.

## 4. Tecnologie semplici e pubblicabili su GitHub Pages

Usa **solo HTML, CSS e JavaScript semplici**:
- Collega la libreria **Supabase tramite CDN** direttamente nel file HTML (nessuna installazione complicata sul PC).
- Niente sistemi di build, niente comandi da terminale per far funzionare l'app.
- L'app deve poter essere **pubblicata direttamente su GitHub Pages**: basta caricare i file nel repository.

## 5. Metodo di lavoro: poco contesto, handoff e diario

### All'inizio di ogni sessione

1. Leggi `HANDOFF.md`: è la fotografia del progetto.
2. Leggi le **ultime 2 voci** di `DIARIO.md`.
3. Apri solo i file utili al compito. Usa la ricerca invece di leggere file interi.
4. Se il compito è diverso da quello indicato nell'handoff, chiedi conferma prima di procedere.

### Durante il lavoro

- Un obiettivo per volta, con modifiche piccole e mirate.
- Spiega prima cosa fai e a cosa serve (regola 2).
- Verifica con prove pratiche prima di dire “fatto”.
- Non inserire mai password, chiavi segrete o dati personali in `HANDOFF.md` e `DIARIO.md`.

### Alla fine della sessione (o prima di un handoff)

1. Aggiungi una voce in fondo a `DIARIO.md`: data, obiettivo, cosa hai fatto, test, problemi, prossimi passi.
2. Aggiorna `HANDOFF.md` sostituendo lo stato vecchio con quello nuovo, senza allungarlo troppo.
3. Se la modifica cambia il comportamento, aggiorna `CHANGELOG.md` e i documenti indicati in `CONTRIBUTING.md`.
4. Se hai pubblicato, verifica il sito online e scrivilo nel diario.
5. Salva con un commit dal messaggio chiaro.

### Quando fare handoff

- Fine di una sessione o cambio di argomento.
- Chat molto lunga o contesto quasi pieno.
- **Quando il contesto arriva a circa 300.000:** fare handoff completo —
  aggiornare `HANDOFF.md` e `DIARIO.md`, salvare con commit (e push se serve),
  avvisare l'utente in una riga e ripartire con una chat nuova.
- Prima di un intervento rischioso.

Un handoff significa: aggiornare `HANDOFF.md` e `DIARIO.md`, poi ripartire in una chat nuova.

### Pubblicazione

- Fai un commit a ogni modifica completata e verificata, con un messaggio chiaro.
- Carica su GitHub (push) quando l'utente lo chiede o quando la pubblicazione fa parte del compito.
- Dopo il push, aspetta che GitHub Pages finisca e controlla che il sito risponda.

---

## Promemoria rapido per l'agente

1. Parlo italiano semplice.
2. Spiego cosa sto per fare e a cosa serve, poi agisco.
3. Costruisco iDesk come PWA: menu laterale su PC, barra in basso e pulsanti grandi su smartphone.
4. Uso HTML + CSS + JS puri, Supabase via CDN, pronto per GitHub Pages.
5. Leggo `HANDOFF.md` e le ultime voci del diario prima di iniziare.
6. Aggiorno diario e handoff a fine sessione.
7. Cerco solo le informazioni che servono: non rileggo tutto il progetto.
8. A circa 300k di contesto faccio handoff (diario + handoff + commit) e ripartiamo puliti con una chat nuova.
