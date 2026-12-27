<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\PlatformLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;

/** Journal de la plateforme, en lecture seule. */
class LogController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['sometimes', 'in:security,admin,system'],
            'event' => ['sometimes', 'string', 'max:60'],
            'search' => ['sometimes', 'string', 'max:100'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
        ]);
        $query = PlatformLog::with(['user', 'workspace'])
            ->when($data['category'] ?? null, fn ($query, $category) => $query->where('category', $category))
            ->when($data['event'] ?? null, fn ($query, $event) => $query->where('event', $event))
            ->when($data['from'] ?? null, fn ($query, $day) => $query->where('created_at', '>=', $day))
            ->when($data['to'] ?? null, fn ($query, $day) => $query->where('created_at', '<', Carbon::parse($day)->addDay()));
        if (isset($data['search'])) {
            $pattern = '%' . addcslashes($data['search'], '%_\\') . '%';
            $query->where(fn ($query) => $query->where('label', 'ilike', $pattern)->orWhere('ip_address', 'ilike', $pattern)
                ->orWhereHas('user', fn ($user) => $user->where('email', 'ilike', $pattern)->orWhere('name', 'ilike', $pattern)));
        }
        $page = $query->latest('created_at')->orderBy('id')->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map(self::format(...)),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    /** @return array<string, mixed> */
    public static function format(PlatformLog $log): array
    {
        return [
            ...$log->only(['id', 'category', 'event', 'label', 'reason', 'details', 'ip_address']),
            'target' => $log->target_type ? ['type' => $log->target_type, 'id' => $log->target_id] : null,
            'user' => $log->user?->only(['id', 'name', 'email']),
            'at' => $log->created_at,
        ];
    }
}
