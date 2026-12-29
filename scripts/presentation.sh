#!/bin/bash
# Refait les captures, les videos et la page de docs/presentation, depuis le site de demonstration (SITE=demo).
#   scripts/presentation.sh                    tout
#   scripts/presentation.sh captures|videos|page
# Les videos enregistrent de vraies operations : les donnees fictives sont remises a zero avant et apres.
set -euo pipefail
cd "$(dirname "$0")/.."
what=${1:-tout}
case "$what" in tout | captures | videos | page) ;; *) sed -n '2,5p' "$0"; exit 2 ;; esac
wants() { [ "$what" = tout ] || [ "$what" = "$1" ]; }
curl -fsS -o /dev/null http://localhost:8080/api/v1/health || { echo "Lancez d'abord : SITE=demo scripts/deploy.sh"; exit 1; }

docker build -q -t caba-presentation docker/presentation > /dev/null
reset() { SITE=demo bash scripts/deploy.sh demo --reset; }
play() { (cd frontend && npx playwright test -c presentation --project="$1"); }

if wants captures || wants videos; then reset; fi
if wants captures; then
    play captures
    # Moins de couleurs, meme aspect : trois fois plus leger
    MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W 2> /dev/null || pwd)/docs/presentation/captures:/captures" caba-presentation \
        sh -c 'pngquant --force --skip-if-larger --ext .png --quality 80-98 --speed 3 /captures/*/*.png || [ $? -eq 98 ]'
fi
if wants videos; then
    play videos
    reset
fi
if wants captures || wants videos || wants page; then (cd frontend && node presentation/page.mjs); fi
