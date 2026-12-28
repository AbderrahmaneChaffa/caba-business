<?php

namespace App\Services;

use App\Models\Notice;
use App\Models\NotificationPreference;
use App\Models\WorkspaceMember;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Previent les membres d'un espace que leur role autorise a connaitre l'evenement. Appele aussi par
 * l'administration et les taches planifiees, hors de tout espace courant : l'espace est toujours explicite.
 */
class Notifier
{
    /**
     * @param  key-of<Notice::EVENTS>  $event
     * @param  array<string, mixed>  $data
     * @param  string|null  $only  un seul membre, s'il a encore le droit de lire l'evenement
     * @param  string|null  $except  l'auteur de l'action, qui la connait deja
     */
    public function tell(string $workspaceId, string $event, array $data, ?string $only = null, ?string $except = null): void
    {
        $users = WorkspaceMember::where('workspace_id', $workspaceId)->where('status', 'active')
            ->whereRelation('user', 'is_active', true)
            ->whereHas('role.permissions', fn ($query) => $query->whereIn('name', Notice::EVENTS[$event]))
            ->when($only, fn ($query) => $query->where('user_id', $only))
            ->when($except, fn ($query) => $query->where('user_id', '!=', $except))
            ->pluck('user_id');
        $choices = $this->choices($workspaceId, $users);

        $rows = $users->map(fn (string $user) => [
            'id' => (string) Str::uuid(),
            'workspace_id' => $workspaceId,
            'user_id' => $user,
            'type' => $event,
            'data' => json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'in_app' => $this->wants($choices, $user, $event, 'app'),
            'by_email' => !in_array($event, Notice::OWN_EMAIL, true) && $this->wants($choices, $user, $event, 'email'),
            'created_at' => now(),
        ])->filter(fn (array $row) => $row['in_app'] || $row['by_email']);

        Notice::withoutGlobalScope('workspace')->insert($rows->values()->all());
    }

    /**
     * Reglages d'un membre pour les evenements que son role lui permet de recevoir.
     *
     * @return list<array{event: string, app: bool, email: bool, email_possible: bool}>
     */
    public function preferences(WorkspaceMember $member): array
    {
        $choices = $this->choices($member->workspace_id, collect([$member->user_id]));

        return array_map(fn (string $event) => [
            'event' => $event,
            'app' => $this->wants($choices, $member->user_id, $event, 'app'),
            'email' => !in_array($event, Notice::OWN_EMAIL, true) && $this->wants($choices, $member->user_id, $event, 'email'),
            'email_possible' => !in_array($event, Notice::OWN_EMAIL, true),
        ], Notice::eventsFor($member->role));
    }

    /** @return Collection<string, bool> « utilisateur evenement canal » => choix */
    private function choices(string $workspaceId, Collection $users): Collection
    {
        return NotificationPreference::withoutGlobalScope('workspace')->where('workspace_id', $workspaceId)->whereIn('user_id', $users)->get()
            ->mapWithKeys(fn (NotificationPreference $choice) => ["{$choice->user_id} {$choice->event} {$choice->channel}" => $choice->enabled]);
    }

    private function wants(Collection $choices, string $user, string $event, string $channel): bool
    {
        return $choices->get("{$user} {$event} {$channel}", NotificationPreference::defaultFor($event, $channel));
    }
}
