# Node.js/Vite Dockerfile for Caba Business Frontend
# Based on Node 20 Alpine for small size

FROM node:20-alpine

# Set labels
LABEL maintainer="Caba Business Team"
LABEL description="Node.js/Vite container for Caba Business React frontend"

# Install system dependencies
RUN apk add --no-cache \
    git \
    bash \
    curl \
    # For native modules if needed
    python3 \
    make \
    g++

# The base image already has 'node' user (UID 1000) and 'node' group (GID 1000)
# Use the existing user instead of creating a new one

# Set working directory
WORKDIR /app

# Copy package files first for better caching
COPY package*.json ./

# Install dependencies as root (needed for native modules)
RUN npm ci --prefer-offline --no-audit --no-fund 2>/dev/null || npm install --prefer-offline --no-audit --no-fund

# Copy application code and set ownership to node user
COPY --chown=node:node . .

# Create node_modules cache directory
RUN mkdir -p /app/.cache && chown -R node:node /app/.cache

# Switch to non-root user (node user already exists in base image)
USER node

# Expose Vite dev server port
EXPOSE 5173

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:5173 || exit 1

# Default command (overridden by docker-compose)
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]