<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\SystemSetting;
use App\Support\Features;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;

class PlatformController extends Controller
{
    /** Public : inscriptions ouvertes ou non, comment joindre le support, et ou en sont les fonctions annoncees. */
    public function show(): JsonResponse
    {
        return response()->json(['data' => [
            ...Arr::only(SystemSetting::current(), ['registrations_open', 'support_email', 'support_phone']),
            'features' => Features::all(),
        ]]);
    }

    public function announcements(): JsonResponse
    {
        $locale = app()->getLocale();

        return response()->json(['data' => Announcement::current()->latest('starts_at')->limit(5)->get()->map(fn (Announcement $item) => [
            'id' => $item->id,
            'level' => $item->level,
            'title' => $item->text('title', $locale),
            'body' => $item->text('body', $locale),
            // Un message corrige est montre de nouveau a ceux qui l'avaient masque
            'version' => $item->updated_at->timestamp,
        ])]);
    }
}
