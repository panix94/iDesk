/* ============================================================
   iDesk — Tema grafico
   ------------------------------------------------------------
   Caricato nel <head> PRIMA dei fogli di stile dell'app, così il
   tema è attivo prima che la pagina compaia (niente lampo del tema
   sbagliato). Non dipende da nessun altro file.
   Oggi l'app usa solo Metro, per tutti: una vecchia scelta salvata sul
   dispositivo non conta più. Betulla e Noce restano in css/theme.css per
   il futuro. Decisione: docs/DECISIONS.md ADR-012.
   ============================================================ */

'use strict';

const THEME_ACTIVE = 'metro';

/* Colore della barra del browser / dell'app installata per ogni tema */
const THEME_BAR_COLORS = { betulla: '#F1EBE5', metro: '#F3F4F6', noce: '#221C19' };

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_BAR_COLORS[theme]);
}

applyTheme(THEME_ACTIVE);
