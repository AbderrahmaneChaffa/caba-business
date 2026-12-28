#!/bin/sh
# Prepare les caches de Laravel avec les reglages du serveur, puis lance le service demande.
set -eu
mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views
php artisan optimize --quiet
exec "$@"
