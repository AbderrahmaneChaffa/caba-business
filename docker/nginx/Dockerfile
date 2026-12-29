# Image de production : nginx et l'interface compilee. Contexte : la racine du depot.
# L'interface est la meme pour tous les processeurs : elle se construit sur celui de la machine
FROM --platform=$BUILDPLATFORM node:24-alpine AS interface
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
RUN npx vite build

FROM nginx:1.31-alpine
RUN apk upgrade --no-cache && apk add --no-cache openssl && rm /etc/nginx/conf.d/default.conf
COPY docker/nginx/nginx.conf docker/nginx/app.conf /etc/nginx/
COPY docker/nginx/templates /etc/nginx/templates
COPY --chmod=755 docker/nginx/certificate.sh /docker-entrypoint.d/40-certificate.sh
COPY --from=interface /app/dist /var/www/html/frontend
