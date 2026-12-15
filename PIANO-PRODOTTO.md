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
- Clienti: rubrica con ricerca, telefono, WhatsApp, indirizzo, note.
- Preventivi: righe, quantità, prezzo, IVA, totali automatici, stati.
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
- App store iOS/Android.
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
| Account | login e creazione account | recupero password, conferma email, cancellazione account | Alta |
| Profilo attività | solo il nome, sincronizzato | logo, indirizzo, P.IVA, telefono, email, IVA predefinita | Alta |
| Preventivi | funzionano e si stampano | logo e dati fiscali nel PDF, numerazione per account, validità e condizioni | Alta |
| Dati | nessun export | export dei dati in file apribili con Excel, backup documentato | Alta |
| Registrazioni | aperte a tutti | inviti o prova controllata per i primi clienti | Media |
| Pagamenti | nessuno | stato piano/abbonamento, incassi manuali, poi automatici | Media |
| Legale | nessuna pagina | privacy, termini, cookie (solo se servono), cancellazione dati | Alta |
| Supporto | nessuno | email/WhatsApp, FAQ, video brevi | Media |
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
| Monitoraggio errori | gratuito all'inizio |
| Legale (modelli o professionista) | 300-800 € una volta |
| Commissioni pagamenti | circa 1,5% + 0,25 € per transazione |

**Punto di pareggio:** circa 4 clienti a 24 € coprono gli strumenti.

## 12. Intervista di validazione (15 minuti)

Da fare con 5 artigiani prima di costruire la Tappa 1.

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
- Prezzo definitivo dopo le interviste.
- Chi risponde all'assistenza e con quali orari.
- Budget per legale, dominio, email e strumenti.
- Data di inizio della Tappa 1.

## 14. Prossime azioni

1. Leggere questo piano e correggere ciò che non convince.
2. Fare 5 interviste usando lo schema del punto 12.
3. Aggiornare prezzo e funzioni in base alle risposte.
4. Aprire la Tappa 1 con le funzioni "Alta" del punto 6.
5. Aggiornare [`HANDOFF.md`](HANDOFF.md) e [`DIARIO.md`](DIARIO.md) a ogni tappa.
