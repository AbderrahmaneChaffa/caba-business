# Analyse de la version de Laravel

27 décembre 2026. Vérifié par commande dans le conteneur `caba-php-fpm` et dans `composer.lock`.

## Conclusion

**Aucune migration majeure n'est nécessaire : Laravel 13 est déjà installé.** L'audit parlait d'un « squelette Laravel 10 ». Il s'agit seulement de l'organisation de quelques fichiers, pas de la version du framework.

| Élément | Constaté |
|---|---|
| Laravel | **13.46.0**, dernière version 13.49.0 |
| PHP | **8.3.37**, contrainte `^8.3` |
| Composer | 2.11.3, `composer.json` valide, toutes les extensions requises présentes |
| Paquets verrouillés | 116, plus 54 de développement |

## Ce que « squelette Laravel 10 » veut dire

Depuis Laravel 11, un projet **neuf** regroupe sa configuration dans `bootstrap/app.php`. Ce projet garde l'ancienne disposition, que Laravel 13 continue de charger :

| Ancienne disposition, présente ici | Équivalent récent |
|---|---|
| `app/Http/Kernel.php` (101 lignes) | `withMiddleware()` |
| `app/Exceptions/Handler.php` (171 lignes) | `withExceptions()` |
| `app/Console/Kernel.php` | `routes/console.php` |
| `RouteServiceProvider.php` (80 lignes) | `withRouting()` |
| `EventServiceProvider.php`, `AuthServiceProvider.php` | découverte automatique, `AppServiceProvider` |

## Compatibilité des paquets

Tous les paquets directs liés à Laravel acceptent officiellement la version 13, sauf un cas à surveiller :

| Paquet | Installé | Dernier | Remarque |
|---|---|---|---|
| `spatie/laravel-permission` | 6.25.0 | 8.6.7 | Compatible 13. **Ne pas changer de version majeure avant le jour 4** : la panne des rôles vient de notre code |
| `darkaonline/l5-swagger` | 8.6.5 | 12.0.1 | Contrainte très ouverte (`>=8.40.0`) : installable, mais compatibilité non garantie par l'auteur. Déclaré dans `config/app.php:107`, aucune annotation dans le code |
| `maatwebsite/excel` | 3.1.70 | 4.0.8 | Compatible 13 |
| `predis/predis` | 2.4.1 | 3.8.2 | Le projet utilise l'extension `phpredis` |
| `spatie/laravel-sluggable` | 3.8.1 | 4.0.6 | Compatible 13 |
| sanctum, activitylog, data, health, honeypot, dompdf, actions, pest, larastan | à jour ou presque | | Compatibles 13 |

## Le vrai sujet : les correctifs de sécurité

Les 32 avis relevés touchent 10 paquets, dont `symfony/http-foundation`, `symfony/mime`, `symfony/http-kernel` et `guzzle` avec des avis de gravité élevée. Une mise à jour mineure de Laravel et de ses dépendances devrait en corriger la plus grande partie. **À confirmer** au moment de la faire.

## Options

| Option | Coût | Risque | Avis |
|---|---|---|---|
| A. Mises à jour mineures (13.46 vers 13.49, Symfony, Guzzle) | Faible | Faible, avec des tests fiables | **Recommandée**, après le jour 2 |
| B. Adopter la nouvelle disposition des fichiers | Moyen : environ 5 fichiers à réécrire | Moyen : middleware d'isolation et gestion d'erreurs concernés | À reporter après la stabilisation. Aucun gain fonctionnel |
| C. Nouvelles versions majeures des paquets | Moyen à élevé | Élevé pour `permission` | Au cas par cas, avec le module concerné |

Aucune de ces options n'a été lancée.
