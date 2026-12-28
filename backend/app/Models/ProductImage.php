<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Market\PublicImages;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Photo d'un produit. La premiere est celle des listes. « file_path » est un nom sans extension (PublicImages). */
class ProductImage extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $guarded = ['id', 'workspace_id'];

    protected $casts = ['file_size' => 'integer', 'width' => 'integer', 'height' => 'integer', 'sort_order' => 'integer'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** @return array<string, mixed> */
    public function card(): array
    {
        return [...PublicImages::urls($this->file_path), ...$this->only(['width', 'height'])];
    }
}
