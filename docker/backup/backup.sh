#!/bin/bash
# Sauvegardes de Caba Business : la base et les fichiers joints, chiffres.
#
#   backup loop                une sauvegarde toutes les BACKUP_EVERY_MINUTES minutes (service « backup »)
#   backup now                 une sauvegarde tout de suite
#   backup list                sauvegardes disponibles, de la plus ancienne a la plus recente
#   backup check <sauvegarde>  la restaure dans une base d'essai, puis efface cette base
#   backup restore <sauvegarde>   passer par scripts/restore.sh, qui arrete d'abord l'application
#
# recent/<date_heure>  gardees 48 heures : la base, et les fichiers ajoutes depuis la complete du jour
# daily/<date>         gardees BACKUP_KEEP_DAYS jours : la base et tous les fichiers, avec un essai de restauration
set -euo pipefail
umask 077
export GNUPGHOME=/tmp/gnupg
mkdir -p "$GNUPGHOME"
: "${BACKUP_PASSPHRASE:?absente de .env.production}" "${PGDATABASE:?}"

seal() { gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file <(printf %s "$BACKUP_PASSPHRASE") --symmetric --cipher-algo AES256 --compress-algo none --output "$1"; }
unseal() { gpg --batch --quiet --pinentry-mode loopback --passphrase-file <(printf %s "$BACKUP_PASSPHRASE") --decrypt "$1"; }
say() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
# Lu par l'application, qui n'a pas acces aux sauvegardes elles-memes
note() { cat > "/status/$1" && chmod 644 "/status/$1"; }
mark() { date -Iseconds | note "$1"; }
sql() { psql -qXAt -v ON_ERROR_STOP=1 -d postgres "$@"; }
# Un nouveau serveur sauvegarde aussitot sa base vide : la plus recente est la derniere qui contient des comptes.
# « recent » peut manquer, si seules les completes ont ete copiees ailleurs
latest() {
    local folder newest=
    for folder in $({ ls -d recent/*/ daily/*/ 2>/dev/null || true; } | awk -F/ '{print $2, $1 "/" $2}' | sort -r | cut -d' ' -f2); do
        newest=${newest:-$folder}
        [ "$(cat "$folder/accounts" 2>/dev/null)" = 0 ] || { echo "$folder"; return; }
    done
    echo "$newest"
}

# Restaure la base d'une sauvegarde sous un nouveau nom. A la premiere erreur, efface ce qu'elle vient de creer.
# Les droits des tables a venir (DEFAULT ACL) citent le proprietaire d'origine, absent d'un autre serveur :
# prepare-database.sh les redonne au proprietaire d'ici.
load() {
    { unseal "$1/base.dump.gpg" 2> /dev/null || true; } | pg_restore --list | grep -v ' DEFAULT ACL ' > /tmp/contents \
        || { say "sauvegarde illisible : BACKUP_PASSPHRASE est-elle celle qui l'a chiffree ?"; exit 1; }
    sql -c "create database \"$2\""
    unseal "$1/base.dump.gpg" | pg_restore --exit-on-error --no-owner --use-list=/tmp/contents -d "$2" \
        || { sql -c "drop database \"$2\""; say "restauration impossible : la base en place n'a pas change"; exit 1; }
}

check() {
    local trial="${PGDATABASE}_essai"
    sql -c "drop database if exists \"$trial\""
    load "$1" "$trial"
    say "essai de restauration de $1 : $(psql -qXAt -F ' ' -d "$trial" -c "select (select count(*) from migrations), 'migrations,', (select count(*) from users), 'comptes,', (select count(*) from workspaces), 'espaces'")"
    sql -c "drop database \"$trial\""
    unseal "$1/files.tar.gz.gpg" | tar tz > /dev/null
    mark last-check
}

now() {
    local stamp today work full
    stamp=$(date +%Y-%m-%d_%H%M%S) today=$(date +%Y-%m-%d)
    mkdir -p recent daily
    rm -rf recent/.*.partial daily/.*.partial
    # Ecrite a part puis renommee : un dossier visible est toujours complet
    work="recent/.$stamp.partial"
    mkdir "$work"
    pg_dump --format=custom | seal "$work/base.dump.gpg"
    psql -qXAt -c "select count(*) from users" > "$work/accounts" 2>/dev/null || echo 0 > "$work/accounts"

    if [ ! -d "daily/$today" ]; then
        mkdir "daily/.$today.partial"
        cp "$work/base.dump.gpg" "$work/accounts" "daily/.$today.partial/"
        tar -C /files --warning=no-file-changed -cz . | seal "daily/.$today.partial/files.tar.gz.gpg"
        mv "daily/.$today.partial" "daily/$today"
        check "daily/$today"
        # Seulement apres une reussite : une panne prolongee n'efface jamais les dernieres bonnes
        find daily -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_KEEP_DAYS:-30}" -exec rm -rf {} +
        mark last-full
    fi

    full=$(ls daily | tail -1)
    # Serveur neuf qui a repris des sauvegardes : rien ne prouve encore qu'il sait les relire
    if [ ! -s /status/last-check ]; then
        check "daily/$full"
        date -Iseconds -d "$full" | note last-full
    fi
    echo "$full" > "$work/full"
    tar -C /files --warning=no-file-changed --newer-mtime="$full 00:00:00" -cz . | seal "$work/files.tar.gz.gpg"
    mv "$work" "recent/$stamp"
    find recent -mindepth 1 -maxdepth 1 -type d -mmin +2880 -exec rm -rf {} +
    du -sk "daily/$full" | cut -f1 | note size
    mark last-success
    say "sauvegarde recent/$stamp terminee ($(du -sk "recent/$stamp" | cut -f1) Ko)"
}

restore() {
    local from="$1" stamp full
    [ "$from" = latest ] && from=$(latest)
    [ -f "$from/base.dump.gpg" ] || { say "sauvegarde introuvable : $from"; exit 1; }
    stamp=$(date +%Y%m%d_%H%M%S)
    say "restauration de $from"
    load "$from" "${PGDATABASE}_nouvelle_$stamp"

    # La base actuelle est mise de cote, jamais effacee
    sql -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$PGDATABASE'" > /dev/null
    if [ "$(sql -c "select count(*) from pg_database where datname = '$PGDATABASE'")" = 1 ]; then
        sql -c "alter database \"$PGDATABASE\" rename to \"${PGDATABASE}_avant_$stamp\""
        say "ancienne base gardee sous le nom ${PGDATABASE}_avant_$stamp"
    fi
    sql -c "alter database \"${PGDATABASE}_nouvelle_$stamp\" rename to \"$PGDATABASE\""

    # Les fichiers presents restent ; ceux de la sauvegarde reviennent
    if [ -f "$from/full" ]; then
        full="daily/$(cat "$from/full")"
        unseal "$full/files.tar.gz.gpg" | tar -C /files -xz
    fi
    unseal "$from/files.tar.gz.gpg" | tar -C /files -xz
    say "restauration terminee"
}

cd /backups
case "${1:-loop}" in
    loop)
        while true; do
            # Un autre processus : « set -e » ne vaut plus dans une fonction dont on teste le resultat
            "$0" now || { mark last-failure; say "ECHEC de la sauvegarde"; }
            sleep $((${BACKUP_EVERY_MINUTES:-30} * 60))
        done ;;
    now) now ;;
    list) for folder in $(ls -d daily/*/ recent/*/ 2>/dev/null); do echo "${folder%/}  $(du -sh "$folder" | cut -f1)  $(cat "$folder/accounts" 2>/dev/null || echo '?') comptes"; done ;;
    check) check "$([ "${2:?quelle sauvegarde ?}" = latest ] && latest || echo "$2")" ;;
    restore) restore "${2:?quelle sauvegarde ?}" ;;
    *) sed -n '2,12p' "$0"; exit 2 ;;
esac
