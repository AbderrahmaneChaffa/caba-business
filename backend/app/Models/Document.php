<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/**
 * Fichier joint a une fiche. Le fichier est range hors du dossier public et n'est servi que par l'API.
 */
class Document extends Model
{
    use BelongsToWorkspace, RecordsAudit, \App\Models\Concerns\HasUuid;

    public const TYPES = ['invoice', 'receipt', 'label', 'shipping', 'customs', 'other'];

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'workspace_id', 'uploaded_by', 'type', 'file_path', 'file_name', 'mime_type', 'file_size',
        'width', 'height', 'page_count', 'related_type', 'related_id', 'status', 'notes', 'checksum',
    ];

    protected $hidden = ['file_path', 'checksum'];

    protected $casts = ['file_size' => 'integer'];

    public function related(): MorphTo
    {
        return $this->morphTo();
    }

    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
