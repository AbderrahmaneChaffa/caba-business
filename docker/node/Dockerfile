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

# Everything below runs as node: the dev server must be able to write in node_modules
RUN chown node:node /app
USER node

# Copy package files first for better caching
COPY --chown=node:node package*.json ./

# Exact versions from package-lock.json. A failure must stop the build.
RUN npm ci --no-audit --no-fund

# Copy application code (node_modules is excluded by .dockerignore)
COPY --chown=node:node . .

# Expose Vite dev server port
EXPOSE 5173

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -fsS -o /dev/null http://localhost:5173/src/main.tsx || exit 1

# Default command (overridden by docker-compose)
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]