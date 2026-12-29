# L'entreprise de démonstration

**Caba Store Oran — Démonstration** est une entreprise inventée : onze mois d'activité d'un commerçant qui importe de Chine, de Turquie, de France, d'Espagne et des Émirats. Noms, prix, taux et téléphones sont fictifs ; ils ne décrivent aucun cours ni aucun commerçant réel.

## Deux endroits possibles

**Un site à part**, avec sa propre base. C'est lui qui sert aux captures et aux vidéos :

```bash
scripts/init-production.sh localhost moi@exemple.dz demo   # une seule fois
SITE=demo scripts/deploy.sh
SITE=demo scripts/deploy.sh demo
```

Le site est à `http://localhost:8080`, visible de cet ordinateur seulement.

**Votre site de développement**, dans un espace séparé du vôtre :

```bash
docker compose exec php-fpm php artisan demo:install
```

Sur ce site, la commande n'ouvre pas Caba Market et ne touche à aucun autre espace.

## Remettre à zéro

```bash
SITE=demo scripts/deploy.sh demo --reset                         # site à part
docker compose exec php-fpm php artisan demo:install --reset     # développement, avec confirmation
```

Tout ce qui a été ajouté dans l'espace de démonstration disparaît, puis les données de départ reviennent. Les autres espaces, les comptes et leurs mots de passe ne changent pas. Sans `--reset`, la commande ne modifie rien si l'espace est déjà rempli.

L'installation dure de deux à cinq minutes : chaque achat, vente ou commande passe par les vraies règles de l'application, à sa date.

## Les comptes

| Compte | Rôle | Ce qu'il montre |
|---|---|---|
| Owner Demo | Propriétaire | Tout l'espace |
| Admin Demo | Administrateur | Tout, sauf l'abonnement et la propriété de l'espace |
| Manager Demo | Gestionnaire | Achats, stock, ventes, annonces |
| Staff Demo | Employé | Saisie des ventes et des commandes, sans les bénéfices |
| Accountant Demo | Comptable | Dépenses, factures, rapports |
| SuperAdmin Demo | Plateforme | L'administration, sans appartenir à aucun espace |
| Client Demo | Acheteur | Ses commandes sur Caba Market, sans aucun espace |

Les adresses et les mots de passe, tirés au sort, sont dans un fichier que Git ignore :

- développement : `backend/storage/app/demo/comptes-demo.txt` ;
- site à part : `docker exec caba-demo-php-fpm-1 cat storage/app/demo/comptes-demo.txt`.

SuperAdmin Demo active la double authentification à sa première connexion. Sans téléphone, le code du moment s'affiche avec `docker compose exec php-fpm php artisan demo:code`, ou `docker exec caba-demo-php-fpm-1 php artisan demo:code` sur le site à part.

## Ce qu'elle contient

Les nombres exacts s'affichent à la fin de l'installation. Ceux du 29 décembre 2026 :

| Module | Nombre | Module | Nombre |
|---|---|---|---|
| Voyages (5 pays) | 8 | Clients | 75 |
| Opérations de change | 20 | Ventes | 245 |
| Fournisseurs | 12 | Encaissements | 259 |
| Produits, en 6 catégories | 35 | Retours | 10 |
| Variantes | 17 | Factures et avoirs | 69 |
| Achats, en 5 devises | 23 | Annonces en ligne | 29 |
| Dépenses | 82 | Commandes en ligne | 30 |
| Mouvements de stock | 994 | Réclamations | 2 |

Une partie des quantités dépend du jour de l'installation : l'historique se termine toujours aujourd'hui.

Les images des produits, le logo et la bannière sont des dessins faits pour ce projet. Aucune photo, aucune personne réelle.

## Comment c'est fait

| Fichier | Rôle |
|---|---|
| `backend/app/Demo/DemoGuard.php` | Liste fermée des environnements permis |
| `backend/app/Demo/DemoWorld.php` | Le calendrier : chaque événement est joué à sa date, dans l'ordre |
| `backend/app/Demo/DemoReset.php` | Vide cet espace et lui seul |
| `backend/database/seeders/Demo/DemoSeeder.php` | Le point d'entrée, sans effet si l'espace est rempli |
| `backend/database/seeders/Demo/*Seeder.php` | Un par module : catalogue, voyages, achats, dépenses, stock, ventes, boutique, commandes |
| `backend/database/seeders/Demo/data/` | Les données inventées, faciles à modifier |
| `backend/tests/Feature/Demo/DemoInstallTest.php` | Refus en production, cohérence des chiffres, remise à zéro, isolation |

Le test compare l'empreinte de toutes les autres données avant et après : une seule ligne changée ailleurs le fait échouer. Il vérifie aussi que le stock égale la somme des mouvements, que chaque vente tombe juste, qu'aucune devise n'est dépensée sans avoir été achetée et que chaque commande acceptée correspond à une vente du même montant.

`demo:setup`, plus ancien, crée un petit espace « Caba Démo » utilisé par les parcours automatiques. Les deux peuvent coexister.
