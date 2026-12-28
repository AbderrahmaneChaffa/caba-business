<?php

namespace App\Http\Controllers\Api\Market;

use App\Http\Controllers\Controller;
use App\Market\ListingPrice;
use App\Market\PublicListing;
use App\Market\SearchText;
use App\Models\Listing;
use App\Models\MarketCategory;
use App\Models\Store;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;

/** Annonces publiees : accueil, recherche, fiche. La base ne montre ici que ce qui est public. */
class ListingController extends Controller
{
    private const SORTS = ['relevance', 'newest', 'price', '-price', 'popular'];

    /** Ressemblance a partir de laquelle un mot mal ecrit est reconnu. Plus bas, un produit introuvable en trouve d'autres. */
    private const LIKENESS = 0.45;

    /** Au-dela, un resultat approche n'apprend plus rien. */
    private const APPROXIMATE = 200;

    public function home(): JsonResponse
    {
        $take = fn (Builder $query, int $count = 8) => $this->cards($query->where(fn ($query) => $query->whereNull('available')->orWhere('available', '>', 0))->limit($count)->get());

        return response()->json(['data' => [
            // « Populaires » veut dire vendus : la section reste vide tant que rien ne l'a ete
            'popular' => $take($this->sorted($this->live()->where('sold_count', '>', 0), 'popular')),
            'newest' => $take($this->sorted($this->live(), 'newest')),
            'promotions' => $take($this->promoted($this->live())->orderBy('promo_until')->orderBy('id')),
            'stores' => Store::open()->withCount(['listings as listings_count' => fn ($query) => $query->live()])
                ->orderByDesc('listings_count')->orderBy('name')->limit(6)->get()->map(MarketController::card(...)),
            'categories' => $this->categories(),
        ]]);
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:60'],
            'store' => ['nullable', 'string', 'max:60'],
            'min_price' => ['nullable', 'numeric', 'min:0', 'max:1000000000'],
            'max_price' => ['nullable', 'numeric', 'min:0', 'max:1000000000'],
            'in_stock' => ['nullable', 'in:0,1'],
            'promo' => ['nullable', 'in:0,1'],
            'sort' => ['nullable', 'in:' . implode(',', self::SORTS)],
            'per_page' => ['nullable', 'integer', 'between:1,48'],
        ]);
        $words = SearchText::words($data['search'] ?? '');
        $price = ListingPrice::sql();
        $query = $this->live()
            ->when($data['category'] ?? null, fn ($query, $slug) => $query->whereRelation('category', 'slug', $slug))
            ->when($data['store'] ?? null, fn ($query, $slug) => $query->whereRelation('store', 'slug', $slug))
            ->when(isset($data['min_price']), fn ($query) => $query->whereRaw("{$price} >= ?", [$data['min_price']]))
            ->when(isset($data['max_price']), fn ($query) => $query->whereRaw("{$price} <= ?", [$data['max_price']]))
            ->when(($data['in_stock'] ?? null) === '1', fn ($query) => $query->where(fn ($query) => $query->whereNull('available')->orWhere('available', '>', 0)))
            ->when(($data['promo'] ?? null) === '1', fn ($query) => $this->promoted($query));
        $isApproximate = false;

        if ($words) {
            $exact = (clone $query)->where(fn ($query) => array_map(fn (string $word) => $query->where('search_text', 'like', '%' . addcslashes($word, '%_\\') . '%'), $words));
            // Rien d'exact : une lettre oubliee ou en trop ne doit pas donner une page vide
            $isApproximate = !(clone $exact)->exists();
            $query = $isApproximate ? $query->whereKey($this->closest($query, implode(' ', $words))) : $exact;
        }
        $sort = $data['sort'] ?? ($words ? 'relevance' : 'newest');
        $page = $this->sorted($query, $sort === 'relevance' && !$words ? 'newest' : $sort, implode(' ', $words))->paginate($data['per_page'] ?? 24);

        return response()->json([
            'data' => $this->cards(collect($page->items())),
            'meta' => [...Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']), 'is_approximate' => $isApproximate && $page->total() > 0],
        ]);
    }

    public function show(string $slug): JsonResponse
    {
        $listing = $this->live()->with('store.deliveryRates')->where('slug', $slug)->firstOrFail();
        $similar = $listing->market_category_id === null ? collect() : $this->sorted(
            $this->live()->where('market_category_id', $listing->market_category_id)->whereKeyNot($listing->id), 'popular'
        )->limit(4)->get();

        return response()->json(['data' => [...PublicListing::page($listing), 'similar' => $this->cards($similar)]]);
    }

    /** @return Builder<Listing> */
    private function live(): Builder
    {
        return Listing::live()->with(['store', 'category', 'variants', 'images']);
    }

    private function promoted(Builder $query): Builder
    {
        $today = ListingPrice::today();

        return $query->where(fn ($query) => $query->whereNotNull('promo_price')->orWhereHas('variants', fn ($variants) => $variants->where('is_active', true)->whereNotNull('promo_price')))
            ->where(fn ($query) => $query->whereNull('promo_from')->orWhere('promo_from', '<=', $today))
            ->where(fn ($query) => $query->whereNull('promo_until')->orWhere('promo_until', '>=', $today));
    }

    /**
     * Annonces dont le texte ressemble le plus a la recherche. La base compare chaque annonce : une seule lecture
     * sert donc a les compter, a les trier et a les montrer.
     *
     * @return Collection<int, string>
     */
    private function closest(Builder $query, string $search): Collection
    {
        return (clone $query)->toBase()->selectRaw('listings.id, word_similarity(?, search_text) as likeness', [$search])
            ->whereRaw('word_similarity(?, search_text) > ?', [$search, self::LIKENESS])
            ->orderByDesc('likeness')->limit(self::APPROXIMATE)->pluck('id');
    }

    /** L'identifiant departage les egalites : une annonce ne parait jamais sur deux pages. */
    private function sorted(Builder $query, string $sort, string $search = ''): Builder
    {
        $price = ListingPrice::sql();

        match ($sort) {
            'relevance' => $query->orderByRaw('word_similarity(?, search_text) desc, sold_count desc', [$search]),
            'price' => $query->orderByRaw("{$price} asc"),
            '-price' => $query->orderByRaw("{$price} desc"),
            'popular' => $query->orderByDesc('sold_count')->orderByDesc('published_at'),
            default => $query->orderByDesc('published_at'),
        };

        return $query->orderBy('listings.id');
    }

    /** @param  Collection<int, Listing>  $listings */
    private function cards(Collection $listings): array
    {
        return $listings->map(PublicListing::card(...))->all();
    }

    /** Categories, avec le nombre d'annonces visibles. */
    private function categories(): array
    {
        return MarketCategory::where('is_active', true)->withCount(['listings as listings_count' => fn ($query) => $query->live()])->orderBy('position')->get()
            ->map(fn (MarketCategory $category) => [...$category->card(), 'listings_count' => $category->listings_count])->all();
    }
}
