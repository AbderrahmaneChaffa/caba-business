<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Facture ou avoir. « content » garde ce qui a ete imprime ; la base refuse qu'on y touche ensuite. */
class Invoice extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    public const LANGUAGES = ['fr', 'ar', 'en'];

    protected $fillable = [
        'kind', 'sale_id', 'sale_return_id', 'invoice_id', 'number', 'series', 'sequence', 'invoice_date', 'status', 'language',
        'total_amount', 'content', 'issued_at', 'created_by', 'sent_at', 'sent_to', 'cancelled_at', 'cancelled_by', 'cancel_reason',
    ];

    /** Hors du journal : la facture garde deja son contenu. */
    protected $hidden = ['content'];

    protected $casts = [
        'invoice_date' => 'date',
        'total_amount' => 'decimal:6',
        'content' => 'array',
        'issued_at' => 'datetime',
        'sent_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    public function scopeValid(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), 'issued');
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function saleReturn(): BelongsTo
    {
        return $this->belongsTo(SaleReturn::class);
    }

    /** Facture que corrige cet avoir. */
    public function original(): BelongsTo
    {
        return $this->belongsTo(self::class, 'invoice_id');
    }

    public function creditNotes(): HasMany
    {
        return $this->hasMany(self::class, 'invoice_id')->orderBy('sequence');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }
}
