#!/bin/bash
# Met en ligne la version presente dans ce dossier, ou revient a la precedente. Sur le serveur :
#   scripts/deploy.sh            construit, sauvegarde, migre, lance, verifie
#   scripts/deploy.sh rollback   relance les images de la version precedente (la base n'est pas touchee)
#   scripts/deploy.sh status     etat des services
#   scripts/deploy.sh demo       installe l'entreprise fictive ; « demo --reset » la remet a zero. Refuse hors demonstration
# Autre environnement : SITE=demo scripts/deploy.sh, ou SITE=preproduction scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
# Sous Windows, Git Bash prendrait les chemins des conteneurs pour les siens
export MSYS_NO_PATHCONV=1
SITE=${SITE:-production}
ENV_FILE=${ENV_FILE:-.env.$SITE}
STATE=${STATE:-$([ "$SITE" = production ] && echo .deployed || echo ".deployed.$SITE")}
[ -f "$ENV_FILE" ] || { echo "$ENV_FILE est absent : lancez d'abord scripts/init-production.sh"; exit 1; }

files=(-f docker-compose.prod.yml)
# Demonstration sur un ordinateur : une adresse HTTP locale en plus
[ "$SITE" != demo ] || ! grep -q '^APP_DOMAIN=.*localhost$' "$ENV_FILE" || files+=(-f docker-compose.demo.yml)
compose() { docker compose --env-file "$ENV_FILE" "${files[@]}" "$@"; }
setting() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -1; }
step() { printf '\n== %s\n' "$*"; }
released() { sed -n "$1p" "$STATE" 2>/dev/null || true; }

start() {
    # Le certificat ne se demande que pour un vrai domaine
    case "$(setting APP_DOMAIN)" in
        localhost | *.localhost | *.test) compose up -d --wait --wait-timeout 180 --remove-orphans ;;
        *) compose --profile certificate up -d --wait --wait-timeout 180 --remove-orphans ;;
    esac
}

verify() {
    local domain port answer local_url
    local_url=$(setting APP_URL)
    if [ -n "$local_url" ]; then
        answer=$(curl -fsS --max-time 20 "$local_url/api/v1/health")
        echo "$local_url repond : $answer"
        return
    fi
    domain=$(setting APP_DOMAIN) port=$(setting HTTPS_PORT)
    answer=$(curl -fsSk --max-time 20 --resolve "$domain:${port:-443}:127.0.0.1" "https://$domain:${port:-443}/api/v1/health")
    echo "https://$domain repond : $answer"
}

case "${1:-deploy}" in
    deploy)
        for name in APP_DOMAIN APP_KEY DB_PASSWORD DB_OWNER_PASSWORD REDIS_PASSWORD BACKUP_PASSPHRASE MAIL_HOST MAIL_FROM_ADDRESS; do
            [ -n "$(setting "$name")" ] || { echo "$name est vide dans $ENV_FILE"; exit 1; }
        done
        # Un fichier copie d'un environnement a l'autre melangerait leurs volumes
        environment=$(setting APP_ENV)
        [ "${environment:-production}" = "$SITE" ] || { echo "$ENV_FILE annonce APP_ENV=$environment, pas $SITE."; exit 1; }
        [ "$SITE" = production ] || [ "$(setting COMPOSE_PROJECT_NAME)" = "caba-$SITE" ] || { echo "$ENV_FILE doit contenir COMPOSE_PROJECT_NAME=caba-$SITE"; exit 1; }
        RELEASE=$(git rev-parse --short HEAD)
        [ -z "$(git status --porcelain --untracked-files=no)" ] || RELEASE="$RELEASE-modifie-$(date +%H%M%S)"
        export RELEASE
        current=$(released 1)

        step "Construction de la version $RELEASE"
        # Images de base a jour de leurs correctifs. Si Docker Hub ne repond pas, celles deja la suffisent
        compose pull --quiet postgres redis || echo "PostgreSQL et Redis : images non verifiees."
        compose --profile tools build --pull || compose --profile tools build

        step "Base de donnees"
        compose up -d --wait postgres redis
        # Applique aussi un nouveau DB_PASSWORD
        compose exec -T postgres sh /docker-entrypoint-initdb.d/prepare-database.sh
        if [ -n "$current" ]; then
            step "Sauvegarde avant migration"
            compose run --rm -T backup now
        fi

        step "Migrations"
        compose run --rm -T migrate

        step "Lancement"
        # Notee avant de lancer : « rollback » doit savoir ou revenir si le lancement echoue
        [ "$current" = "$RELEASE" ] || printf '%s\n%s\n' "$RELEASE" "$current" > "$STATE"
        if ! start || ! verify; then
            compose ps
            echo "La version $RELEASE ne repond pas. Journaux : scripts/deploy.sh logs. Retour arriere : scripts/deploy.sh rollback"
            exit 1
        fi
        echo "Version $RELEASE en ligne."
        ;;
    rollback)
        previous=$(released 2)
        [ -n "$previous" ] || { echo "Aucune version precedente connue."; exit 1; }
        export RELEASE="$previous"
        step "Retour a la version $previous"
        start && verify
        printf '%s\n%s\n' "$previous" "$(released 1)" > "$STATE"
        echo "Version $previous en ligne. Les migrations ajoutent sans rien retirer : l'ancienne version sait lire la base."
        ;;
    status) RELEASE=$(released 1) compose ps ;;
    logs) RELEASE=$(released 1) compose logs --tail 100 "${@:2}" ;;
    # Exemple : scripts/deploy.sh artisan platform:admin grant moi@exemple.dz
    # Avec le proprietaire des tables : la remise a zero rouvre un instant les journaux proteges
    demo)
        [ "$SITE" = demo ] || { echo "Refuse : les donnees fictives ne s'installent qu'avec SITE=demo."; exit 1; }
        RELEASE=$(released 1) compose run --rm -T migrate php artisan demo:install --yes "${@:2}"
        ;;
    artisan) RELEASE=$(released 1) compose exec php-fpm php artisan "${@:2}" ;;
    *) sed -n '2,7p' "$0"; exit 2 ;;
esac
