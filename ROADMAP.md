# Feuille de route

**Mise à jour : 28 décembre 2026**, après l'[audit de reprise](docs/audit/AUDIT_REPRISE.md). Elle remplace la version du 8 décembre.

Une phase est terminée quand tous ses critères sont vérifiés par des tests, dans un vrai navigateur, et sur PostgreSQL. L'existence des fichiers ne suffit pas.

## Vue d'ensemble

| # | Phase | État | Dépend de |
|---|---|---|---|
| 0 | Socle : comptes, espaces, e-mails, Docker | **Terminée** | - |
| 1 | Référentiels : devises, taux, unités, catégories, fournisseurs, produits | **Terminée et validée** (27 décembre 2026) | 0 |
| 2 | Voyages, et carnet de change | **Terminée** (27 décembre 2026) | 1 |
| 3 | Achats et lignes d'achat | **Terminée** (27 décembre 2026) | 1, 2 |
| 4 | Dépenses et répartition des frais | **Terminée** (27 décembre 2026) | 2, 3 |
| 5 | Coût de revient réel | **Terminée** (27 décembre 2026) | 3, 4 |
| 5 bis | Équipe et paramètres de l'espace | **Terminée** (27 décembre 2026) | 0 |
| 5 ter | Administration de la plateforme (`SuperAdmin`) | **Terminée** (27 décembre 2026) | 5 bis |
| 6 | Stocks | **Terminée** (27 décembre 2026) | 5 |
| 7 | Clients et ventes | **Terminée** (27 décembre 2026) | 6 |
| 8 | Factures et créances | **Terminée** (27 décembre 2026) | 7 |
| 9 | Rentabilité, prix de vente, marges | **Terminée** (27 décembre 2026) | 5, 7 |
| 10 | IA : voix, extraction, OCR | **Développée** (27 décembre 2026), annoncée « Bientôt disponible » ; lecture réelle à vérifier avec votre clé NVIDIA | 3, 4, 7 |
| 11 | Rapports et exports | **Terminée** (27 décembre 2026) | 9 |
| 12 | Abonnements et paiements SaaS | **Terminée** (28 décembre 2026) | 0 |
| 13 | PWA, synchronisation, notifications | **Terminée** (28 décembre 2026) | 3, 4 |
| 14 | Sécurité, performances, production | **Terminée** (28 décembre 2026) ; installation sur votre serveur à faire | toutes |
| 1.1 | Listes et calendriers modernisés, IA annoncée « Bientôt disponible » | **Terminée** (28 décembre 2026) | 14 |
| 1.2 | Caba Market, boutiques en ligne des commerçants | **Terminée** (28 décembre 2026), fermée au public tant que vous ne l'ouvrez pas : [conception](docs/CABA_MARKET.md) | 6, 7 |

### Écarts avec l'ordre demandé

L'ordre des 14 phases est conservé. Quatre précisions :

- **Carnet de change ajouté à la phase 2.** Il est obligatoire dans les spécifications mais absent des 14 phases. L'argent se change pour un voyage, et le taux réellement payé sert ensuite aux achats.
- **Phase 5 bis ajoutée.** L'équipe (membres, invitations, rôles) et les paramètres n'étaient dans aucune phase, alors que les offres payantes vendent plusieurs utilisateurs.
- **Phase 5 ter ajoutée**, à votre demande : un espace d'administration de la plateforme, séparé des espaces des commerçants. Elle suit l'équipe car elle réutilise les droits et le journal, et précède les abonnements qu'elle devra valider.
- **Les limites d'une offre sont contrôlées dès qu'un module arrive**, sans attendre la phase 12. Sinon des comptes dépasseraient leur limite avant qu'elle existe.

## Critères de validation communs à toutes les phases

1. Un membre d'un autre espace n'obtient rien : lecture, création, modification, suppression, et identifiant étranger glissé dans un formulaire.
2. Chaque route vérifie une permission. Un rôle non autorisé reçoit un refus de l'API, pas seulement un bouton masqué.
3. Les calculs se font côté Laravel en décimal exact. Aucun nombre à virgule flottante ne sert à un montant.
4. Tests sur PostgreSQL isolé. Aucun nouvel échec, aucune assertion modifiée pour faire passer un test.
5. Parcours complet dans un vrai navigateur, sur bureau et mobile, en français et en arabe.
6. Aucun bouton sans effet, aucune donnée fictive.
7. Documentation à jour et commit local.

## Détail des phases

### Phase 1 : référentiels

**Compris**
- Devises : 8 devises communes (AED ajoutée), devises propres à l'espace.
- Taux de change : officiel, réel, personnalisé ; historique ; taux applicable à une date ; conversion.
- Unités communes et propres à l'espace ; conditionnement par produit (« 1 carton = 40 pièces »).
- Catégories de produits et de dépenses.
- Fournisseurs avec plusieurs contacts.
- Produits avec conditionnements et variantes ; limite de l'offre appliquée.
- Aperçu du prix d'achat par pièce et en dinars, hors frais.
- Fiche de lecture de chaque fournisseur et produit, archivage, fournisseur habituel d'un produit.
- Rôle `staff` : crée, modifie et archive fournisseurs et produits, sans les supprimer (décision du 27 décembre 2026).
- Fondations : filtre par espace, codes propres à chaque espace, journal d'audit.

**Non compris** : photos des produits (facultatives, demandent le stockage de fichiers), historique des prix fournisseur (vient des achats), alertes de stock (phase 6).

**Validé si**
- 10 cartons de 40 pièces à 100 EUR donnent 400 pièces, 10 EUR par carton, 0,25 EUR par pièce et 62,50 DZD par pièce à un taux de 250.
- Un taux enregistré n'est jamais modifié ; une date passée retrouve le taux de l'époque.
- Deux espaces peuvent utiliser les mêmes codes et codes-barres.

**Résultat** : les trois critères sont vérifiés par 89 tests sur PostgreSQL (17 de calcul, 39 d'isolation et de rôles, 33 d'API) et par 3 parcours dans un navigateur, sur ordinateur et sur téléphone. [Captures](docs/captures/).

**Limites connues**
- Le mode de calcul du coût et le stock minimum existent dans l'API, mais pas à l'écran : ils n'ont d'effet qu'à partir des phases 5 et 6.
- Un taux se saisit à la main ; aucun service extérieur ne le fournit.
- Chaque personne est limitée à 60 requêtes par minute, comme l'exigent les spécifications. Un écran en demande 2 à 8 ; au-delà de la limite, il attend et reprend seul.

### Phase 2 : voyages et carnet de change

**Compris**
- Voyage : destination, dates, devise principale, budget en dinars avec réserves par catégorie, statut (prévu, en cours, terminé, annulé).
- Taux propre à un voyage, qui passe avant le taux général dans les saisies de ce voyage.
- Carnet de change : montant remis, montant reçu, taux obtenu, écart avec le taux officiel, moyenne par devise. Le change entre deux devises étrangères est accepté.
- Une opération de change ne se modifie pas et ne se supprime pas : elle s'annule, avec un motif et le nom de la personne.
- Pièces jointes (photo ou PDF, 10 Mo), conservées hors du site public et comptées dans l'espace de stockage de l'offre.

**Validé si** : payer 25 000 DZD pour 100 EUR donne un taux effectif de 250, et un surcoût de 1 000 DZD (4,17 %) face à un taux officiel de 240. Un voyage annulé n'accepte plus d'opération.

**Résultat** : critères vérifiés par 35 tests sur PostgreSQL et 2 parcours dans un navigateur (ordinateur, tablette, téléphone, arabe).

**Limites connues**
- Revendre des devises restantes contre des dinars n'est pas prévu.
- Le bilan financier d'un voyage arrive avec les achats et les dépenses ; la comparaison des voyages, avec la rentabilité (phase 9).

### Phase 3 : achats

Achat rattaché à un fournisseur et à un voyage, lignes par conditionnement, remise par ligne ou globale, paiements partiels, facture jointe. **Le taux utilisé est recopié sur l'achat.**

**Validé si** : modifier ou supprimer un taux ne change aucun achat passé. La remise n'est déduite qu'une fois. Le total de l'achat est la somme exacte de ses lignes.

### Phase 4 : dépenses et répartition

Dépense estimée ou réelle, liée à un voyage ou à un achat, reçu joint, répartition par valeur, quantité, poids, volume ou montants saisis.

**Validé si** : la somme des parts égale toujours la dépense, au millionième près, y compris quand la division ne tombe pas juste. Poids manquant : refus expliqué, pas de part à zéro silencieuse.

### Phase 5 : coût de revient réel

Coût par ligne, par achat, par voyage et par pièce ; versions conservées ; distinction estimé / réel.

**Validé si** : le scénario de référence donne 585 EUR, **1,4625 EUR** et **365,625 DZD** par pièce à un taux de 250. Une dépense arrivée après une vente ne touche que le stock restant.

**Résultat** : les montants du scénario de référence, les versions et la distinction estimé / réel sont vérifiés par 9 tests sur PostgreSQL et 2 parcours dans un navigateur. Le dernier critère se vérifiera avec les ventes (phase 7) : sans vente, tout le stock est restant.

### Phase 5 bis : équipe et paramètres

**Compris**
- Invitation par e-mail, renvoi, annulation ; page publique d'acceptation pour une personne avec ou sans compte.
- Membres : changement de rôle, suspension, retrait. Places limitées par l'offre.
- Rôles propres à l'entreprise, droit par droit.
- Journal de l'espace : qui a créé, modifié ou supprimé quoi.
- Paramètres : nom, description, langue des invitations, fuseau horaire.

**Validé si** : une personne invitée rejoint l'espace par son e-mail et ne voit que ce que son rôle permet.

**Résultat** : critère vérifié par 12 tests d'API sur PostgreSQL et par un parcours complet dans un navigateur, de l'e-mail reçu au retrait de l'accès. [Règles](docs/REGLES_METIER.md#équipe-et-droits).

**Limites connues**
- Logo et identité de l'entreprise : prévus avec les factures (phase 8), qui les utiliseront.
- Céder un espace à une autre personne, ou le supprimer, n'est pas proposé à l'écran.
- Le journal dit quelle fiche a changé. Les valeurs avant et après sont enregistrées mais pas affichées.

### Phase 5 ter : administration de la plateforme

**Compris**
- Rôle global `SuperAdmin`, indépendant des espaces, avec ses propres écrans : vue d'ensemble, comptes, espaces, abonnements, offres, annonces, journal, état du système, réglages.
- Double authentification par application, obligatoire pour ce rôle et proposée à tous les comptes, avec codes de secours.
- Accès du support aux données d'un commerçant : sur demande motivée, avec son accord, en lecture seule, pendant 24 heures.
- Annonces affichées aux commerçants, en trois langues ; fermeture des inscriptions ; contact du support.

**Validé si** : un propriétaire d'espace n'atteint aucune route d'administration. Le `SuperAdmin` ne lit aucune donnée commerciale sans motif enregistré. Chacune de ses actions sensibles figure dans un journal que personne ne peut modifier depuis l'application.

**Résultat** : critères vérifiés par 22 tests d'API sur PostgreSQL et par un parcours complet dans un navigateur, de l'activation du téléphone au refus de lecture après l'arrêt de l'accès. [Règles](docs/REGLES_METIER.md#administration-de-la-plateforme).

**Limites connues**
- Une offre se modifie ou se retire de la vente ; en créer une cinquième demande une intervention sur le serveur.
- Les annonces s'affichent dans l'application ; elles ne partent ni par e-mail ni en notification.

### Phase 6 : stocks

**Compris**
- Réception d'un achat en une ou plusieurs fois, avec les pièces manquantes ; annulation d'une réception.
- Dépôts, transferts immédiats ou en route, corrections après comptage, perte, casse ou stock de départ.
- Valeur au coût de revient, en « premier arrivé, premier vendu » ou en coût moyen, par dépôt et par catégorie.
- Journal des mouvements, alertes de stock bas, carte « Valeur du stock » au tableau de bord.

**Validé si** : deux sorties simultanées ne peuvent pas rendre le stock négatif. La valeur du stock égale la somme des lots restants.

**Résultat** : critères vérifiés par 42 tests d'API sur PostgreSQL, dont deux sorties lancées au même instant, et par deux parcours dans un navigateur. [Règles](docs/REGLES_METIER.md#stock).

**Limites connues**
- Le retour de marchandise au fournisseur n'est pas géré. En attendant, on retire les pièces par une correction.
- Une correction s'applique aussitôt : aucune validation par une deuxième personne.
- L'export du stock arrive avec les rapports (phase 11).

### Phase 7 : clients et ventes

**Compris**
- Clients : fiche, solde, plafond de crédit, historique des ventes.
- Ventes par pièce, paquet ou carton, en brouillon ou confirmées, avec remises, livraison et taxe.
- Paiements partiels, échéance, remboursement. Ils étaient prévus en phase 8 ; une vente n'a pas de sens sans eux.
- Coût figé à la confirmation, bénéfice, marge et taux de marque par ligne et par vente.
- Retours, avec ou sans remise en stock.
- Pendant la saisie : stock disponible, dernier prix demandé à ce client, marge.

**Validé si** : une vente qui traverse deux lots prend le coût de chacun. Un retour remet la bonne quantité au bon coût.

**Résultat** : critères vérifiés par 33 tests sur PostgreSQL et par deux parcours dans un navigateur, sur ordinateur, tablette et téléphone. Une dépense arrivée après une vente ne change que le stock restant : le dernier critère de la phase 5 est donc vérifié aussi. [Règles](docs/REGLES_METIER.md#clients-et-ventes).

**Limites connues**
- Un paiement s'enregistre vente par vente : un versement global ne se répartit pas seul.
- Pas d'acompte sur un brouillon, ni de réduction accordée après coup sans retour de marchandise.
- L'état de livraison n'est pas suivi : une vente confirmée est considérée comme livrée.

### Phase 8 : factures et créances

**Compris**
- Factures et avoirs en PDF, en français, arabe ou anglais, avec le logo et les mentions de l'entreprise.
- Numérotation continue par entreprise et par année, avec reprise d'une numérotation commencée ailleurs.
- Devis et bons de livraison.
- Envoi par e-mail.
- Créances par client et par ancienneté.

**Validé si** : pas de trou ni de doublon dans les numéros, même avec des créations simultanées.

**Résultat** : critère vérifié par un test à deux connexions simultanées sur PostgreSQL. Les PDF ont été contrôlés à l'œil dans deux langues. [Règles](docs/REGLES_METIER.md#factures-avoirs-et-créances).

**Limites connues**
- L'application n'impose et ne vérifie aucune mention légale, et n'applique aucun taux de taxe : à faire confirmer par un comptable.
- Le montant en toutes lettres n'est écrit qu'en français.
- Rien ne part seul vers un client en retard : le commerçant est prévenu, et relance d'un geste depuis les créances (phase 13).

### Phase 9 : rentabilité et prix

**Compris**
- Prix conseillés à partir du coût réel, pour plusieurs marges et chaque unité de vente ; essai d'un autre coût ou d'une autre marge.
- Prix décidés par produit ou variante, avec leur historique, proposés à chaque vente.
- Liste des prix à revoir : vendus à perte, sous la marge visée, ou sans prix.
- Résultat mois par mois : bénéfice brut, frais tardifs, pertes de stock, autres dépenses, bénéfice net ; argent reçu et versé à part.
- Comparaison des voyages et des produits. Sur la fiche d'un voyage : part du coût récupérée, résultat à ce jour et résultat prévu.

**Validé si** : 365,625 DZD avec 30 % de marge donne 522,32, arrondi à **550 DZD**.

**Résultat** : critère vérifié par 25 tests backend et par un parcours dans un navigateur, du voyage au prix, à la vente et au résultat. [Règles](docs/REGLES_METIER.md#prix-de-vente).

**Limites connues**
- Les graphiques et les exports arrivent avec les rapports (phase 11).
- Pas de rentabilité par client, ni de prix différent selon le client.
- L'impôt sur le bénéfice n'est pas calculé.

### Phase 10 : IA

**Compris**
- Une phrase écrite ou dictée, en français, arabe ou anglais, ouvre un achat, une dépense ou une vente déjà remplis.
- La photo ou le PDF d'une facture ou d'un reçu fait de même, puis se joint à la fiche.
- Questions sur ses chiffres : solde d'un client, stock, prix, résultat d'un voyage, bénéfice, dépenses. Les chiffres affichés sont ceux de l'application.
- Création sur place d'un fournisseur, d'un client ou d'un produit inconnu.
- Quota mensuel par offre, consommation par personne, coupure générale par l'administration.
- Service d'IA interchangeable : NVIDIA d'abord, tout service compatible ensuite.

**Validé si** : aucune écriture sans confirmation. L'application reste utilisable quand l'IA est en panne. Les textes envoyés ne contiennent que les données de l'espace concerné.

**Résultat** : ces trois critères sont vérifiés par 14 tests backend, 22 tests d'écran et 2 parcours dans un navigateur, avec un service d'IA simulé. [Règles](docs/REGLES_METIER.md#assistant-de-saisie).

**Reste à vérifier** : la qualité de lecture du vrai service. La clé enregistrée aujourd'hui est un texte d'exemple. Une fois la vraie clé en place, `php artisan ai:check` donne la réponse. Il faudra ensuite l'essayer sur vos propres factures et vos phrases en arabe algérien.

**Limites connues**
- La dictée dépend du navigateur : Chrome, Edge et Safari la proposent, pas Firefox. NVIDIA ne propose pas de reconnaissance vocale en français ni en arabe.
- 3 pages au plus par document.
- L'assistant ne modifie pas une opération déjà enregistrée.

### Phase 11 : rapports et exports

**Compris**
- Quinze rapports : résultat, voyages comparés, trésorerie, ventes, achats, dépenses, change, corrections de stock, créances, à payer, relevé de client, stock, et les fichiers clients, fournisseurs et produits.
- Regroupement par mois, client, produit, voyage… puis détail jusqu'à la fiche de chaque opération.
- Export en Excel et en PDF, et un classeur avec toutes ses données.
- Tableau de bord : évolution sur 12 mois, meilleures ventes, voyages en cours. Chaque total ouvre son rapport.

**Validé si** : chaque total d'un rapport se retrouve en ouvrant les opérations qui le composent.

**Résultat** : vérifié rapport par rapport par les tests backend, puis en suivant les liens dans un navigateur. Les totaux sont aussi comparés à ceux du tableau de bord, de la rentabilité, du stock et des créances. [Règles](docs/REGLES_METIER.md#rapports-et-exports).

**Limites connues**
- Pas d'envoi automatique d'un rapport par e-mail.
- Le graphique montre 24 mois au plus ; le tableau les montre tous.
- Les exports sont ouverts à toutes les offres, y compris gratuite. Les réserver à certaines offres est une décision commerciale qui vous revient.

### Phase 12 : abonnements

**Compris**
- Page « Abonnement » : offre en cours, consommation, offres disponibles avec le montant exact à payer, paiements.
- Paiement par virement avec justificatif, vérifié par l'administration. Renouvellement, changement d'offre, retour à l'offre gratuite.
- Lecture seule quand l'essai est fini ou que la période payée est dépassée de 7 jours.
- Administration : paiements à vérifier, montants reçus par mois et par offre, espaces non payés, compte à créditer.
- Rappels par e-mail avant et après chaque échéance.
- Fonctions réservées à certaines offres, vérifiées par l'API.

**Validé si** : un compte expiré garde l'accès à ses données et à leur export, mais ne peut plus rien créer.

**Résultat** : critère vérifié en appelant toutes les routes de l'API avec un compte expiré : chaque lecture passe, chaque écriture est refusée. Un parcours dans un navigateur va de l'inscription au paiement validé, à la lecture seule, puis à l'offre gratuite. [Règles](docs/REGLES_METIER.md#abonnement).

**À faire de votre côté**
- Saisir le compte bancaire à créditer dans Administration > Réglages. Sans lui, personne ne peut payer.

**À confirmer**
- L'offre gratuite n'enregistre pas d'opération de change, comme le prévoit sa fiche. Les achats en devise y restent possibles.
- Les exports restent ouverts à toutes les offres.

**Limites connues**
- Pas de paiement en ligne (CIB, Edahabia) : il demande un contrat avec un prestataire. L'emplacement est prévu dans le code.
- Pas de facture pour l'abonnement lui-même : ses mentions sont à définir avec un comptable.
- Un paiement partiel ne se complète pas : l'administration l'accepte tel quel ou le refuse.

### Phase 13 : PWA et notifications

**Compris**
- Achats et dépenses saisis sans connexion, avec leurs photos, gardés sur l'appareil puis envoyés seuls.
- Page « Hors connexion » : saisies en attente, refusées, en conflit ou envoyées.
- Envoi unique : un double appui ou une réponse perdue ne crée pas de doublon, pour toutes les opérations d'argent et de stock.
- Notifications dans l'application, choix par événement, résumé quotidien par e-mail.
- Relance d'un client par WhatsApp, SMS ou e-mail, rédigée d'avance.
- Application installable, avec raccourcis vers un nouvel achat et une nouvelle dépense.

**Validé si** : une saisie faite hors ligne et envoyée deux fois ne crée qu'une opération.

**Résultat** : critère vérifié dans un navigateur, en coupant la connexion puis en perdant la réponse du serveur. Dix envois simultanés de la même saisie n'ont créé qu'une dépense. [Règles](docs/REGLES_METIER.md#saisie-hors-connexion).

**Limites connues**
- Les saisies partent quand l'application est ouverte, pas quand elle est fermée : l'iPhone ne le permet pas.
- Sans connexion, on ne peut ni créer un fournisseur ou un produit, ni modifier une opération déjà enregistrée.
- Si la réponse se perd pendant l'envoi d'une photo, cette photo peut être jointe deux fois.
- Pas de notification sur l'écran du téléphone quand l'application est fermée.

### Phase 14 : production

**Compris**
- Session dans un cookie que le code de la page ne peut pas lire.
- Isolation entre entreprises tenue aussi par PostgreSQL, en plus de l'application.
- Installation en une commande : HTTPS automatique, secrets créés sur le serveur, mise à jour et retour à la version précédente.
- Sauvegarde chiffrée toutes les 30 minutes, avec un essai de restauration chaque jour. Restauration en une commande.
- Surveillance : e-mail d'alerte, page Système, adresse à faire appeler par un service extérieur.
- Bibliothèques mises à jour, celles qui ne servaient pas retirées. Polices servies par l'application, plus par Google.
- Contrôles automatiques à chaque envoi sur GitHub, avec un déploiement complet et une restauration.

**Validé si** : une sauvegarde restaurée redonne une application qui fonctionne. 100 utilisateurs simultanés, 95 % des réponses sous 500 ms.

**Résultat** : critères vérifiés sur une installation complète et jetable. Après des pertes volontaires (documents, noms des clients, prix, fichier joint), la restauration a rendu 29 137 lignes et le fichier à l'identique en 40 secondes. À 100 personnes simultanées, 95 % des réponses arrivent en moins de 203 ms, sans échec. Le même essai sur un serveur neuf, avec de nouveaux mots de passe, a tout retrouvé en moins d'une minute une fois l'application installée. Une panne provoquée a bien envoyé l'e-mail d'alerte. [Guide](docs/MISE_EN_PRODUCTION.md).

**À faire de votre côté** : la liste est dans l'[état du projet](PROJECT_STATUS.md#avant-douvrir-au-public).

**Limites connues**
- Pas encore installée sur un vrai serveur : le certificat HTTPS de Let's Encrypt n'a donc pas pu être demandé pour de vrai.
- Un seul serveur, sans relève automatique. S'il tombe, on réinstalle et on restaure.
- Recopier les sauvegardes sur une autre machine reste à mettre en place par la personne qui gère le serveur.

## Version 1.2 : Caba Market

La place de marché publique, posée sur les produits, le stock et les ventes existants. [Conception, règles et décisions à prendre](docs/CABA_MARKET.md).

| # | Étape | État |
|---|---|---|
| 1 | Architecture | Terminée |
| 2 | Boutiques | Terminée |
| 3 | Publication des produits | Terminée |
| 4 | Interface publique | Terminée |
| 5 | Recherche et navigation | Terminée |
| 6 | Panier et commandes | Terminée |
| 7 | Stock et ventes | Terminée |
| 8 | Espace client | Terminée |
| 9 | Administration | Terminée |
| 10 | Livraison et paiements | Terminée : tarifs par wilaya, retrait, espèces, remboursement ; aucun prestataire branché |
| 11 | Sécurité, performances, ergonomie | Terminée : [mesures et essais](docs/CABA_MARKET.md#mesures-et-essais-dintrusion) |

Une étape est terminée quand ses tests passent et que son parcours a été fait dans un navigateur.

## Version 1.3 : montrer et préparer la mise en ligne

| # | Étape | État |
|---|---|---|
| 1 | Audit : GitHub, bibliothèques, images, sécurité | Terminée : [rapport](docs/audit/AUDIT_1.3.0.md) |
| 2 | Entreprise de démonstration séparée | Terminée : [mode d'emploi](docs/DEMONSTRATION.md) |
| 3 | Captures, vidéos, présentation | Terminée : [dossier](docs/presentation/README.md) |
| 4 | Hébergement gratuit : étude et guide | Terminée : [guide](docs/DEPLOYMENT_GUIDE_FREE.md). **Rien n'est déployé** |
| 5 | Quatre environnements séparés | Terminée : [tableau](docs/ENVIRONMENTS.md) |

**Limites connues** : l'architecture ARM64 est essayée sous émulation, pas sur un vrai serveur. Les vérifications sur un vrai téléphone restent [à faire](docs/audit/AUDIT_1.3.0.md#à-vérifier-à-la-main).

## Après la version 1.0

Rien de ceci n'est commencé. L'ordre dépendra de vos premiers clients.

- Paiement en ligne des abonnements (CIB, Edahabia), avec un contrat chez un prestataire.
- Caba Market : paiement électronique, transporteurs, commissions. Chacun attend [une décision ou un contrat](docs/CABA_MARKET.md#ce-quil-faudra-ajouter).
- Caba Market : image et titre dans un lien partagé, suppression de son compte par l'acheteur.
- Retour de marchandise au fournisseur.
- Notifications sur l'écran du téléphone, application fermée.
- Taux de change récupérés automatiquement, à condition de trouver une source fiable.
