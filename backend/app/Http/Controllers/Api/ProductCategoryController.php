<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CategoryResource;
use App\Models\ProductCategory;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class ProductCategoryController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return CategoryResource::collection(ProductCategory::withCount('products')->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $category = ProductCategory::create($request->validate($this->rules('required')));

        return (new CategoryResource($category))->response()->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $category): CategoryResource
    {
        $category = ProductCategory::findOrFail($category);
        $category->update($request->validate($this->rules('sometimes', $category->id)));

        return new CategoryResource($category);
    }

    /**
     * Les produits de la categorie restent, sans categorie.
     */
    public function destroy(Workspace $workspace, string $category): Response
    {
        ProductCategory::findOrFail($category)->delete();

        return response()->noContent();
    }

    private function rules(string $presence, ?string $ignoredId = null): array
    {
        return [
            'name' => ['bail', $presence, 'string', 'max:150', function (string $attribute, mixed $value, Closure $fail) use ($ignoredId) {
                // « Chaussures » et « chaussures » sont la meme categorie
                $taken = ProductCategory::where('workspace_id', CurrentWorkspace::id())
                    ->whereRaw('lower(name) = lower(?)', [$value])
                    ->when($ignoredId, fn ($query) => $query->whereKeyNot($ignoredId))
                    ->exists();

                if ($taken) {
                    $fail('validation.unique')->translate();
                }
            }],
            'description' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
