<?php

namespace App\Demo;

use App\Market\StoreService;
use App\Models\MarketCategory;
use App\Models\PlatformLog;
use App\Models\Store;
use App\Models\User;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * Boutique en ligne de l'espace de demonstration : quatre annonces, dont une en promotion et une epuisee.
 * Elle n'est visible des visiteurs que si l'administration a ouvert Caba Market. Les images sont des dessins.
 */
class DemoStore
{
    /** [titre, categorie, prix, promotion, description, caracteristiques, images] */
    private const LISTINGS = [
        'MONTRE' => ['Montre classique, bracelet cuir', 'montres-bijoux', '890', '690', "Cadran clair, aiguilles fines et bracelet en cuir cousu.\nLivrée dans une boîte cadeau.",
            ['Boîtier' => 'Acier, 40 mm', 'Bracelet' => 'Cuir', 'Garantie' => '6 mois'], ['montre', 'montre-noire']],
        'ECOUTEUR' => ['Écouteurs sans fil avec boîtier de charge', 'telephones', '1650', null, "Appels et musique sans fil, avec un boîtier qui les recharge.\nCompatibles avec tous les téléphones Bluetooth.",
            ['Connexion' => 'Bluetooth 5.3', 'Autonomie' => '5 heures, 20 avec le boîtier'], ['ecouteurs']],
        'COQUE' => ['Coque de téléphone souple', 'telephones', '450', null, 'Coque souple et antichoc, avec un rebord qui protège les appareils photo.', ['Matière' => 'Silicone'], ['coque']],
        // Encore chez le fournisseur : montre une annonce epuisee
        'LAMPE' => ['Lampe de bureau LED orientable', 'maison', '4900', null, 'Bras articulé, trois intensités et lumière chaude ou froide.', ['Puissance' => '9 W', 'Alimentation' => 'USB-C'], ['lampe']],
    ];

    public function __construct(private readonly StoreService $stores)
    {
    }

    /** @return int nombre d'elements ajoutes */
    public function run(Workspace $workspace, DemoClient $api, User $superAdmin): int
    {
        if (DB::table('stores')->where('workspace_id', $workspace->id)->exists()) {
            return 0;
        }

        return DB::transaction(function () use ($workspace, $api, $superAdmin): int {
            $api->put('store', [
                'name' => 'Caba Démo (boutique fictive)', 'slug' => 'caba-demo', 'headline' => 'Montres, accessoires de téléphone et maison',
                'description' => "Boutique d'essai de Caba Market. Ses produits, ses prix et ses coordonnées sont inventés : aucune commande n'est livrée.",
                'phone' => '0550 00 00 00', 'email' => 'boutique@demo.caba.test', 'wilaya' => 16, 'commune' => 'Alger-Centre', 'address' => '1, rue de la Démonstration',
                'legal_name' => 'Caba Démo Import (entreprise fictive)', 'registry_number' => 'RC-FICTIF-0001', 'tax_number' => 'NIF-FICTIF-0001',
                'delivery_enabled' => true, 'delivery_note' => 'Le livreur vous appelle avant de passer.', 'free_delivery_from' => '10000',
                'pickup_enabled' => true, 'pickup_note' => 'Du samedi au jeudi, de 9 h à 18 h.',
            ]);
            $api->put('store/rates', ['rates' => array_map(
                fn (int $wilaya, array $rate) => ['wilaya' => $wilaya, 'fee' => $rate[0], 'days_min' => $rate[1], 'days_max' => $rate[2]],
                [16, 9, 35, 42, 31, 25, 19, 30],
                [['400', 1, 1], ['500', 1, 2], ['500', 1, 2], ['500', 1, 2], ['700', 2, 3], ['700', 2, 3], ['700', 2, 3], ['900', 3, 5]],
            )]);
            $api->upload('store/images/logo', $this->image('logo'));
            $api->upload('store/images/banner', $this->image('banniere'));

            $products = DB::table('products')->where('workspace_id', $workspace->id)->pluck('id', 'code');
            $categories = MarketCategory::pluck('id', 'slug');
            $created = 1;
            foreach (self::LISTINGS as $code => [$title, $category, $price, $promo, $description, $details, $images]) {
                // La personne a pu supprimer un produit ou une categorie en essayant l'application
                if (!isset($products[$code], $categories[$category])) {
                    continue;
                }
                foreach ($images as $image) {
                    $api->upload("products/{$products[$code]}/images", $this->image($image));
                }
                $listing = $api->post('store/listings', [
                    'product_id' => $products[$code], 'title' => $title, 'market_category_id' => $categories[$category],
                    'price' => $price, 'promo_price' => $promo, 'description' => $description,
                    'details' => array_map(fn (string $label, string $value) => ['label' => $label, 'value' => $value], array_keys($details), $details),
                ]);
                $api->put("store/listings/{$listing['id']}/status", ['action' => 'publish']);
                $created++;
            }
            $state = $api->put('store/status', ['action' => 'submit']);
            if ($state['store']['status'] === 'pending') {
                CurrentWorkspace::everywhere(fn () => $this->stores->decide($state['store']['id'], 'approve', null));
                PlatformLog::record(PlatformLog::ADMIN, 'store_approved', Store::withoutGlobalScope('workspace')->find($state['store']['id']), ['demo' => true], by: $superAdmin);
            }

            return $created;
        });
    }

    private function image(string $name): UploadedFile
    {
        return new UploadedFile(resource_path("demo/{$name}.jpg"), "{$name}.jpg", 'image/jpeg', test: true);
    }
}
