<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\NoticeResource;
use App\Models\Notice;
use App\Models\NotificationPreference;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Services\Notifier;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Notifications du membre connecte, et de lui seul : aucune permission n'ouvre celles d'un autre. */
class NotificationController extends Controller
{
    public function __construct(private readonly Notifier $notifier)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $unreadOnly = $request->validate(['unread' => ['nullable', 'boolean']])['unread'] ?? false;

        return NoticeResource::collection(
            $this->mine($request)->when($unreadOnly, fn (Builder $query) => $query->whereNull('read_at'))
                ->orderByDesc('created_at')->orderByDesc('id')->paginate($this->perPage($request))
        )->additional(['unread' => $this->unread($request)]);
    }

    /** Lu regulierement par l'application ouverte : le nombre seul. */
    public function count(Request $request): JsonResponse
    {
        return response()->json(['data' => ['unread' => $this->unread($request)]]);
    }

    public function read(Request $request, Workspace $workspace, string $notification): Response
    {
        $notice = $this->mine($request)->findOrFail($notification);
        if (!$notice->read_at) {
            $notice->update(['read_at' => now()]);
        }

        return response()->noContent();
    }

    public function readAll(Request $request): Response
    {
        $this->mine($request)->whereNull('read_at')->update(['read_at' => now()]);

        return response()->noContent();
    }

    public function preferences(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->notifier->preferences($this->member($request))]);
    }

    public function updatePreferences(Request $request): JsonResponse
    {
        $member = $this->member($request);
        $choices = $request->validate([
            'preferences' => ['required', 'array', 'list', 'max:' . count(Notice::EVENTS)],
            'preferences.*.event' => ['required', 'distinct', Rule::in(Notice::eventsFor($member->role))],
            'preferences.*.app' => ['required', 'boolean'],
            'preferences.*.email' => ['required', 'boolean'],
        ])['preferences'];

        DB::transaction(function () use ($member, $choices) {
            foreach ($choices as $choice) {
                foreach (array_keys(NotificationPreference::CHANNELS) as $channel) {
                    NotificationPreference::updateOrCreate(
                        ['user_id' => $member->user_id, 'event' => $choice['event'], 'channel' => $channel],
                        ['enabled' => $choice[$channel]],
                    );
                }
            }
        });

        return $this->preferences($request);
    }

    /** @return Builder<Notice> */
    private function mine(Request $request): Builder
    {
        return Notice::query()->readableBy($this->member($request));
    }

    private function unread(Request $request): int
    {
        return $this->mine($request)->whereNull('read_at')->count();
    }

    private function member(Request $request): WorkspaceMember
    {
        return $request->user()->currentWorkspaceMembership;
    }
}
