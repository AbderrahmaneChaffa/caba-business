# Caba Business - Local Development Setup Guide

**Version:** 1.0  
**Date:** December 8, 2026  
**Environment:** Docker-based Development

---

## 1. Prerequisites

### 1.1 Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| **Docker Desktop** | 29.0+ | Container runtime |
| **Docker Compose** | v5.0+ | Multi-container orchestration |
| **Git** | 2.40+ | Version control |
| **VS Code** | Latest | IDE (recommended) |
| **Node.js** | 20+ | Local development tools (optional) |

### 1.2 Docker Desktop Configuration

1. **Enable WSL 2 Backend** (Windows):
   - Settings → General → Use the WSL 2 based engine
   - Restart Docker Desktop

2. **Resource Allocation** (Recommended):
   - CPU: 4+ cores
   - Memory: 8 GB+
   - Disk: 50 GB+

3. **File Sharing**:
   - Settings → Resources → File Sharing
   - Add `D:\Perso - Projects\caba-business`

---

## 2. Project Setup

### 2.1 Clone Repository

```powershell
cd D:\Perso - Projects
git clone <repository-url> caba-business
cd caba-business
```

### 2.2 Environment Configuration

```powershell
# Creates .env and backend/.env from the templates, with random passwords and APP_KEY.
# Never overwrites an existing file.
powershell -ExecutionPolicy Bypass -File scripts\init-env.ps1
```

`.env` is read by Docker Compose, `backend/.env` by Laravel. `DB_PASSWORD` and `REDIS_PASSWORD`
must be identical in both. Neither file is ever committed.

`NVIDIA_API_KEY` stays empty until you own a real key: the AI functions then show « Bientôt disponible »
and nothing is sent. Never write a sample value there.

### 2.3 First Start

```powershell
docker compose up -d --build
docker compose ps -a      # caba-composer must be "Exited (0)", every other service "healthy"
docker compose exec php-fpm php artisan migrate --seed
```

PHP dependencies live in the `backend_vendor` Docker volume, not in `backend/vendor`.
After a change of `composer.lock`:

```powershell
docker compose run --rm composer
docker compose restart php-fpm queue-worker scheduler   # they keep the old code in memory
```

After a change of `package-lock.json`: `docker compose exec vite npm ci`.

---

## 3. Docker Commands

### 3.1 Using Management Scripts (Recommended)

```powershell
# Start all services in background
.\scripts\dev.ps1 up -Detach

# Start with rebuild
.\scripts\dev.ps1 up -Detach -Build

# Show logs (follow)
.\scripts\dev.ps1 logs -Follow

# Show specific service logs
.\scripts\dev.ps1 logs -Services php-fpm,vite

# Check status
.\scripts\dev.ps1 status

# Open shell in PHP container
.\scripts\dev.ps1 shell -Services php-fpm

# Open database shell
.\scripts\dev.ps1 db-shell

# Open Redis shell
.\scripts\dev.ps1 redis-shell

# Run tests
.\scripts\dev.ps1 test

# Run linting
.\scripts\dev.ps1 lint

# Format code
.\scripts\dev.ps1 format

# Stop services
.\scripts\dev.ps1 down

# Rebuild specific service
.\scripts\dev.ps1 rebuild -Services php-fpm,vite -NoCache
```

### 3.2 Using Docker Compose Directly

```powershell
# Start services
docker compose up -d

# Start with build
docker compose up -d --build

# View logs
docker compose logs -f

# View specific service logs
docker compose logs -f php-fpm

# Check status
docker compose ps

# Execute commands in containers
docker compose exec php-fpm php artisan migrate
docker compose exec php-fpm php artisan test
docker compose exec vite npm run test

# Stop services
docker compose down

# NEVER add -v to "down": it deletes the database and Redis volumes

# Rebuild specific service
docker compose build --no-cache php-fpm
docker compose up -d php-fpm
```

---

## 4. Service Access

| Service | URL | Credentials |
|---------|-----|-------------|
| **Application (compiled version, with the API)** | http://localhost | - |
| **Frontend in development (Vite, live sources)** | http://localhost:5173 | - |
| **Backend API** | http://localhost/api/v1 | - |
| **PostgreSQL** | 127.0.0.1:5432 | Database `caba`, user `caba`, `DB_PASSWORD` in the root `.env` |
| **Redis** | localhost:6380 | Pass: from .env |
| **Mailpit (only if `backend/.env` points to it)** | http://localhost:8025 | - |

`http://localhost` serves `frontend/dist`: a source change appears there only after a build.

```powershell
docker compose exec vite npm run build
```

An open tab then switches to the new version at the next page change (at most one check every
30 seconds). The version number is at the bottom of the menu. If an old version persists,
press Ctrl+F5.

### 4.1 Database Connection

```powershell
docker exec -it caba-postgres psql -U caba -d caba
```

DBeaver, pgAdmin, backup and test restore: see [docs/ACCES_BASE_DE_DONNEES.md](docs/ACCES_BASE_DE_DONNEES.md).

### 4.2 Redis Connection

```powershell
# Using redis-cli (if installed locally)
redis-cli -h localhost -p 6380 -a your_redis_password

# Using Docker
docker exec -it caba-redis redis-cli -a your_redis_password
```

### 4.3 Outgoing E-mail

The `MAIL_*` settings live only in `backend/.env`. Docker Compose does not override them.

| | Real provider (example: Gmail) | Mailpit (nothing leaves this PC) |
|---|---|---|
| `MAIL_MAILER` | `smtp` | `smtp` |
| `MAIL_HOST` | `smtp.gmail.com` | `mailpit` |
| `MAIL_PORT` | `465` | `1025` |
| `MAIL_ENCRYPTION` | `ssl` (`tls` with port 587) | empty |
| `MAIL_USERNAME` | full address | empty |
| `MAIL_PASSWORD` | app password, **in double quotes** | empty |

Without the quotes, a password containing spaces makes the whole file unreadable and the API answers 500.

After any change in `backend/.env`:

```powershell
docker compose up -d --force-recreate php-fpm queue-worker scheduler
```

E-mails are sent by the queue worker. A registration therefore succeeds even when the SMTP server is
down: the worker logs the error and retries after 30 s, 2 min and 10 min, then stores the job in `failed_jobs`.

```powershell
docker compose logs --tail=20 queue-worker                       # DONE or FAIL for each e-mail
docker compose exec php-fpm php artisan queue:failed             # e-mails given up
docker compose exec php-fpm php artisan queue:retry all          # send them again
```

---

## 5. Development Workflow

### 5.1 Backend Development (Laravel)

```powershell
# Run migrations
docker compose exec php-fpm php artisan migrate

# Create migration
docker compose exec php-fpm php artisan make:migration create_trips_table

# Create model
docker compose exec php-fpm php artisan make:model Trip -mcr

# Run tests: section 7.1, never in this container

# Clear caches
docker compose exec php-fpm php artisan optimize:clear

# Queue worker (for testing jobs)
docker compose exec php-fpm php artisan queue:work --once
```

### 5.2 Frontend Development (React + Vite)

```powershell
# Install dependencies
docker compose exec vite npm install

# Run dev server (already running on port 5173)
# Access at http://localhost:5173

# Run tests
docker compose exec vite npm run test

# Run tests with UI
docker compose exec vite npm run test:ui

# Type check
docker compose exec vite npx tsc --noEmit

# Lint
docker compose exec vite npm run lint

# Format
docker compose exec vite npm run format

# Build for production
docker compose exec vite npm run build
```

### 5.3 Database Operations

```powershell
# Apply new migrations (keeps existing data)
docker compose exec php-fpm php artisan migrate

# NEVER run migrate:fresh or db:wipe here: both erase the whole database

# Once, after upgrading to 0.12.0: puts purchases received earlier into stock. Safe to run again.
docker compose exec php-fpm php artisan stock:receive-past

# Create seeder
docker compose exec php-fpm php artisan make:seeder TripSeeder

# Backup and test restore: docs/ACCES_BASE_DE_DONNEES.md
```

### 5.4 Demo Accounts

```bash
# Caba Store Oran, a full fictional company: eleven months of trips, purchases, stock, sales and online orders.
# Lives in its own workspace, never changes another one. See docs/DEMONSTRATION.md
docker compose exec php-fpm php artisan demo:install
```

A smaller workspace, used by the automated browser journeys:

```bash
# Creates or completes the demo workspace. Safe to run again: nothing is duplicated or replaced.
docker compose exec php-fpm php artisan demo:setup

# Generates new passwords and closes the open sessions of these accounts
docker compose exec php-fpm php artisan demo:setup --reset-passwords
```

- One account per role: `owner`, `admin`, `manager`, `staff`, `accountant`, all `@demo.caba.test`.
- `superadmin@demo.caba.test` administers the platform and belongs to no workspace. Eight empty fictional companies give it something to manage.
- At first login it must turn on two-factor authentication. Without a phone, `docker compose exec php-fpm php artisan demo:code` prints the current code. `--reset-passwords` also resets it.
- Passwords are random and written only to `backend/storage/app/demo/comptes-demo.txt`, which Git ignores.
- The data is fictional and lives in its own workspace, "Caba Démo (données fictives)".
- It includes an open shop with four listings, at `/market/shops/caba-demo`. Visitors see it once Caba Market is open: Administration > Caba Market > Réglages.
- Both commands refuse to run unless `APP_ENV` is `local`, `testing` or `demo`.
- `.test` addresses receive no e-mail: use `--reset-passwords`, not "Forgot password".

---

## 6. Common Issues & Solutions

### 6.1 Port Conflicts

**Problem:** Ports 80, 5173, 5432, 6380 already in use.

**Solution:**
```powershell
# Check what's using the port
netstat -ano | findstr :5432

# Which program is it? "com.docker.backend" is Docker itself: do not stop it
Get-Process -Id <PID>

# Or change ports in docker-compose.yml
```

### 6.2 Permission Errors (Windows)

**Problem:** Laravel cannot write to storage/cache directories.

**Solution:**
```powershell
# Fix permissions in container
docker compose exec php-fpm chown -R caba:caba /var/www/html/storage /var/www/html/bootstrap/cache
docker compose exec php-fpm chmod -R 775 /var/www/html/storage /var/www/html/bootstrap/cache
```

### 6.3 Database Connection Refused

**Problem:** "SQLSTATE[08006] [7] could not connect to server"

**Solution:**
```powershell
# Check if postgres is healthy
docker compose ps postgres

# Check logs
docker compose logs postgres

# Restart postgres
docker compose restart postgres
```

### 6.4 Redis Connection Refused

**Problem:** "Connection refused [tcp://redis:6379]"

**Solution:**
```powershell
# Check Redis password in .env matches
# Check Redis health
docker compose ps redis

# Restart Redis
docker compose restart redis
```

### 6.4 Frontend Not Loading / Hot Reload Not Working

**Problem:** Vite dev server not accessible or HMR not working.

**Solution:**
```powershell
# Check Vite logs
docker compose logs vite

# Ensure port 5173 is not blocked by firewall
# Check docker-compose.yml Vite command has --host 0.0.0.0

# Restart Vite
docker compose restart vite
```

### 6.5 File Changes Not Reflecting

**Problem:** Code changes not picked up by containers.

**Solution:**
```powershell
# Check Docker Desktop file sharing settings
# Ensure project directory is shared

# Restart Docker Desktop
# Or use: docker compose down && docker compose up -d
```

---

## 7. Testing

### 7.1 Running All Tests

Backend tests run in a separate stack (`docker-compose.test.yml`) with a throwaway PostgreSQL and
Redis. `tests/TestCase.php` refuses any database whose name does not end with `_test`.

```powershell
# Backend tests: everything, then one file
docker compose -f docker-compose.test.yml run --rm backend
docker compose -f docker-compose.test.yml run --rm backend vendor/bin/pest tests/Feature/Auth
docker compose -f docker-compose.test.yml down

# Frontend tests
docker compose exec vite npx vitest run
```

Browser journeys (account, then suppliers, rates and products, on desktop and phone). They create
accounts, so they have no default target: point them at a throwaway stack, never at the development
database. Registration is limited to 5 per minute and the suite uses all 5: wait a minute between runs.

```powershell
cd frontend
$env:E2E_BASE_URL = "http://127.0.0.1:15173"       # address of the throwaway stack
$env:E2E_MAILPIT_URL = "http://127.0.0.1:18025"
$env:E2E_CHANNEL = "msedge"                        # installed browser to use
npm run test:e2e
```

### 7.2 Test Commands Reference

```powershell
# Frontend
npm run test                              # Unit tests
npm run test:ui                           # With UI
npm run test:coverage                     # With coverage
npm run test:watch                        # Watch mode

# E2E (Playwright)
npm run test:e2e                          # All E2E: the SuperAdmin journeys run last, alone
npx playwright test orders.spec.ts        # One file
npx playwright test --ui                  # With UI
npx playwright test --headed              # Headed mode
```

---

## 8. Code Quality

### 8.1 Linting & Formatting

```powershell
# Backend (PHP)
docker compose exec php-fpm ./vendor/bin/pint --test      # Check
docker compose exec php-fpm ./vendor/bin/pint             # Fix

docker compose exec php-fpm ./vendor/bin/phpstan analyse  # Static analysis

# Frontend (TypeScript/React)
docker compose exec vite npm run lint       # Check
docker compose exec vite npm run lint:fix   # Fix
docker compose exec vite npm run format     # Format with Prettier
docker compose exec vite npx tsc --noEmit   # Type check
```

### 8.2 Pre-commit Hooks (Optional)

```powershell
# Install husky
docker compose exec vite npx husky install

# Add pre-commit hook
docker compose exec vite npx husky add .husky/pre-commit "npm run lint:fix && npm run format"
```

---

## 9. Debugging

### 9.1 Xdebug (PHP)

```powershell
# Xdebug is pre-configured in Dockerfile
# Configure VS Code launch.json:

{
  "name": "Listen for Xdebug",
  "type": "php",
  "request": "launch",
  "port": 9003,
  "pathMappings": {
    "/var/www/html": "${workspaceFolder}/backend"
  }
}
```

### 9.2 React DevTools

```powershell
# Install React DevTools browser extension
# Vite dev server runs on http://localhost:5173
```

### 9.3 Database Isolation

PostgreSQL itself hides the rows of other workspaces from the application (row-level security).
In `psql`, the `caba` user owns the tables and sees everything. To see what the application sees:

```sql
begin;
select set_config('app.workspace_id', '<workspace id>', true);
set local role caba_app;
select count(*) from products;
rollback;
```

---

## 10. Useful Aliases

Add to your PowerShell profile (`$PROFILE`):

```powershell
# Caba Business aliases
function caba-up { .\scripts\dev.ps1 up -Detach }
function caba-down { .\scripts\dev.ps1 down }
function caba-logs { .\scripts\dev.ps1 logs -Follow }
function caba-status { .\scripts\dev.ps1 status }
function caba-shell { .\scripts\dev.ps1 shell }
function caba-db { .\scripts\dev.ps1 db-shell }
function caba-test { .\scripts\dev.ps1 test }
function caba-lint { .\scripts\dev.ps1 lint }
function caba-format { .\scripts\dev.ps1 format }

# Quick Docker aliases
function dcu { docker compose up -d }
function dcd { docker compose down }
function dcl { docker compose logs -f }
function dcp { docker compose ps }
function dce { docker compose exec }
```

---

## 11. Production

See [docs/MISE_EN_PRODUCTION.md](docs/MISE_EN_PRODUCTION.md). `docker-compose.yml` is for development only:
its images, passwords and settings must never be exposed on the Internet.

---

## 12. Backup & Restore (Local)

```powershell
# Database: see docs/ACCES_BASE_DE_DONNEES.md
# ("pg_dump > file" changes the encoding in PowerShell, and "psql < file" does not work there)

# Backup files (storage)
tar -czf backups/files-$(Get-Date -Format 'yyyyMMdd').tar.gz backend/storage/app

# Restore files
tar -xzf backups/files-20260115.tar.gz -C backend/storage/app
```

---

## 13. Next Steps

After successful local setup:

1. **Verify Installation:**
   - http://localhost:5173 → Frontend loads
   - http://localhost/api/v1/health → Returns `"status":"ok"`

2. **Run Initial Migration:**
   ```powershell
   docker compose exec php-fpm php artisan migrate --seed
   ```

3. **Create First User:**
   - Visit http://localhost:5173/register
   - Register, then click the link in the verification e-mail (your mailbox, or http://localhost:8025 with Mailpit)

4. **Create Workspace:**
   - Automatic on registration

5. **Explore:**
   - Demo accounts, one per role: section 5.4
   - What each module does and what remains: [PROJECT_STATUS.md](PROJECT_STATUS.md) and [ROADMAP.md](ROADMAP.md)

---

## 14. Support

### Logs Location
- **Backend:** `backend/storage/logs/laravel.log`
- **Frontend:** Browser console + Docker logs
- **Nginx:** `docker compose logs nginx`
- **PHP-FPM:** `docker compose logs php-fpm`

### Useful Commands
```powershell
# View all logs
docker compose logs --tail=100

# Follow specific service
docker compose logs -f php-fpm

# Check resource usage
docker stats
```

---

**Last Updated:** December 28, 2026
**Maintainer:** DevOps Team