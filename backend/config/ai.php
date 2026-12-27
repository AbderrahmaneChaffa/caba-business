<?php

/*
 * Assistant de saisie. Le fournisseur se change ici et dans .env, sans toucher au reste de l'application :
 * tout service compatible avec l'API « chat completions » d'OpenAI convient.
 */
return [
    'provider' => env('AI_PROVIDER', 'nvidia'),

    // Secondes accordees a un essai, puis a l'ensemble des essais (Nginx coupe a 120 s)
    'timeout' => (int) env('AI_TIMEOUT', 30),
    'deadline' => 75,
    'retries' => (int) env('AI_MAX_RETRIES', 3),

    'providers' => [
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
