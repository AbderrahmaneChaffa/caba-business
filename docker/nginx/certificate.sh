#!/bin/sh
# Lance par l'image nginx avant nginx lui-meme (/docker-entrypoint.d).
# Choisit le certificat, puis le relit deux fois par jour : Let's Encrypt le renouvelle tous les deux mois.
set -eu
tls=/etc/nginx/tls
issued="/etc/letsencrypt/live/$APP_DOMAIN"

choose() {
    if [ -s "$issued/fullchain.pem" ] && [ -s "$issued/privkey.pem" ]; then
        ln -sf "$issued/fullchain.pem" "$tls/fullchain.pem"
        ln -sf "$issued/privkey.pem" "$tls/privkey.pem"
    elif [ ! -e "$tls/fullchain.pem" ]; then
        # nginx ne demarre pas sans certificat, et Let's Encrypt a besoin de nginx pour en donner un
        openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$APP_DOMAIN" -addext "subjectAltName=DNS:$APP_DOMAIN" \
            -keyout "$tls/privkey.pem" -out "$tls/fullchain.pem" 2>/dev/null
        echo "certificate.sh: certificat provisoire pour $APP_DOMAIN"
    fi
}

mkdir -p "$tls"
choose
# Des qu'un vrai certificat arrive, il sert dans la minute ; ensuite, une relecture toutes les 12 heures
(
    while sleep 60; do
        before=$(readlink "$tls/fullchain.pem" || true)
        choose
        minutes=$(( ${minutes:-0} + 1 ))
        if [ "$before" != "$(readlink "$tls/fullchain.pem" || true)" ] || [ "$minutes" -ge 720 ]; then
            minutes=0
            nginx -s reload
        fi
    done
) &
