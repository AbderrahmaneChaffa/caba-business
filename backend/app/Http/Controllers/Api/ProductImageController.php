<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Market\PublicImages;
use App\Models\Listing;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\Workspace;
use App\Services\PlanLimits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/** Photos d'un produit. Elles deviennent publiques avec son annonce. */
class ProductImageController extends Controller
{
    private const MAXIMUM = 8;

    public function __construct(private readonly PublicImages $images, private readonly PlanLimits $limits)
    {
    }

    public function index(Workspace $workspace, string $product): JsonResponse
    {
        return $this->all(Product::findOrFail($product));
    }

    public function store(Request $request, Workspace $workspace, string $product): JsonResponse
    {
        $product = Product::findOrFail($product);
        $request->validate(['file' => PublicImages::rules()]);
        $stored = $this->images->store($request->file('file'), 'products');

        try {
            DB::transaction(function () use ($request, $product, $stored) {
                $this->limits->ensureStorageFor($stored['bytes']);
                $current = $product->images()->lockForUpdate()->get();

                if ($current->count() >= self::MAXIMUM) {
                    throw ValidationException::withMessages(['file' => __('validation.too_many_images', ['max' => self::MAXIMUM])]);
                }
                $product->images()->create([
                    'file_path' => $stored['path'], 'file_size' => $stored['bytes'], 'width' => $stored['width'], 'height' => $stored['height'],
                    'sort_order' => ($current->max('sort_order') ?? -1) + 1, 'created_by' => $request->user()->id,
                ]);
            });
        } catch (Throwable $error) {
            $this->images->delete($stored['path']);

            throw $error;
        }

        return $this->all($product)->setStatusCode(201);
    }

    /** Nouvel ordre : la premiere photo est celle des listes. */
    public function update(Request $request, Workspace $workspace, string $product): JsonResponse
    {
        $product = Product::findOrFail($product);
        $data = $request->validate(['order' => ['required', 'array', 'list'], 'order.*' => ['uuid', 'distinct']]);

        DB::transaction(function () use ($product, $data) {
            $images = $product->images()->lockForUpdate()->get()->keyBy('id');
            if ($images->count() !== count($data['order']) || $images->diffKeys(array_flip($data['order']))->isNotEmpty()) {
                throw ValidationException::withMessages(['order' => __('validation.exists', ['attribute' => 'order'])]);
            }
            foreach ($data['order'] as $position => $id) {
                $images[$id]->update(['sort_order' => $position]);
            }
        });

        return $this->all($product);
    }

    public function destroy(Workspace $workspace, string $product, string $image): JsonResponse
    {
        $product = Product::findOrFail($product);
        $image = ProductImage::where('product_id', $product->id)->findOrFail($image);

        DB::transaction(function () use ($product, $image) {
            $isLast = $product->images()->lockForUpdate()->get()->count() === 1;
            if ($isLast && Listing::where('product_id', $product->id)->whereIn('status', ['pending', 'published'])->exists()) {
                throw new ApiException(409, 'LAST_IMAGE', 'A published listing must keep at least one picture.');
            }
            $image->delete();
        });
        $this->images->delete($image->file_path);

        return $this->all($product);
    }

    private function all(Product $product): JsonResponse
    {
        return response()->json(['data' => $product->images()->orderBy('sort_order')->orderBy('id')->get()->map(fn (ProductImage $image) => ['id' => $image->id, ...$image->card()])]);
    }
}
