<?php

namespace App\Http\Controllers\Api\Market;

use App\Http\Controllers\Controller;
use App\Market\CaseService;
use App\Models\Listing;
use App\Models\MarketCase;
use App\Models\Store;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Signalement d'une annonce ou d'une boutique visible, avec ou sans compte. */
class ReportController extends Controller
{
    public function store(Request $request, CaseService $cases): JsonResponse
    {
        $data = $request->validate([
            'listing' => ['required_without:store', 'prohibits:store', 'string', 'max:120'],
            'store' => ['required_without:listing', 'string', 'max:60'],
            'reason' => ['required', Rule::in(MarketCase::REPORT_REASONS)],
            'message' => ['nullable', 'required_if:reason,other', 'string', 'max:1000'],
        ]);
        $listing = isset($data['listing']) ? Listing::live()->with('store')->where('slug', $data['listing'])->firstOrFail() : null;
        $store = $listing->store ?? Store::open()->where('slug', $data['store'])->firstOrFail();
        $cases->report($store, $listing, $data['reason'], $data['message'] ?? null, $request->user('sanctum'));

        return response()->json(status: 204);
    }
}
