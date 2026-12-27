<?php

namespace App\Support;

use App\Models\WorkspaceSetting;

/**
 * Identite imprimee sur les factures et numerotation. Aucune mention n'est imposee : l'entreprise remplit
 * celles que la reglementation lui demande, une mention vide n'est pas imprimee.
 */
final class InvoiceSettings
{
    /** Mentions reprises telles quelles dans chaque facture. */
    public const IDENTITY = ['legal_name', 'activity', 'address', 'city', 'phone', 'email', 'registry', 'tax_id', 'stats_id', 'tax_article', 'bank_account'];

    private const DEFAULTS = [
        'legal_name' => null, 'activity' => null, 'address' => null, 'city' => null, 'phone' => null, 'email' => null,
        'registry' => null, 'tax_id' => null, 'stats_id' => null, 'tax_article' => null, 'bank_account' => null,
        'tax_label' => null, 'footer' => null, 'language' => 'fr',
        'invoice_prefix' => 'FAC', 'credit_note_prefix' => 'AV',
        // Reprise d'une numerotation commencee ailleurs ; ne vaut que pour l'annee ou elle a ete saisie
        'first_number' => 1, 'first_number_year' => null,
        'logo_path' => null,
    ];

    /** @return array<string, mixed> */
    public static function get(): array
    {
        $saved = WorkspaceSetting::where('workspace_id', CurrentWorkspace::id())->value('invoice_settings') ?? [];

        return [...self::DEFAULTS, ...array_intersect_key($saved, self::DEFAULTS)];
    }

    /** @param  array<string, mixed>  $changes */
    public static function put(array $changes): void
    {
        $settings = WorkspaceSetting::firstOrNew(['workspace_id' => CurrentWorkspace::id()]);
        $settings->invoice_settings = [...self::get(), ...$changes];
        $settings->save();
    }
}
