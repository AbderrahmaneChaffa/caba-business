# Production Nginx Dockerfile for Caba Business

FROM nginx:alpine

# Install certbot for SSL
RUN apk add --no-cache certbot certbot-nginx

# Copy configuration
COPY nginx.conf /etc/nginx/nginx.conf
COPY conf.d/ /etc/nginx/conf.d/
COPY ssl/ /etc/nginx/ssl/

# Create certbot webroot directory
RUN mkdir -p /var/www/certbot

# Create nginx user and set permissions
RUN addgroup -g 1000 -S nginx && \
    adduser -u 1000 -S nginx -G nginx && \
    chown -R nginx:nginx /var/www/certbot /etc/nginx/conf.d

# Expose ports
EXPOSE 80 443

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD nginx -t

# Default command
CMD ["nginx", "-g", "daemon off;"]