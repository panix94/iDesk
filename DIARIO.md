## 17 dicembre 2026 | Passo grafico 2: barra telefono con "+" centrale, tendina sopra le voci e azioni rapide | Cache idesk-v43 | Smoke 112/113 | Commit locale senza push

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
