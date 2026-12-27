<?php

namespace App\Demo;

use App\Models\Workspace;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Activite fictive et coherente d'un importateur : trois voyages, du premier taux de change au profit.
 *
 * - Istanbul (termine) reprend le scenario de reference : 10 cartons de 40 montres a 100 EUR,
 *   485 EUR de frais, un taux de 250. Le cout de revient attendu est de 365,625 DZD par montre.
 * - Guangzhou (en cours) comporte plusieurs fournisseurs, produits et devises. Un achat est arrive en
 *   partie, l'autre est encore attendu.
 * - Dubai (prevu) n'a qu'un budget.
 * - Les montres d'Istanbul se vendent au grossiste et a la boutique : comptant, a credit, avec un retour.
 *   Les ventes aux professionnels sont facturees, et le retour donne un avoir.
 * - Trois produits ont un prix de vente decide ; la lampe attend encore le sien.
 *
 * Chaque etape est ignoree si son resultat existe deja : la commande complete l'espace au fur et a
 * mesure que des modules s'ajoutent, sans rien dupliquer ni remplacer.
 */
class DemoScenario
{
    private int $created = 0;

    /** Depart du premier voyage : toutes les dates en decoulent. */
    private CarbonImmutable $start;

    /** @var array<string, string> */
    private array $ids = [];

    public function __construct(private readonly Workspace $workspace, private readonly DemoClient $api)
    {
        $first = DB::table('trips')->where('workspace_id', $workspace->id)->where('code', 'DEMO-IST')->value('departure_date');
        $this->start = CarbonImmutable::parse($first ?? now('Africa/Algiers')->subDays(40)->toDateString());

        foreach (['currencies' => 'code', 'units' => 'symbol', 'expense_categories' => 'slug'] as $table => $key) {
            $this->ids += DB::table($table)->whereNull('workspace_id')->pluck('id', $key)->all();
        }
    }

    /** @return int nombre d'elements ajoutes */
    public function run(): int
    {
        DB::transaction(function (): void {
            $this->suppliersAndProducts();
            $this->ratesAndTrips();
            $this->purchases();
            $this->expenses();
            $this->stock();
            $this->sales();
            $this->invoices();
            $this->prices();
            $this->team();
        });

        return $this->created;
    }

    private function suppliersAndProducts(): void
    {
        foreach (['Montres', 'Électronique', 'Maison'] as $name) {
            $this->ensure($name, 'categories', 'product_categories', ['name' => $name], as: 'manager');
        }

        $suppliers = [
            'F-IST' => ['Saatçi Toptan (démo)', 'TR', 'Istanbul', 'EUR', '30 % à la commande, solde au départ', ['Emre Yıldız', '+90 555 000 01 01']],
            'F-CAN' => ['Guangzhou Bright Electronics (démo)', 'CN', 'Guangzhou', 'USD', '30 % à la commande, solde avant expédition', ['Chen Jing', '+86 138 0000 0001']],
            'F-YIW' => ['Yiwu Home Trading (démo)', 'CN', 'Yiwu', 'CNY', 'Comptant', ['Li Wei', '+86 138 0000 0002']],
        ];
        foreach ($suppliers as $code => [$name, $country, $city, $currency, $terms, [$contact, $phone]]) {
            $this->ensure($code, 'suppliers', 'suppliers', ['code' => $code], [
                'name' => $name, 'country' => $country, 'city' => $city, 'payment_terms' => $terms,
                'preferred_currency_id' => $this->ids[$currency],
                'contacts' => [['name' => $contact, 'whatsapp' => $phone, 'is_primary' => true]],
            ], as: 'staff');
        }

        // [nom, arabe, categorie, fournisseur, pieces par carton, kg par piece, m3 par piece, stock minimum]
        $products = [
            'MONTRE' => ['Montre classique', 'ساعة كلاسيكية', 'Montres', 'F-IST', '40', '0.12', '0.0004', '50'],
            'ECOUTEUR' => ['Écouteurs sans fil', 'سماعات لاسلكية', 'Électronique', 'F-CAN', '50', '0.15', '0.0006', '60'],
            'LAMPE' => ['Lampe LED de bureau', 'مصباح مكتب LED', 'Maison', 'F-YIW', '20', '0.9', '0.004', '20'],
            'COQUE' => ['Coque de téléphone', 'غطاء هاتف', 'Électronique', 'F-CAN', '200', '0.04', '0.0002', '100'],
        ];
        foreach ($products as $code => [$name, $arabic, $category, $supplier, $perCarton, $weight, $volume, $minimum]) {
            $this->ensure($code, 'products', 'products', ['code' => $code], [
                'name' => $name, 'name_fr' => $name, 'name_ar' => $arabic,
                'category_id' => $this->ids[$category], 'supplier_id' => $this->ids[$supplier],
                'packagings' => [['unit_id' => $this->ids['ctn'], 'quantity' => $perCarton]],
                'purchase_unit_id' => $this->ids['ctn'],
                'weight' => $weight, 'volume' => $volume, 'min_stock_level' => $minimum,
            ], as: 'manager');
        }
    }

    private function ratesAndTrips(): void
    {
        // Taux inventes pour l'exemple : ils ne decrivent aucun cours reel
        foreach (['EUR' => [-5, '240'], 'USD' => [25, '205'], 'CNY' => [25, '28.5']] as $currency => [$day, $rate]) {
            $this->ensure("officiel {$currency}", 'exchange-rates', 'exchange_rates', [
                'rate_type' => 'official', 'from_currency_id' => $this->ids[$currency], 'rate_date' => $this->day($day),
            ], ['currency_id' => $this->ids[$currency], 'rate' => $rate, 'source' => 'Exemple fictif'], as: 'accountant');
        }

        $trips = [
            'DEMO-IST' => ['Istanbul, montres', 'TR', 'Istanbul', 0, 6, 'EUR', '200000', ['travel-accommodation' => '90000', 'transport-shipping' => '30000'], ['in_progress', 'completed']],
            'DEMO-CAN' => ['Guangzhou et Yiwu', 'CN', 'Guangzhou', 30, 44, 'USD', '3500000', ['travel-accommodation' => '450000', 'transport-shipping' => '500000', 'customs-duties' => '300000'], ['in_progress']],
            'DEMO-DXB' => ['Dubaï, repérage', 'AE', 'Dubaï', 75, 80, 'USD', '900000', ['travel-accommodation' => '250000'], []],
        ];
        foreach ($trips as $code => [$name, $country, $city, $from, $to, $currency, $budget, $lines, $statuses]) {
            $isNew = $this->ensure($code, 'trips', 'trips', ['code' => $code], [
                'name' => $name, 'destination_country' => $country, 'destination_city' => $city, 'departure_city' => 'Alger',
                'departure_date' => $this->day($from), 'return_date' => $this->day($to),
                'currency_id' => $this->ids[$currency], 'budget_amount' => $budget,
                'budgets' => array_map(
                    fn (string $slug, string $amount) => ['expense_category_id' => $this->ids[$slug], 'budgeted_amount' => $amount],
                    array_keys($lines),
                    $lines,
                ),
            ], as: 'manager');

            foreach ($isNew ? $statuses : [] as $status) {
                $this->api->put("trips/{$this->ids[$code]}/status", ['status' => $status], 'manager');
            }
        }

        $exchanges = [
            // 585 EUR : la marchandise et tous les frais du voyage
            ['DEMO-IST', -1, 'DZD', '146250', 'EUR', '585', 'Bureau de change (fictif)'],
            ['DEMO-CAN', 28, 'DZD', '2580000', 'USD', '12000', 'Bureau de change (fictif)'],
            ['DEMO-CAN', 32, 'USD', '2000', 'CNY', '14000', 'Hôtel, Guangzhou'],
        ];
        foreach ($exchanges as [$trip, $day, $paid, $amount, $received, $quantity, $provider]) {
            $this->ensure("change {$trip} {$received}", 'currency-exchanges', 'currency_exchanges', [
                'trip_id' => $this->ids[$trip], 'received_currency_id' => $this->ids[$received], 'exchange_date' => $this->day($day),
            ], [
                'paid_currency_id' => $this->ids[$paid], 'paid_amount' => $amount, 'received_amount' => $quantity, 'provider' => $provider,
            ], as: 'manager');
        }
    }

    private function purchases(): void
    {
        $this->ids += DB::table('payment_methods')->whereNull('workspace_id')->pluck('id', 'name')->all();

        // [voyage, fournisseur, jour, devise, facture, frais, lignes [produit, cartons, prix par carton, remise %], paiements [jour, montant], recu le jour]
        $purchases = [
            // Le scenario de reference : 100 EUR de marchandise, sans aucun frais du fournisseur
            'DEMO-A1' => ['DEMO-IST', 'F-IST', 2, 'EUR', 'IST-2041', [], [['MONTRE', '10', '10', '0']], [[2, '100']], 4],
            'DEMO-A2' => ['DEMO-CAN', 'F-CAN', 33, 'USD', 'GBE-7781', ['shipping_cost' => '120', 'discount_amount' => '50'],
                [['ECOUTEUR', '20', '160', '5'], ['COQUE', '5', '90', '0']], [[33, '1100'], [36, '1500']], null],
            'DEMO-A3' => ['DEMO-CAN', 'F-YIW', 35, 'CNY', null, ['other_charges' => '200'], [['LAMPE', '15', '640', '0']], [], null],
        ];
        foreach ($purchases as $code => [$trip, $supplier, $day, $currency, $invoice, $charges, $lines, $payments, $received]) {
            $isNew = $this->ensure($code, 'purchases', 'purchases', ['code' => $code], [
                'trip_id' => $this->ids[$trip], 'supplier_id' => $this->ids[$supplier], 'currency_id' => $this->ids[$currency],
                'order_date' => $this->day($day), 'supplier_invoice_number' => $invoice, 'status' => 'ordered', ...$charges,
                'items' => array_map(fn (array $line) => [
                    'product_id' => $this->ids[$line[0]], 'unit_id' => $this->ids['ctn'],
                    'quantity' => $line[1], 'unit_price' => $line[2], 'discount_percentage' => $line[3],
                ], $lines),
            ], as: 'staff');

            if (!$isNew) {
                continue;
            }
            foreach ($payments as [$paidOn, $amount]) {
                $this->api->post("purchases/{$this->ids[$code]}/payments", [
                    'payment_method_id' => $this->ids['Cash'], 'currency_id' => $this->ids[$currency],
                    'amount' => $amount, 'payment_date' => $this->day($paidOn),
                ], 'accountant');
            }
            if ($received !== null) {
                $this->api->put("purchases/{$this->ids[$code]}/status", ['status' => 'received', 'received_date' => $this->day($received)], 'staff');
            }
        }
    }

    private function expenses(): void
    {
        // [voyage, achat, categorie, beneficiaire, jour, devise, montant, repartition, estimee, saisie par]
        $expenses = [
            // 485 EUR de frais : avec 100 EUR de marchandise, la montre revient a 365,625 DZD
            'DEMO-D1' => ['DEMO-IST', null, 'travel-accommodation', 'Compagnie aérienne (fictive)', 0, 'EUR', '210', 'proportional_value', false, 'owner'],
            'DEMO-D2' => ['DEMO-IST', null, 'travel-accommodation', 'Hôtel, Istanbul', 5, 'EUR', '155', 'proportional_value', false, 'owner'],
            'DEMO-D3' => ['DEMO-IST', null, 'transport-shipping', 'Taxis et excédent de bagages', 6, 'EUR', '120', 'proportional_weight', false, 'owner'],

            'DEMO-D4' => ['DEMO-CAN', null, 'travel-accommodation', 'Compagnie aérienne (fictive)', 29, 'DZD', '185000', 'proportional_value', false, 'admin'],
            'DEMO-D5' => ['DEMO-CAN', null, 'transport-shipping', 'Transitaire (fictif), fret groupé', 36, 'USD', '900', 'proportional_weight', true, 'admin'],
            'DEMO-D6' => ['DEMO-CAN', 'DEMO-A2', 'quality-control', 'Inspection avant départ', 34, 'CNY', '350', 'proportional_quantity', false, 'admin'],
            // Saisie par un employe : elle attend l'approbation et ne compte pas encore
            'DEMO-D7' => ['DEMO-CAN', null, 'travel-accommodation', 'Taxi, visite de fournisseurs', 35, 'CNY', '240', null, false, 'staff'],
            // Sans voyage ni achat : un frais general, qui ne pese sur aucun produit
            'DEMO-D8' => [null, null, 'office-administrative', 'Abonnement téléphonique', 20, 'DZD', '2500', null, false, 'admin'],
        ];
        foreach ($expenses as $code => [$trip, $purchase, $category, $vendor, $day, $currency, $amount, $method, $estimated, $as]) {
            $this->ensure($code, 'expenses', 'expenses', ['code' => $code], array_filter([
                'trip_id' => $trip ? $this->ids[$trip] : null, 'purchase_id' => $purchase ? $this->ids[$purchase] : null,
                'expense_category_id' => $this->ids[$category], 'vendor' => $vendor, 'expense_date' => $this->day($day),
                'currency_id' => $this->ids[$currency], 'amount' => $amount, 'allocation_type' => $method, 'is_estimated' => $estimated,
            ], fn ($value) => $value !== null), $as);
        }
    }

    /** Un depot et une boutique, un arrivage incomplet, des pieces abimees et un transfert encore en route. */
    private function stock(): void
    {
        $partial = DB::table('purchases')->where('id', $this->ids['DEMO-A2'])->first(['status']);
        if ($partial->status === 'ordered') {
            $lines = DB::table('purchase_items')->where('purchase_id', $this->ids['DEMO-A2'])->pluck('id', 'product_id');
            $this->api->post("purchases/{$this->ids['DEMO-A2']}/receptions", [
                'received_date' => $this->day(39), 'notes' => 'Huit cartons d\'écouteurs partis avec le conteneur suivant',
                'items' => [
                    ['purchase_item_id' => $lines[$this->ids['ECOUTEUR']], 'unit_id' => $this->ids['ctn'], 'quantity' => '12'],
                    ['purchase_item_id' => $lines[$this->ids['COQUE']], 'unit_id' => $this->ids['ctn'], 'quantity' => '5'],
                ],
            ], 'staff');
            $this->created++;
        }

        $this->ensure('BOUTIQUE', 'warehouses', 'warehouses', ['code' => 'DEMO-BTQ'], ['name' => 'Boutique (démo)', 'city' => 'Alger', 'manager_name' => 'Staff Demo'], as: 'manager');
        $this->ids['DEPOT'] = DB::table('warehouses')->where('workspace_id', $this->workspace->id)->where('is_default', true)->value('id');

        if ($this->hasStock('MONTRE', '3')) {
            $this->ensure('Verres rayés pendant le voyage', 'inventory/adjustments', 'inventory_adjustments', ['notes' => 'Verres rayés pendant le voyage'], [
                'product_id' => $this->ids['MONTRE'], 'type' => 'decrease', 'reason' => 'damaged', 'quantity' => '3', 'adjustment_date' => $this->day(5),
            ], as: 'manager');
        }
        // [jour, produit, pieces, arrive ?]
        foreach (['Ouverture de la boutique' => [10, 'MONTRE', '120', true], 'Réassort de la boutique' => [40, 'ECOUTEUR', '100', false]] as $notes => [$day, $product, $quantity, $arrived]) {
            if ($this->hasStock($product, $quantity)) {
                $this->ensure($notes, 'inventory/transfers', 'inventory_transfers', ['notes' => $notes], [
                    'from_warehouse_id' => $this->ids['DEPOT'], 'to_warehouse_id' => $this->ids['BOUTIQUE'], 'transfer_date' => $this->day($day),
                    'in_transit' => !$arrived, 'items' => [['product_id' => $this->ids[$product], 'quantity' => $quantity]],
                ], as: 'manager');
            }
        }
    }

    /** Un grossiste, un revendeur en retard de paiement, un passant, une erreur d'article et une vente en preparation. */
    private function sales(): void
    {
        $customers = [
            'C-BARAKA' => ['Boutique El Baraka (démo)', 'Alger', '0550 00 00 01', '500000'],
            'C-SAMIR' => ['Samir Électronique (démo)', 'Oran', '0550 00 00 02', '100000'],
            'C-NADIA' => ['Nadia Cadeaux (démo)', 'Sétif', '0550 00 00 03', null],
        ];
        foreach ($customers as $code => [$name, $city, $phone, $limit]) {
            $this->ensure($code, 'customers', 'customers', ['code' => $code], ['name' => $name, 'city' => $city, 'phone' => $phone, 'credit_limit' => $limit], as: 'staff');
        }

        // [client, depot, jour, echeance, remise, lignes [produit, unite, quantite, prix, pieces], encaisse, brouillon ?]
        $sales = [
            'DEMO-V1' => ['C-BARAKA', 'DEPOT', 12, null, '0', [['MONTRE', 'ctn', '2', '20000', '80']], '40000', false],
            'DEMO-V2' => [null, 'BOUTIQUE', 15, null, '0', [['MONTRE', 'pcs', '3', '650', '3']], '1950', false],
            'DEMO-V3' => ['C-SAMIR', 'DEPOT', 25, 35, '2000', [['MONTRE', 'pcs', '100', '520', '100']], '20000', false],
            'DEMO-V4' => ['C-BARAKA', 'DEPOT', 40, 60, '0', [['ECOUTEUR', 'pcs', '50', '1250', '50'], ['COQUE', 'ctn', '1', '45000', '200']], null, false],
            'DEMO-V5' => ['C-NADIA', 'DEPOT', 40, null, '0', [['LAMPE', 'pcs', '20', '3900', '0']], null, true],
        ];
        foreach ($sales as $code => [$customer, $warehouse, $day, $due, $discount, $lines, $paid, $isDraft]) {
            if (array_filter($lines, fn (array $line) => !$this->hasStock($line[0], $line[4], $warehouse))) {
                continue;
            }
            $isNew = $this->ensure($code, 'sales', 'sales', ['code' => $code], [
                'customer_id' => $customer ? $this->ids[$customer] : null, 'warehouse_id' => $this->ids[$warehouse],
                'sale_date' => $this->day($day), 'due_date' => $due ? $this->day($due) : null, 'discount_amount' => $discount,
                'items' => array_map(fn (array $line) => ['product_id' => $this->ids[$line[0]], 'unit_id' => $this->ids[$line[1]], 'quantity' => $line[2], 'unit_price' => $line[3]], $lines),
                'status' => $isDraft ? 'draft' : 'confirmed',
                ...($paid ? ['payment' => ['payment_method_id' => $this->ids['Cash'], 'amount' => $paid]] : []),
            ], as: 'staff');

            if ($isNew && $code === 'DEMO-V1') {
                // Quatre montres d'un autre modele que celui demande : remises en rayon et remboursees
                $this->api->post("sales/{$this->ids[$code]}/returns", [
                    'return_date' => $this->day(14), 'reason' => 'wrong_item', 'notes' => 'Le client attendait le modèle à bracelet noir',
                    'items' => [['sale_item_id' => DB::table('sale_items')->where('sale_id', $this->ids[$code])->value('id'), 'quantity' => '4']],
                    'refund' => ['payment_method_id' => $this->ids['Cash'], 'amount' => '2000'],
                ], 'manager');
                $this->created++;
            }
        }
    }

    /** Dans l'ordre des dates : un numero ne revient jamais en arriere, donc rien n'est ajoute apres une premiere facture. */
    private function invoices(): void
    {
        if (DB::table('invoices')->where('workspace_id', $this->workspace->id)->exists()) {
            return;
        }
        if (!$this->api->get('invoice-settings')['legal_name']) {
            $this->api->put('invoice-settings', [
                'legal_name' => 'Caba Démo Import (entreprise fictive)', 'activity' => 'Importation et vente en gros', 'address' => '1, rue de la Démonstration', 'city' => 'Alger',
                'phone' => '0550 00 00 00', 'email' => 'facturation@demo.caba.test', 'registry' => 'RC-FICTIF-0001', 'tax_id' => 'NIF-FICTIF-0001', 'stats_id' => 'NIS-FICTIF-0001',
                'footer' => "Document de démonstration, sans valeur.\nMarchandise échangeable sous 7 jours avec la facture.",
            ]);
            $this->created++;
        }
        $sales = DB::table('sales')->where('workspace_id', $this->workspace->id)->where('status', 'confirmed');

        foreach (['DEMO-V1' => 12, 'DEMO-V3' => 25, 'DEMO-V4' => 40] as $code => $day) {
            if (!$sale = (clone $sales)->where('code', $code)->value('id')) {
                continue;
            }
            $this->api->post('invoices', ['sale_id' => $sale, 'invoice_date' => $this->day($day)], 'manager');
            $this->created++;

            foreach (DB::table('sale_returns')->where('sale_id', $sale)->whereNull('cancelled_at')->get() as $return) {
                $this->api->post('invoices', ['sale_return_id' => $return->id, 'invoice_date' => $return->return_date], 'accountant');
                $this->created++;
            }
        }
    }

    /** 365,625 DZD de cout et 30 % de marge visee : 522,32, vendus 550. Au carton, la piece est moins chere. */
    private function prices(): void
    {
        if (DB::table('product_prices')->where('workspace_id', $this->workspace->id)->exists()) {
            return;
        }
        foreach (['MONTRE' => ['pcs' => '550', 'ctn' => '20900'], 'ECOUTEUR' => ['pcs' => '1250'], 'COQUE' => ['pcs' => '300', 'ctn' => '45000']] as $code => $prices) {
            $path = "products/{$this->ids[$code]}/prices";
            $this->api->put($path, [
                'unit_cost' => $this->api->get($path)['unit_cost_dzd'], 'margin' => '30', 'rounding' => 'nearest_50',
                'prices' => array_map(fn (string $unit, string $price) => ['unit_id' => $this->ids[$unit], 'price' => $price], array_keys($prices), $prices),
            ], 'manager');
            $this->created++;
        }
    }

    /** La personne a pu vider le depot en essayant l'application : l'etape est alors laissee de cote. */
    private function hasStock(string $product, string $quantity, string $warehouse = 'DEPOT'): bool
    {
        return DB::table('inventory_batches')->where('product_id', $this->ids[$product])->where('warehouse_id', $this->ids[$warehouse])
            ->where('status', 'active')->sum('quantity_remaining') >= (int) $quantity;
    }

    /** Un role propre a l'entreprise. Aucune invitation : elle enverrait un vrai e-mail a une adresse fictive. */
    private function team(): void
    {
        if (DB::table('roles')->where('workspace_id', $this->workspace->id)->exists()) {
            return;
        }
        $rights = ['view_dashboard', 'view_trips', 'view_purchases', 'create_purchases', 'edit_purchases', 'view_suppliers', 'create_suppliers', 'edit_suppliers', 'view_products', 'create_products', 'edit_products', 'view_users'];
        $this->api->post('roles', [
            'name' => 'Acheteur',
            'description' => 'Prépare les achats avec les fournisseurs, sans voir ni les dépenses ni les coûts de revient.',
            'permissions' => DB::table('permissions')->whereIn('name', $rights)->pluck('id')->all(),
        ]);
        $this->created++;
    }

    private function day(int $offset): string
    {
        return $this->start->addDays($offset)->toDateString();
    }

    /**
     * Cree l'element par l'API s'il n'existe pas encore, et retient son identifiant sous ce nom.
     *
     * @param  array<string, string>  $match  valeurs qui le reconnaissent dans l'espace de demonstration
     * @param  array<string, mixed>  $data
     * @return bool vrai s'il vient d'etre cree
     */
    private function ensure(string $name, string $path, string $table, array $match, array $data = [], string $as = 'owner'): bool
    {
        $found = DB::table($table)->where('workspace_id', $this->workspace->id)->where($match)->value('id');
        $this->ids[$name] = $found ?? $this->api->post($path, [...$match, ...$data], $as)['id'];
        $this->created += $found ? 0 : 1;

        return !$found;
    }
}
