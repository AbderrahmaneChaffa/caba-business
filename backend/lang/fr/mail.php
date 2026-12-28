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
    'subscription' => [
        'action' => 'Voir mon abonnement',
        'trial_ending' => [
            'subject' => 'L\'essai de « :workspace » se termine le :date',
            'intro' => 'La période d\'essai de votre espace « :workspace » se termine le :date.',
            'next' => 'Choisissez une offre avant cette date pour continuer sans interruption. Sinon, vos données restent consultables et exportables, mais rien de nouveau ne peut être enregistré.',
        ],
        'trial_ended' => [
            'subject' => 'L\'essai de « :workspace » est terminé',
            'intro' => 'La période d\'essai de votre espace « :workspace » est terminée.',
            'next' => 'Vos données sont conservées : vous pouvez les consulter et les exporter. Pour enregistrer de nouvelles opérations, choisissez une offre, même gratuite.',
        ],
        'ending' => [
            'subject' => 'Votre abonnement se termine le :date',
            'intro' => 'La période payée de votre espace « :workspace » (offre :plan) se termine le :date.',
            'next' => 'Pour la renouveler, faites votre virement et envoyez son justificatif depuis la page Abonnement. Après l\'échéance, vous gardez :days jours pour régler.',
        ],
        'past_due' => [
            'subject' => '« :workspace » est passé en lecture seule',
            'intro' => 'La période payée de votre espace « :workspace » est terminée et n\'a pas été renouvelée.',
            'next' => 'Vos données sont conservées : vous pouvez les consulter et les exporter. L\'accès complet revient dès que votre paiement est validé.',
        ],
        'payment_approved' => [
            'subject' => 'Votre paiement est validé',
            'intro' => 'Votre paiement pour l\'espace « :workspace » a été reçu.',
            'next' => 'L\'offre :plan est payée jusqu\'au :date. Merci.',
        ],
        'payment_rejected' => [
            'subject' => 'Votre justificatif n\'a pas pu être accepté',
            'intro' => 'Le justificatif envoyé pour l\'espace « :workspace » n\'a pas pu être accepté. Motif : :reason',
            'next' => 'Vous pouvez en envoyer un autre depuis la page Abonnement.',
        ],
    ],
    'summary' => [
        'subject' => 'Votre résumé du matin · :workspace',
        'intro' => 'Voici ce qui demande votre attention dans « :workspace ».',
        'action' => 'Voir mes notifications',
        'stop' => 'Vous recevez ce résumé parce que vous l\'avez demandé. Vous pouvez l\'arrêter dans Notifications > Mes choix.',
        'dinar' => 'DA',
        'expense_submitted' => 'Dépense à approuver : :code, :amount, saisie par :by.',
        'expense_decided' => [
            'approved' => 'Votre dépense :code (:amount) a été approuvée par :by.',
            'rejected' => 'Votre dépense :code (:amount) a été refusée par :by. Motif : :reason',
            'cancelled' => 'Votre dépense :code (:amount) a été annulée par :by. Motif : :reason',
        ],
        'late_customers' => 'Ventes dont l\'échéance est passée : :count, soit :total à encaisser (:names).',
        'late_purchases' => 'Achats attendus et pas encore reçus : :count (:names).',
        'low_stock' => 'Produits au seuil d\'alerte ou en dessous : :count (:names).',
        'member_joined' => ':name a rejoint l\'équipe.',
    ],
];
