# Piano prodotto — iDesk

> **A cosa serve:** trasformare iDesk da app personale a prodotto vendibile.
> **Decisioni già prese:** cliente = artigiani; modello = abbonamento mensile.
> **Ultimo aggiornamento:** 15 dicembre 2026
> **Stato:** bozza da validare con 3-5 artigiani prima di costruire.

## 1. In una frase

iDesk è il programma semplice per l'artigiano autonomo: crea un preventivo
professionale dal telefono in pochi minuti e tiene in ordine clienti e lavori.

## 2. Il cliente

**Chi è**
- Artigiano autonomo o micro-impresa (1-3 persone), in Italia.
- Mestieri: idraulico, elettricista, falegname, serramentista, imbianchino,
  muratore, installatore.
- Usa lo smartphone tutto il giorno; il PC lo usa poco.
- Oggi gestisce tutto con carta, WhatsApp, Excel e memoria.
- Non vuole un programma complicato e non ha tempo per la formazione.

**Chi non è (per ora)**
- Aziende strutturate con ufficio e più reparti.
- Chi cerca magazzino, contabilità o gestione dipendenti.
- Chi vuole fatturare elettronicamente tutto dall'app.

## 3. Il problema e la promessa

**Problema:** il preventivo è il momento in cui si vince o si perde il lavoro.
Farlo con carta o Excel richiede tempo, capita di sbagliare i conti e il
documento sembra poco professionale. I lavori e le promesse finiscono in
messaggi sparsi.

**Promessa:** dal telefono, in pochi minuti:
1. scegli il cliente;
2. aggiungi le voci con IVA;
3. stampi o salvi in PDF un preventivo con il tuo logo;
4. sai sempre cosa è in attesa, accettato o da fare.

**Perché scegliere iDesk** (posizionamento)
- Più semplice di un programma gestionale completo.
- Più ordinato di carta e WhatsApp.
- Pensato per il telefono, non per l'ufficio.
- Assistenza in italiano e configurazione fatta insieme.
- Prezzo chiaro, senza contratti lunghi.

## 4. L'offerta (versione 1)

La versione 1 è quella che vendiamo: alcune cose ci sono già, altre sono nella
Tappa 1 (vedi punto 7).

**Include**
- Clienti: rubrica con ricerca, scheda completa per cliente, telefono,
  WhatsApp, indirizzo, note.
- Appartamenti: più immobili per cliente, cercati online e verificati,
  collegabili a preventivi e lavori.
- Preventivi: righe, quantità, prezzo, IVA, totali automatici, stati,
  duplicazione in un tocco e ricerca.
- Stampa/PDF con logo e dati fiscali dell'attività.
- Numerazione preventivi per account.
- Lavori: stato, note, cliente collegato.
- Riepilogo: incassi, preventivi in attesa, lavori in corso.
- Profilo attività: nome, logo, indirizzo, P.IVA, telefono, email.
- Dati su PC e telefono, app installabile.
- Export dei dati.
- Backup e assistenza via email/WhatsApp.

**Non include (per ora)**
- Fatturazione elettronica e contabilità.
- Magazzino e acquisti.
- Più utenti per la stessa attività (più persone).
- App sugli store (valutata per dopo, in particolare Android: vedi §15).
- Integrazioni con commercialisti o altri programmi.
- Funzioni "intelligenza artificiale".

**Perché questi limiti:** ogni funzione in più va mantenuta, testata e spiegata.
Meglio essere ottimi su poche cose che mediocri su molte.

## 5. Prezzo (ipotesi da validare)

| Voce | Ipotesi |
|---|---|
| Piano unico | **24 € al mese + IVA** |
| Prova | **30 giorni gratuiti**, senza carta nei primi tempi |
| Annuale | **240 € + IVA** (due mesi gratis) |
| Offerta fondatori | primi 10: **14 €/mese + IVA per 12 mesi**, poi 24 €/mese, in cambio di feedback e testimonianza |
| Disdetta | quando vuoi, senza penali |
| Costi di attivazione | nessuno; avvio guidato incluso nei primi 20 |

**Perché:** 24 € al mese sono meno di un preventivo perso. Un piano unico è
facile da spiegare e da vendere; le varianti si aggiungono solo se i clienti
le chiedono.

**Da verificare con le interviste:** chiedere quanto pagano oggi, cosa usano e
se 19 / 24 / 29 € al mese sembrano giusti. Non decidere il prezzo definitivo
prima di aver parlato con almeno 5 artigiani.

**Soglia di sostenibilità:** con 4 clienti a 24 € si coprono dominio, email,
database e strumenti; da lì in poi il prodotto si mantiene.

## 6. Cosa manca all'app

| Area | Oggi | Serve per vendere | Priorità |
|---|---|---|---|
| Account | login, creazione account, recupero password | cancellazione da attivare con la migrazione SQL; conferma email da verificare | Alta |
| Profilo attività | dati completi e logo, sincronizzati | — | Alta |
| Appartamenti | presenti in scheda cliente con ricerca online (OpenStreetMap), collegabili a preventivi e lavori | — | Alta |
| Preventivi | funzionano, logo e dati fiscali nel PDF, prefisso numeri, duplicabili e ricercabili | validità e condizioni nel documento | Alta |
| Dati | export JSON/CSV disponibile | backup automatico del database | Alta |
| Registrazioni | aperte a tutti; interruttore “solo su invito” pronto nel codice (default aperto) | inviti o prova controllata per i primi clienti | Media |
| Pagamenti | nessuno; app gratuita senza scadenza (contatore di prova pronto ma spento) | stato piano/abbonamento, incassi manuali, poi automatici | Media |
| Legale | pagine Privacy e Termini presenti (bozze con campi da completare) | completamento campi e revisione professionale | Alta |
| Supporto | pagina Guida/Aiuto presente | email/WhatsApp veri, video brevi | Media |
| Qualità | smoke test locale | test con due account, ambiente di prova, monitoraggio errori | Media |
| Branding | nome iDesk | dominio (indirizzo del sito) ed email professionali, verifica del marchio | Media |

**Nota tecnica:** la separazione dei dati per account c'è già: è la regola del
database che impedisce a un cliente di vedere i dati di un altro. È il
vantaggio più grande: non va ricostruita.

## 7. Le tre tappe

### Tappa 1 — Prodotto presentabile (obiettivo: 3-5 persone che provano l'app)

Cosa faccio:
- profilo attività completo nel cloud (logo e dati fiscali);
- recupero password e cancellazione account;
- export dei dati e procedura di backup;
- logo e dati fiscali nei preventivi, numerazione per account;
- pagine privacy e termini (bozze da far validare);
- pagina pubblica con presentazione, demo e contatti;
- test con due account separati.

**Criterio di successo:** 3-5 artigiani provano l'app e creano almeno un preventivo.

### Tappa 2 — Primi clienti paganti (obiettivo: 3 abbonati)

Cosa faccio:
- prova a tempo e controllo dello stato del piano;
- incassi e fatture (all'inizio anche manuali);
- avvio guidato e materiale di aiuto;
- offerta fondatori e raccolta feedback/testimonianze;
- monitoraggio errori e backup verificato.

**Criterio di successo:** 3 persone pagano davvero, non solo dicono "bello".

### Tappa 3 — Automazione (obiettivo: crescere senza lavoro manuale)

Cosa faccio:
- abbonamenti automatici (Stripe o simile);
- registrazione da soli (il cliente si iscrive senza il tuo intervento);
- pannello per gestire clienti e piani;
- funzioni richieste dai clienti paganti;
- multi-utente solo se serve davvero.

**Criterio di successo:** un nuovo cliente parte da solo e paga online.

## 8. Come trovare i primi clienti

- La tua rete: fornitori, colleghi, clienti soddisfatti.
- Associazioni di categoria e gruppi locali di artigiani.
- Gruppi Facebook/WhatsApp di mestiere (con rispetto delle regole).
- Demo di 15 minuti, di persona o in videochiamata.
- Un video breve: "dal preventivo alla stampa in 2 minuti".
- Passaparola: un mese gratis per ogni cliente presentato (da valutare).

**Regola:** niente pubblicità a pagamento finché non ci sono 10 clienti paganti.
Prima si valida con le persone, poi si spende.

## 9. Numeri da tenere d'occhio

| Numero | Obiettivo iniziale | Perché |
|---|---|---|
| Artigiani in prova | 5 | Hanno creato almeno un preventivo in 7 giorni |
| Clienti paganti | 3 entro 60 giorni | La disponibilità a pagare è la prova vera |
| Tempo al primo preventivo | meno di 24 ore | Se non lo usano subito, non lo useranno |
| Clienti attivi dopo 3 mesi | almeno 80% | Misura se il prodotto serve |
| Richieste di assistenza | meno di 1 a settimana per cliente | Se sono troppe, l'app è troppo complicata |
| Abbandoni | meno del 5% al mese | Un abbandono alto brucia la crescita |

## 10. Rischi e protezioni

| Rischio | Protezione |
|---|---|
| L'artigiano non paga | Offerta fondatori, avvio guidato, prova concreta |
| Poca dimestichezza digitale | Interfaccia semplice, video brevi, configurazione insieme |
| Perdita di dati | Backup automatici, export, test, ambiente di prova |
| Dati personali e privacy | Privacy, termini, cancellazione, dati in Europa, accordo con Supabase |
| Supporto troppo pesante | FAQ, video, orari chiari, una sola persona responsabile |
| Concorrenza | Nicchia artigiani, semplicità, assistenza italiana |
| Tempo del fondatore | Tappe piccole, niente funzioni fuori lista |

## 11. Legale, tasse e costi

**Da fare prima dei primi soldi**
- Privacy policy, termini di servizio e cookie policy (solo se usi cookie o
  statistiche di visita).
- Accordo sul trattamento dei dati con Supabase (DPA, cioè l'accordo sulla
  protezione dei dati).
- Procedura di cancellazione account e export dati.
- Verifica che il progetto Supabase sia in Europa.
- Fatturazione delle vendite: senti il commercialista; all'inizio puoi incassare
  con bonifico e fattura, poi passare a un servizio automatico che gestisce
  anche l'IVA (Stripe, Lemon Squeezy o simili).

**Costi indicativi**

| Voce | Costo |
|---|---|
| Dominio | 10-20 € all'anno |
| Email professionale | 5-10 € al mese |
| Supabase Pro (backup e affidabilità) | circa 25 $ (23 €) al mese |
| Server pagato (alternativa futura, vedi §15) | circa 5-15 € al mese |
| Monitoraggio errori | gratuito all'inizio |
| Legale (modelli o professionista) | 300-800 € una volta |
| Commissioni pagamenti | circa 1,5% + 0,25 € per transazione |

**Punto di pareggio:** circa 4 clienti a 24 € coprono gli strumenti; con un
server pagato in più, circa 5.

## 12. Intervista di validazione (15 minuti)

Da fare con 5 artigiani prima di costruire la Tappa 1.

> **Nota (15 dicembre 2026):** per scelta dell'utente queste interviste **non si
> faranno ora**. Lo schema resta utile per dopo i primi clienti; nel frattempo
> si prosegue con la Tappa 1 e si raccoglie feedback dai primi utilizzatori.

1. Come fai oggi i preventivi? Carta, Excel, WhatsApp, altro?
2. Quanto tempo ci metti? Cosa ti fa perdere più tempo?
3. Ti è mai capitato di perdere un lavoro per un preventivo in ritardo?
4. Quanto spendi oggi per software o strumenti per gestire clienti e lavori?
5. Se ti facessi provare iDesk e funzionasse bene, quanto saresti disposto a
   pagare al mese? (19 / 24 / 29 / 39 €)
6. Mi dai 15 minuti per fartelo provare e dirmi cosa manca?

**Come leggere le risposte:** non contano i complimenti, contano:
- ha un problema vero e lo racconta con un esempio;
- userebbe l'app questa settimana;
- accetta di provarla;
- dice un prezzo senza evitare la domanda.

## 13. Decisioni aperte

- Nome definitivo e dominio (verificare disponibilità e marchio).
- Prezzo definitivo (ipotesi attuale 24 €/mese; da rivedere dopo i primi clienti).
- Chi risponde all'assistenza e con quali orari.
- Budget per legale, dominio, email, server e strumenti.
- Quando attivare il server pagato e quando pubblicare l'app Android (§15).

## 14. Prossime azioni

1. Completare la chiusura amministrativa della Tappa 1: migrazione
   cancellazione account, campi Privacy/Termini, email di assistenza e dominio.
2. Aprire i primi account di prova e raccogliere feedback reali.
3. Rivedere prezzo e funzioni in base ai primi utilizzatori.
4. Valutare server pagato e app Android secondo il §15.
5. Aggiornare [`HANDOFF.md`](HANDOFF.md) e [`DIARIO.md`](DIARIO.md) a ogni tappa.

## 15. Infrastruttura futura: server pagato e app Android

> Direzione decisa dall'utente il 15 dicembre 2026, **dopo** i primi clienti.
> Non va fatta prima: prima servono persone che usano e pagano l'app.

### Server pagato (un computer sempre acceso, più veloce e sicuro)

Oggi i dati vivono su **Supabase** (servizio già pronto) e il sito su
**GitHub Pages** (solo pagine pubbliche, nessun dato). Un server pagato
significa spostare database e servizi su una macchina dedicata
(il cosiddetto **VPS**: un computer virtuale che resta acceso sempre).

- **Vantaggi:** più controllo, costi prevedibili, velocità vicina ai clienti.
- **Svantaggi:** aggiornamenti, backup e sicurezza diventano responsabilità
  nostra.
- **Consiglio:** partire con il piano a pagamento di Supabase (backup inclusi);
  passare al server dedicato solo quando utenti e costi lo giustificano.
  Il passaggio è possibile perché tabelle e regole sono già documentate in
  [`supabase/schema.sql`](supabase/schema.sql).
- **Quando:** dopo i primi clienti paganti, oppure se Supabase diventa troppo
  costoso o lento.

### App Android senza riscrivere tutto

Esistono strumenti (per esempio **Capacitor** o **PWABuilder**) che
“incapsulano” la nostra app web in un pacchetto Android: stessa interfaccia,
stessi file, nessuna riscrittura. È quello che l'utente intendeva con
“simulare app”: in concreto è una **app vera** sullo store, che mostra le
nostre pagine.

- **Vantaggi:** icona sullo store, aggiornamenti semplici, un solo codice da
  mantenere per web e telefono.
- **Serve:** account sviluppatore Google (circa 25 $ una volta sola), pagina
  privacy pubblica, controlli dello store.
- **Quando:** dopo che la versione web è usata ogni giorno dai primi clienti.
  Prima lo store, poi (eventualmente) iPhone.
- **Regola di preparazione:** tenere percorsi relativi, configurazione in un
  solo file e nessuna dipendenza dal singolo browser. iDesk è già così.
