#!/bin/sh
# Cree les reglages d'un environnement, avec des secrets aleatoires. Sur le serveur, une seule fois :
#   scripts/init-production.sh mon-domaine.dz moi@exemple.dz                      -> .env.production
#   scripts/init-production.sh essai.mon-domaine.dz moi@exemple.dz preproduction  -> .env.preproduction
#   scripts/init-production.sh localhost moi@exemple.dz demo                      -> .env.demo
# Un fichier existant n'est jamais modifie.
set -eu
cd "$(dirname "$0")/.."
[ $# -eq 2 ] || [ $# -eq 3 ] || { sed -n '2,6p' "$0"; exit 2; }
site=${3:-production}
case "$site" in production | preproduction | demo) ;; *) echo "Environnement inconnu : $site"; exit 2 ;; esac
file=".env.$site"
[ ! -e "$file" ] || { echo "$file existe deja : rien n'est change."; exit 1; }
case "$1" in *[!a-z0-9.-]* | '') echo "Nom de domaine invalide : $1"; exit 2 ;; esac
case "$2" in *[!A-Za-z0-9@._+-]* | '') echo "Adresse e-mail invalide : $2"; exit 2 ;; esac

umask 077
sed -e "s/^APP_DOMAIN=$/APP_DOMAIN=$1/" \
    -e "s/^SSL_EMAIL=$/SSL_EMAIL=$2/" \
    -e "s/^ALERT_EMAIL=$/ALERT_EMAIL=$2/" \
    -e "s|^APP_KEY=$|APP_KEY=base64:$(openssl rand -base64 32)|" \
    -e "s/^DB_PASSWORD=$/DB_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^DB_OWNER_PASSWORD=$/DB_OWNER_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^REDIS_PASSWORD=$/REDIS_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^BACKUP_PASSPHRASE=$/BACKUP_PASSPHRASE=$(openssl rand -hex 32)/" \
    -e "s/^APP_ENV=.*$/APP_ENV=$site/" \
    .env.production.example > "$file"

if [ "$site" != production ]; then
    # Chaque environnement garde ses propres sauvegardes
    sed -i -e "s|^BACKUP_PATH=.*$|BACKUP_PATH=./backups-$site|" -e "s/^COMPOSE_PROJECT_NAME=.*$/COMPOSE_PROJECT_NAME=caba-$site/" "$file"
fi
if [ "$site" = demo ]; then
    # Aucun e-mail, et des reglages pour une petite machine
    sed -i \
        -e "s/^MAIL_MAILER=.*$/MAIL_MAILER=log/" -e "s/^MAIL_HOST=.*$/MAIL_HOST=aucun/" -e "s/^MAIL_FROM_ADDRESS=.*$/MAIL_FROM_ADDRESS=demo@demo.caba.test/" \
        -e "s/^FPM_CHILDREN=.*$/FPM_CHILDREN=8/" -e "s/^RATE_PER_SECOND=.*$/RATE_PER_SECOND=200/" "$file"
    # Sur un ordinateur : visible de lui seul, a cote d'un autre site
    case "$1" in *localhost) sed -i -e "s/^HTTP_PORT=.*$/HTTP_PORT=8080/" -e "s|^APP_URL=.*$|APP_URL=http://localhost:8080|" "$file" ;; esac
fi

echo "Cree : $file, lisible par vous seul. $([ "$site" = demo ] || echo 'Il reste a y remplir les reglages MAIL_*.')"
echo "Copiez APP_KEY et BACKUP_PASSPHRASE en lieu sur, hors du serveur : sans elles, les sauvegardes sont illisibles."
