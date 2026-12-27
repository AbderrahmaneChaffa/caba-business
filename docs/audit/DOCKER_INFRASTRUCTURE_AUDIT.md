# 6. Audit Docker et infrastructure

Conventions : voir [PROJECT_STRUCTURE_AUDIT.md](PROJECT_STRUCTURE_AUDIT.md).

**Conclusion.** Les 7 services de développement démarrent et s'affichent tous « healthy ». Cet état est trompeur : le planificateur redémarre en boucle et le frontend ne se charge pas. La configuration de production n'est pas utilisable telle quelle.

## État des services de développement [E]

| Service | Docker affiche | Réalité |
|---|---|---|
| postgres, redis | healthy | Fonctionnels |
| nginx | healthy | Fonctionnel, mais sert la page Laravel par défaut |
| php-fpm | healthy | Fonctionnel mais très lent, image plus ancienne que la version construite |
| vite | healthy | Répond, mais `/src/main.tsx` renvoie 500 |
| queue-worker | healthy | Tourne, mais les e-mails de vérification échouent |
| scheduler | healthy | **Redémarre en boucle : 2 060 redémarrages** au 27 décembre |

Temps de réponse de `/api/v1/health` : **8,3 s et 11,9 s** sur le projet, contre **0,04 s** pour le même code copié dans un conteneur.

## Défauts

### INF-01 : le planificateur ne tourne pas (High) [E]
- **Description** : son image contient un ancien `php.ini` qui interdit `proc_open`. 2 093 erreurs dans le journal depuis le 13 décembre. La version corrigée du fichier n'est montée que dans `php-fpm`.
- **Fichiers** : `docker-compose.yml:169`, `docker/php/php.ini:95`
- **Conséquence** : aucune tâche planifiée ne s'exécute.
- **Correction** : reconstruire les images, utiliser la même configuration pour php-fpm, la file et le planificateur.
- **Dépendances** : BE-10, sinon les commandes absentes échoueront à leur tour.

### INF-02 : l'API est très lente en développement (High) [E]
- **Description** : environ 200 fois plus lente que dans un conteneur sans montage. Cause **probable**, à confirmer : `vendor` lu à travers le montage de fichiers Windows.
- **Fichier** : `docker-compose.yml:67`
- **Conséquence** : développement et tests pénibles, délais dépassés.
- **Correction** : mettre `vendor` dans un volume Docker, ou placer le projet dans WSL2.
- **Dépendances** : mesurer avant et après.

### INF-03 : les contrôles de santé ne contrôlent rien (High) [E]
- **Description** : la file et le planificateur héritent de `php-fpm -t`, qui valide seulement un fichier de configuration.
- **Fichiers** : `docker-compose.yml:130-179`, image PHP
- **Conséquence** : pannes invisibles.
- **Correction** : un contrôle propre à chaque service.
- **Dépendances** : INF-01.

### INF-04 : la production ne peut pas être construite (High) [L]
- **Description** : lecture seule, non construite. Les images copient `./backend` depuis le contexte `./docker/php`, où il n'existe pas. Des noms de conteneurs fixes sont combinés à 2 réplicas. Le frontend est cherché dans `/frontend/index.html`.
- **Fichiers** : `docker-compose.prod.yml:61-165`, `docker/php/Dockerfile.prod:90`, `docker/nginx/conf.d/prod.conf:127`
- **Conséquence** : aucun déploiement possible.
- **Correction** : reprendre après la stabilisation, avec un essai complet en préproduction.
- **Dépendances** : FE-01.

| ID | Gravité | Description | Fichier | Conséquence | Correction | Dépendances |
|---|---|---|---|---|---|---|
| INF-05 | High | Redis de production peut supprimer des jobs quand il est plein [L] | `docker-compose.prod.yml:38` | E-mails et calculs perdus | `noeviction`, ou un Redis séparé pour le cache | INF-04 |
| INF-06 | High | Le déploiement de la CI ne fait qu'afficher un message, et les contextes de build sont faux [L] | `.github/workflows/ci.yml:288-418` | Faux sentiment de sécurité | Retirer jusqu'à un vrai déploiement | STR-05 |
| INF-07 | Medium | `node_modules` du conteneur Vite incomplet et appartenant à root [E] | service vite | Modules introuvables | Reconstruire l'image et son volume | accord préalable |
| INF-08 | Medium | nginx refuse tous les `.json` [E] | `docker/nginx/conf.d/default.conf:126` | `manifest.json` en 404, PWA non installable | Exception pour le manifeste | aucune |
| INF-09 | Medium | `curl_exec` désactivé [E] | `docker/php/php.ini:95` | Appels externes gênés : taux de change, IA | Réautoriser | avant l'IA |
| INF-10 | Medium | Limitation de débit de production sur de mauvaises adresses [L] | `prod.conf:181` | Connexion non protégée | Viser `/api/v1/auth` | INF-04 |
| INF-11 | Medium | Micro interdit par l'en-tête de production [L] | `prod.conf:64` | Saisie vocale impossible | Autoriser `self` | module vocal |
| INF-12 | High | Le retour arrière restaure la sauvegarde dans `caba-postgres`, le conteneur de **développement**, au lieu de `caba-prod-postgres` [L] | `scripts/deploy.ps1:188-207` | Production non restaurée, base de développement écrasée | Corriger la cible, séparer retour du code et retour des données | INF-04. **Ne pas exécuter ce script** |
| INF-13 | Medium | PHPStan et Rector installés mais sans configuration ; pas de configuration Playwright [E] | `backend/`, `frontend/` | Étapes de CI en échec | Ajouter les configurations | aucune |
