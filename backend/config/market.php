<?php

/*
 * Caba Market. Les reglages que l'administration change sans developpeur (ouverture, controles, delai) sont
 * dans Administration > Caba Market ; ici se trouve ce qui demande du code.
 */
return [
    /*
     * Moyens de paiement proposes, et la livraison qu'ils demandent. Un paiement electronique s'ajoute ici le
     * jour ou un prestataire est choisi, avec la classe qui l'encaisse : rien d'autre n'est propose d'ici la.
     */
    'payments' => [
        'cash_on_delivery' => ['fulfilment' => 'delivery'],
        'pay_at_pickup' => ['fulfilment' => 'pickup'],
    ],

    // Contre les commandes en serie : commandes en attente d'un meme telephone dans une meme boutique
    'pending_per_phone' => 5,

    // Lignes d'un panier, toutes boutiques comprises, et quantite d'une ligne
    'max_lines' => 50,
    'max_quantity' => 999,
];
