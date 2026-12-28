<?php

/*
 * Services d'intelligence artificielle. Tout est facultatif : sans cle, les fonctions concernees s'affichent
 * « Bientot disponible » et rien n'est envoye (App\Support\Features).
 *
 * Changer de fournisseur : ajouter une entree a « providers » et la choisir avec AI_PROVIDER. Tout service
 * compatible avec l'API « chat completions » d'OpenAI convient ; un autre demande une classe qui implemente
 * App\AI\LanguageModel.
 */
return [
    'provider' => env('AI_PROVIDER', 'nvidia'),

    // Secondes accordees a un essai, puis a l'ensemble des essais (Nginx coupe a 120 s)
    'timeout' => (int) env('AI_TIMEOUT', 30),
    'deadline' => 75,
    'retries' => (int) env('AI_MAX_RETRIES', 3),

    'providers' => [
        'openai' => [
            'name' => 'OpenAI',
            'url' => 'https://api.openai.com/v1',
            'key' => env('OPENAI_API_KEY'),
            // Aucun modele par defaut : a choisir et a essayer avec « php artisan ai:check »
            'model' => env('OPENAI_MODEL'),
            'vision_model' => env('OPENAI_VISION_MODEL', env('OPENAI_MODEL')),
            'options' => [],
            'price' => ['input' => env('AI_PRICE_INPUT', '0'), 'output' => env('AI_PRICE_OUTPUT', '0')],
        ],
        'nvidia' => [
            // Nom annonce a la personne dont le texte est envoye
            'name' => 'NVIDIA',
            'url' => env('NVIDIA_BASE_URL', 'https://integrate.api.nvidia.com/v1'),
            'key' => env('NVIDIA_API_KEY'),
            'model' => env('NVIDIA_MODEL', 'nvidia/nemotron-3-ultra-550b-a55b'),
            // Le modele principal ne lit pas les images
            'vision_model' => env('NVIDIA_VISION_MODEL', 'nvidia/nemotron-3.5-super-vl-120b-a12b'),
            // Reponse directe : relever des champs ne demande pas de raisonnement detaille, long et couteux
            'options' => ['chat_template_kwargs' => ['enable_thinking' => false]],
            // Dollars par million de jetons, pour estimer la depense. Zero tant que le tarif n'est pas renseigne.
            'price' => ['input' => env('AI_PRICE_INPUT', '0'), 'output' => env('AI_PRICE_OUTPUT', '0')],
        ],
    ],
];
