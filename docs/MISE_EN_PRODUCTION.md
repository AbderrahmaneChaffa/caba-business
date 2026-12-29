# Mettre Caba Business en ligne

Ce guide s'adresse à la personne qui installe et surveille le serveur. Il suppose de savoir ouvrir une session SSH et copier une commande. Tout se lance depuis le dossier du projet, sur le serveur.

Vous n'avez jamais géré de serveur, ou vous cherchez un hébergement gratuit ? Commencez par le [guide pas à pas](DEPLOYMENT_GUIDE_FREE.md). Pour la préproduction et la démonstration, voir [les quatre environnements](ENVIRONMENTS.md).

## 1. Avant de commencer

| Il faut | Pourquoi |
|---|---|
| Un serveur Linux 64 bits avec Docker et le module Compose, 2 processeurs, 4 Go de mémoire, 40 Go de disque | La configuration fournie est réglée pour cette taille |
| Un nom de domaine qui pointe vers ce serveur, ports 80 et 443 ouverts | Le certificat HTTPS est demandé automatiquement |
| Un service d'envoi d'e-mails (adresse SMTP, identifiant, mot de passe) avec SPF et DKIM sur le domaine | Sans lui, personne ne peut confirmer son compte |
| Une deuxième machine, ailleurs, pour recopier les sauvegardes | Un disque perdu emporte aussi les sauvegardes qu'il contient |

Vos spécifications demandent que les données et leurs sauvegardes restent en Algérie. Ce choix d'hébergeur vous revient.

## 2. Installer

```bash
git clone <adresse du dépôt> caba-business && cd caba-business
scripts/init-production.sh mon-domaine.dz moi@exemple.dz
nano .env.production      # remplir MAIL_HOST, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM_ADDRESS
scripts/deploy.sh
```

La première construction prend une dizaine de minutes. À la fin, le script affiche « Version … en ligne ». Le site utilise d'abord un certificat provisoire ; celui de Let's Encrypt le remplace dans les minutes qui suivent.

**À faire tout de suite :** copier `APP_KEY` et `BACKUP_PASSPHRASE` dans un gestionnaire de mots de passe, hors du serveur. Sans `BACKUP_PASSPHRASE`, aucune sauvegarde ne se rouvre. Sans `APP_KEY`, chacun devra réactiver sa double authentification.

### Créer le premier SuperAdmin

Inscrivez-vous sur le site, confirmez votre adresse, puis :

```bash
scripts/deploy.sh artisan platform:admin grant moi@exemple.dz
```

La double authentification est exigée à la connexion suivante. Un compte SuperAdmin sert à administrer la plateforme : gardez un autre compte pour votre propre commerce.

Dans **Administration > Réglages**, renseignez ensuite les coordonnées de virement et le contact du support. Sans coordonnées de virement, personne ne peut payer son abonnement.

## 3. Mettre à jour, revenir en arrière

```bash
git pull
scripts/deploy.sh             # construit, sauvegarde, applique les migrations, relance, vérifie
scripts/deploy.sh status      # état des services
scripts/deploy.sh logs        # derniers messages de tous les services
scripts/deploy.sh rollback    # relance la version précédente
```

L'interruption dure quelques secondes. Les achats et dépenses saisis pendant ce temps partent d'eux-mêmes ensuite.

Le retour arrière ne touche pas à la base : les migrations ajoutent des tables et des colonnes sans rien retirer, et l'ancienne version sait lire la nouvelle base. Pour revenir aussi sur les données, restaurez une sauvegarde.

## 4. Sauvegardes

Le service `backup` travaille seul :

| Quand | Quoi | Gardé |
|---|---|---|
| Toutes les 30 minutes | La base, et les fichiers joints ajoutés depuis la veille | 48 heures |
| Une fois par jour | La base et tous les fichiers joints, puis **un essai de restauration** dans une base temporaire | 30 jours |

Tout est chiffré. Le dossier est `./backups`, ou celui de `BACKUP_PATH`.

**Recopier ce dossier ailleurs chaque jour**, par exemple avec cette ligne dans `crontab -e` :

```
15 6 * * * rsync -a /chemin/caba-business/backups/daily/ sauvegarde@autre-machine:caba/daily/
```

Sans `--delete` : si le dossier du serveur est vidé, par erreur ou par malveillance, la copie reste. Effacez-y de temps en temps les plus anciennes.

### Restaurer

```bash
scripts/restore.sh                      # liste des sauvegardes
scripts/restore.sh latest               # la plus récente
scripts/restore.sh daily/2027-01-15     # une autre
```

Le script demande confirmation, arrête l'application, restaure, applique les migrations manquantes et relance. **La base en place n'est pas effacée** : elle est gardée sous le nom `caba_avant_<date>`. Une fois la restauration vérifiée, supprimez-la pour libérer la place.

Les envois d'e-mails encore en attente sont abandonnés, et les personnes connectées après la sauvegarde devront se reconnecter.

### Repartir sur un nouveau serveur

1. Installer comme au point 2, en reprenant l'ancien `.env.production`, ou au moins ses `APP_KEY` et `BACKUP_PASSPHRASE`.
2. Copier le dossier des sauvegardes dans `./backups`.
3. Lancer `scripts/restore.sh` pour voir la liste, avec le nombre de comptes de chaque sauvegarde, puis `scripts/restore.sh latest`. Les sauvegardes vides du nouveau serveur sont ignorées.

## 5. Surveiller

- **E-mail d'alerte** à `ALERT_EMAIL` dans les cinq minutes : base ou Redis arrêtés, envois bloqués, sauvegarde manquée ou impossible à restaurer, disque plein à 90 %, envois en échec. Un problème qui dure est rappelé chaque jour.
- **Administration > Système** : état de chaque service, date des sauvegardes, erreurs et envois en échec, à relancer d'un bouton.
- **De l'extérieur**, car un serveur éteint ne prévient personne : demandez à un service de surveillance d'appeler chaque minute `https://mon-domaine.dz/api/v1/health/watch`. Réponse 200 si tout va bien, 503 sinon.

## 6. Changer un secret

Modifier `.env.production`, puis `scripts/deploy.sh`.

| Secret | Précaution |
|---|---|
| `DB_PASSWORD`, `REDIS_PASSWORD`, `MAIL_PASSWORD` | Aucune |
| `APP_KEY` | Mettre l'ancienne valeur dans `APP_PREVIOUS_KEYS`, et l'y laisser : elle relit ce qui a été chiffré avec elle |
| `BACKUP_PASSPHRASE` | Garder l'ancienne 30 jours : elle ouvre les sauvegardes déjà faites |
| `DB_OWNER_PASSWORD` | Le changer aussi dans la base, avant le déploiement : `docker exec -it caba-prod-postgres-1 psql -U caba_owner caba -c '\password'` |

## 7. Ce qui protège les données

- Seuls les ports 80 et 443 sont ouverts. La base, Redis et les sauvegardes sont sur un réseau interne sans accès à Internet.
- L'application se connecte à PostgreSQL avec un compte qui ne possède aucune table et ne voit que l'espace de travail en cours. Le propriétaire des tables ne sert qu'aux migrations et aux sauvegardes.
- Le code est en lecture seule dans les conteneurs ; seuls les fichiers joints s'écrivent.
- La session est gardée dans un cookie que le code de la page ne peut pas lire. Le navigateur refuse tout script qui ne vient pas du site.

Ce que cette configuration ne fait pas : protéger le serveur lui-même. Mises à jour du système, accès SSH par clé et pare-feu restent à votre charge.

## 8. Adapter à la charge

Mesuré avec la configuration fournie, sur un ordinateur portable qui faisait tourner d'autres programmes : 10 entreprises de 10 personnes, une quarantaine d'achats et 200 ventes chacune, une page ouverte toutes les 2 à 6 secondes par personne.

| Personnes en même temps | Requêtes par seconde | Temps médian | 95 % des réponses en moins de |
|---|---|---|---|
| 100 | 37 | 112 ms | **203 ms** (objectif : 500 ms) |
| 300 | 71 | 2,2 s | 3,5 s : la limite de cette machine est dépassée |

À 100 personnes, aucune requête n'a échoué. À 300, 14 connexions sur plus de 3 000 ont été coupées et l'attente devient gênante. Refaites cette mesure sur votre serveur avant d'y dépasser 150 personnes simultanées. Un réglage de connexions partagées à PostgreSQL (PgBouncer) est alors la première piste : en ouvrir une coûte 15 à 20 ms à chaque requête.

Pour aller plus loin, dans `.env.production` :

| Réglage | Effet |
|---|---|
| `FPM_CHILDREN` | Requêtes servies en même temps. Compter 60 Mo de mémoire chacune |
| `DB_MEMORY` | Mémoire de PostgreSQL, environ un quart de celle du serveur |
| `RATE_PER_SECOND` | Requêtes par seconde acceptées d'une même adresse IP |

## 9. En cas de problème

| Signe | Que faire |
|---|---|
| Le navigateur annonce un certificat non reconnu | Vérifier que le domaine pointe vers le serveur et que le port 80 est ouvert, puis `scripts/deploy.sh logs certbot` |
| « Trop de demandes » pour toute une équipe | L'équipe partage une adresse IP : augmenter `RATE_PER_SECOND` |
| Aucun e-mail n'arrive | Administration > Système : envois en échec. Corriger `MAIL_*`, déployer, relancer les envois |
| `restore.sh` annonce « La restauration a echoue » | Rien n'est perdu : le site est relancé avec la base en place. L'erreur est affichée juste au-dessus |
| `deploy.sh` s'arrête sur « ne répond pas » | `scripts/deploy.sh logs php-fpm nginx`, puis `scripts/deploy.sh rollback` |
| Le disque se remplit | `docker image prune` pour les anciennes versions, puis les bases `caba_avant_…` d'anciennes restaurations |

## 10. Avant d'ouvrir au public

Ces points ne se règlent pas dans le code :

- [ ] Conditions d'utilisation et politique de confidentialité, relues par un juriste (loi 18-07 sur les données personnelles)
- [ ] Mentions légales et taxe sur les factures, confirmées par un comptable
- [ ] Limites et prix définitifs des offres
- [ ] Clé NVIDIA, et accord sur l'envoi des photos de factures à ce service, situé hors d'Algérie
- [ ] Une restauration faite pour de vrai, par la personne qui devra la refaire un jour
- [ ] Un test d'intrusion par quelqu'un d'extérieur au projet
