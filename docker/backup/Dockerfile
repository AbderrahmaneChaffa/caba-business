# Sauvegardes de production. Contexte : la racine du depot. Meme version que le serveur PostgreSQL.
FROM postgres:16-alpine
# gosu ne sert qu'au demarrage d'un serveur PostgreSQL, que cette image ne lance pas
RUN apk upgrade --no-cache && apk add --no-cache gnupg tar tzdata && rm /usr/local/bin/gosu
COPY --chmod=755 docker/backup/backup.sh /usr/local/bin/backup
ENTRYPOINT ["backup"]
CMD ["loop"]
