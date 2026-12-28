<?php

namespace App\Http\Controllers\Api\Admin\Market;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Market\ListingService;
use App\Models\MarketCategory;
use App\Models\PlatformLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Categories publiques. Chaque ecriture rend la liste entiere : l'ordre d'une seule depend des autres. */
class CategoryController extends Controller
{
    public function index(): JsonResponse
    {
        $categories = MarketCategory::withCount(['listings' => fn ($listings) => $listings->withoutGlobalScope('workspace')])->orderBy('position')->orderBy('slug')->get();

        return response()->json(['data' => $categories->map(fn (MarketCategory $category) => $category->only(['id', 'slug', 'name', 'icon', 'is_active', 'listings_count']))]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($data) {
            $category = MarketCategory::create([...$data, 'slug' => $this->address($data['name']['fr']), 'position' => (int) MarketCategory::max('position') + 1]);
            PlatformLog::record(PlatformLog::ADMIN, 'market_category_created', $category);
        });

        return $this->index()->setStatusCode(201);
    }

    /** L'adresse web ne change pas : des liens la citent deja. */
    public function update(Request $request, ListingService $listings, MarketCategory $category): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($listings, $category, $data) {
            $before = $category->only(array_keys($data));
            $category->update($data);
            $listings->categoryRenamed($category, $before['name']);
            PlatformLog::record(PlatformLog::ADMIN, 'market_category_updated', $category, ['before' => $before, 'after' => $data]);
        });

        return $this->index();
    }

    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array', 'list'], 'ids.*' => ['uuid', 'distinct']]);
        DB::transaction(function () use ($data) {
            foreach ($data['ids'] as $position => $id) {
                MarketCategory::whereKey($id)->update(['position' => $position]);
            }
        });

        return $this->index();
    }

    public function destroy(MarketCategory $category): JsonResponse
    {
        DB::transaction(function () use ($category) {
            if ($category->listings()->withoutGlobalScope('workspace')->exists()) {
                throw new ApiException(409, 'CATEGORY_IN_USE', 'Listings use this category: hide it instead.');
            }
            PlatformLog::record(PlatformLog::ADMIN, 'market_category_deleted', $category, $category->only(['slug', 'name']));
            $category->delete();
        });

        return $this->index();
    }

    /** @return array{name: array<string, string>, icon: string, is_active: bool} */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            // Les trois langues : la vitrine n'en a pas d'autre a montrer
            'name' => ['required', 'array:fr,ar,en'],
            'name.fr' => ['required', 'string', 'max:60'],
            'name.ar' => ['required', 'string', 'max:60'],
            'name.en' => ['required', 'string', 'max:60'],
            'icon' => ['required', Rule::in(MarketCategory::ICONS)],
            'is_active' => ['required', 'boolean'],
        ]);

        return ['name' => Arr::only($data['name'], ['fr', 'ar', 'en']), 'icon' => $data['icon'], 'is_active' => (bool) $data['is_active']];
    }

    private function address(string $name): string
    {
        $base = Str::limit(Str::slug($name) ?: 'categorie', 50, '');

        for ($slug = $base, $i = 2; MarketCategory::where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }
}
