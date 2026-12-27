<?php

return [
    /*
     | Adresses (separees par des virgules) des serveurs places devant l'application : repartiteur de
     | charge, CDN. Vide : aucun. Seuls ceux-ci peuvent annoncer l'adresse du visiteur ; croire n'importe
     | qui permettrait de changer d'adresse a chaque essai et de contourner la limite de connexion.
     */
    'proxies' => env('TRUSTED_PROXIES'),
];
