#!/bin/sh
# Cree .env.production avec des secrets aleatoires. Sur le serveur, une seule fois :
#   scripts/init-production.sh mon-domaine.dz moi@exemple.dz
# Un fichier existant n'est jamais modifie.
set -eu
cd "$(dirname "$0")/.."
[ $# -eq 2 ] || { sed -n '2,4p' "$0"; exit 2; }
[ ! -e .env.production ] || { echo ".env.production existe deja : rien n'est change."; exit 1; }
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
    .env.production.example > .env.production

echo "Cree : .env.production, lisible par vous seul. Il reste a y remplir les reglages MAIL_*."
echo "Copiez APP_KEY et BACKUP_PASSPHRASE en lieu sur, hors du serveur : sans elles, les sauvegardes sont illisibles."
