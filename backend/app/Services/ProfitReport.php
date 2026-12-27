<?php

namespace App\Services;

use App\Models\ExpenseCategory;
use App\Models\InventoryBatch;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\Trip;
use App\Support\CurrentWorkspace;
use App\Support\Margin;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder as Trips;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Ce que l'entreprise gagne vraiment (FINANCIAL_BUSINESS_RULES, sections 6, 8 et 10). Tout se calcule a la
 * lecture, depuis les operations : aucun total recopie ne peut donc diverger.
 *
 * - Benefice brut : ventes moins cout fige des pieces vendues. Une vente compte a sa date, un retour a la sienne.
 * - Frais arrives apres la vente : le cout d'une vente ne change plus, mais une depense de transport connue
 *   plus tard a bien coute. Elle est reprise a part, sur les pieces deja vendues.
 * - Benefice net : brut, moins ces frais, moins les pertes de stock, moins les depenses qu'aucun produit ne
 *   porte. Une depense repartie sur des produits est deja dans leur cout : elle n'est pas comptee deux fois.
 */
class ProfitReport
{
    /**
     * @return array<string, mixed>
     */
    public function overview(string $from, string $to): array
    {
        $month = fn (string $date) => "to_char({$date}, 'YYYY-MM') as month";
        $lines = DB::query()->fromSub($this->lines($from, $to), 'lines')->groupBy('month')
            ->selectRaw($month('date') . ', sum(revenue) as revenue, sum(cost) as cost_of_goods')->get();
        $late = DB::query()->fromSub($this->late($from, $to), 'late')->groupBy('month')
            ->selectRaw($month('date') . ', round(sum(amount), 6) as late_costs')->get();
        $losses = $this->table('inventory_adjustments')->whereBetween('adjustment_date', [$from, $to])->where('reason', '<>', 'opening')->where('status', '<>', 'rejected')
            ->groupBy('month')->selectRaw($month('adjustment_date') . ', -sum(total_cost) as stock_losses')->get();
        $general = DB::query()->fromSub($this->generalExpenses($from, $to), 'general')->groupBy('month')
            ->selectRaw($month('expense_date') . ', sum(amount) as other_expenses')->get();
        $cash = DB::query()->fromSub($this->cash($from, $to), 'cash')->groupBy('month')
            ->selectRaw($month('date') . ", coalesce(sum(amount) filter (where kind = 'collected'), 0) as collected")
            ->selectRaw("coalesce(sum(amount) filter (where kind = 'refunded'), 0) as refunded")
            ->selectRaw("coalesce(sum(amount) filter (where kind = 'purchases'), 0) as paid_purchases")
            ->selectRaw("coalesce(sum(amount) filter (where kind = 'expenses'), 0) as paid_expenses")->get();

        $rows = collect([$lines, $late, $losses, $general, $cash])->flatten(1)->groupBy('month');
        $months = [];

        for ($day = CarbonImmutable::parse($from)->startOfMonth(); $day->toDateString() <= $to; $day = $day->addMonth()) {
            $months[] = ['month' => $day->format('Y-m'), ...$this->result($rows->get($day->format('Y-m'), collect()))];
        }
        $byCategory = DB::query()->fromSub($this->generalExpenses($from, $to), 'general')->groupBy('expense_category_id')
            ->havingRaw('sum(amount) <> 0')->selectRaw('expense_category_id, sum(amount) as amount')->orderByDesc('amount')->get();
        $categories = ExpenseCategory::findMany($byCategory->pluck('expense_category_id'))->keyBy('id');

        return [
            'from' => $from,
            'to' => $to,
            // Le total est la somme des mois affiches
            'total' => $this->result(collect($months)->map(fn (array $row) => (object) $row)),
            'months' => $months,
            'other_expenses_by_category' => $byCategory->map(fn (object $row) => [
                'category' => [...($category = $categories[$row->expense_category_id])->only(['id', 'name', 'slug']), 'is_shared' => $category->workspace_id === null],
                'amount' => $row->amount,
            ]),
        ];
    }

    /**
     * Produits vendus pendant la periode. Colonnes : quantity, revenue, cost, late, gross_profit, margin_percentage,
     * markup_percentage. Le benefice tient compte des frais arrives apres la vente.
     */
    public function products(string $from, string $to): Builder
    {
        $sold = DB::query()->fromSub($this->lines($from, $to), 'lines')->groupBy('product_id')
            ->selectRaw('product_id, sum(quantity) as quantity, sum(revenue) as revenue, sum(cost) as cost');
        $late = DB::query()->fromSub($this->late($from, $to), 'late')->groupBy('product_id')->selectRaw('product_id, round(sum(amount), 6) as amount');
        $rows = Product::withTrashed()->toBase()->joinSub($sold, 'sold', 'sold.product_id', '=', 'products.id')->leftJoinSub($late, 'late', 'late.product_id', '=', 'products.id')
            ->join('units', 'units.id', '=', 'products.base_unit_id')
            ->select(['products.id', 'products.code', 'products.name', 'products.name_fr', 'products.name_ar', 'units.symbol', 'units.type as unit_type', 'sold.quantity', 'sold.revenue', 'sold.cost'])
            ->selectRaw('coalesce(late.amount, 0)::numeric(24, 6) as late_costs, (sold.revenue - sold.cost - coalesce(late.amount, 0))::numeric(24, 6) as gross_profit');

        return DB::query()->fromSub($rows, 'products')->select('products.*')
            ->selectRaw('round(gross_profit * 100 / nullif(revenue, 0), 6) as margin_percentage')
            ->selectRaw('round(gross_profit * 100 / nullif(cost + late_costs, 0), 6) as markup_percentage');
    }

    /**
     * Voyages compares. Deux benefices, a ne pas confondre :
     * - gross_profit, sur les pieces deja vendues ;
     * - net_result, ventes moins tout ce que le voyage a coute. Negatif tant qu'il n'est pas rembourse.
     * « expected_result » y ajoute ce qui reste a vendre, au prix de vente decide.
     *
     * @return Trips<Trip>
     */
    public function trips(PriceAdvisor $prices): Trips
    {
        $committed = "('" . implode("', '", Purchase::COMMITTED) . "')";
        $owned = "('" . implode("', '", InventoryBatch::OWNED) . "')";
        $ofTrip = "purchases.trip_id = trips.id and purchases.deleted_at is null and purchases.status in {$committed}";

        $bought = DB::table('purchases')->whereRaw($ofTrip)->selectRaw('coalesce(sum(total_amount_dzd), 0)::numeric(24, 6) as purchases');
        $spent = DB::table('expenses')->whereColumn('expenses.trip_id', 'trips.id')->whereNull('deleted_at')->where('status', 'approved')
            ->selectRaw('coalesce(sum(amount_dzd) filter (where purchase_id is not null), 0)::numeric(24, 6) as direct, coalesce(sum(amount_dzd) filter (where purchase_id is null), 0)::numeric(24, 6) as shared');
        $sold = $this->soldParts()->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')->whereRaw($ofTrip)
            ->selectRaw('coalesce(sum(parts.quantity - coalesce(back.quantity, 0)), 0)::numeric(24, 6) as quantity')
            ->selectRaw('coalesce(sum(sale_items.revenue * parts.quantity / sale_items.quantity_base - coalesce(back.revenue, 0)), 0)::numeric(24, 6) as revenue')
            ->selectRaw('coalesce(sum(parts.unit_cost * (parts.quantity - coalesce(back.restocked, 0))), 0)::numeric(24, 6) as cost')
            ->selectRaw("coalesce(sum((costs.landed_cost_per_unit_dzd - parts.unit_cost) * (parts.quantity - coalesce(back.restocked, 0))) filter (where products.costing_method = 'FIFO'), 0)::numeric(24, 6) as late");

        // Ce qui reste a vendre : en stock, en route entre deux depots, ou pas encore recu
        $stock = DB::table('inventory_batches')->join('purchase_items', fn ($join) => $join->whereRaw('purchase_items.id = coalesce(inventory_batches.purchase_item_id, inventory_batches.origin_purchase_item_id)'))
            ->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')->whereRaw($ofTrip)
            ->whereRaw("inventory_batches.status in {$owned} and inventory_batches.quantity_remaining > 0")
            ->select(['inventory_batches.product_id', 'inventory_batches.variant_id'])
            ->selectRaw('inventory_batches.quantity_remaining as quantity, inventory_batches.quantity_remaining * inventory_batches.unit_cost as value');
        $awaited = DB::table('purchase_items')->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')->whereRaw($ofTrip)
            ->whereRaw('purchase_items.quantity_base > purchase_items.quantity_received')
            ->join('landed_costs', fn ($join) => $join->on('landed_costs.purchase_item_id', '=', 'purchase_items.id')->where('landed_costs.is_current', true))
            ->select(['purchase_items.product_id', 'purchase_items.variant_id'])
            ->selectRaw('purchase_items.quantity_base - purchase_items.quantity_received, (purchase_items.quantity_base - purchase_items.quantity_received) * landed_costs.landed_cost_per_unit_dzd');
        $items = DB::query()->fromSub($stock->unionAll($awaited), 'remaining')->join('products', 'products.id', '=', 'remaining.product_id')
            ->where('products.track_inventory', true)->select(['remaining.*', 'products.base_unit_id']);
        $left = DB::query()->fromSub($items, 'items')->leftJoinLateral($prices->prices(), 'priced')
            ->selectRaw('coalesce(sum(items.quantity), 0)::numeric(24, 6) as quantity, coalesce(sum(items.value), 0)::numeric(24, 6) as value')
            ->selectRaw('coalesce(sum(items.quantity * priced.base_price), 0)::numeric(24, 6) as expected')
            ->selectRaw('coalesce(sum(items.quantity) filter (where priced.base_price is null), 0)::numeric(24, 6) as unpriced');

        $rows = Trip::query()->where('trips.status', '<>', 'cancelled')
            ->leftJoinLateral($bought, 'bought')->leftJoinLateral($spent, 'spent')->leftJoinLateral($sold, 'sold')->leftJoinLateral($left, 'remaining')
            ->select(['trips.id', 'trips.workspace_id', 'trips.deleted_at', 'trips.code', 'trips.name', 'trips.status', 'trips.departure_date', 'trips.return_date'])
            ->selectRaw('bought.purchases as purchase_costs, spent.direct as direct_expenses, spent.shared as shared_expenses')
            ->selectRaw('bought.purchases + spent.direct + spent.shared as total_cost')
            ->selectRaw('sold.quantity as sold_quantity, sold.revenue, sold.cost as cost_of_goods, sold.late as late_costs')
            ->selectRaw('sold.revenue - sold.cost - sold.late as gross_profit')
            ->selectRaw('round((sold.revenue - sold.cost - sold.late) * 100 / nullif(sold.revenue, 0), 6) as margin_percentage')
            ->selectRaw('round((sold.revenue - sold.cost - sold.late) * 100 / nullif(sold.cost + sold.late, 0), 6) as markup_percentage')
            ->selectRaw('sold.revenue - bought.purchases - spent.direct - spent.shared as net_result')
            ->selectRaw('round(sold.revenue * 100 / nullif(bought.purchases + spent.direct + spent.shared, 0), 6) as recovered_percentage')
            ->selectRaw('remaining.quantity as remaining_quantity, remaining.value as remaining_value, remaining.expected as expected_revenue, remaining.unpriced as unpriced_quantity')
            ->selectRaw('sold.revenue + remaining.expected - bought.purchases - spent.direct - spent.shared as expected_result');

        return Trip::withoutGlobalScopes()->fromSub($rows, 'trips');
    }

    /**
     * Ventes et retours de la periode, un retour en negatif.
     *
     * @return Builder  date, product_id, quantity, revenue, cost
     */
    private function lines(string $from, string $to): Builder
    {
        $sales = $this->committed()->whereBetween('sales.sale_date', [$from, $to])
            ->selectRaw('sales.sale_date as date, sale_items.product_id, sale_items.quantity_base as quantity, sale_items.revenue, coalesce(sale_items.total_cost, 0) as cost');
        $returns = $this->committed()->join('sale_return_items', 'sale_return_items.sale_item_id', '=', 'sale_items.id')
            ->join('sale_returns', 'sale_returns.id', '=', 'sale_return_items.sale_return_id')
            ->whereNull('sale_returns.cancelled_at')->whereBetween('sale_returns.return_date', [$from, $to])
            ->selectRaw('sale_returns.return_date, sale_items.product_id, -sale_return_items.quantity, -sale_return_items.revenue, -sale_return_items.cost');

        return $sales->unionAll($returns);
    }

    /**
     * Ecart entre le cout de revient actuel d'un achat et celui fige sur ses pieces deja vendues. Au cout moyen,
     * le cout d'une piece ne vient plus d'un achat precis : ces produits n'y figurent pas.
     */
    private function late(string $from, string $to): Builder
    {
        return $this->soldParts()->where('products.costing_method', 'FIFO')->whereBetween('sales.sale_date', [$from, $to])
            ->whereColumn('costs.landed_cost_per_unit_dzd', '<>', 'parts.unit_cost')
            ->selectRaw('sales.sale_date as date, sale_items.product_id, (costs.landed_cost_per_unit_dzd - parts.unit_cost) * (parts.quantity - coalesce(back.restocked, 0)) as amount');
    }

    /** Pieces vendues, rattachees a l'achat dont elles viennent, avec ce qui en est revenu. */
    private function soldParts(): Builder
    {
        $back = DB::table('sale_return_batches')->join('sale_return_items', 'sale_return_items.id', '=', 'sale_return_batches.sale_return_item_id')
            ->whereColumn('sale_return_batches.sale_item_batch_id', 'parts.id')
            ->selectRaw('sum(sale_return_batches.quantity) as quantity, sum(sale_return_batches.quantity) filter (where sale_return_items.restock) as restocked')
            ->selectRaw('sum(sale_return_items.revenue * sale_return_batches.quantity / sale_return_items.quantity) as revenue');

        return $this->committed()->join('sale_item_batches as parts', 'parts.sale_item_id', '=', 'sale_items.id')
            ->join('purchase_items', 'purchase_items.id', '=', 'parts.purchase_item_id')
            ->join('landed_costs as costs', fn ($join) => $join->on('costs.purchase_item_id', '=', 'purchase_items.id')->where('costs.is_current', true))
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->leftJoinLateral($back, 'back');
    }

    private function committed(): Builder
    {
        return DB::table('sale_items')->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.workspace_id', CurrentWorkspace::id())->whereNull('sales.deleted_at')->whereIn('sales.status', Sale::COMMITTED);
    }

    /** Depenses approuvees, pour la seule part qu'aucun produit ne porte. */
    private function generalExpenses(string $from, string $to): Builder
    {
        return $this->expenses($from, $to)
            ->selectRaw('expenses.expense_date, expenses.expense_category_id, expenses.amount_dzd - coalesce((select sum(allocated_amount) from expense_allocations where expense_allocations.expense_id = expenses.id), 0) as amount');
    }

    private function expenses(string $from, string $to): Builder
    {
        return $this->table('expenses')->where('expenses.status', 'approved')->whereBetween('expenses.expense_date', [$from, $to]);
    }

    /** Argent reellement recu et verse, aux dates des paiements. Une depense est consideree payee a sa date. */
    private function cash(string $from, string $to): Builder
    {
        return DB::table('sale_payments')->where('workspace_id', CurrentWorkspace::id())->whereNull('cancelled_at')->whereBetween('payment_date', [$from, $to])
            ->selectRaw("payment_date as date, case type when 'payment' then 'collected' else 'refunded' end as kind, amount_dzd as amount")
            ->unionAll(DB::table('purchase_payments')->where('workspace_id', CurrentWorkspace::id())->whereNull('cancelled_at')->whereBetween('payment_date', [$from, $to])
                ->selectRaw("payment_date, 'purchases', amount_dzd"))
            ->unionAll($this->expenses($from, $to)->selectRaw("expense_date, 'expenses', amount_dzd"));
    }

    private function table(string $table): Builder
    {
        return DB::table($table)->where("{$table}.workspace_id", CurrentWorkspace::id())->whereNull("{$table}.deleted_at");
    }

    /**
     * @param  Collection<int, object>  $rows
     * @return array<string, mixed>
     */
    private function result(Collection $rows): array
    {
        $sum = fn (string $key) => $rows->reduce(fn (BigDecimal $sum, object $row) => $sum->plus($row->{$key} ?? 0), BigDecimal::zero()->toScale(ExchangeRateService::AMOUNT_SCALE));
        [$revenue, $cost] = [$sum('revenue'), $sum('cost_of_goods')];
        $net = $revenue->minus($cost)->minus($sum('late_costs'))->minus($sum('stock_losses'))->minus($sum('other_expenses'));

        return [
            'revenue' => (string) $revenue,
            'cost_of_goods' => (string) $cost,
            ...Margin::of($revenue, $cost),
            'late_costs' => (string) $sum('late_costs'),
            'stock_losses' => (string) $sum('stock_losses'),
            'other_expenses' => (string) $sum('other_expenses'),
            'net_profit' => (string) $net,
            'net_margin_percentage' => $revenue->isPositive() ? (string) $net->multipliedBy(100)->dividedBy($revenue, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven) : null,
            'collected' => (string) $sum('collected'),
            'refunded' => (string) $sum('refunded'),
            'paid_purchases' => (string) $sum('paid_purchases'),
            'paid_expenses' => (string) $sum('paid_expenses'),
            'cash_flow' => (string) $sum('collected')->minus($sum('refunded'))->minus($sum('paid_purchases'))->minus($sum('paid_expenses')),
        ];
    }
}
