# Les quatre environnements

Chaque environnement a son fichier de réglages, ses secrets, sa base, ses fichiers et ses sauvegardes. Aucun ne lit les données d'un autre.

| | Développement | Démonstration | Préproduction | Production |
|---|---|---|---|---|
| **Sert à** | Écrire et essayer le code | Montrer l'application, faire des captures et des vidéos | Répéter une mise en ligne avant la vraie | Travailler pour de vrai |
| **Adresse** | `http://localhost` et `http://localhost:5173` | `http://localhost:8080`, visible de cet ordinateur seulement | Un sous-domaine, par exemple `essai.mon-domaine.dz` | `https://mon-domaine.dz` |
| **Se lance avec** | `docker compose up -d` | `SITE=demo scripts/deploy.sh` | `SITE=preproduction scripts/deploy.sh` | `scripts/deploy.sh` |
| **Réglages** | `backend/.env` | `.env.demo` | `.env.preproduction` | `.env.production` |
| **`APP_ENV`** | `local` | `demo` | `preproduction` | `production` |
| **Nom Docker** | `caba-…` | `caba-demo` | `caba-preproduction` | `caba-prod` |
| **Images** | Développement, code monté depuis le dossier | Celles de la production | Celles de la production | Construites sur le serveur |
| **Données** | Les vôtres | Entièrement fictives | Fictives, ou une copie que vous autorisez | Réelles |
| **E-mails** | Selon `backend/.env` | Aucun ne part | Un vrai service d'envoi | Un vrai service d'envoi |
| **Données fictives** | Permises, dans leur propre espace | Installées par `SITE=demo scripts/deploy.sh demo` | **Refusées** | **Refusées** |
| **Sauvegardes** | À la main | `./backups-demo` | `./backups-preproduction` | `./backups`, à recopier ailleurs |

Aucun fichier de réglages ne va dans Git. Seul `.env.production.example`, sans secret, y figure.

## Créer un environnement

```bash
scripts/init-production.sh mon-domaine.dz moi@exemple.dz                      # .env.production
scripts/init-production.sh essai.mon-domaine.dz moi@exemple.dz preproduction  # .env.preproduction
scripts/init-production.sh localhost moi@exemple.dz demo                      # .env.demo
```

Le script tire des secrets au sort et ne remplace jamais un fichier existant. Il reste à remplir `MAIL_*` pour la préproduction et la production.

## Les commandes

Les mêmes partout, précédées de `SITE=…` hors production :

```bash
SITE=demo scripts/deploy.sh            # construit, sauvegarde, migre, lance, vérifie
SITE=demo scripts/deploy.sh status
SITE=demo scripts/deploy.sh logs
SITE=demo scripts/deploy.sh rollback
SITE=demo scripts/restore.sh           # liste les sauvegardes de cet environnement
```

Sous Windows, elles se lancent dans Git Bash.

## Ce qui empêche les mélanges

| Risque | Protection |
|---|---|
| Installer des données fictives en production | `demo:install`, `demo:setup` et `demo:code` refusent tout environnement autre que `local`, `testing` et `demo`. Un nom inconnu est traité comme la production |
| Les installer par erreur pendant un déploiement | `scripts/deploy.sh` ne les appelle jamais. La sous-commande `demo` est refusée hors `SITE=demo` |
| Lancer un environnement avec le fichier d'un autre | `scripts/deploy.sh` s'arrête si `APP_ENV` ou `COMPOSE_PROJECT_NAME` ne correspond pas à `SITE` |
| Remettre à zéro une vraie entreprise | La remise à zéro ne connaît qu'un espace, `caba-store-oran-demonstration`. Pour tout autre, elle s'arrête |
| Ouvrir Caba Market au public sans le vouloir | Fermé à l'installation. Seul un SuperAdmin l'ouvre ; la démonstration l'ouvre chez elle seulement |
| Un cookie de session qui voyage en clair | Obligatoirement chiffré hors `local`, `testing` et `demo` |

Les essais automatiques vérifient les refus et la remise à zéro : `backend/tests/Feature/Demo`.

## Passer d'un environnement à l'autre

Seul le **code** avance, par Git : développement, puis préproduction, puis production. Les données ne font jamais ce chemin.

1. Développement : les essais passent.
2. Préproduction : `git pull`, puis `SITE=preproduction scripts/deploy.sh`. Parcourir les écrans touchés.
3. Production : la même version, avec `scripts/deploy.sh`. Une sauvegarde est faite avant les migrations.

La préproduction demande sa propre machine, ou d'autres ports (`HTTP_PORT`, `HTTPS_PORT`) si elle partage le serveur. Compter alors 2 Go de mémoire de plus. Au début, votre ordinateur suffit pour répéter une mise en ligne.

Faire entrer vos données actuelles en production est une opération à part, à décider ensemble : voir l'étape 8 du [guide de déploiement](DEPLOYMENT_GUIDE_FREE.md).

Pas de paiement réel dans aucun environnement : les abonnements se règlent par virement vérifié à la main, les commandes en ligne à la livraison.
