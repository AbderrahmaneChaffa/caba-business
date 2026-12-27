<?php

return [
    'greeting' => 'Bonjour :name,',
    'verify' => [
        'subject' => 'Confirmez votre adresse e-mail',
        'intro' => 'Merci de votre inscription à Caba Business. Confirmez votre adresse e-mail pour accéder à votre espace de travail.',
        'action' => 'Confirmer mon adresse',
        'expires' => 'Ce lien est valable :minutes minutes.',
        'ignore' => 'Si vous n\'avez pas créé de compte, ignorez cet e-mail.',
    ],
    'reset' => [
        'subject' => 'Réinitialisation de votre mot de passe',
        'intro' => 'Vous recevez cet e-mail car une réinitialisation du mot de passe a été demandée pour votre compte.',
        'action' => 'Choisir un nouveau mot de passe',
        'expires' => 'Ce lien est valable :minutes minutes.',
        'ignore' => 'Si vous n\'êtes pas à l\'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.',
    ],
    'invitation' => [
        'subject' => 'Rejoignez :workspace sur Caba Business',
        'greeting' => 'Bonjour,',
        'intro' => ':name vous invite à rejoindre l\'espace de travail « :workspace », avec le rôle « :role ».',
        'action' => 'Voir l\'invitation',
        'expires' => 'Cette invitation est valable jusqu\'au :date.',
        'ignore' => 'Si vous ne connaissez pas cette personne, ignorez cet e-mail.',
    ],
];
