<?php

namespace App\AI;

/**
 * Modele de langage, quel que soit son fournisseur. Il lit un texte ou des images et rend des champs ;
 * il n'a acces ni a la base ni aux operations de l'application.
 */
interface LanguageModel
{
    /** Une cle est-elle renseignee ? Sinon l'assistant s'annonce indisponible, le reste fonctionne. */
    public function isConfigured(): bool;

    /**
     * @param  array<string, mixed>  $schema  schema JSON de la reponse attendue
     * @param  list<string>  $images  images en « data URL »
     *
     * @throws ModelUnavailable
     */
    public function complete(string $instructions, string $text, array $schema, array $images = []): Completion;
}
