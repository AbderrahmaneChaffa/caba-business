#!/bin/sh
# Prepare les caches de Laravel avec les reglages du serveur, puis lance le service demande.
set -eu
mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views
php artisan optimize --quiet
# Processus prets d'avance, en proportion du maximum : php-fpm refuse de demarrer s'ils le depassent
children=${FPM_CHILDREN:-24}
[ "$children" -ge 4 ] || { echo "FPM_CHILDREN doit valoir au moins 4."; exit 1; }
export FPM_CHILDREN="$children" FPM_START=$((children / 4)) FPM_SPARE_MIN=$(((children + 2) / 6)) FPM_SPARE_MAX=$((children / 2))
exec "$@"
