<?php

// Boutique, annonces et commandes inventees. Rien n'est livre, rien n'est encaisse.
return [
    'store' => [
        'name' => 'Caba Store Oran', 'slug' => 'caba-store-oran', 'headline' => 'Téléphonie, maison et mode, choisies pendant nos voyages',
        'description' => "Nous rapportons nous-mêmes nos articles d’Istanbul, de Guangzhou, de Dubaï, de Paris et de Valence.\nBoutique de démonstration : ses produits, ses prix et ses coordonnées sont fictifs, et aucune commande n’est livrée.",
        'phone' => '0550 00 01 00', 'whatsapp' => '0550 00 01 00', 'email' => 'boutique@demo.caba.test', 'wilaya' => 31, 'commune' => 'Oran', 'address' => '1, rue de la Démonstration',
        'legal_name' => 'Caba Store Oran (entreprise fictive)', 'registry_number' => 'RC-FICTIF-3100', 'tax_number' => 'NIF-FICTIF-3100',
        'delivery_enabled' => true, 'delivery_note' => 'Le livreur vous appelle avant de passer. Paiement à la réception.', 'free_delivery_from' => '15000',
        'pickup_enabled' => true, 'pickup_note' => 'Du samedi au jeudi, de 9 h à 18 h 30.',
    ],

    // wilaya => [tarif, jours au plus tot, au plus tard]
    'rates' => [
        31 => ['300', 1, 1], 46 => ['450', 1, 2], 27 => ['450', 1, 2], 29 => ['450', 1, 2], 22 => ['450', 1, 2], 13 => ['500', 1, 2], 48 => ['500', 1, 2],
        2 => ['600', 2, 3], 14 => ['600', 2, 3], 20 => ['600', 2, 3], 16 => ['600', 2, 3], 9 => ['600', 2, 3], 35 => ['650', 2, 3], 42 => ['650', 2, 3],
        6 => ['700', 2, 4], 15 => ['700', 2, 4], 19 => ['700', 2, 4], 25 => ['700', 2, 4], 23 => ['750', 3, 4], 47 => ['900', 3, 5], 30 => ['950', 3, 6],
    ],

    // produit => [titre, categorie, promotion ou null, phrase, caracteristiques]
    'listings' => [
        'ELE-ECO' => ['Écouteurs sans fil avec boîtier de charge', 'electronique', '2800', 'Appels et musique sans fil, avec un boîtier qui les recharge.', ['Connexion' => 'Bluetooth 5.3', 'Autonomie' => '5 h, 20 h avec le boîtier']],
        'ELE-CAS' => ['Casque audio pliable, grande autonomie', 'electronique', null, 'Coussinets souples, son équilibré, se replie dans un sac.', ['Connexion' => 'Bluetooth et prise 3,5 mm', 'Autonomie' => '30 h']],
        'ELE-ENC' => ['Enceinte Bluetooth portable', 'electronique', null, 'Un son plein pour la maison ou la plage.', ['Puissance' => '12 W', 'Autonomie' => '10 h']],
        'ELE-MCO' => ['Montre connectée, écran couleur', 'montres-bijoux', '6200', 'Notifications, pas, sommeil et fréquence cardiaque.', ['Écran' => '1,9 pouce', 'Autonomie' => '7 jours']],
        'ELE-SOU' => ['Souris sans fil silencieuse', 'electronique', null, 'Clics presque muets, tient dans la poche.', ['Connexion' => 'Récepteur USB', 'Pile' => 'AA, fournie']],
        'ELE-CLA' => ['Clavier compact sans fil', 'electronique', null, 'Touches basses, lettres françaises et arabes.', ['Disposition' => 'AZERTY et arabe', 'Connexion' => 'Bluetooth']],
        'TEL-CHG' => ['Chargeur rapide USB-C 20 W', 'telephones', null, 'Recharge la moitié de la batterie en une demi-heure.', ['Sortie' => 'USB-C, 20 W']],
        'TEL-BAT' => ['Batterie externe 10 000 mAh', 'telephones', null, 'Deux recharges complètes dans la poche.', ['Capacité' => '10 000 mAh', 'Sorties' => 'USB-C et USB-A']],
        'TEL-COQ' => ['Coque de téléphone souple', 'telephones', null, 'Souple et antichoc, avec un rebord qui protège les appareils photo.', ['Matière' => 'Silicone']],
        'TEL-SUP' => ['Support magnétique pour voiture', 'telephones', null, 'Se fixe à la grille d’aération et tient sur les routes abîmées.', ['Fixation' => 'Grille d’aération']],
        'TEL-TRE' => ['Trépied pour téléphone avec télécommande', 'telephones', null, 'Se déplie jusqu’à 1,60 m, pour filmer sans aide.', ['Hauteur' => 'De 40 à 160 cm']],
        'MAI-TAS' => ['Lot de 6 tasses en céramique', 'cuisine', null, 'Émaillées à la main, chacune un peu différente.', ['Contenance' => '9 cl', 'Lave-vaisselle' => 'Oui']],
        'MAI-THE' => ['Théière en inox avec filtre', 'cuisine', null, 'Garde le thé chaud et se nettoie d’un geste.', ['Contenance' => '1 litre', 'Matière' => 'Inox 18/10']],
        'MAI-POE' => ['Poêle antiadhésive 28 cm', 'cuisine', '3850', 'Chauffe vite et ne colle pas, tous feux dont induction.', ['Diamètre' => '28 cm']],
        'MAI-LAM' => ['Lampe de bureau LED orientable', 'maison', null, 'Bras articulé, trois intensités, lumière chaude ou froide.', ['Puissance' => '9 W', 'Alimentation' => 'USB-C']],
        'MAI-VAS' => ['Vase en céramique mate', 'maison', null, 'Une ligne simple, pour des fleurs fraîches ou séchées.', ['Hauteur' => '24 cm']],
        'MAI-COU' => ['Set de 5 couteaux de cuisine', 'cuisine', null, 'Du couteau d’office au couteau de chef, avec leur étui.', ['Lame' => 'Acier inoxydable']],
        'VET-FOU' => ['Foulard en mousseline', 'mode-femme', null, 'Léger, opaque et facile à nouer.', ['Dimensions' => '180 × 70 cm', 'Matière' => 'Mousseline']],
        'VET-TSH' => ['T-shirt en coton épais', 'mode-homme', null, 'Coupe droite, coton peigné qui ne se déforme pas.', ['Matière' => '100 % coton']],
        'VET-JEA' => ['Jean droit, bleu brut', 'mode-homme', null, 'Taille normale, toile avec un peu d’élasthanne.', ['Matière' => '98 % coton, 2 % élasthanne']],
        'VET-PUL' => ['Pull en maille, col rond', 'mode-homme', null, 'Chaud sans gratter, idéal sous une veste.', ['Matière' => 'Laine mélangée']],
        'VET-VES' => ['Veste matelassée légère', 'mode-homme', '9900', 'Coupe-vent et déperlante, se range dans sa poche.', ['Doublure' => 'Polyester recyclé']],
        'ACC-MON' => ['Montre classique, bracelet cuir', 'montres-bijoux', null, 'Cadran clair, aiguilles fines. Livrée dans sa boîte cadeau.', ['Boîtier' => 'Acier, 40 mm', 'Garantie' => '6 mois']],
        'ACC-SAC' => ['Sac à main en cuir grainé', 'sacs-accessoires', null, 'Deux compartiments, bandoulière réglable.', ['Matière' => 'Cuir de vachette', 'Largeur' => '32 cm']],
        'ACC-PRT' => ['Portefeuille en cuir, 8 cartes', 'sacs-accessoires', null, 'Plat, avec un compartiment pour les billets.', ['Matière' => 'Cuir pleine fleur']],
        'ACC-LUN' => ['Lunettes de soleil polarisées', 'sacs-accessoires', null, 'Verres polarisés, monture légère.', ['Protection' => 'UV 400']],
        'ACC-PAR' => ['Parfum oriental 100 ml', 'beaute', null, 'Oud, rose et ambre. Tient toute la journée.', ['Contenance' => '100 ml']],
        'ACC-DOS' => ['Sac à dos urbain, port USB', 'sacs-accessoires', null, 'Compartiment pour ordinateur de 15 pouces.', ['Volume' => '22 litres']],
        // La derniere reste un brouillon
        'MAI-BOI' => ['Lot de 5 boîtes hermétiques', 'cuisine', null, 'S’empilent vides et ferment vraiment.', ['Matière' => 'Plastique sans BPA']],
    ],

    /*
     * Commandes : [jours, acheteur (« * » : le compte Client Demo), telephone, wilaya, commune, adresse, [[produit, quantite]], fin de l'histoire, retrait ?]
     * Fin : paid, delivered, shipped, ready, preparing, confirmed, pending, refused, withdrawn (par l'acheteur), stopped (par la boutique), refunded, claim, settled
     */
    'orders' => [
        [58, 'Asma Bekkouche', '0550 00 30 01', 31, 'Oran', '12, rue des Exemples', [['ELE-ECO', 1], ['TEL-COQ', 2]], 'paid', false],
        [55, 'Zinedine Haroun', '0550 00 30 02', 16, 'Bab Ezzouar', 'Cité fictive, bâtiment 4', [['MAI-LAM', 1]], 'paid', false],
        [53, 'Houria Selmi', '0550 00 30 03', 13, 'Tlemcen', '3, rue des Exemples', [['MAI-TAS', 1], ['MAI-THE', 1]], 'paid', false],
        [50, '*', '0550 00 30 04', 31, 'Bir El Djir', '8, résidence des Exemples', [['ACC-PAR', 1]], 'paid', false],
        [47, 'Mehdi Laroussi', '0550 00 30 05', 27, 'Mostaganem', '21, rue des Exemples', [['TEL-TRE', 1], ['TEL-SUP', 1]], 'refunded', false],
        [45, 'Sihem Arab', '0550 00 30 06', 25, 'Constantine', '5, rue des Exemples', [['ACC-SAC', 1]], 'refused', false],
        [42, 'Lotfi Benaïssa', '0550 00 30 07', 31, 'Oran', null, [['ELE-SOU', 1], ['ELE-CAS', 1]], 'paid', true],
        [39, 'Rachida Boumediene', '0550 00 30 08', 9, 'Blida', '17, rue des Exemples', [['MAI-POE', 1], ['MAI-COU', 1]], 'paid', false],
        [36, 'Oussama Ghali', '0550 00 30 09', 22, 'Sidi Bel Abbès', '2, rue des Exemples', [['ELE-MCO', 1]], 'withdrawn', false],
        [33, 'Nawel Hachemi', '0550 00 30 10', 31, 'Es Sénia', '9, rue des Exemples', [['ACC-LUN', 2]], 'paid', false],
        [30, 'Kamel Ziani', '0550 00 30 11', 6, 'Béjaïa', '30, rue des Exemples', [['TEL-BAT', 2]], 'settled', false],
        [27, 'Dounia Mokhtari', '0550 00 30 12', 46, 'Aïn Témouchent', '6, rue des Exemples', [['MAI-VAS', 1], ['MAI-LAM', 1]], 'stopped', false],
        [24, '*', '0550 00 30 04', 31, 'Bir El Djir', '8, résidence des Exemples', [['ELE-ENC', 1], ['TEL-CHG', 1]], 'paid', false],
        [22, 'Sabrina Yahi', '0550 00 30 13', 16, 'Hydra', '14, rue des Exemples', [['VET-FOU', 3]], 'paid', false],
        [20, 'Anis Cherfaoui', '0550 00 30 14', 31, 'Oran', '25, rue des Exemples', [['VET-VES', 1]], 'paid', false],
        [17, 'Malika Touati', '0550 00 30 15', 29, 'Mascara', '11, rue des Exemples', [['VET-PUL', 1], ['ACC-PRT', 1]], 'paid', false],
        [15, 'Hamza Lakehal', '0550 00 30 16', 19, 'Sétif', '7, rue des Exemples', [['ELE-MCO', 1]], 'claim', false],
        [13, 'Fatiha Merabet', '0550 00 30 17', 31, 'Arzew', '19, rue des Exemples', [['MAI-THE', 1], ['MAI-POE', 1]], 'paid', false],
        [11, 'Nassim Khaldi', '0550 00 30 18', 35, 'Boumerdès', '4, rue des Exemples', [['VET-JEA', 1], ['VET-TSH', 2]], 'delivered', false],
        [9, 'Loubna Rezki', '0550 00 30 19', 31, 'Oran', '33, rue des Exemples', [['ACC-MON', 1]], 'paid', false],
        [7, '*', '0550 00 30 04', 31, 'Bir El Djir', '8, résidence des Exemples', [['ACC-DOS', 1], ['TEL-SUP', 1]], 'delivered', false],
        [5, 'Abdelkrim Sahli', '0550 00 30 20', 16, 'Kouba', '16, rue des Exemples', [['ACC-MON', 1], ['ACC-PRT', 1]], 'shipped', false],
        [4, 'Ghania Aouadi', '0550 00 30 21', 48, 'Relizane', '1, rue des Exemples', [['MAI-TAS', 1]], 'shipped', false],
        [3, 'Rafik Nemouchi', '0550 00 30 22', 31, 'Oran', null, [['VET-VES', 1]], 'ready', true],
        [2, 'Chahinez Belaïd', '0550 00 30 23', 14, 'Tiaret', '28, rue des Exemples', [['ACC-PAR', 2]], 'preparing', false],
        [2, 'Ilyes Mahi', '0550 00 30 24', 31, 'Oran', '10, rue des Exemples', [['ELE-CLA', 1], ['ELE-SOU', 1]], 'confirmed', false],
        [1, 'Amel Bouchareb', '0550 00 30 25', 13, 'Maghnia', '22, rue des Exemples', [['VET-FOU', 2], ['VET-PUL', 1]], 'confirmed', false],
        [1, '*', '0550 00 30 04', 31, 'Bir El Djir', '8, résidence des Exemples', [['ELE-CAS', 1]], 'pending', false],
        [1, 'Djaber Hamlaoui', '0550 00 30 26', 23, 'Annaba', '40, rue des Exemples', [['TEL-BAT', 1], ['TEL-CHG', 2]], 'pending', false],
        [0, 'Yasmine Taleb', '0550 00 30 27', 31, 'Oran', '13, rue des Exemples', [['ACC-SAC', 1]], 'pending', false],
    ],
];
