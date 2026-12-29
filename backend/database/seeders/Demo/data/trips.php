<?php

/*
 * Voyages et achats. Les jours se comptent a rebours : 318 signifie « il y a 318 jours ».
 * Montants et taux inventes : ils ne decrivent aucun cours reel.
 */
return [
    // Taux officiels releves de temps en temps : jours => [EUR, USD, CNY, TRY]
    'rates' => [
        330 => ['239.40', '204.10', '28.35', '6.12'], 275 => ['240.20', '204.90', '28.42', '5.98'], 225 => ['241.10', '205.30', '28.50', '5.90'],
        190 => ['241.80', '205.80', '28.61', '5.81'], 150 => ['242.30', '206.40', '28.70', '5.74'], 110 => ['243.00', '206.90', '28.82', '5.66'],
        70 => ['243.60', '207.20', '28.90', '5.59'], 38 => ['244.10', '207.70', '28.97', '5.52'], 8 => ['244.50', '208.00', '29.05', '5.47'],
    ],

    /*
     * code => [nom, pays, ville, depart, retour, devise principale, etat final,
     *   change : devise achetee => taux obtenu en dinars, devise d'appoint => [devise vendue, unites recues pour une],
     *   depenses : [categorie, beneficiaire, jours apres le depart, devise, montant, repartition],
     *   part du budget consommee en %]
     */
    'trips' => [
        'VOY-01' => ['Istanbul, textile et cuisine', 'TR', 'Istanbul', 318, 312, 'EUR', 'completed', ['EUR' => '248.00', 'TRY' => ['EUR', '40.10']], [
            ['travel-accommodation', 'Billet Oran – Istanbul, aller-retour', -6, 'DZD', '62000', 'proportional_value'],
            ['travel-accommodation', 'Hôtel, 6 nuits, quartier Laleli', 5, 'EUR', '276', 'proportional_value'],
            ['travel-accommodation', 'Repas', 5, 'TRY', '4650', 'proportional_value'],
            ['transport-shipping', 'Taxis et métro', 5, 'TRY', '1980', 'proportional_quantity'],
            ['transport-shipping', 'Fret aérien, 430 kg', 7, 'EUR', '790', 'proportional_weight'],
            ['customs-duties', 'Droits et formalités de douane', 9, 'DZD', '148000', 'proportional_value'],
        ], 93],
        'VOY-02' => ['Guangzhou, électronique', 'CN', 'Guangzhou', 272, 261, 'USD', 'completed', ['USD' => '211.50'], [
            ['travel-accommodation', 'Billet Alger – Guangzhou, aller-retour', -12, 'DZD', '168000', 'proportional_value'],
            ['travel-accommodation', 'Visa d’affaires', -20, 'DZD', '14500', 'proportional_value'],
            ['travel-accommodation', 'Hôtel, 11 nuits, district Yuexiu', 10, 'USD', '495', 'proportional_value'],
            ['travel-accommodation', 'Repas', 10, 'USD', '210', 'proportional_value'],
            ['transport-shipping', 'Taxis et train vers Shenzhen', 9, 'USD', '118', 'proportional_quantity'],
            ['quality-control', 'Contrôle des chargeurs et des batteries', 8, 'USD', '90', 'proportional_quantity'],
            ['transport-shipping', 'Fret maritime groupé', 14, 'USD', '980', 'proportional_weight'],
            ['customs-duties', 'Droits et formalités de douane', 35, 'DZD', '246000', 'proportional_value'],
        ], 91],
        'VOY-03' => ['Paris, maroquinerie', 'FR', 'Paris', 222, 218, 'EUR', 'completed', ['EUR' => '249.50'], [
            ['travel-accommodation', 'Billet Oran – Paris, aller-retour', -9, 'DZD', '48000', 'proportional_value'],
            ['travel-accommodation', 'Hôtel, 4 nuits', 3, 'EUR', '312', 'proportional_value'],
            ['travel-accommodation', 'Repas', 3, 'EUR', '96', 'proportional_value'],
            ['transport-shipping', 'Métro et RER', 3, 'EUR', '41', 'proportional_quantity'],
            ['transport-shipping', 'Excédent de bagages', 4, 'EUR', '105', 'proportional_weight'],
        ], 88],
        'VOY-04' => ['Dubaï, parfums et lunettes', 'AE', 'Dubaï', 186, 181, 'USD', 'completed', ['USD' => '212.80'], [
            ['travel-accommodation', 'Billet Alger – Dubaï, aller-retour', -10, 'DZD', '94000', 'proportional_value'],
            ['travel-accommodation', 'Visa', -14, 'USD', '92', 'proportional_value'],
            ['travel-accommodation', 'Hôtel, 5 nuits, quartier Deira', 4, 'USD', '285', 'proportional_value'],
            ['travel-accommodation', 'Repas', 4, 'USD', '115', 'proportional_value'],
            ['transport-shipping', 'Taxis', 4, 'USD', '64', 'proportional_quantity'],
            ['transport-shipping', 'Fret aérien, 115 kg', 5, 'USD', '310', 'proportional_weight'],
            ['customs-duties', 'Droits et formalités de douane', 13, 'DZD', '71000', 'proportional_value'],
        ], 104],
        'VOY-05' => ['Valence et Alicante, céramique et cuir', 'ES', 'Valence', 148, 143, 'EUR', 'completed', ['EUR' => '250.20'], [
            ['transport-shipping', 'Traversée Oran – Alicante, avec le véhicule', -4, 'DZD', '86000', 'proportional_weight'],
            ['travel-accommodation', 'Hôtel, 5 nuits', 4, 'EUR', '265', 'proportional_value'],
            ['travel-accommodation', 'Repas', 4, 'EUR', '122', 'proportional_value'],
            ['transport-shipping', 'Carburant et péages', 4, 'EUR', '88', 'proportional_weight'],
            ['customs-duties', 'Droits et formalités de douane', 6, 'DZD', '64000', 'proportional_value'],
        ], 95],
        'VOY-06' => ['Yiwu et Guangzhou, grand réassort', 'CN', 'Yiwu', 108, 97, 'USD', 'completed', ['USD' => '213.60', 'CNY' => ['USD', '7.12']], [
            ['travel-accommodation', 'Billet Alger – Shanghai, aller-retour', -15, 'DZD', '176000', 'proportional_value'],
            ['travel-accommodation', 'Visa d’affaires', -22, 'DZD', '14500', 'proportional_value'],
            ['travel-accommodation', 'Hôtels, 11 nuits', 10, 'CNY', '3520', 'proportional_value'],
            ['travel-accommodation', 'Repas', 10, 'CNY', '1460', 'proportional_value'],
            ['transport-shipping', 'Trains et taxis', 9, 'CNY', '1180', 'proportional_quantity'],
            ['packaging-labeling', 'Étiquettes et cartons renforcés', 8, 'CNY', '640', 'proportional_quantity'],
            ['transport-shipping', 'Fret maritime, 3,4 m³', 13, 'USD', '1450', 'proportional_weight'],
            ['insurance', 'Assurance du transport', 13, 'USD', '125', 'proportional_value'],
            ['customs-duties', 'Droits et formalités de douane', 36, 'DZD', '312000', 'proportional_value'],
        ], 96],
        'VOY-07' => ['Istanbul, collection d’hiver', 'TR', 'Istanbul', 36, 30, 'EUR', 'completed', ['EUR' => '251.40', 'TRY' => ['EUR', '45.20']], [
            ['travel-accommodation', 'Billet Oran – Istanbul, aller-retour', -8, 'DZD', '66500', 'proportional_value'],
            ['travel-accommodation', 'Hôtel, 6 nuits, quartier Laleli', 5, 'EUR', '294', 'proportional_value'],
            ['travel-accommodation', 'Repas', 5, 'TRY', '5400', 'proportional_value'],
            ['transport-shipping', 'Taxis et métro', 5, 'TRY', '2150', 'proportional_quantity'],
            ['transport-shipping', 'Fret aérien, 450 kg', 7, 'EUR', '830', 'proportional_weight'],
            ['customs-duties', 'Droits et formalités de douane', 11, 'DZD', '139000', 'proportional_value'],
        ], 97],
        'VOY-08' => ['Guangzhou, nouveautés de printemps', 'CN', 'Guangzhou', 6, -4, 'USD', 'in_progress', ['USD' => '214.20', 'CNY' => ['USD', '7.09']], [
            ['travel-accommodation', 'Billet Alger – Guangzhou, aller-retour', -13, 'DZD', '172000', 'proportional_value'],
            ['travel-accommodation', 'Visa d’affaires', -19, 'DZD', '14500', 'proportional_value'],
            ['travel-accommodation', 'Repas des premiers jours', 3, 'USD', '74', 'proportional_value'],
            ['transport-shipping', 'Taxis', 3, 'USD', '38', 'proportional_quantity'],
        ], 41],
    ],

    /*
     * code => [voyage, fournisseur, jours, devise, facture, transport facture, remise globale,
     *   lignes : [produit, cartons, prix d'une piece] ou, par variante, [produit, [variante => pieces], prix d'une piece],
     *   paiements : [jours, part en %], arrivees : [jours, part des cartons en %], etat particulier]
     */
    'purchases' => [
        'ACH-001' => ['VOY-01', 'F-ISM', 316, 'TRY', 'BGZ-10412', '900', '0', [['VET-TSH', ['S' => 60, 'M' => 100, 'L' => 90, 'XL' => 50], '88'], ['VET-FOU', ['Beige' => 120, 'Noir' => 140, 'Bordeaux' => 70, 'Bleu nuit' => 70], '62'], ['VET-JEA', ['40' => 40, '42' => 50, '44' => 30], '290']], [[316, 50], [313, 50]], [[307, 100]], null],
        'ACH-002' => ['VOY-01', 'F-ISK', 315, 'TRY', 'AM-7731', '0', '1500', [['MAI-THE', 5, '145'], ['MAI-POE', 8, '210'], ['MAI-CSS', 4, '95']], [[315, 100]], [[307, 100]], null],
        'ACH-003' => ['VOY-01', 'F-ISS', 314, 'EUR', 'SD-2207', '0', '0', [['ACC-MON', 5, '4.60']], [[314, 30], [312, 70]], [[307, 100]], null],
        'ACH-004' => ['VOY-02', 'F-GZB', 269, 'USD', 'GBE-7781', '85', '50', [['TEL-CHG', 4, '2.10'], ['TEL-BAT', 5, '6.20'], ['ELE-ECO', 5, '5.20'], ['ELE-ENC', 4, '8.10']], [[269, 30], [262, 70]], [[236, 60], [229, 100]], null],
        'ACH-005' => ['VOY-02', 'F-GZM', 267, 'USD', 'PRM-3308', '0', '0', [['TEL-COQ', 3, '0.55'], ['TEL-CAB', 2, '0.85'], ['TEL-VER', 2, '0.22'], ['TEL-SUP', 3, '1.30']], [[267, 100]], [[236, 100]], null],
        'ACH-006' => ['VOY-02', 'F-GZB', 265, 'USD', 'GBE-7802', '40', '0', [['ELE-MCO', 3, '12.50'], ['ELE-CAS', 4, '9.50']], [[265, 30], [262, 70]], [[236, 100]], null],
        'ACH-007' => ['VOY-03', 'F-PAR', 220, 'EUR', 'ML-2026-118', '0', '0', [['ACC-SAC', 10, '11.50']], [[220, 100]], [[217, 100]], null],
        'ACH-008' => ['VOY-04', 'F-DXB', 184, 'USD', 'GG-55120', '0', '20', [['ACC-LUN', 5, '1.90'], ['ACC-PAR', 6, '7.80']], [[184, 100]], [[173, 100]], null],
        'ACH-009' => ['VOY-05', 'F-VAL', 146, 'EUR', 'CL-0934', '35', '0', [['MAI-TAS', 8, '6.80'], ['MAI-VAS', 6, '5.40']], [[146, 50], [144, 50]], [[141, 100]], null],
        'ACH-010' => ['VOY-05', 'F-ALC', 145, 'EUR', 'CM-4410', '0', '0', [['ACC-PRT', 4, '5.90'], ['ACC-SAC', 3, '10.90']], [[145, 100]], [[141, 100]], null],
        'ACH-011' => [null, 'F-ORN', 126, 'DZD', 'CO-1187', '3500', '0', [['EQU-VEN', 3, '1050']], [[126, 40], [108, 60]], [[125, 100]], null],
        'ACH-012' => ['VOY-06', 'F-YHT', 106, 'CNY', 'YHT-0619', '260', '0', [['MAI-COU', 5, '38'], ['MAI-LAM', 6, '46'], ['MAI-BOI', 6, '29']], [[106, 50], [100, 50]], [[72, 100]], null],
        'ACH-013' => ['VOY-06', 'F-YTL', 105, 'CNY', 'YT-8842', '0', '200', [['ACC-DOS', 5, '52'], ['EQU-VIS', 4, '24'], ['EQU-VEN', 4, '31'], ['EQU-MIX', 5, '49']], [[105, 100]], [[72, 100]], null],
        'ACH-014' => ['VOY-06', 'F-GZB', 101, 'USD', 'GBE-8120', '110', '80', [['TEL-CHG', 3, '2.05'], ['ELE-ECO', 4, '5.05'], ['ELE-CLA', 4, '7.40'], ['ELE-SOU', 3, '2.90'], ['TEL-TRE', 3, '3.40']], [[101, 30], [98, 70]], [[72, 50], [65, 100]], null],
        'ACH-015' => ['VOY-06', 'F-GZM', 100, 'USD', 'PRM-3571', '0', '0', [['TEL-COQ', 3, '0.54'], ['TEL-CAB', 3, '0.82'], ['TEL-VER', 2, '0.21']], [[100, 100]], [[72, 100]], null],
        'ACH-016' => ['VOY-06', 'F-YHT', 104, 'CNY', null, '0', '0', [['MAI-VAS', 4, '41']], [], [], 'cancelled'],
        'ACH-017' => [null, 'F-ORN', 52, 'DZD', 'CO-1342', '2500', '0', [['MAI-BOI', 3, '980']], [[52, 100]], [[51, 100]], null],
        'ACH-018' => ['VOY-07', 'F-ISM', 34, 'TRY', 'BGZ-11873', '1100', '0', [['VET-PUL', ['M' => 70, 'L' => 80, 'XL' => 50], '262'], ['VET-JEA', ['40' => 30, '42' => 40, '44' => 30], '318'], ['VET-FOU', ['Beige' => 110, 'Noir' => 130, 'Bordeaux' => 80, 'Bleu nuit' => 80], '68'], ['VET-TSH', ['S' => 30, 'M' => 50, 'L' => 45, 'XL' => 25], '96']], [[34, 50], [31, 50]], [[25, 100]], null],
        'ACH-019' => ['VOY-07', 'F-ISM', 33, 'EUR', 'BGZ-11880', '0', '0', [['VET-VES', ['M' => 30, 'L' => 40, 'XL' => 20], '17.50']], [[33, 50]], [[25, 100]], null],
        'ACH-020' => ['VOY-07', 'F-ISS', 32, 'EUR', 'SD-2455', '0', '0', [['ACC-MON', 4, '4.70']], [[32, 100]], [[25, 100]], null],
        'ACH-021' => ['VOY-07', 'F-ISK', 32, 'TRY', 'AM-8190', '0', '0', [['MAI-POE', 6, '232'], ['MAI-THE', 4, '158']], [[32, 100]], [[25, 100]], null],
        'ACH-022' => ['VOY-08', 'F-GZB', 3, 'USD', 'GBE-8466', '95', '0', [['ELE-MCO', 3, '12.20'], ['ELE-CAS', 4, '9.30'], ['ELE-ENC', 4, '7.95'], ['TEL-BAT', 4, '6.10']], [[3, 30]], [], null],
        'ACH-023' => ['VOY-08', 'F-GZM', 2, 'USD', null, '0', '0', [['TEL-SUP', 3, '1.25'], ['TEL-COQ', 4, '0.53']], [], [], 'draft'],
    ],

    // Frais generaux : [categorie, beneficiaire, montant, jour du mois]
    'overheads' => [
        ['storage-warehousing', 'Loyer du dépôt et de la boutique', '45000', 2],
        ['professional-services', 'Vendeur à mi-temps', '38000', 28],
        ['office-administrative', 'Internet et téléphone', '4800', 6],
    ],
];
