# Mettre Caba Business en ligne gratuitement

Guide pas à pas, pour une personne qui n'a jamais géré de serveur. Il complète [MISE_EN_PRODUCTION.md](MISE_EN_PRODUCTION.md), qui décrit le fonctionnement du serveur une fois installé.

- **Rien n'a été fait à votre place** : aucun compte ouvert, aucun domaine réservé, rien envoyé sur Internet.
- Offres et limites **vérifiées le 29 décembre 2026**. Elles changent souvent : relisez les pages officielles, en [fin de guide](#sources), avant de vous inscrire.
- Les scripts ont été essayés sur cet ordinateur, y compris avec les images pour processeur ARM. **Ils n'ont pas été essayés sur un vrai serveur Oracle.** Prévoyez une première installation d'essai, sans vraies données.

## Le choix, en bref

| Offre | Mémoire | Gratuite pour toujours ? | Convient ? |
|---|---|---|---|
| **Oracle Cloud, Ampere A1** | jusqu'à 12 Go, 2 processeurs | Oui, dans les limites de l'offre « Always Free » | **Oui**, avec les réserves ci-dessous |
| Oracle Cloud, E2.1.Micro | 1 Go, 1/8 de processeur | Oui | Non : trop peu de mémoire |
| Google Cloud, e2-micro | 1 Go, aux États-Unis | Oui, mais 1 Go de trafic sortant par mois | Non : mémoire, distance, trafic |
| Crédits d'essai (Oracle 30 jours, Google 300 $, autres) | variable | **Non** | Non : ce n'est pas un hébergement gratuit |

**Réserves sur Oracle.** Une offre gratuite n'est pas un contrat de service.

| Risque | Ce qu'on sait | Parade |
|---|---|---|
| L'offre rétrécit | En 2026, elle est passée de 4 processeurs et 24 Go à 2 et 12 | L'application tient dans beaucoup moins : voir [Ce qu'il faut](#ce-quil-faut-vraiment) |
| Pas de place | « Out of host capacity » à la création : la région est pleine | Réessayer plus tard, ou dans un autre domaine de disponibilité |
| Serveur repris s'il paraît inutilisé | Si, pendant 7 jours, processeur, réseau **et** mémoire restent sous 20 % | Choisir 6 Go plutôt que 12. Cela réduit le risque sans le supprimer |
| Données hors d'Algérie | Aucune région algérienne dans les pages d'Oracle consultées, alors que vos spécifications demandent d'y garder les données | Décider avant d'accepter de vrais commerçants : voir l'étape 12 |
| Compte suspendu | Un compte inactif 30 jours peut être considéré comme abandonné | Sauvegardes ailleurs que chez Oracle : étape 10 |

**Conclusion** : bon pour une préproduction, une démonstration et vos premiers utilisateurs. Dès que des commerçants en dépendent, prévoyez un serveur payant. Les mêmes images et les mêmes scripts y fonctionnent.

### Ce que cela peut coûter

| Poste | Prix | Obligatoire ? |
|---|---|---|
| Serveur Oracle « Always Free » | 0 | Oui, ou un autre serveur |
| Adresse DuckDNS | 0 | Oui, si vous n'avez pas de domaine |
| Certificat HTTPS Let's Encrypt | 0 | Oui |
| Envoi d'e-mails Brevo | 0 jusqu'à 300 par jour, avec la mention « Sent with Brevo » | Oui |
| Copie des sauvegardes | 0 jusqu'à 10 Go chez Cloudflare R2 ou Backblaze B2 ; 0 sur votre ordinateur | **Oui** |
| Nom de domaine à vous | Une dizaine d'euros par an, selon l'extension | Conseillé : sans lui, vos e-mails risquent le dossier « indésirables » |
| Serveur payant de secours | Environ 6 € par mois hors taxe pour 2 processeurs ARM et 4 Go chez Hetzner, prix relevé à l'automne 2026 | Non |

### Architecture

```text
Navigateur
   │  https://votre-nom.duckdns.org
   ▼
DuckDNS ─────────── donne l'adresse IP du serveur
   │
   ▼
Serveur Oracle, Ubuntu 24.04, Docker ── seuls les ports 80 et 443 sont publics (22 pour vous seul)
   │
   ▼
nginx ───────────── HTTPS, certificat Let's Encrypt, limite de requêtes
   ├── interface React (fichiers compilés)
   └── API Laravel (PHP-FPM)
          ├── PostgreSQL ┐ réseau interne, sans accès à Internet
          ├── Redis      ┘
          ├── file d'attente (e-mails, factures)
          └── tâches planifiées (échéances, alertes)
   Sauvegardes chiffrées ──► stockage extérieur (étape 10)
```

nginx fait aussi le travail de proxy : il n'en faut pas un deuxième. Les secrets ne sont que dans `.env.production`, sur le serveur, lisible par vous seul et ignoré par Git.

### Ce qu'il faut vraiment

Mesuré le 29 décembre 2026 avec les images de production, sur l'entreprise de démonstration : onze mois d'activité, 245 ventes, 35 photos.

| Ressource | Mesure | À prévoir |
|---|---|---|
| Mémoire, toute l'application | 330 Mo au repos, 410 Mo avec trois parcours simultanés | 4 Go. Les réglages de l'étape 7 peuvent monter jusqu'à 2,5 Go |
| Processeur | 3 % d'un cœur en moyenne au repos, avec de brèves pointes | 2 processeurs : la construction des images en profite |
| Disque, images | 0,9 Go par version, dont une partie commune | 10 Go avec les versions précédentes et le cache de construction |
| Disque, base | 24 Mo pour cette entreprise, 102 Mo avec les journaux de PostgreSQL | 1 Go pour une vingtaine d'entreprises de cette taille |
| Photos et pièces jointes | 37 Ko par photo, une fois redessinée par le serveur | Selon l'usage. Un reçu en PDF peut peser plusieurs Mo |
| Sauvegarde complète | 2,4 Mo par jour, base et photos | 30 jours gardés, soit 72 Mo |
| Journaux | 50 Mo au plus par service | 0,5 Go |
| Trafic | 0,7 Mo à la première visite, moins de 0,1 Mo ensuite | Les 10 To gratuits par mois couvrent des millions de visites |

**Compatibilité ARM64.** Toute l'application a tourné en ARM64 sur cet ordinateur, sous émulation : services, extensions PHP, photos, factures PDF, exports Excel, e-mails, sauvegarde et restauration, plus cinq parcours complets dans un navigateur. Un blocage de PHP propre à cette architecture y a été trouvé et corrigé. L'émulation est lente : **les temps de réponse sur le vrai processeur d'Oracle restent à mesurer.**

## Avant de commencer

- Les commandes marquées **PC** se tapent dans Git Bash, sur votre ordinateur. Celles marquées **SERVEUR** se tapent après connexion en SSH.
- `votre-nom` est le nom choisi à l'étape 5, `IP_DU_SERVEUR` l'adresse obtenue à l'étape 2.
- Rangez chaque mot de passe dans un gestionnaire, par exemple Bitwarden ou KeePassXC.

---

## Étape 1. Ouvrir les comptes

**Obligatoire.** Où : navigateur.

| Compte | Adresse | Ce qu'il demande | Obligatoire ? |
|---|---|---|---|
| Oracle Cloud | <https://www.oracle.com/cloud/free/> | Téléphone et carte bancaire internationale | Oui |
| DuckDNS | <https://www.duckdns.org> | Une connexion par GitHub, Google ou autre | Oui, sans domaine à vous |
| Brevo | <https://www.brevo.com> | Une adresse e-mail, parfois un téléphone | Oui, ou un autre service SMTP |
| Cloudflare R2 ou Backblaze B2 | <https://www.cloudflare.com/r2/>, <https://www.backblaze.com/cloud-storage> | Une adresse e-mail. Pour R2, une carte peut être demandée | Non, si vous copiez les sauvegardes sur votre ordinateur |
| UptimeRobot | <https://uptimerobot.com> | Une adresse e-mail | Conseillé |

**Inscription Oracle, points à surveiller**

1. **Région principale** (« Home Region ») : elle est définitive, et l'offre gratuite n'existe que là. Prenez une ville d'Europe proche. Une région à plusieurs domaines de disponibilité, comme Francfort, donne plus de chances de trouver de la place.
2. **Carte** : Oracle vérifie l'identité avec elle. Les cartes virtuelles, prépayées ou à usage unique et les cartes à débit par code sont refusées. Une carte CIB ou Edahabia, limitée à l'Algérie, ne conviendra sans doute pas.
3. **Un seul compte gratuit par personne.** En ouvrir un deuxième est interdit.
4. Restez sur le compte gratuit : **n'acceptez pas** « Upgrade to Paid Account ».

**Résultat attendu** : la console <https://cloud.oracle.com> s'ouvre.

**Erreurs fréquentes**

| Message | Que faire |
|---|---|
| « Error processing transaction » | Essayer une autre carte, sans VPN, avec l'adresse exacte de la carte |
| Inscription refusée sans raison | Écrire au support Oracle. Ne pas recommencer avec une autre identité |

**Facturation** : une réservation temporaire peut apparaître sur la carte, puis disparaître. Tant que le compte n'est pas passé en payant, Oracle ne facture rien. Après 30 jours, l'essai s'arrête et seule l'offre gratuite reste.

---

## Étape 2. Créer le serveur

**Obligatoire.**

**2.1 Créer une clé SSH — PC**

```bash
ssh-keygen -t ed25519 -f ~/.ssh/caba_serveur
cat ~/.ssh/caba_serveur.pub
```

Choisissez une phrase secrète. Le fichier sans `.pub` ne quitte jamais votre ordinateur.

**2.2 Créer l'instance** — console Oracle, *Compute > Instances > Create instance*. Les libellés peuvent varier.

| Réglage | Valeur |
|---|---|
| Shape | Ampere, `VM.Standard.A1.Flex`, **2 OCPU, 6 GB** |
| Image | Canonical **Ubuntu 24.04**, choisie après la forme pour obtenir la version ARM (aarch64) |
| Réseau | Nouveau réseau, « Assign a public IPv4 address » coché |
| Clé SSH | « Paste public keys » : la ligne affichée par la commande `cat` |
| Disque de démarrage | **100 Go**. La limite gratuite est de 200 Go, tous disques réunis |

Vérifiez la mention **« Always Free-eligible »** avant de valider.

**2.3 Ouvrir les ports du web** — *Networking > Virtual cloud networks >* votre réseau *> Security Lists > Default*, puis *Add Ingress Rules* :

| Source | Protocole | Port |
|---|---|---|
| `0.0.0.0/0` | TCP | 80 |
| `0.0.0.0/0` | TCP | 443 |

Le port 22 est déjà ouvert à tous. Si votre adresse Internet est fixe, remplacez sa source par `votre-adresse/32`. N'ouvrez **jamais** 5432 ni 6379.

**2.4 Se connecter — PC**

```bash
ssh -i ~/.ssh/caba_serveur ubuntu@IP_DU_SERVEUR
uname -m
```

**Résultat attendu** : `aarch64`.

**Erreurs fréquentes**

| Message | Que faire |
|---|---|
| « Out of host capacity » | La région est pleine. Autre domaine de disponibilité, 1 OCPU au lieu de 2, ou réessayer à une autre heure |
| « Permission denied (publickey) » | Mauvaise clé, ou utilisateur autre que `ubuntu` |
| « Connection timed out » | Règle du port 22, ou adresse IP non attribuée |

**Facturation** : gratuit jusqu'à 1 500 heures de processeur et 9 000 Go-heures de mémoire par mois. 2 OCPU et 6 Go en marche tout le mois utilisent au plus 1 488 et 4 464. **Ne créez pas un deuxième serveur A1** : il dépasserait la limite.

---

## Étape 3. Protéger le serveur

**Obligatoire.** Où : **SERVEUR**.

```bash
# Mises à jour, puis mises à jour de sécurité automatiques
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y unattended-upgrades fail2ban git curl
sudo dpkg-reconfigure -plow unattended-upgrades      # répondre Oui
sudo timedatectl set-timezone Africa/Algiers

# Connexion par clé seulement, jamais en administrateur direct
printf 'PasswordAuthentication no\nPermitRootLogin no\n' | sudo tee /etc/ssh/sshd_config.d/00-caba.conf
sudo sshd -t && sudo systemctl reload ssh

# 2 Go de mémoire d'échange, utiles pendant la construction
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
sudo reboot
```

**N'installez pas UFW.** Oracle le déconseille sur ses images Ubuntu : le serveur peut ne plus démarrer. La protection vient de la « Security List » de l'étape 2 et du pare-feu déjà présent.

**Résultat attendu** : après une minute, la connexion SSH fonctionne encore. `swapon --show` affiche `/swapfile`, et `sudo fail2ban-client status` affiche `sshd`.

**Erreur fréquente** : ne fermez pas votre première fenêtre SSH avant d'avoir réussi à en ouvrir une deuxième. En cas de blocage, la console Oracle propose *Console connection* sur la page de l'instance.

**Facturation** : aucune.

---

## Étape 4. Installer Docker

**Obligatoire.** Où : **SERVEUR**. Commandes officielles de <https://docs.docker.com/engine/install/ubuntu/> :

```bash
sudo apt update && sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker ubuntu

# Les journaux ne remplissent pas le disque
echo '{"log-driver":"local","log-opts":{"max-size":"20m","max-file":"5"}}' | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker
exit
```

Reconnectez-vous, puis :

```bash
docker run --rm hello-world && docker compose version
```

**Résultat attendu** : « Hello from Docker! », puis une version de Compose 2.24 ou plus récente.

**Erreur fréquente** : « permission denied … docker.sock » : vous ne vous êtes pas reconnecté après `usermod`.

**À savoir** : un port publié par Docker passe outre le pare-feu de la machine. Seul nginx en publie, 80 et 443. **Facturation** : aucune.

---

## Étape 5. L'adresse, avec DuckDNS

**Obligatoire**, sauf si vous avez un nom de domaine. Dans ce cas, créez chez son vendeur un enregistrement `A` vers `IP_DU_SERVEUR` et passez à l'étape 6.

1. <https://www.duckdns.org> : connectez-vous, choisissez `votre-nom`, cliquez sur *add domain*.
2. Écrivez `IP_DU_SERVEUR` dans *current ip*, puis *update ip*.
3. Gardez votre *token* secret : il suffit à détourner votre adresse.

Pour que l'adresse suive si Oracle change l'IP — **SERVEUR** :

```bash
mkdir -p ~/duckdns && chmod 700 ~/duckdns
nano ~/duckdns/config
```

Contenu du fichier, une seule ligne :

```text
url = "https://www.duckdns.org/update?domains=votre-nom&token=VOTRE_TOKEN&ip="
```

```bash
chmod 600 ~/duckdns/config
curl -fsS -K ~/duckdns/config; echo
(crontab -l 2>/dev/null; echo '*/10 * * * * curl -fsS -K $HOME/duckdns/config -o $HOME/duckdns/reponse') | crontab -
```

**Résultat attendu** : `OK`. Depuis le **PC**, `nslookup votre-nom.duckdns.org` donne `IP_DU_SERVEUR`.

**Erreur fréquente** : `KO` : nom ou token mal recopié.

**Limites** : service tenu par des bénévoles, sans garantie. Et l'on ne peut pas y configurer la signature des e-mails (SPF, DKIM). Pour de vrais clients, prenez un domaine à vous. **Cloudflare** n'est utile qu'avec un tel domaine ; laissez alors ses enregistrements en « DNS only » (nuage gris). En mode proxy, tous vos visiteurs auraient la même adresse aux yeux du serveur, et la limite de requêtes les bloquerait ensemble.

**Facturation** : aucune.

---

## Étape 6. HTTPS

**Obligatoire, et automatique.** Au premier démarrage, le site utilise un certificat provisoire. Le service `certbot` demande ensuite celui de Let's Encrypt, l'installe et le renouvelle.

Il suffit que l'étape 5 soit juste et que les ports 80 et 443 soient ouverts. À contrôler après l'étape 7 — **SERVEUR** :

```bash
scripts/deploy.sh logs certbot
curl -sI https://votre-nom.duckdns.org | head -1
```

**Résultat attendu** : « Successfully received certificate », puis `HTTP/2 200`, sans avertissement dans le navigateur.

**Erreurs fréquentes**

| Message | Que faire |
|---|---|
| « Timeout during connect » | Port 80 fermé : revoir l'étape 2.3, puis la fin de l'étape 7 |
| « DNS problem: NXDOMAIN » | L'adresse DuckDNS n'est pas encore à jour |
| « too many failed authorizations » | 5 échecs par heure au plus : corriger, puis attendre une heure |

`duckdns.org` figure sur la liste publique des suffixes : les certificats des autres utilisateurs ne comptent pas dans votre limite. **Facturation** : aucune.

---

## Étape 7. Installer l'application

**Obligatoire.**

**7.1 Envoyer le code.** Deux façons, au choix.

*Sans GitHub* — **PC**, dans le dossier du projet :

```bash
git bundle create caba.bundle recovery/phase-0-baseline
scp -i ~/.ssh/caba_serveur caba.bundle ubuntu@IP_DU_SERVEUR:
```

puis **SERVEUR** :

```bash
git clone -b recovery/phase-0-baseline caba.bundle caba-business && cd caba-business
```

*Avec GitHub*, quand vous aurez décidé d'y envoyer cette version — **SERVEUR** :

```bash
git clone -b recovery/phase-0-baseline https://github.com/AbderrahmaneChaffa/caba-business.git && cd caba-business
```

**7.2 Créer les réglages — SERVEUR**

```bash
scripts/init-production.sh votre-nom.duckdns.org votre-adresse@exemple.com
nano .env.production
```

| Ligne | Valeur pour 6 Go de mémoire |
|---|---|
| `DB_MEMORY` | `1GB` |
| `FPM_CHILDREN` | `16` |
| `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS` | Voir l'étape 9 |

**Tout de suite après** : copiez `APP_KEY` et `BACKUP_PASSPHRASE` dans votre gestionnaire de mots de passe. **Sans `BACKUP_PASSPHRASE`, aucune sauvegarde ne se rouvrira.**

**7.3 Lancer — SERVEUR**

```bash
scripts/deploy.sh
```

Le script construit les images, crée la base, démarre les services et vérifie que le site répond.

**Résultat attendu** : « Version … en ligne. » `scripts/deploy.sh status` montre chaque service « healthy ».

**7.4 Votre compte.** Inscrivez-vous sur le site, confirmez votre adresse, puis — **SERVEUR** :

```bash
scripts/deploy.sh artisan platform:admin grant votre-adresse@exemple.com
```

Un compte SuperAdmin administre la plateforme. Gardez un autre compte pour votre commerce.

**Erreurs fréquentes**

| Signe | Que faire |
|---|---|
| « … est vide dans .env.production » | Remplir la ligne citée |
| « ne repond pas » | `scripts/deploy.sh logs php-fpm nginx` |
| Le site répond sur le serveur mais pas de l'extérieur | Vérifier l'étape 2.3. Si elle est juste, ajouter la ligne `-A INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT` dans `/etc/iptables/rules.v4`, avant la première ligne `REJECT`, puis `sudo netfilter-persistent reload && sudo systemctl restart docker` |
| Construction interrompue sans message | Mémoire insuffisante : vérifier `swapon --show` |

**Facturation** : aucune. Caba Market reste **fermé** au public et aucune donnée fictive n'est installée.

---

## Étape 8. Les données

**Par défaut : ne rien transférer.** Vous commencez avec une base vide et créez votre entreprise sur le site. C'est le plus simple et le plus sûr : votre base locale contient encore peu de fiches, et des comptes de démonstration qui n'ont rien à faire en production.

**Si vous décidez plus tard de transférer votre base locale**, c'est une opération à préparer : elle emporte tous les comptes et tous les espaces. La voici, pour que vous sachiez ce qu'elle implique.

**8.1 Préparer une archive chiffrée — PC**, dans le dossier du projet. La commande lit votre base et n'y change rien ; elle vérifie l'archive en la restaurant dans une base temporaire, effacée aussitôt.

```bash
export MSYS_NO_PATHCONV=1
read -rsp "BACKUP_PASSPHRASE du serveur : " PHRASE; echo
IMAGE=$(docker images caba-business-backup --format '{{.Repository}}:{{.Tag}}' | head -1)
docker run --rm --network caba-network --tmpfs /status \
  -e PGHOST=postgres -e PGUSER=caba -e PGDATABASE=caba \
  -e PGPASSWORD="$(docker exec caba-postgres printenv POSTGRES_PASSWORD)" -e BACKUP_PASSPHRASE="$PHRASE" \
  -v "$(cygpath -m "$PWD")/backend/storage/app:/files:ro" \
  -v "$(cygpath -m "$PWD")/backups-transfert:/backups" "$IMAGE" now
ls backups-transfert/daily
```

**8.2 L'envoyer — PC**, avec la date affichée par `ls` :

```bash
scp -i ~/.ssh/caba_serveur -r backups-transfert/daily/AAAA-MM-JJ ubuntu@IP_DU_SERVEUR:transfert
```

**8.3 La restaurer — SERVEUR**

```bash
cd ~/caba-business && sudo mv ~/transfert backups/transfert
nano .env.production      # APP_PREVIOUS_KEYS= la valeur d'APP_KEY de backend/.env, sur votre ordinateur
scripts/restore.sh transfert
```

**Résultat attendu** : « Restauration terminee. », puis une connexion réussie avec votre compte habituel. La base précédente du serveur reste sous le nom `caba_avant_<date>`.

**8.4 Tout de suite après.** Votre base locale contient des comptes de démonstration, et Caba Market y est ouvert :

1. `scripts/deploy.sh artisan platform:admin revoke superadmin@demo.caba.test`
2. *Administration > Comptes* : suspendre chaque compte `@demo.caba.test`.
3. *Administration > Caba Market > Réglages* : fermer la vitrine.
4. PC : effacer `backups-transfert`, une fois tout vérifié.

**Erreurs fréquentes**

| Message | Que faire |
|---|---|
| « sauvegarde illisible » | La phrase tapée à l'étape 8.1 n'est pas celle du serveur |
| « La restauration a echoue » | Le site est relancé avec l'ancienne base. Lire l'erreur affichée plus haut |
| La double authentification refuse le code | `APP_PREVIOUS_KEYS` est vide ou mal recopiée |

Cette procédure a été essayée avec une base fictive de 521 comptes, vers une copie locale du serveur en ARM64. **Vos données n'ont pas été touchées.**

**Facturation** : aucune.

---

## Étape 9. Les e-mails

**Obligatoire** : sans e-mail, personne ne peut confirmer son compte. Où : navigateur, puis **SERVEUR**.

1. Brevo, *Senders, Domains & Dedicated IPs* : ajoutez et confirmez l'adresse d'expéditeur.
2. *SMTP & API > SMTP* : créez une clé SMTP.
3. Dans `.env.production` :

```text
MAIL_HOST=smtp-relay.brevo.com
MAIL_PORT=587
MAIL_USERNAME=l'identifiant SMTP affiché par Brevo
MAIL_PASSWORD=la clé SMTP
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=l'adresse confirmée
```

4. `scripts/deploy.sh`, puis demandez un nouveau lien de confirmation sur le site.

**Résultat attendu** : le message arrive en moins d'une minute, et *Administration > Système* ne montre aucun envoi en échec.

**Erreurs fréquentes**

| Signe | Que faire |
|---|---|
| « Authentication failed » | La clé SMTP n'est pas le mot de passe du compte Brevo |
| Rien n'arrive | Regarder les indésirables, puis *Administration > Système* |
| « Connection timed out » | Le port 25 est bloqué chez Oracle. 587 est ouvert : vérifier `MAIL_PORT` |

**Limites** : 300 e-mails par jour. Une adresse d'expéditeur Gmail passe mal les filtres : avec un domaine à vous, ajoutez chez son vendeur les enregistrements SPF et DKIM indiqués par Brevo.

**Facturation** : aucune sans carte enregistrée. Au-delà de la limite, les envois attendent.

---

## Étape 10. Sauvegardes hors du serveur

**Obligatoire.** Le serveur fait déjà une sauvegarde chiffrée toutes les 30 minutes et une complète par jour, avec un essai de restauration. Mais elles sont **sur le même disque** : si Oracle ferme le compte, tout part avec.

**10.1 La plus simple : votre ordinateur — PC**, au moins une fois par semaine :

```bash
mkdir -p ~/sauvegardes-caba
ssh -i ~/.ssh/caba_serveur ubuntu@IP_DU_SERVEUR 'sudo tar -C ~/caba-business/backups -cf - daily' | tar -C ~/sauvegardes-caba -xf -
ls ~/sauvegardes-caba/daily
```

**10.2 Automatique : Cloudflare R2 — SERVEUR.** Créez un espace `caba-sauvegardes` et une clé d'API « Object Read & Write » limitée à cet espace, puis :

```bash
sudo apt install -y rclone
sudo mkdir -p /root/.config/rclone && sudo nano /root/.config/rclone/rclone.conf
```

```text
[r2]
type = s3
provider = Cloudflare
access_key_id = VOTRE_CLE
secret_access_key = VOTRE_SECRET
region = auto
endpoint = https://VOTRE_COMPTE.r2.cloudflarestorage.com
acl = private
no_check_bucket = true
```

```bash
sudo chmod 600 /root/.config/rclone/rclone.conf
sudo rclone copy /home/ubuntu/caba-business/backups/daily r2:caba-sauvegardes/daily -v
sudo crontab -e
```

Ligne à ajouter, pour une copie chaque matin puis l'effacement des copies de plus de 60 jours :

```text
15 6 * * * rclone copy /home/ubuntu/caba-business/backups/daily r2:caba-sauvegardes/daily && rclone delete r2:caba-sauvegardes/daily --min-age 60d
```

`copy` n'efface rien dans la copie, même si le dossier du serveur est vidé. Les fichiers partent déjà chiffrés : sans `BACKUP_PASSPHRASE`, ni Cloudflare ni personne ne peut les lire.

**10.3 Essayer la restauration.** Une sauvegarde jamais restaurée n'en est pas une. À faire avant d'ouvrir le site, puis chaque trimestre, sur votre **PC** :

```bash
scripts/init-production.sh essai.localhost vous@exemple.com preproduction
nano .env.preproduction    # BACKUP_PASSPHRASE et APP_KEY du serveur ; HTTP_PORT=8081, HTTPS_PORT=8444
                           # MAIL_MAILER=log, MAIL_HOST=aucun, MAIL_FROM_ADDRESS=essai@exemple.com
SITE=preproduction scripts/deploy.sh
cp -r ~/sauvegardes-caba/daily/* backups-preproduction/daily/
SITE=preproduction scripts/restore.sh latest
```

`MAIL_MAILER=log` compte : sans lui, cette copie enverrait de vrais e-mails à vos clients.

**Résultat attendu** : « Restauration terminee. », puis vos données sur `https://essai.localhost:8444`. Le certificat y est provisoire, le navigateur le signale.

**Facturation** : R2 est gratuit jusqu'à 10 Go stockés par mois. À 2,4 Mo par jour et 60 jours gardés, cela couvre environ 70 entreprises comme celle de démonstration. Au-delà, le prix sera de 0,0185 $ par Go et par mois pour les abonnements ouverts à partir du 1er janvier 2027.

---

## Étape 11. Mises à jour, retour arrière, surveillance

**Obligatoire** dès l'ouverture. Où : **SERVEUR**, dans `~/caba-business`.

```bash
git pull                      # ou, sans GitHub : envoyer un nouveau caba.bundle, puis git pull ~/caba.bundle recovery/phase-0-baseline
scripts/deploy.sh             # sauvegarde, migre, relance, vérifie
scripts/deploy.sh rollback    # en cas de problème : version précédente, la base ne change pas
```

Une fois par mois, même sans nouveauté : `scripts/deploy.sh`, qui reprend les images de base corrigées, puis `sudo apt update && sudo apt full-upgrade -y && sudo reboot` et `docker image prune -f`.

**Surveillance**

| Quoi | Comment |
|---|---|
| Une panne vue de l'extérieur | UptimeRobot : surveiller `https://votre-nom.duckdns.org/api/v1/health/watch` toutes les 5 minutes |
| Sauvegarde manquée, disque plein, envois bloqués | E-mail automatique à `ALERT_EMAIL` |
| L'état détaillé | *Administration > Système* |
| Une dépense imprévue chez Oracle | *Billing > Budgets* : créer un budget de 1 $ avec alerte |

**Erreur fréquente** : le site s'arrête du jour au lendemain. Regardez d'abord la console Oracle : l'instance a pu être reprise ou arrêtée. Reprenez alors aux étapes 2 à 7 sur un autre serveur, puis `scripts/restore.sh latest`.

---

## Étape 12. Avant d'ouvrir

- [ ] `https://votre-nom.duckdns.org` s'ouvre sans avertissement, sur ordinateur et sur téléphone
- [ ] De l'extérieur, les ports 5432 et 6379 ne répondent pas — **PC** : `curl -m 5 telnet://IP_DU_SERVEUR:5432` échoue
- [ ] `scripts/deploy.sh status` : tous les services « healthy »
- [ ] Inscription, e-mail reçu, connexion, double authentification du SuperAdmin
- [ ] Un voyage, un achat, une réception, une vente et une facture PDF, puis leur suppression
- [ ] Une photo prise au téléphone s'ajoute à un produit, dans le bon sens
- [ ] Le site répond vite : `curl -s -o /dev/null -w '%{time_total}\n' https://votre-nom.duckdns.org/api/v1/plans`, sous 0,5 seconde depuis le serveur
- [ ] *Administration > Système* : aucune alerte
- [ ] `APP_KEY` et `BACKUP_PASSPHRASE` hors du serveur
- [ ] Une sauvegarde copiée ailleurs **et restaurée** sur une autre machine
- [ ] Surveillance extérieure active ; alerte reçue après un essai
- [ ] Caba Market : ouvert seulement si vous l'avez décidé
- [ ] Conditions d'utilisation et politique de confidentialité relues par un juriste. La loi 18-07 encadre l'envoi de données personnelles hors d'Algérie, et ce serveur est à l'étranger
- [ ] Taxes et mentions des factures confirmées par un comptable

## Arrêter tout

`docker compose --env-file .env.production -f docker-compose.prod.yml stop` arrête le site sans rien effacer. Dans la console Oracle, *Terminate* supprime le serveur, et son disque si vous cochez la case : vérifiez d'abord vos copies de sauvegarde.

## Sources

Pages lues le 29 décembre 2026 :

- Oracle : [ressources toujours gratuites](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), [bonnes pratiques, Ubuntu et UFW](https://docs.oracle.com/en-us/iaas/Content/Compute/References/bestpracticescompute.htm), [port 25 bloqué](https://docs.oracle.com/en-us/iaas/releasenotes/changes/f7e95770-9844-43db-916c-6ccbaf2cfe24)
- Docker : [installation sur Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- DuckDNS : [mise à jour de l'adresse](https://www.duckdns.org/spec.jsp) ; [liste publique des suffixes](https://publicsuffix.org/list/public_suffix_list.dat)
- Let's Encrypt : [limites](https://letsencrypt.org/docs/rate-limits/), [durée des certificats](https://letsencrypt.org/2025/12/02/from-90-to-45)
- Cloudflare R2 : [tarifs](https://developers.cloudflare.com/r2/pricing/) ; rclone : [réglage pour R2](https://rclone.org/s3/)
- Backblaze B2 : [tarifs](https://www.backblaze.com/cloud-storage/pricing)
- Brevo : [offre gratuite](https://help.brevo.com/hc/en-us/articles/208580669)

Connues seulement par des résultats de recherche, à relire avant de décider : la [FAQ d'Oracle](https://www.oracle.com/cloud/free/faq/) (cartes, un compte par personne, inactivité), l'[offre gratuite de Google Cloud](https://docs.cloud.google.com/free), [UptimeRobot](https://uptimerobot.com/pricing/) et le prix de [Hetzner](https://www.hetzner.com/cloud).
