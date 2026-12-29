<?php

// Produits inventes. Prix de gros et de detail en dinars.
// code => [nom, arabe, categorie, fournisseur, pieces par carton, kg par piece, stock minimum, gros, detail, dessin, variantes]
return [
    // Telephonie
    'TEL-COQ' => ['Coque silicone souple', 'غطاء هاتف سيليكون', 'Téléphonie', 'F-GZM', 200, '0.04', 60, 250, 400, 'coque', []],
    'TEL-CHG' => ['Chargeur rapide 20 W', 'شاحن سريع 20 واط', 'Téléphonie', 'F-GZB', 100, '0.09', 40, 900, 1350, 'chargeur', []],
    'TEL-CAB' => ['Câble USB-C tressé, 2 m', 'كابل USB-C مجدول 2 متر', 'Téléphonie', 'F-GZM', 200, '0.05', 60, 370, 550, 'cable', []],
    'TEL-BAT' => ['Batterie externe 10 000 mAh', 'بطارية خارجية 10000', 'Téléphonie', 'F-GZB', 40, '0.24', 25, 2450, 3700, 'batterie', []],
    'TEL-SUP' => ['Support magnétique de voiture', 'حامل هاتف مغناطيسي للسيارة', 'Téléphonie', 'F-GZM', 100, '0.08', 30, 550, 850, 'support', []],
    'TEL-VER' => ['Verre trempé de protection', 'زجاج حماية للشاشة', 'Téléphonie', 'F-GZM', 500, '0.03', 150, 130, 200, 'verre', []],
    'TEL-TRE' => ['Trépied pour téléphone', 'حامل ثلاثي للهاتف', 'Téléphonie', 'F-GZB', 50, '0.45', 20, 1550, 2300, 'trepied', []],
    // Electronique
    'ELE-ECO' => ['Écouteurs sans fil', 'سماعات لاسلكية', 'Électronique', 'F-GZB', 50, '0.12', 30, 2100, 3200, 'ecouteurs', []],
    'ELE-CAS' => ['Casque audio pliable', 'سماعة رأس قابلة للطي', 'Électronique', 'F-GZB', 20, '0.35', 12, 3750, 5600, 'casque', []],
    'ELE-ENC' => ['Enceinte Bluetooth', 'مكبر صوت بلوتوث', 'Électronique', 'F-GZB', 24, '0.55', 12, 3400, 5100, 'enceinte', []],
    'ELE-MCO' => ['Montre connectée', 'ساعة ذكية', 'Électronique', 'F-GZB', 40, '0.10', 15, 4600, 6900, 'montre-connectee', []],
    'ELE-SOU' => ['Souris sans fil', 'فأرة لاسلكية', 'Électronique', 'F-GZB', 60, '0.11', 20, 1200, 1800, 'souris', []],
    'ELE-CLA' => ['Clavier compact sans fil', 'لوحة مفاتيح لاسلكية', 'Électronique', 'F-GZB', 20, '0.60', 10, 3150, 4700, 'clavier', []],
    // Maison et cuisine
    'MAI-TAS' => ['Lot de 6 tasses en céramique', 'طقم 6 فناجين خزف', 'Maison et cuisine', 'F-VAL', 12, '1.90', 10, 3800, 5700, 'tasses', []],
    'MAI-THE' => ['Théière en inox', 'إبريق شاي ستانلس', 'Maison et cuisine', 'F-ISK', 20, '0.70', 15, 1950, 2900, 'theiere', []],
    'MAI-POE' => ['Poêle antiadhésive 28 cm', 'مقلاة غير لاصقة 28 سم', 'Maison et cuisine', 'F-ISK', 12, '1.10', 12, 2900, 4300, 'poele', []],
    'MAI-COU' => ['Set de 5 couteaux', 'طقم 5 سكاكين', 'Maison et cuisine', 'F-YHT', 24, '0.80', 15, 2450, 3700, 'couteaux', []],
    'MAI-CSS' => ['Coussin décoratif', 'وسادة ديكور', 'Maison et cuisine', 'F-ISK', 30, '0.45', 15, 1300, 2000, 'coussin', []],
    'MAI-LAM' => ['Lampe de bureau LED', 'مصباح مكتب LED', 'Maison et cuisine', 'F-YHT', 20, '0.90', 12, 2950, 4400, 'lampe', []],
    'MAI-BOI' => ['Lot de 5 boîtes hermétiques', 'طقم 5 علب محكمة الإغلاق', 'Maison et cuisine', 'F-YHT', 24, '0.70', 15, 1800, 2700, 'boites', []],
    'MAI-VAS' => ['Vase en céramique', 'مزهرية خزف', 'Maison et cuisine', 'F-VAL', 10, '1.20', 8, 2850, 4300, 'vase', []],
    // Vetements
    'VET-TSH' => ['T-shirt en coton', 'تيشيرت قطني', 'Vêtements', 'F-ISM', 50, '0.18', 40, 1050, 1600, 'tshirt', ['S', 'M', 'L', 'XL']],
    'VET-FOU' => ['Foulard en mousseline', 'خمار شيفون', 'Vêtements', 'F-ISM', 100, '0.08', 50, 700, 1050, 'foulard', ['Beige', 'Noir', 'Bordeaux', 'Bleu nuit']],
    'VET-JEA' => ['Jean droit homme', 'جينز رجالي', 'Vêtements', 'F-ISM', 20, '0.70', 20, 3450, 5200, 'jean', ['40', '42', '44']],
    'VET-PUL' => ['Pull en maille', 'كنزة صوفية', 'Vêtements', 'F-ISM', 25, '0.45', 20, 2650, 4000, 'pull', ['M', 'L', 'XL']],
    'VET-VES' => ['Veste matelassée', 'سترة مبطنة', 'Vêtements', 'F-ISM', 15, '0.80', 10, 7600, 11300, 'veste', ['M', 'L', 'XL']],
    // Accessoires
    'ACC-MON' => ['Montre classique, bracelet cuir', 'ساعة كلاسيكية بحزام جلدي', 'Accessoires', 'F-ISS', 40, '0.12', 25, 2050, 3100, 'montre', []],
    'ACC-SAC' => ['Sac à main en cuir', 'حقيبة يد جلدية', 'Accessoires', 'F-PAR', 12, '0.70', 8, 5650, 8400, 'sac-main', []],
    'ACC-PRT' => ['Portefeuille en cuir', 'محفظة جلدية', 'Accessoires', 'F-ALC', 40, '0.12', 20, 2600, 3900, 'portefeuille', []],
    'ACC-LUN' => ['Lunettes de soleil', 'نظارات شمسية', 'Accessoires', 'F-DXB', 100, '0.05', 40, 850, 1300, 'lunettes', []],
    'ACC-PAR' => ['Parfum oriental 100 ml', 'عطر شرقي 100 مل', 'Accessoires', 'F-DXB', 48, '0.30', 20, 3350, 5000, 'parfum', []],
    'ACC-DOS' => ['Sac à dos urbain', 'حقيبة ظهر', 'Accessoires', 'F-YTL', 20, '0.65', 15, 3150, 4700, 'sac-dos', []],
    // Petits equipements
    'EQU-VIS' => ['Coffret tournevis 32 pièces', 'طقم مفكات 32 قطعة', 'Petits équipements', 'F-YTL', 40, '0.40', 20, 1500, 2300, 'tournevis', []],
    'EQU-VEN' => ['Ventilateur USB de table', 'مروحة مكتب USB', 'Petits équipements', 'F-YTL', 30, '0.50', 15, 1850, 2800, 'ventilateur', []],
    'EQU-MIX' => ['Mixeur portable', 'خلاط محمول', 'Petits équipements', 'F-YTL', 20, '0.75', 12, 3050, 4600, 'mixeur', []],
];
