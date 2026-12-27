<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\WorkspaceSetting;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class WorkspaceController extends Controller
{
    /**
     * List user's workspaces.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $workspaces = $user->workspaces()
            ->where('workspace_members.status', 'active')
            ->whereNull('workspaces.deleted_at')
            ->with(['members' => fn($q) => $q->where('status', 'active')->with('role')])
            ->get()
            ->map(function ($workspace) use ($user) {
                $membership = $workspace->members->where('user_id', $user->id)->first();
                return [
                    'id' => $workspace->id,
                    'name' => $workspace->name,
                    'slug' => $workspace->slug,
                    'logo' => $workspace->logo,
                    'status' => $workspace->status,
                    'role' => $membership?->role?->name,
                    'is_owner' => $workspace->owner_id === $user->id,
                    'default_currency' => $workspace->default_currency,
                    'default_locale' => $workspace->default_locale,
                    'timezone' => $workspace->timezone,
                ];
            });

        return response()->json([
            'workspaces' => $workspaces,
        ]);
    }

    /**
     * Create a new workspace.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', 'unique:workspaces'],
            'description' => ['sometimes', 'nullable', 'string'],
            'logo' => ['sometimes', 'nullable', 'string', 'max:255'],
            'default_currency' => ['sometimes', 'string', 'size:3', 'exists:currencies,code'],
            'default_locale' => ['sometimes', 'string', 'size:5', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'message' => 'The given data was invalid.',
                    'details' => $validator->errors(),
                ]
            ], 422);
        }

        $slug = $request->slug ?? Str::slug($request->name) . '-' . Str::random(6);

        $workspace = Workspace::create([
            'name' => $request->name,
            'slug' => $slug,
            'description' => $request->description,
            'logo' => $request->logo,
            'default_currency' => $request->default_currency ?? 'DZD',
            'default_locale' => $request->default_locale ?? 'fr',
            'timezone' => $request->timezone ?? 'Africa/Algiers',
            'owner_id' => $user->id,
            'status' => 'trial',
            'trial_ends_at' => now()->addDays(14),
        ]);

        // Add user as owner
        $ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->first();

        WorkspaceMember::create([
            'workspace_id' => $workspace->id,
            'user_id' => $user->id,
            'role_id' => $ownerRole->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        // Create workspace settings
        WorkspaceSetting::create([
            'workspace_id' => $workspace->id,
        ]);

        return response()->json([
            'message' => 'Workspace created successfully.',
            'workspace' => $workspace,
        ], 201);
    }

    /**
     * Show workspace details.
     */
    public function show(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();

        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You are not a member of this workspace.',
                ]
            ], 403);
        }

        $workspace->load([
            'owner',
            'members' => fn($q) => $q->where('status', 'active')->with('user', 'role'),
            'settings',
            'currentSubscription.plan',
        ]);

        return response()->json([
            'workspace' => [
                'id' => $workspace->id,
                'name' => $workspace->name,
                'slug' => $workspace->slug,
                'description' => $workspace->description,
                'logo' => $workspace->logo,
                'status' => $workspace->status,
                'default_currency' => $workspace->default_currency,
                'default_locale' => $workspace->default_locale,
                'timezone' => $workspace->timezone,
                'trial_ends_at' => $workspace->trial_ends_at,
                'owner' => $workspace->owner?->only(['id', 'name', 'email']),
                'members' => $workspace->members->map(fn($m) => [
                    'id' => $m->id,
                    'user' => $m->user->only(['id', 'name', 'email', 'avatar']),
                    'role' => $m->role?->name,
                    'joined_at' => $m->joined_at,
                ]),
                'settings' => $workspace->settings?->toArray(),
                'subscription' => $workspace->currentSubscription?->load('plan'),
            ],
            'current_user_role' => $membership->role?->name,
        ]);
    }

    /**
     * Update workspace.
     */
    public function update(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();

        // Check if user is owner or admin
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !in_array($membership->role->name, ['owner', 'admin'])) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to update this workspace.',
                ]
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'name' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', 'unique:workspaces,slug,' . $workspace->id],
            'description' => ['sometimes', 'nullable', 'string'],
            'logo' => ['sometimes', 'nullable', 'string', 'max:255'],
            'default_currency' => ['sometimes', 'string', 'size:3', 'exists:currencies,code'],
            'default_locale' => ['sometimes', 'string', 'size:5', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'message' => 'The given data was invalid.',
                    'details' => $validator->errors(),
                ]
            ], 422);
        }

        $workspace->update($request->only([
            'name', 'slug', 'description', 'logo',
            'default_currency', 'default_locale', 'timezone'
        ]));

        return response()->json([
            'message' => 'Workspace updated successfully.',
            'workspace' => $workspace,
        ]);
    }

    /**
     * Delete workspace.
     */
    public function destroy(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();

        // Only owner can delete
        if ($workspace->owner_id !== $user->id) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'Only the workspace owner can delete the workspace.',
                ]
            ], 403);
        }

        $workspace->delete();

        return response()->json([
            'message' => 'Workspace deleted successfully.',
        ]);
    }

    /**
     * Switch current workspace.
     */
    public function switch(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();

        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->first();

        if (!$membership) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You are not a member of this workspace.',
                ]
            ], 403);
        }

        $request->session()->put('workspace_id', $workspace->id);

        return response()->json([
            'message' => 'Workspace switched successfully.',
            'workspace' => [
                'id' => $workspace->id,
                'name' => $workspace->name,
                'slug' => $workspace->slug,
            ],
        ]);
    }
}