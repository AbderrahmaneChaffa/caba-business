# Accéder à la base PostgreSQL depuis Windows

Toutes les commandes se tapent dans **PowerShell** (menu Démarrer > « PowerShell », ou le terminal de VS Code), depuis le dossier du projet :

```powershell
cd "D:\Perso - Projects\caba-business"
```

Docker Desktop doit être démarré.

## Paramètres de connexion

| Paramètre | Valeur |
|---|---|
| Hôte | `127.0.0.1` |
| Port sur Windows | `5432` |
| Base de données | `caba` |
| Utilisateur | `caba` |
| Mot de passe | ligne `DB_PASSWORD` du fichier `.env` à la racine du projet |
| SSL | désactivé |
| Conteneur | `caba-postgres` (PostgreSQL 16, port interne 5432) |
| Réseau Docker | `caba-network` |
| Volume des données | `caba-business_postgres_data` |

Le port n'est ouvert que sur `127.0.0.1` : la base est joignable depuis ce PC, pas depuis le réseau.

Pour copier le mot de passe dans le presse-papiers sans l'afficher :

```powershell
(Select-String -Path .env -Pattern '^DB_PASSWORD=(.*)$').Matches[0].Groups[1].Value.Trim('"') | Set-Clipboard
```

## DBeaver Community (recommandé)

1. **Installer** : `winget install --id DBeaver.DBeaver.Community -e`, ou depuis <https://dbeaver.io/download/>.
2. **Créer la connexion** : menu *Base de données > Nouvelle connexion* (*Database > New Database Connection*), choisir **PostgreSQL**, puis *Suivant*.
3. **Remplir** : Host `127.0.0.1`, Port `5432`, Database `caba`, Username `caba`, puis coller le mot de passe.
4. **Tester** : bouton *Test de la connexion* (*Test Connection*). À la première utilisation, DBeaver propose de télécharger le pilote PostgreSQL : accepter. Le résultat attendu est « Connected » avec PostgreSQL 16. Cliquer sur *Terminer*.
5. **Passer en lecture seule** : clic droit sur la connexion > *Modifier la connexion* (*Edit Connection*) > *General* > cocher *Read-only connection*. L'utilisateur `caba` a tous les droits sur la base ; cette case évite une modification accidentelle.
6. **Voir les tables** : déplier *caba > Databases > caba > Schemas > public > Tables*. Un double-clic sur une table ouvre l'onglet *Columns* (colonnes), puis l'onglet *Data* (contenu).
7. **Exécuter une requête** : clic droit sur la connexion > *SQL Editor > New SQL Script*, écrire la requête, puis `Ctrl+Entrée`.
8. **Exporter** : clic droit dans le tableau de résultats > *Export Data*, choisir CSV ou XLSX, puis suivre l'assistant.

## pgAdmin 4 (autre possibilité)

1. Installer : `winget install --id PostgreSQL.pgAdmin -e`.
2. Clic droit sur *Servers > Register > Server*. Onglet *General* : nom `Caba Business`.
3. Onglet *Connection* : Host `127.0.0.1`, Port `5432`, Maintenance database `caba`, Username `caba`, mot de passe, puis *Save*.
4. Tables : *Databases > caba > Schemas > public > Tables*. Requêtes : *Tools > Query Tool*, exécution avec `F5`, export CSV avec le bouton de téléchargement des résultats.

## Commandes PowerShell

### Vérifier que PostgreSQL fonctionne

```powershell
# Nom, état et port du conteneur (attendu : "healthy")
docker ps --filter "name=caba-postgres" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# PostgreSQL accepte-t-il les connexions ?
docker exec caba-postgres pg_isready -U caba -d caba

# Le port est-il joignable depuis Windows ? (attendu : TcpTestSucceeded = True)
Test-NetConnection 127.0.0.1 -Port 5432
```

### Consulter la base

```powershell
# Ouvrir psql ; \dt liste les tables, \d users décrit une table, \q quitte
docker exec -it caba-postgres psql -U caba -d caba

# Lister les bases de données
docker exec caba-postgres psql -U caba -d caba -P pager=off -c "\l"

# Lister les tables
docker exec caba-postgres psql -U caba -d caba -P pager=off -c "\dt"

# Compter les utilisateurs, et ceux dont l'adresse est confirmée
docker exec caba-postgres psql -U caba -d caba -c "SELECT count(*) AS total, count(email_verified_at) AS verifies FROM users;"

# Voir les migrations
docker exec caba-php-fpm php artisan migrate:status
```

### Faire une sauvegarde SQL

Le fichier contient les données des utilisateurs : il se range hors du projet, et ne va jamais sur GitHub.

```powershell
$dossier = "D:\Perso - Projects\caba-sauvegardes"
New-Item -ItemType Directory -Force $dossier | Out-Null
$fichier = "caba-$(Get-Date -Format 'yyyyMMdd-HHmm').sql"

# Écrire la sauvegarde dans le conteneur, la copier sur Windows, puis effacer la copie du conteneur
docker exec caba-postgres pg_dump -U caba -d caba --no-owner -f "/tmp/$fichier"
docker cp "caba-postgres:/tmp/$fichier" "$dossier\$fichier"
docker exec caba-postgres rm "/tmp/$fichier"

Get-Item "$dossier\$fichier"
```

Ne pas utiliser `pg_dump ... > fichier.sql` : PowerShell change l'encodage du fichier et peut le rendre inutilisable.

### Restaurer dans une base de test

Ces commandes créent une base séparée, `caba_restauration`. La base `caba` n'est pas modifiée. Les lancer dans la même fenêtre que la sauvegarde, pour garder `$dossier` et `$fichier`.

```powershell
docker cp "$dossier\$fichier" caba-postgres:/tmp/restauration.sql
docker exec caba-postgres createdb -U caba caba_restauration
docker exec caba-postgres psql -U caba -d caba_restauration -q -v ON_ERROR_STOP=1 -f /tmp/restauration.sql
docker exec caba-postgres rm /tmp/restauration.sql

# Contrôler le contenu restauré
docker exec caba-postgres psql -U caba -d caba_restauration -c "SELECT count(*) FROM users;"

# Supprimer la base de test : vérifier que le nom est bien caba_restauration
docker exec caba-postgres dropdb -U caba caba_restauration
```

## Requêtes utiles

```sql
-- Nombre de tables
SELECT count(*) FROM pg_tables WHERE schemaname = 'public';

-- Utilisateurs
SELECT name, email, email_verified_at, created_at FROM users ORDER BY created_at DESC;

-- Rôles et nombre de permissions
SELECT r.name, count(p.permission_id) AS permissions
FROM roles r LEFT JOIN role_has_permissions p ON p.role_id = r.id
GROUP BY r.name ORDER BY 2 DESC;

-- Offres et devises
SELECT name, price_monthly, currency, trial_days FROM plans ORDER BY sort_order;
SELECT code, name, is_base FROM currencies ORDER BY sort_order;
```

## À ne jamais lancer

- `docker compose down -v` ou `docker volume rm` : supprime la base.
- `php artisan migrate:fresh` ou `php artisan db:wipe` : efface toutes les tables.
