#!/bin/sh
# Pubblica il ramo attuale, ma solo se tutti i controlli di GitHub sono verdi.
# E' l'unico modo di pubblicare (AGENTS.md, punto 7).  Uso: sh tests/pubblica.sh
set -eu
fermo() { echo "NON PUBBLICATO: $1" >&2; exit 1; }

ramo=$(git branch --show-current)
[ -n "$ramo" ] && [ "$ramo" != "main" ] || fermo "lavora su un ramo tuo, non su main."
[ -z "$(git status --porcelain)" ] || fermo "ci sono modifiche non salvate in un commit."
git fetch -q origin
git merge-base --is-ancestor origin/main HEAD || fermo "il ramo e' indietro rispetto a origin/main: aggiornalo."
commit=$(git rev-parse HEAD)
[ "$commit" != "$(git rev-parse origin/main)" ] || fermo "non c'e' niente di nuovo."

git push -q -u origin "$ramo"
if [ "$(gh pr view "$ramo" --json state -q .state 2>/dev/null || true)" != "OPEN" ]; then
  gh pr create --base main --head "$ramo" --title "$(git log -1 --format=%s)" \
    --body "Pubblicazione automatica: si unisce solo con tutti i controlli verdi."
fi

# Dati, soldi, accessi, database: senza revisione ci si ferma qui (AGENTS.md, punto 8).
if ! node tests/revisione.mjs origin/main HEAD; then
  echo "NON PUBBLICATO: la richiesta e' pronta su GitHub e aspetta la revisione." >&2
  echo "Scrivilo in HANDOFF.md e passa a un lavoro sicuro, partendo da main." >&2
  exit 3
fi

# Aspetta che i tre controlli di questo commit siano partiti, poi il loro esito.
tentativi=0
while :; do
  testa=$(gh pr view "$ramo" --json headRefOid -q .headRefOid 2>/dev/null || true)
  quanti=$(gh pr checks "$ramo" --json name -q length 2>/dev/null || true)
  [ "$testa" = "$commit" ] && [ "${quanti:-0}" -ge 3 ] && break
  tentativi=$((tentativi + 1))
  [ "$tentativi" -lt 60 ] || fermo "i controlli di GitHub non sono partiti."
  sleep 3
done
gh pr checks "$ramo" --watch --fail-fast --interval 5 || fermo "un controllo e' rosso. Correggi il lavoro e rilancia."

gh pr merge "$ramo" --merge --match-head-commit "$commit"
git switch -q main
git pull -q --ff-only origin main

# Il sito e' aggiornato quando serve la stessa versione della cache.
versione=$(sed -n "s/.*CACHE_NAME = '\([^']*\)'.*/\1/p" service-worker.js)
tentativi=0
until curl -s "https://panix94.github.io/iDesk/service-worker.js?x=$commit-$tentativi" | grep -q "'$versione'"; do
  tentativi=$((tentativi + 1))
  [ "$tentativi" -lt 100 ] || { echo "Unito a main, ma il sito non mostra ancora $versione." >&2; exit 1; }
  sleep 3
done
echo "PUBBLICATO: $(git log -1 --format=%h) - sito in $versione"
