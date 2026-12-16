/* ============================================================
   iDesk — Scelta del tema grafico
   ------------------------------------------------------------
   Caricato nel <head> PRIMA dei fogli di stile dell'app, così il
   tema giusto è attivo prima che la pagina compaia (niente lampo
   del tema sbagliato). Non dipende da nessun altro file.
   La scelta vale per questo dispositivo (come il menu del telefono).
   Temi e colori: css/theme.css. Decisione: docs/DECISIONS.md ADR-012.
   ============================================================ */

'use strict';

const THEME_KEY = 'idesk_theme';

/* Scelte possibili in Impostazioni → Aspetto. "auto" = betulla di
   giorno, noce quando il dispositivo è in modalità scura. */
const THEME_CHOICES = ['auto', 'betulla', 'metro', 'noce'];
const THEME_DEFAULT = 'auto';

/* Colore della barra del browser / dell'app installata per ogni tema */
const THEME_BAR_COLORS = { betulla: '#F1EBE5', metro: '#ECE8E2', noce: '#221C19' };

const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function loadThemeChoice() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEME_CHOICES.includes(saved) ? saved : THEME_DEFAULT;
  } catch (err) {
    return THEME_DEFAULT;
  }
}

/* Da scelta ("auto", "metro"…) a tema vero da mostrare */
function resolveTheme(choice) {
  if (choice === 'auto') return darkQuery && darkQuery.matches ? 'noce' : 'betulla';
  return THEME_CHOICES.includes(choice) ? choice : 'betulla';
}

function applyTheme(choice) {
  const theme = resolveTheme(choice);
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_BAR_COLORS[theme]);
  return theme;
}

/* Chiamata dalle Impostazioni: salva e applica subito */
function setThemeChoice(choice) {
  const valid = THEME_CHOICES.includes(choice) ? choice : THEME_DEFAULT;
  try { localStorage.setItem(THEME_KEY, valid); } catch (err) { /* memoria piena: vale solo per ora */ }
  applyTheme(valid);
  return valid;
}

applyTheme(loadThemeChoice());

/* Con "Automatico", se il telefono passa da chiaro a scuro l'app segue */
if (darkQuery) {
  const follow = () => { if (loadThemeChoice() === 'auto') applyTheme('auto'); };
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', follow);
  else if (darkQuery.addListener) darkQuery.addListener(follow);
}
