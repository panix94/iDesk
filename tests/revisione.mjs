#!/usr/bin/env node
/* ============================================================
   iDesk — Controllo dei lavori delicati
   ------------------------------------------------------------
   Un lavoro che tocca dati, soldi, accessi, database o controlli va
   online solo dopo la revisione di un modello forte (AGENTS.md §8).
   La revisione è una riga nel messaggio di un commit successivo:

     Revisionato: <commit controllato> - <chi ha revisionato e parole dell'utente>

   Se dopo quel commit cambia ancora un file delicato, la revisione
   non vale più.

   Uso:  node tests/revisione.mjs [partenza] [arrivo]
         (senza argomenti: origin/main HEAD)
   Esce con 0 se si può pubblicare, 3 se manca la revisione.
   ============================================================ */

import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, {
  encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']
});
const lines = (text) => text.split(/\r?\n/).filter(Boolean);
const works = (...args) => { try { git(...args); return true; } catch { return false; } };

const head = process.argv[3] || 'HEAD';
const base = git('merge-base', process.argv[2] || 'origin/main', head).trim();

/* Solo questi file sono sicuri. Tutto il resto è delicato, anche i file
   nuovi: nel dubbio si aspetta la revisione. */
const SAFE = [
  /^css\//, /^fonts\//, /^icons\//,
  /^(aiuto|landing)\.html$/,
  /^js\/(render|home|theme)\.js$/,
  /^index\.html$/,
  /^docs\/(?!STANDARD\.md$)/,
  /^(DIARIO|HANDOFF|CHANGELOG|README|PIANO-PRODOTTO)\.md$/,
  /^tests\/README\.md$/
];

/* Due file si possono toccare solo in un modo preciso. */
function onlyCacheName(from, to) {
  return lines(git('diff', '--unified=0', from, to, '--', 'service-worker.js'))
    .filter((l) => /^[+-](?![+-])/.test(l))
    .every((l) => /^[+-]const CACHE_NAME = 'idesk-v\d+';\s*$/.test(l));
}
function onlyAddedLines(from, to) {
  return lines(git('diff', '--numstat', from, to, '--', 'tests/smoke.mjs'))
    .every((l) => l.split('\t')[1] === '0');
}

function delicateFiles(from, to) {
  return lines(git('diff', '--name-only', '--no-renames', from, to)).filter((path) => {
    if (path === 'service-worker.js') return !onlyCacheName(from, to);
    if (path === 'tests/smoke.mjs') return !onlyAddedLines(from, to);
    return !SAFE.some((rule) => rule.test(path));
  });
}

const delicate = delicateFiles(base, head);
if (!delicate.length) {
  console.log('Lavoro sicuro: nessun file delicato, si può pubblicare.');
  process.exit(0);
}

const reviews = [...git('log', '--format=%B', base + '..' + head)
  .matchAll(/^Revisionato: ([0-9a-f]{7,40}) - \S.{9,}/gm)].map((m) => m[1]);
const valid = reviews.find((sha) =>
  works('merge-base', '--is-ancestor', sha, head) &&
  !works('merge-base', '--is-ancestor', sha, base) &&
  !delicateFiles(sha, head).length);

if (valid) {
  console.log('Lavoro delicato revisionato (' + valid + '): si può pubblicare.');
  process.exit(0);
}

console.error('IN ATTESA DI REVISIONE. File delicati cambiati:');
delicate.forEach((path) => console.error('- ' + path));
console.error(reviews.length
  ? '\nLa revisione presente non vale: dopo il controllo sono cambiati altri file delicati.'
  : '\nNon è un errore da correggere: il lavoro resta pronto finché un modello forte non lo controlla (AGENTS.md §8).');
process.exit(3);
