<?php

return [
    // Adresse prevenue quand un service s'arrete ou qu'une sauvegarde manque. Dans la configuration, pas dans la
    // base : l'alerte part aussi quand la base ne repond plus. Vide : aucune alerte par e-mail
    'alert_email' => env('ALERT_EMAIL'),

    // Dossier ou docker/backup/backup.sh note ses reussites. Vide : pas de sauvegarde automatique sur ce serveur
    'backup_status' => env('BACKUP_STATUS'),
    'backup_every_minutes' => (int) env('BACKUP_EVERY_MINUTES', 30),
];
