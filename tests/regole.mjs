#!/usr/bin/env node
/* ============================================================
   iDesk — Controllo delle consegne
   ------------------------------------------------------------
   Ferma in automatico gli errori già successi: diario tagliato,
   copie di riserva, test tolti, cache dimenticata, più passi
   insieme, regole cambiate senza permesso.
   Le regole sono in AGENTS.md §4 e §7. Parte da solo a ogni commit
   (.githooks/) e su GitHub (.github/workflows/checks.yml).

   Uso:  node tests/regole.mjs [commit-di-partenza]
         (senza argomento confronta con l'ultimo commit)
   ============================================================ */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, {
  encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']
});
const lines = (text) => text.split(/\r?\n/).filter(Boolean);
const tryGit = (...args) => { try { return git(...args); } catch { return null; } };

process.chdir(git('rev-parse', '--show-toplevel').trim());

const base = process.argv[2] || 'HEAD';
if (tryGit('rev-parse', '--verify', base + '^{commit}') === null) {
  console.error('FERMO: commit di partenza non trovato: ' + base);
  process.exit(2);
}

const before = (path) => tryGit('show', base + ':' + path);
const now = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/* Stato di ogni file rispetto alla partenza, compresi quelli non salvati. */
const changes = lines(git('diff', '--name-status', '--no-renames', base)).map((row) => {
  const [status, path] = row.split('\t');
  return { status, path };
});
lines(git('ls-files', '--others', '--exclude-standard')).forEach((path) => changes.push({ status: 'A', path }));
const changed = changes.map((c) => c.path);

const errors = [];
const rule = (ok, message) => { if (!ok) errors.push(message); };

/* Permesso dell'utente, dichiarato nel messaggio del commit. */
const messages = git('log', '--format=%B', base + '..HEAD') + '\n' + (process.env.IDESK_MESSAGGIO || '');
const approved = /^Approvato-dall-utente: \S.{9,}/m.test(messages);

/* 1. Il diario si allunga, non si taglia: ogni voce vecchia resta. */
const diaryBefore = before('DIARIO.md');
const diaryNow = now('DIARIO.md') || '';
if (diaryBefore !== null) {
  const titles = (text) => lines(text).filter((l) => l.startsWith('## '));
  const kept = new Set(titles(diaryNow));
  const lost = titles(diaryBefore).filter((t) => !kept.has(t));
  rule(!lost.length, 'DIARIO.md: voci sparite (' + lost.length + '): ' + lost.slice(0, 3).join(' / '));
  rule(lines(diaryNow).length >= lines(diaryBefore).length, 'DIARIO.md: è più corto di prima. Le voci si aggiungono, non si tolgono.');

  /* 2. Nessuna voce con data futura (ora italiana). */
  const months = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
  const old = new Set(titles(diaryBefore));
  titles(diaryNow).filter((t) => !old.has(t)).forEach((t) => {
    const m = /^## (\d{1,2}) ([a-zà]+) (\d{4})/.exec(t);
    if (!m || !months.includes(m[2])) return;
    const iso = m[3] + '-' + String(months.indexOf(m[2]) + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0');
    rule(iso <= today, 'DIARIO.md: voce con data futura: ' + t);
  });
}

/* 3. Niente copie di riserva nel progetto: la storia sta in Git. */
const copies = changes.filter((c) => c.status !== 'D' && /(\.(bak|backup|orig|old|tmp)|_backup|~)$/i.test(c.path)).map((c) => c.path);
rule(!copies.length, 'Copie di riserva da togliere: ' + copies.join(', '));

/* 4. I controlli del test non diminuiscono. */
const countChecks = (text) => (String(text || '').match(/^\s*check\(/gm) || []).length;
const checksBefore = countChecks(before('tests/smoke.mjs'));
const checksNow = countChecks(now('tests/smoke.mjs'));
rule(checksNow >= checksBefore, 'tests/smoke.mjs: controlli diminuiti da ' + checksBefore + ' a ' + checksNow + '.');

/* 4b. Ogni controllo già esistente resta: toglierne uno e aggiungerne un
       altro più facile lascerebbe uguale il numero. */
const checkNames = (text) => [...String(text || '').matchAll(/\bcheck\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]);
const namesNow = new Set(checkNames(now('tests/smoke.mjs')));
const lostChecks = [...new Set(checkNames(before('tests/smoke.mjs')))].filter((name) => !namesNow.has(name));
rule(!lostChecks.length || approved, 'tests/smoke.mjs: controlli spariti o rinominati: ' + lostChecks.slice(0, 3).join(' / '));

/* 5. Se cambia l'app, cambia la versione della cache. */
const cacheName = (text) => (/CACHE_NAME = '([^']+)'/.exec(String(text || '')) || [])[1];
const assets = changed.filter((p) => /^(css\/|js\/|fonts\/|icons\/|index\.html$|manifest\.json$)/.test(p));
rule(!assets.length || cacheName(before('service-worker.js')) !== cacheName(now('service-worker.js')),
  'Aumenta CACHE_NAME in service-worker.js: sono cambiati ' + assets.slice(0, 4).join(', '));

/* 6. Un passo del piano per volta. */
const doneSteps = (text) => new Set(lines(String(text || ''))
  .map((l) => /^\|\s*(\d+\.\d+[a-z]?)\s*\|.*\|\s*fatto\b/i.exec(l)).filter(Boolean).map((m) => m[1]));
const stepsBefore = doneSteps(before('docs/PIANO-FUNZIONI.md'));
const newSteps = [...doneSteps(now('docs/PIANO-FUNZIONI.md'))].filter((s) => !stepsBefore.has(s));
rule(newSteps.length <= 1, 'Piano: segnati "fatto" più passi insieme (' + newSteps.join(', ') + '). Un passo per volta.');
rule(!newSteps.length || changed.includes('tests/smoke.mjs'),
  'Piano: passo ' + newSteps.join(', ') + ' segnato "fatto" senza un controllo nuovo in tests/smoke.mjs.');

/* 7. Migrazioni già presenti: mai modificate né tolte. */
const oldMigrations = changes.filter((c) => c.status !== 'A' && /^supabase\/migrations\/.+\.sql$/.test(c.path)).map((c) => c.path);
rule(!oldMigrations.length, 'Migrazioni già esistenti modificate: ' + oldMigrations.join(', ') + '. Creane una nuova.');

/* 8. Regole e controlli: si cambiano solo con il permesso dell'utente,
      dichiarato nel messaggio del commit, così resta visibile. */
const guarded = changed.filter((p) => /^(AGENTS\.md|CONTRIBUTING\.md|docs\/STANDARD\.md|tests\/regole\.mjs|tests\/revisione\.mjs|tests\/pubblica\.sh|\.githooks\/|\.github\/workflows\/)/.test(p));
if (guarded.length) {
  rule(approved,
    'Cambiate regole o controlli (' + guarded.join(', ') + ') senza la riga "Approvato-dall-utente: <parole dell\'utente, o passo del piano che nomina quel file>" nel commit.');
}

/* 9. Testi rovinati: caratteri nulli o illeggibili (codifica sbagliata). */
const broken = (text) => (String(text || '').match(/[\u0000\ufffd]/g) || []).length;
const ruined = changes.filter((c) => c.status !== 'D' && /\.(md|js|mjs|html|css|json|sql|yml|py|sh|txt)$/i.test(c.path))
  .map((c) => c.path).filter((path) => broken(now(path)) > broken(before(path)));
rule(!ruined.length, 'File con caratteri rovinati (salvali in UTF-8, non con ">" o ">>" di PowerShell): ' + ruined.join(', '));

/* 10. Niente file di lavoro lasciati nella cartella principale. */
const strays = changes.filter((c) => c.status === 'A' && !c.path.includes('/')).map((c) => c.path);
rule(!strays.length || approved, 'File nuovi nella cartella principale: ' + strays.join(', ') + '. Se sono file di lavoro, toglili.');

if (errors.length) {
  console.error('CONSEGNE NON RISPETTATE (confronto con ' + base + '):');
  errors.forEach((e) => console.error('- ' + e));
  console.error('\nCorreggi il lavoro, non questo controllo. Non aggirarlo: vedi AGENTS.md §5.');
  process.exit(1);
}
console.log('Consegne rispettate (' + changed.length + ' file cambiati rispetto a ' + base + ').');
