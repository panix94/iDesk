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

---

## Promemoria rapido per l'agente

1. Parlo italiano semplice.
2. Spiego cosa sto per fare e a cosa serve, poi agisco.
3. Costruisco iDesk come PWA: menu laterale su PC, barra in basso e pulsanti grandi su smartphone.
4. Uso HTML + CSS + JS puri, Supabase via CDN, pronto per GitHub Pages.
