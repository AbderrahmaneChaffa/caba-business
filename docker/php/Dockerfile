# PHP-FPM Dockerfile for Caba Business
# Supports PHP 8.3+ with all required extensions for Laravel 13

ARG PHP_VERSION=8.3
ARG USER_ID=1000
ARG GROUP_ID=1000

FROM php:${PHP_VERSION}-fpm-alpine

# Re-declare ARGs after FROM to make them available in build stage
ARG USER_ID=1000
ARG GROUP_ID=1000

# Set labels
LABEL maintainer="Caba Business Team"
LABEL description="PHP-FPM container for Caba Business Laravel application"

# Install system dependencies
RUN apk add --no-cache \
    # Required for PostgreSQL
    postgresql-dev \
    # Required for Redis (build deps)
    linux-headers \
    # Required for PECL (autoconf)
    autoconf \
    # Required for building extensions (C compiler, etc.)
    build-base \
    # Required for GD
    freetype-dev \
    libjpeg-turbo-dev \
    libpng-dev \
    libwebp-dev \
    # Required for Intl
    icu-dev \
    # Required for Zip
    libzip-dev \
    # Required for Imagick
    imagemagick-dev \
    # Required for Git
    git \
    # Required for Composer
    unzip \
    # Required for Node.js (for asset building if needed)
    nodejs \
    npm \
    # Supervisor for process management
    supervisor \
    # Utilities
    curl \
    bash \
    shadow

# Configure and install PHP extensions
# Install PECL extensions (redis, imagick) before cleaning up build deps
RUN docker-php-ext-configure gd \
    --with-freetype \
    --with-jpeg \
    --with-webp \
    && docker-php-ext-configure zip \
    && docker-php-ext-install -j$(nproc) \
    pdo_pgsql \
    pgsql \
    bcmath \
    pcntl \
    exif \
    gd \
    intl \
    zip \
    opcache \
    sockets \
    && pecl install redis && docker-php-ext-enable redis \
    && pecl install imagick && docker-php-ext-enable imagick

# Install Composer
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Create non-root user
RUN addgroup -g ${GROUP_ID} -S caba && \
    adduser -u ${USER_ID} -S caba -G caba -h /home/caba && \
    mkdir -p /home/caba/.composer && \
    chown -R caba:caba /home/caba

# Set working directory
WORKDIR /var/www/html

# Copy PHP configuration
COPY php.ini /usr/local/etc/php/conf.d/custom.ini
COPY opcache.ini /usr/local/etc/php/conf.d/opcache.ini

# Copy Supervisor configuration
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# Create storage directories with correct permissions
# vendor : le volume backend_vendor herite de ce proprietaire a sa creation
RUN mkdir -p \
    /var/www/html/vendor \
    /var/www/html/storage/framework/cache \
    /var/www/html/storage/framework/sessions \
    /var/www/html/storage/framework/views \
    /var/www/html/storage/logs \
    /var/www/html/bootstrap/cache && \
    chown -R caba:caba /var/www/html

# Switch to non-root user
USER caba

# Expose port
EXPOSE 9000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD php-fpm -t

# Default command
CMD ["php-fpm"]