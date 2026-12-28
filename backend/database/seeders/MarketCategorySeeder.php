<?php

namespace Database\Seeders;

use App\Models\MarketCategory;
use Illuminate\Database\Seeder;

/**
 * Categories publiques de depart. Seulement si aucune n'existe : ensuite, l'administration les tient, et une
 * mise en ligne ne remet pas celles qu'elle a retirees.
 */
class MarketCategorySeeder extends Seeder
{
    private const CATEGORIES = [
        ['mode-femme', 'shirt', 'Mode femme', 'أزياء نسائية', 'Women’s fashion'],
        ['mode-homme', 'shirt', 'Mode homme', 'أزياء رجالية', 'Men’s fashion'],
        ['chaussures', 'footprints', 'Chaussures', 'أحذية', 'Shoes'],
        ['montres-bijoux', 'watch', 'Montres et bijoux', 'ساعات ومجوهرات', 'Watches and jewellery'],
        ['sacs-accessoires', 'briefcase', 'Sacs et accessoires', 'حقائب وإكسسوارات', 'Bags and accessories'],
        ['beaute', 'sparkles', 'Beauté et parfums', 'جمال وعطور', 'Beauty and perfume'],
        ['telephones', 'smartphone', 'Téléphones et accessoires', 'هواتف ولواحقها', 'Phones and accessories'],
        ['electronique', 'tv', 'Électronique et électroménager', 'إلكترونيات وأجهزة منزلية', 'Electronics and appliances'],
        ['maison', 'sofa', 'Maison et décoration', 'منزل وديكور', 'Home and decoration'],
        ['cuisine', 'utensils', 'Cuisine et vaisselle', 'مطبخ وأواني', 'Kitchen and tableware'],
        ['enfants', 'baby', 'Enfants et bébés', 'أطفال ورضع', 'Children and babies'],
        ['jouets', 'toy', 'Jouets et loisirs', 'ألعاب وترفيه', 'Toys and leisure'],
        ['sport', 'dumbbell', 'Sport', 'رياضة', 'Sports'],
        ['auto-moto', 'car', 'Auto et moto', 'سيارات ودراجات نارية', 'Cars and motorbikes'],
        ['outillage', 'wrench', 'Outillage et bricolage', 'أدوات وأشغال', 'Tools and DIY'],
        ['autres', 'package', 'Autres produits', 'منتجات أخرى', 'Other products'],
    ];

    public function run(): void
    {
        if (MarketCategory::exists()) {
            return;
        }
        foreach (self::CATEGORIES as $position => [$slug, $icon, $fr, $ar, $en]) {
            MarketCategory::create(['slug' => $slug, 'icon' => $icon, 'position' => $position, 'name' => ['fr' => $fr, 'ar' => $ar, 'en' => $en]]);
        }
    }
}
