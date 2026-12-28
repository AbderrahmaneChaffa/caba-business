<?php

namespace App\Market;

/**
 * Les 69 wilayas : loi n° 26-06 du 4 avril 2026, decret n° 26-206 du 25 mai 2026 (Journal officiel n° 40).
 */
final class Wilayas
{
    /** @var array<int, array{string, string}> numero => nom en francais, en arabe */
    public const ALL = [
        1 => ['Adrar', 'أدرار'], 2 => ['Chlef', 'الشلف'], 3 => ['Laghouat', 'الأغواط'], 4 => ['Oum El Bouaghi', 'أم البواقي'],
        5 => ['Batna', 'باتنة'], 6 => ['Béjaïa', 'بجاية'], 7 => ['Biskra', 'بسكرة'], 8 => ['Béchar', 'بشار'],
        9 => ['Blida', 'البليدة'], 10 => ['Bouira', 'البويرة'], 11 => ['Tamanrasset', 'تمنراست'], 12 => ['Tébessa', 'تبسة'],
        13 => ['Tlemcen', 'تلمسان'], 14 => ['Tiaret', 'تيارت'], 15 => ['Tizi Ouzou', 'تيزي وزو'], 16 => ['Alger', 'الجزائر'],
        17 => ['Djelfa', 'الجلفة'], 18 => ['Jijel', 'جيجل'], 19 => ['Sétif', 'سطيف'], 20 => ['Saïda', 'سعيدة'],
        21 => ['Skikda', 'سكيكدة'], 22 => ['Sidi Bel Abbès', 'سيدي بلعباس'], 23 => ['Annaba', 'عنابة'], 24 => ['Guelma', 'قالمة'],
        25 => ['Constantine', 'قسنطينة'], 26 => ['Médéa', 'المدية'], 27 => ['Mostaganem', 'مستغانم'], 28 => ['M’Sila', 'المسيلة'],
        29 => ['Mascara', 'معسكر'], 30 => ['Ouargla', 'ورقلة'], 31 => ['Oran', 'وهران'], 32 => ['El Bayadh', 'البيض'],
        33 => ['Illizi', 'إليزي'], 34 => ['Bordj Bou Arréridj', 'برج بوعريريج'], 35 => ['Boumerdès', 'بومرداس'], 36 => ['El Tarf', 'الطارف'],
        37 => ['Tindouf', 'تندوف'], 38 => ['Tissemsilt', 'تيسمسيلت'], 39 => ['El Oued', 'الوادي'], 40 => ['Khenchela', 'خنشلة'],
        41 => ['Souk Ahras', 'سوق أهراس'], 42 => ['Tipaza', 'تيبازة'], 43 => ['Mila', 'ميلة'], 44 => ['Aïn Defla', 'عين الدفلى'],
        45 => ['Naâma', 'النعامة'], 46 => ['Aïn Témouchent', 'عين تموشنت'], 47 => ['Ghardaïa', 'غرداية'], 48 => ['Relizane', 'غليزان'],
        49 => ['Timimoun', 'تيميمون'], 50 => ['Bordj Badji Mokhtar', 'برج باجي مختار'], 51 => ['Ouled Djellal', 'أولاد جلال'],
        52 => ['Béni Abbès', 'بني عباس'], 53 => ['In Salah', 'عين صالح'], 54 => ['In Guezzam', 'عين قزام'], 55 => ['Touggourt', 'تقرت'],
        56 => ['Djanet', 'جانت'], 57 => ['El M’Ghair', 'المغير'], 58 => ['El Meniaa', 'المنيعة'],
        59 => ['Aflou', 'أفلو'], 60 => ['Barika', 'بريكة'], 61 => ['El Kantara', 'القنطرة'], 62 => ['Bir El Ater', 'بئر العاتر'],
        63 => ['El Aricha', 'العريشة'], 64 => ['Ksar Chellala', 'قصر الشلالة'], 65 => ['Aïn Ouessara', 'عين وسارة'], 66 => ['Messaad', 'مسعد'],
        67 => ['Ksar El Boukhari', 'قصر البخاري'], 68 => ['Bou Saâda', 'بوسعادة'], 69 => ['El Abiodh Sidi Cheikh', 'الأبيض سيدي الشيخ'],
    ];

    public const RULE = ['integer', 'between:1,69'];

    /** @return list<array{code: int, name: string, name_ar: string}> */
    public static function all(): array
    {
        return array_map(fn (int $code) => ['code' => $code, 'name' => self::ALL[$code][0], 'name_ar' => self::ALL[$code][1]], array_keys(self::ALL));
    }

    public static function name(?int $code, string $locale = 'fr'): ?string
    {
        return self::ALL[$code][$locale === 'ar' ? 1 : 0] ?? null;
    }
}
