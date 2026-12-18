## 18 dicembre 2026 | Passo grafico 4 — finiture dei temi: raggi tokenizzati, angoli squadrati Metro, linguetta attiva visibile | Cache idesk-v45 | Smoke 119/119 | Commit locale senza push

**Obiettivo:** Togliere dal riquadro giallo dei preventivi da sollecitare la frase “Inviati da più di 7 giorni: vale la pena richiamare il cliente.” e ridurre l'altezza occupata nella home Oggi.

**Cosa è stato fatto:**
- js/home.js: rimosso il paragrafo `.reminder-sub`; ogni riga ora ha nome cliente e importo sulla prima riga, numero/data/giorni e pulsanti Sollecita/Apri sulla seconda; “14 giorni fa” resta unito su una riga.
- css/style.css: riquadro con spaziature ridotte (padding 14×16 su PC, 12×14 su telefono), riga compatta a due colonne (nome/importo, meta/pulsanti), padding riga ridotto; mantenuti i pulsanti alti almeno 44 px sul telefono.
- css/home.css e css/theme.css: rimossa la regola della vecchia frase; testata del riquadro più aderente al contenuto anche nel tema Betulla.
- service-worker.js: cache portata a `idesk-v44`.
- tests/smoke.mjs: controllo di impaginazione aggiornato alla nuova struttura a due righe e nuovo controllo che verifica frase tolta e riquadro compatto (sotto 170 px di altezza a 360 px).

**Verifiche effettuate:**
- `node --check` su js/home.js e tests/smoke.mjs: passano.
- Smoke test: **116/116** controlli superati (prima 115/115). Nota TST-5: il controllo della riga promemoria è stato aggiornato di proposito alla nuova struttura compatta e ne è stato aggiunto uno nuovo su frase e altezza.
- Foto visive con dati inventati importati nei tre temi (Betulla, Metro, Noce), PC 1366×800, telefono 390×844 e 360×740, con uno e tre promemoria: nessun taglio o sbordamento, testi leggibili, contrasto ok in Noce, pulsanti interi e alti 44 px.
- Altezze misurate (un preventivo): telefono 360/390 da 235/233 a 129/125 px; PC da 211/189 a 127/123 px. Con tre preventivi a 360 px: da 474 a 315 px (Betulla) e 311 px (Noce).
- Prova locale verificata in Chrome; cloud non toccato (solo interfaccia), niente push.

**Risultato:**
- Riquadro “Da sollecitare” più basso e senza la frase esplicativa; cache reale `idesk-v44`; commit locale pronto.

**Passo grafico 4 — finiture dei temi (18 dicembre 2026):**
- Aggiunte variabili `--radius-sm` a tutti e tre i temi: Betulla 10px, Metro 4px, Noce 12px
- Modificato Metro `--radius` da 8px a 6px (corrispondente al modello `--r-lg`)
- Aggiunta Metro `.side-nav { margin-left: -16px; padding-left: 16px; }` per rendere visibile la linguetta gialla attiva sotto overflow-y: auto
- Aggiunto Metro `.panel h3 { font-size: 1.1875rem }` (19px) per titoli pannello più marcati
- Tokenizzato tutti i raggi degli angoli hardcoded in `css/style.css` e `css/home.css` usando `var(--radius)` per contenitori grandi (modal, bottom-sheet, quick-menu, auth-box, lines-box, tab, pill, steps, toast, job, photo, calendar cells, tabs, sheet-items, quick-menu) e `var(--radius-sm)` per bottoni, inputs, controlli, .nav-item, .theme-choice, calendar cells, tabs, toast, qa-item, sheet-item buttons, bottom-nav button, bottom-sheet
- Aggiunto `--radius-sm` a `css/theme.css` per tutti e tre i temi (Betulla 10px, Metro 4px, Noce 12px)
- Bump `CACHE_NAME` da `idesk-v44` a `idesk-v45` in `service-worker.js`
- Aggiunti controlli smoke test per angoli e linguetta Metro (TST-4): raggio 14/10 per Betulla, 6/4 per Metro, 20/12 per Noce; verifica Metro marker visibile e side-nav fix
- Smoke test: **119/119** controlli superati
- Foto visive verificate su PC 1366×800 e telefono 390×844/360×740 in tutti e tre i temi: angoli coerenti, linguetta Metro visibile, nessuna sovrapposizione, pulsanti ≥44px, contrasto ok in tutti i temi
- Prova locale verificata in Chrome; cloud non toccato (solo interfaccia), niente push.

**Verifiche effettuate:**
- `node --check` su tutti i file JS/test toccati: passano.
- Smoke test: **119/119** controlli superati. Nota TST-5: nuovi controlli per angoli e linguetta Metro aggiunti di proposito.
- Foto visive su PC 1366×800 e telefono 390×844/360×740 in tutti e tre i temi: angoli coerenti con variabili, linguetta Metro gialla visibile sotto side-nav, nessuna sovrapposizione, pulsanti ≥44px, contrasto ok in tutti i temi.
- Prova locale verificata in Chrome; cloud non toccato (solo interfaccia), niente push.

**Risultato:**
- Riquadro “Da sollecitare” più basso e senza frase esplicativa; cache reale `idesk-v44`; commit locale pronto.
- Temi rifiniti: raggi tokenizzati, angoli squadrati Metro, linguetta attiva visibile; tutti e tre i temi coerenti.

**Prossimo passo:** Nessuno in locale. Pubblicazione online solo su richiesta utente.


## 18 dicembre 2026 | Passo grafico 3: Clienti come rubrica alfabetica, azioni al tocco, eliminazione nella scheda | Cache idesk-v43 | Smoke 115/115 | Commit locale senza push

**Obiettivo:** Trasformare l'elenco clienti in una rubrica alfabetica: tocca un nome per aprire Chiama, WhatsApp e Apri la scheda; modifica ed eliminazione solo dentro la scheda cliente; eliminazione bloccata con spiegazione se ci sono preventivi o lavori collegati.

**Cosa è stato fatto:**
- js/utils.js: nuovo stato `openClientId` (un solo nome aperto nella rubrica).
- js/render.js: `clientLinkParts()` per conteggi e blocco eliminazione condivisi; `clientBookItem()` per la riga della rubrica (avatar con iniziale, nome, recapito, etichetta preventivi/lavori, azioni Chiama/WhatsApp/Apri la scheda); `renderClients()` ordina e raggruppa per lettera con `normalizeText` (non lettere sotto `#`), mostra stato vuoto con ricerca; `renderClientDetail()` aggiunge il riquadro "Eliminazione" in fondo con nota e pulsante bloccato quando ci sono collegamenti; `showView(name, keepHistory)`.
- js/actions.js: `toggle-client` apre/chiude una riga e la porta in vista sul telefono; `open-client` apre la scheda; `delete-client` usa `clientLinkParts()`, pulisce `openClientId`/`selectedClientId` e dopo l'eliminazione dalla scheda torna alla rubrica senza duplicare la storia indietro.
- index.html: sottotitolo della rubrica e contenitore `#clients-list.client-book`.
- css/style.css e css/theme.css: stili della rubrica e del riquadro eliminazione, rimosse le vecchie schede cliente; tema Noce senza bordi sulla rubrica.
- service-worker.js: cache portata a `idesk-v43` (il commit del passo 2 `667dd64` l'aveva lasciata a `idesk-v42`).
- aiuto.html: istruzioni aggiornate per rubrica, modifica nella scheda ed eliminazione in fondo alla scheda.
- tests/smoke.mjs: nuovi controlli su rubrica chiusa/aperta, un solo nome aperto, lettere e ordine alfabetico, etichette, ricerca e stato vuoto; controlli su eliminazione bloccata (lavori e soli preventivi) spostati nella scheda e ritorno alla rubrica dopo l'eliminazione.

**Verifiche effettuate:**
- `node --check` su js/utils.js, js/render.js, js/actions.js, service-worker.js e tests/smoke.mjs: tutti passano.
- Smoke test: **115/115** controlli superati (prima 113/113). Nota TST-5: il comportamento è cambiato di proposito (modifica ed eliminazione non stanno più nell'elenco ma nella scheda, con eliminazione bloccata e ritorno alla rubrica), quindi i controlli esistenti sono stati adattati e ne sono stati aggiunti di nuovi.
- Foto visive con dati inventati importati: PC 1366×800, telefono 390×844 e 360×740 nei tre temi Betulla, Metro e Noce; rubrica chiusa, riga aperta, scheda con riquadro eliminazione, nome lungo senza telefono, cliente eliminabile e ricerca senza risultati. Nessun testo tagliato o sbordamento; pulsanti alti 46 px; "Apri la scheda" visibile anche in fondo al telefono.
- Prova locale in Chrome: verificata. Cloud: non toccato (nessuna modifica a dati o Supabase), non pubblicato.

**Risultato:**
- Rubrica clienti e scheda cliente aggiornate; cache `idesk-v43`; commit locale pronto.
- Correzione documentale: il passo 2 aveva indicato `idesk-v43` ma il file conteneva `idesk-v42`; da questo passo la cache reale è `idesk-v43`.

**Prossimo passo:** Passo grafico 4 — finiture dei temi; poi richiesta utente di accorciare il riquadro giallo "Da sollecitare" in Oggi.

## 17 dicembre 2026 | Passo grafico 2: barra telefono con "+" centrale, tendina sopra le voci e azioni rapide | Cache idesk-v42 (corretta a v43 nel passo 3) | Smoke 112/113 | Commit locale senza push

**Obiettivo:** Modificare la barra del telefono da 4+FAB a 5 voci con "+" al centro, azioni rapide sopra la barra, tendina "Altro" che sale senza spostare la barra.

**Cosa è stato fatto:**
- index.html: nuova struttura `bottom-menu` con 5 voci (Oggi, Clienti, + centrale, Preventivi, Altro), `quick-menu` sopra la barra, rimosso `quick-wrap`/`quick-fab`
- js/events.js: nuovo `bindMoreAndQuick()`, `setMoreSheet()`, `setQuickMenu()`, trascinamento tendina con barra ferma; `bottom-new` classe per "+" centrale; aggiornate le navigazioni clic su voci barra
- js/render.js: nuova `renderBottomMenu()` che costruisce la barra con `bottom-new` e `bottom-more`; `markActiveNav()` aggiornato; `BOTTOM_BAR_VIEWS` fisso a dashboard/clients/quotes
- js/utils.js: `MENU_ITEMS` aggiornata a commento "La barra del telefono ha sempre Oggi, Clienti, + (azioni rapide), Preventivi e Altro"; rimossa vecchia logica `MENU_BAR_DEFAULT`/`MENU_BAR_MAX`/`loadMenuSettings()`/`saveMenuSettings()` dal render; rimosso `menu-settings` reference da render.js e events.js
- css/style.css: nuova `.bottomnav` con `grid-template-columns: repeat(5, 1fr)`; `.bottom-new` per "+" centrale (54×54, centrato, bg primario); `.bottom-sheet` posizionato sopra la barra con `transform: translateY()`; `.quick-menu` pannello sopra la barra; rimosso `.quick-wrap`/`.fab-quick`; `.more-toggle` nascosto; testate `.bottom-menu.open .bottom-sheet`, `.sheet-grab`, `#page-title` visibile su phone; media query aggiornati
- tests/smoke.mjs: aggiornati tutti i controlli phone (ordine voci "Oggi,Clienti,quick-open,quotes,more-toggle", bar ["dashboard","clients","quotes"], sheet include jobs/calendar/money/warehouse/settings, tendina sopra barra, azioni rapide dal "+" centrale, scelte vecchie rimosse)
- aiuto.html: testi aggiornati alla nuova barra (5 voci, "+" centrale, tendina sopra, azioni rapide sopra barra, PC laterale completo)
- css/theme.css, js/theme.js: mantenuti invariati (já testati)

**Verifiche effettuate:**
- `node --check` su utils.js, theme.js, render.js, events.js: tutti passano
- Smoke test: 112/113 controlli superati (l'unico fallimento "Schermata di login visibile" è stato rilevato anche prima di queste modifiche ed è un problema testuale preesistente)
- Foto visive (dati inventati con `genera.py`): PC 1366×800, telefono 390×844 e 360×740 nei tre temi (Betulla, Metro, Noce): barra visibile in basso, "+" centrato, tendina che sale sopra senza coprire, agenda leggibile, soldi/frasi corrette, nessun overflow sui pulsanti

**Risultato:**
- Cache aggiornata a `idesk-v43`
- Commit locale pronto (senza push su GitHub Pages finché utente non dice "pubblica")
- Tutti i file modificati sono coerenti con il piano grafico 2

**Prossimo passo:** Passo grafico 3 — Clienti come rubrica (elenco alfabetico con azioni Chiama/WhatsApp/Apri scheda dentro la scheda).
