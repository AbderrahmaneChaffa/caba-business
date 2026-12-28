#!/bin/bash
# Restaure une sauvegarde. Sur le serveur :
#   scripts/restore.sh                       liste les sauvegardes
#   scripts/restore.sh latest                la plus recente
#   scripts/restore.sh daily/2027-01-15      une autre
# La base actuelle est mise de cote sous un autre nom, jamais effacee.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=${ENV_FILE:-.env.production}
STATE=${STATE:-.deployed}
RELEASE=$(head -1 "$STATE" 2>/dev/null) || { echo "Lancez d'abord scripts/deploy.sh : il cree les services et une base vide."; exit 1; }
export RELEASE
compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.prod.yml "$@"; }

if [ $# -eq 0 ]; then compose run --rm -T restore list; exit 0; fi

if [ "${2:-}" != --yes ]; then
    printf 'Restaurer « %s » remplace les donnees actuelles. Tapez oui pour continuer : ' "$1"
    read -r answer
    [ "$answer" = oui ] || { echo "Abandon : rien n'est change."; exit 1; }
fi

compose stop nginx php-fpm queue scheduler backup
compose run --rm -T restore restore "$1"
# Une base restauree n'a pas les droits de connexion de l'ancienne
compose exec -T postgres sh /docker-entrypoint-initdb.d/prepare-database.sh
# La sauvegarde peut dater d'avant la derniere version
compose run --rm -T migrate
# Ce qui attendait dans Redis (cache, envois) appartient a l'etat d'avant
compose exec -T redis redis-cli flushall
compose up -d --wait nginx php-fpm queue scheduler backup
echo "Restauration terminee."
