<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LandedCost;
use App\Models\Purchase;
use App\Models\Trip;
use App\Models\Workspace;
use App\Services\LandedCostReport;
use Illuminate\Http\JsonResponse;

/** Lecture seule : les couts sont calcules a chaque ecriture d'un achat ou d'une depense. */
class LandedCostController extends Controller
{
    public function __construct(private readonly LandedCostReport $report)
    {
    }

    public function purchase(Workspace $workspace, string $purchase): JsonResponse
    {
        return response()->json(['data' => $this->report->ofPurchase(Purchase::findOrFail($purchase))]);
    }

    public function trip(Workspace $workspace, string $trip): JsonResponse
    {
        return response()->json(['data' => $this->report->ofTrip(Trip::findOrFail($trip))]);
    }

    /** Versions successives du cout d'une ligne, de la plus recente a la premiere. */
    public function history(Workspace $workspace, string $purchase, string $item): JsonResponse
    {
        $item = Purchase::findOrFail($purchase)->items()->findOrFail($item);
        $versions = LandedCost::with('calculatedBy')->where('purchase_item_id', $item->id)->orderByDesc('version')->limit(100)->get();

        return response()->json(['data' => $versions->map(fn (LandedCost $cost) => [
            'version' => $cost->version,
            'is_current' => $cost->is_current,
            'is_estimated' => $cost->is_estimated,
            'product_cost_dzd' => $cost->product_cost,
            'expenses_dzd' => $cost->expenses_total,
            'total_dzd' => $cost->total_landed_cost,
            'quantity_base' => $cost->quantity_base,
            'unit_cost_dzd' => $cost->landed_cost_per_unit_dzd,
            'expenses' => array_column($cost->allocation_details, 'code'),
            'calculated_at' => $cost->calculated_at,
            'calculated_by' => $cost->calculatedBy?->name,
        ])]);
    }
}
