<?php

return [
    'array' => 'Le champ :attribute doit être une liste.',
    'boolean' => 'Le champ :attribute doit être vrai ou faux.',
    'confirmed' => 'La confirmation ne correspond pas.',
    'email' => 'L\'adresse e-mail n\'est pas valide.',
    'exists' => 'La valeur choisie pour :attribute n\'existe pas.',
    'in' => 'La valeur choisie pour :attribute n\'est pas valide.',
    'integer' => 'Le champ :attribute doit être un nombre entier.',
    'max' => [
        'string' => 'Le champ :attribute ne doit pas dépasser :max caractères.',
        'numeric' => 'Le champ :attribute ne doit pas dépasser :max.',
    ],
    'min' => [
        'string' => 'Le champ :attribute doit contenir au moins :min caractères.',
        'numeric' => 'Le champ :attribute doit être au moins :min.',
    ],
    'required' => 'Le champ :attribute est obligatoire.',
    'required_without' => 'Le champ :attribute est obligatoire.',
    'size' => [
        'string' => 'Le champ :attribute doit contenir :size caractères.',
    ],
    'string' => 'Le champ :attribute doit être un texte.',
    'timezone' => 'Le fuseau horaire n\'est pas valide.',
    'unique' => 'Cette valeur est déjà utilisée.',
    'uuid' => 'L\'identifiant n\'est pas valide.',

    'custom' => [
        'email' => ['unique' => 'Un compte existe déjà avec cette adresse e-mail.'],
    ],

    'attributes' => [
        'name' => 'nom',
        'workspace_name' => 'nom de l\'entreprise',
        'email' => 'adresse e-mail',
        'password' => 'mot de passe',
        'current_password' => 'mot de passe actuel',
        'phone' => 'téléphone',
        'locale' => 'langue',
        'timezone' => 'fuseau horaire',
        'role_id' => 'rôle',
    ],
];
