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
    'support' => [
        'subject' => 'Le support demande à consulter « :workspace »',
        'greeting' => 'Bonjour,',
        'intro' => 'Notre support souhaite consulter votre espace « :workspace » pour vous aider.',
        'reason' => 'Motif : :reason',
        'limits' => 'Rien n\'est visible sans votre accord. Si vous acceptez, l\'accès est en lecture seule, dure :hours heures au plus, et vous pouvez l\'arrêter à tout moment.',
        'action' => 'Répondre à la demande',
        'ignore' => 'Sans réponse de votre part, l\'accès reste fermé.',
    ],
    'invoice' => [
        'subject' => 'Facture :number de :company',
        'greeting' => 'Bonjour,',
        'intro' => 'Vous trouverez ci-joint la facture :number de :company.',
        'reply' => 'Cet e-mail est envoyé par Caba Business pour le compte de :company.',
    ],
    'credit_note' => [
        'subject' => 'Avoir :number de :company',
        'intro' => 'Vous trouverez ci-joint l\'avoir :number de :company.',
    ],
];
