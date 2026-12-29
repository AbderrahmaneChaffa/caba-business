#!/bin/sh
# Compte de l'application et reglages de la base. Lance a la creation de la base, a chaque mise en ligne
# (scripts/deploy.sh) et apres une restauration. Sans effet la deuxieme fois.
#
# L'application se connecte avec un compte qui ne possede rien : il ne peut que prendre le role caba_app,
# soumis aux regles d'isolation. Le proprietaire des tables ne sert qu'aux migrations et aux sauvegardes.
set -eu
psql -qX -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -v base="$POSTGRES_DB" -v login="$APP_DB_USERNAME" -v password="$APP_DB_PASSWORD" <<'SQL'
select 'create role caba_app nologin' where not exists (select from pg_roles where rolname = 'caba_app') \gexec
select format('create role %I', :'login') where not exists (select from pg_roles where rolname = :'login') \gexec
alter role :"login" with login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'password';
grant caba_app to :"login";
-- Une requete ou une transaction oubliee ne bloque pas les autres
alter role :"login" set statement_timeout = '60s';
alter role :"login" set idle_in_transaction_session_timeout = '60s';
revoke all on database :"base" from public;
-- caba_app aussi : sans ce droit, l'ecran Administration > Systeme ne peut pas lire la taille de la base
grant connect on database :"base" to :"login", caba_app;
alter database :"base" set timezone = 'Africa/Algiers';
-- Tables que creeront les prochaines migrations : l'application y a les memes droits que sur les autres
alter default privileges in schema public grant select, insert, update, delete on tables to caba_app;
alter default privileges in schema public grant usage, select on sequences to caba_app;
SQL
