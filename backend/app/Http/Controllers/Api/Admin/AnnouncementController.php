<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\PlatformLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class AnnouncementController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Announcement::latest('starts_at')->limit(100)->get()->map(self::format(...))]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $announcement = DB::transaction(function () use ($data, $request) {
            $announcement = Announcement::create([...$data, 'created_by' => $request->user()->id]);
            PlatformLog::record(PlatformLog::ADMIN, 'announcement_created', $announcement);

            return $announcement;
        });

        return response()->json(['data' => self::format($announcement)], 201);
    }

    public function update(Request $request, Announcement $announcement): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($announcement, $data) {
            $announcement->update($data);
            PlatformLog::record(PlatformLog::ADMIN, 'announcement_updated', $announcement);
        });

        return response()->json(['data' => self::format($announcement)]);
    }

    public function destroy(Announcement $announcement): JsonResponse
    {
        DB::transaction(function () use ($announcement) {
            PlatformLog::record(PlatformLog::ADMIN, 'announcement_deleted', $announcement, ['title' => $announcement->title, 'body' => $announcement->body]);
            $announcement->delete();
        });

        return response()->json(status: 204);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'level' => ['required', 'in:info,warning'],
            'title' => ['required', 'array:fr,ar,en'],
            'title.fr' => ['required', 'string', 'max:120'],
            'title.*' => ['nullable', 'string', 'max:120'],
            'body' => ['required', 'array:fr,ar,en'],
            'body.fr' => ['required', 'string', 'max:1000'],
            'body.*' => ['nullable', 'string', 'max:1000'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
        ]);
        // Le navigateur envoie une heure universelle, la base garde l'heure de l'application
        foreach (['starts_at', 'ends_at'] as $date) {
            $data[$date] = empty($data[$date]) ? null : Carbon::parse($data[$date])->setTimezone(config('app.timezone'));
        }

        return $data;
    }

    /** @return array<string, mixed> */
    private static function format(Announcement $announcement): array
    {
        return [
            ...$announcement->only(['id', 'level', 'title', 'body', 'starts_at', 'ends_at']),
            'state' => match (true) {
                $announcement->starts_at->isFuture() => 'scheduled',
                $announcement->ends_at?->isPast() ?? false => 'ended',
                default => 'current',
            },
        ];
    }
}
