#!/bin/bash
# Restaure une sauvegarde. Sur le serveur :
#   scripts/restore.sh                       liste les sauvegardes
#   scripts/restore.sh latest                la plus recente
#   scripts/restore.sh daily/2027-01-15      une autre
# La base actuelle est mise de cote sous un autre nom, jamais effacee.
set -euo pipefail
cd "$(dirname "$0")/.."
# Sous Windows, Git Bash prendrait les chemins des conteneurs pour les siens
export MSYS_NO_PATHCONV=1
SITE=${SITE:-production}
ENV_FILE=${ENV_FILE:-.env.$SITE}
STATE=${STATE:-$([ "$SITE" = production ] && echo .deployed || echo ".deployed.$SITE")}
RELEASE=$(head -1 "$STATE" 2>/dev/null) || { echo "Lancez d'abord scripts/deploy.sh : il cree les services et une base vide."; exit 1; }
export RELEASE
files=(-f docker-compose.prod.yml)
# Demonstration sur un ordinateur : une adresse HTTP locale en plus
[ "$SITE" != demo ] || ! grep -q '^APP_DOMAIN=.*localhost$' "$ENV_FILE" || files+=(-f docker-compose.demo.yml)
compose() { docker compose --env-file "$ENV_FILE" "${files[@]}" "$@"; }

if [ $# -eq 0 ]; then compose run --rm -T restore list; exit 0; fi

if [ "${2:-}" != --yes ]; then
    printf 'Restaurer « %s » remplace les donnees actuelles. Tapez oui pour continuer : ' "$1"
    read -r answer
    [ "$answer" = oui ] || { echo "Abandon : rien n'est change."; exit 1; }
fi

compose stop nginx php-fpm queue scheduler backup
failed=
compose run --rm -T restore restore "$1" || failed=1
# Une base restauree n'a pas les droits de connexion de l'ancienne
compose exec -T postgres sh /docker-entrypoint-initdb.d/prepare-database.sh
if [ -n "$failed" ]; then
    # Une restauration ratee ne doit pas laisser le site arrete
    compose up -d --wait nginx php-fpm queue scheduler backup
    echo "La restauration a echoue : voir l'erreur plus haut. Le site est relance."
    exit 1
fi
# La sauvegarde peut dater d'avant la derniere version
compose run --rm -T migrate
# Ce qui attendait dans Redis (cache, envois) appartient a l'etat d'avant
compose exec -T redis redis-cli flushall
compose up -d --wait nginx php-fpm queue scheduler backup
echo "Restauration terminee."
