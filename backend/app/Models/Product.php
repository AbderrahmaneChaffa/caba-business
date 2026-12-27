<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use BelongsToWorkspace, HasFactory, RecordsAudit, SoftDeletes, \App\Models\Concerns\HasUuid;

    /**
     * Indicates if the IDs are auto-incrementing.
     *
     * @var bool
     */
    public $incrementing = false;

    /**
     * The "type" of the auto-incrementing ID.
     *
     * @var string
     */
    protected $keyType = 'uuid';

    protected $fillable = [
        'workspace_id',
        'code',
        'barcode',
        'name',
        'name_ar',
        'name_fr',
        'description',
        'origin_country',
        'category_id',
        'supplier_id',
        'brand_id',
        'base_unit_id',
        'purchase_unit_id',
        'sale_unit_id',
        'weight',
        'volume',
        'length',
        'width',
        'height',
        'costing_method',
        'min_stock_level',
        'max_stock_level',
        'reorder_point',
        'is_active',
        'is_sellable',
        'is_purchasable',
        'track_inventory',
        'attributes',
    ];

    protected $casts = [
        'weight' => 'decimal:6',
        'volume' => 'decimal:6',
        'length' => 'decimal:6',
        'width' => 'decimal:6',
        'height' => 'decimal:6',
        'min_stock_level' => 'decimal:6',
        'max_stock_level' => 'decimal:6',
        'reorder_point' => 'decimal:6',
        'is_active' => 'boolean',
        'is_sellable' => 'boolean',
        'is_purchasable' => 'boolean',
        'track_inventory' => 'boolean',
        'attributes' => 'array',
        'deleted_at' => 'datetime',
    ];

    public function category(): BelongsTo
    {
        return $this->belongsTo(ProductCategory::class, 'category_id');
    }

    /** Fournisseur habituel. Un achat peut en designer un autre. */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function baseUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'base_unit_id');
    }

    public function purchaseUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'purchase_unit_id');
    }

    public function saleUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'sale_unit_id');
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class)->orderBy('name');
    }

    public function packagings(): HasMany
    {
        return $this->hasMany(ProductPackaging::class)->orderBy('quantity');
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class);
    }

    public function purchaseItems(): HasMany
    {
        return $this->hasMany(PurchaseItem::class);
    }

    public function saleItems(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }
}