<?php

return [
    /*
    | Plan attribue pendant la periode d'essai d'un nouveau workspace (slug de la table plans).
    | La duree de l'essai est celle du plan (colonne trial_days).
    */
    'trial_plan' => 'starter',

    /*
    | Offre sans paiement, choisie par le commercant qui arrete son abonnement.
    */
    'free_plan' => 'free',

    /*
    | Jours laisses pour regler apres la fin d'une periode payee, sans rien bloquer. Un essai n'en a pas.
    */
    'grace_days' => 7,

    /*
    | Rappel par e-mail, en jours avant l'echeance.
    */
    'remind_trial_days' => 3,
    'remind_paid_days' => 7,
];
