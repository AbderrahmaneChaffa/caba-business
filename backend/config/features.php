<?php

/*
 * Seul endroit qui dit ou en est une fonction annoncee mais pas toujours utilisable (voir App\Support\Features).
 * L'interface affiche « Bientot disponible » pour toute fonction dont l'etat est « coming_soon ».
 *
 * - developed : false tant que la fonction n'existe pas encore. Passer a true quand elle est developpee et testee.
 * - needs     : « ai » si elle appelle un service d'intelligence artificielle. Sans cle valable, elle reste
 *               annoncee pour plus tard et aucun appel ne part. « market » : ouverte avec Caba Market.
 *
 * Aucune fonction de gestion (achats, couts de revient, stock, ventes, rapports) ne depend de cette liste.
 */
return [
    'voice_entry' => ['developed' => true, 'needs' => 'ai'],
    'invoice_reading' => ['developed' => true, 'needs' => 'ai'],
    'business_assistant' => ['developed' => true, 'needs' => 'ai'],
    // Reconnaitre seul s'il s'agit d'une facture, d'un recu ou d'une etiquette
    'document_recognition' => ['developed' => false, 'needs' => 'ai'],
    // A ne pas confondre avec les prix conseilles, calcules par l'application et deja disponibles
    'price_suggestions' => ['developed' => false, 'needs' => 'ai'],
    // Les commercants preparent leur boutique avant l'ouverture au public (Administration > Reglages)
    'online_store' => ['developed' => true, 'needs' => 'market'],
];
