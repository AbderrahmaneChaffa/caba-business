<#
.SYNOPSIS
    Development environment management script for Caba Business
.DESCRIPTION
    Provides commands to start, stop, rebuild, and inspect the Docker development environment.
.NOTES
    Author: Caba Business Team
    Version: 1.0
#>

param(
    [Parameter(Mandatory=$false)]
    [ValidateSet('up', 'down', 'restart', 'rebuild', 'logs', 'status', 'shell', 'db-shell', 'redis-shell', 'test', 'lint', 'format')]
    [string]$Command = 'up',

    [Parameter(Mandatory=$false)]
    [string[]]$Services = @(),

    [Parameter(Mandatory=$false)]
    [switch]$Detach,

    [Parameter(Mandatory=$false)]
    [switch]$Build,

    [Parameter(Mandatory=$false)]
    [switch]$NoCache,

    [Parameter(Mandatory=$false)]
    [switch]$Follow
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Definition | Split-Path -Parent
$ComposeFile = Join-Path $ProjectRoot 'docker-compose.yml'
$EnvFile = Join-Path $ProjectRoot '.env'

function Write-Header {
    param([string]$Message)
    Write-Host "`n=== $Message ===" -ForegroundColor Cyan
}

function Write-Success {
    param([string]$Message)
    Write-Host "OK $Message" -ForegroundColor Green
}

function Write-Error {
    param([string]$Message)
    Write-Host "ERR $Message" -ForegroundColor Red
}

function Write-Warning {
    param([string]$Message)
    Write-Host "WARN $Message" -ForegroundColor Yellow
}

function Check-Prerequisites {
    Write-Header "Checking Prerequisites"

    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Error "Docker is not installed or not in PATH"
        exit 1
    }
    Write-Success "Docker: $(docker --version)"

    try {
        $ver = docker compose version
        Write-Success "Docker Compose: $ver"
    } catch {
        Write-Error "Docker Compose V2 is not available. Please update Docker Desktop."
        exit 1
    }

    if (-not (Test-Path $EnvFile)) {
        Write-Warning ".env file not found. Copying from .env.example..."
        Copy-Item (Join-Path $ProjectRoot '.env.example') $EnvFile
        Write-Warning "Please edit .env file with your configuration before continuing!"
    } else {
        Write-Success ".env file found"
    }

    try {
        docker info | Out-Null
        Write-Success "Docker daemon is running"
    } catch {
        Write-Error "Docker daemon is not running. Please start Docker Desktop."
        exit 1
    }
}

function Docker-Compose {
    param([string[]]$Args)
    $cmdLine = "docker compose -f `"$ComposeFile`" " + ($Args -join ' ')
    Invoke-Expression $cmdLine
}

function Start-Services {
    param([string[]]$Services, [switch]$Detach, [switch]$Build, [switch]$NoCache)

    Write-Header "Starting Services"

    $args = @('up')
    if ($Detach) { $args += '-d' }
    if ($Build) { $args += '--build' }
    if ($NoCache) { $args += '--no-cache' }
    if ($Services.Count -gt 0) { $args += $Services }

    Docker-Compose $args

    if ($Detach) {
        Write-Success "Services started in background"
        Show-Status
    }
}

function Stop-Services {
    param([string[]]$Services)

    Write-Header "Stopping Services"

    $args = @('down')
    if ($Services.Count -gt 0) { $args += $Services }

    Docker-Compose $args
    Write-Success "Services stopped"
}

function Restart-Services {
    param([string[]]$Services)

    Write-Header "Restarting Services"
    Stop-Services -Services $Services
    Start-Services -Services $Services -Detach
}

function Rebuild-Services {
    param([string[]]$Services, [switch]$NoCache)

    Write-Header "Rebuilding Services"

    $args = @('build')
    if ($NoCache) { $args += '--no-cache' }
    if ($Services.Count -gt 0) { $args += $Services }

    Docker-Compose $args
    Write-Success "Services rebuilt"

    if ($PSBoundParameters.ContainsKey('Services') -and $Services.Count -gt 0) {
        Restart-Services -Services $Services
    } else {
        Restart-Services
    }
}

function Show-Logs {
    param([string[]]$Services, [switch]$Follow)

    Write-Header "Showing Logs"

    $args = @('logs')
    if ($Follow) { $args += '-f' }
    if ($Services.Count -gt 0) { $args += $Services } else { $args += '--tail=100' }

    Docker-Compose $args
}

function Show-Status {
    Write-Header "Service Status"
    Docker-Compose @('ps', '-a')

    Write-Host "`n=== Health Checks ===" -ForegroundColor Cyan
    $services = @('postgres', 'redis', 'php-fpm', 'nginx', 'vite')
    foreach ($svc in $services) {
        $health = docker inspect --format='{{.State.Health.Status}}' "caba-$svc" 2>$null
        if ($health) {
            $color = switch ($health) {
                'healthy' { 'Green' }
                'unhealthy' { 'Red' }
                'starting' { 'Yellow' }
                default { 'Gray' }
            }
            Write-Host ("{0}: " -f $svc) -NoNewline
            Write-Host $health -ForegroundColor $color
        }
    }
}

function Open-Shell {
    param([string]$Service = 'php-fpm')

    Write-Header "Opening shell in $Service"
    docker exec -it "caba-$Service" /bin/bash
}

function Open-DBShell {
    Write-Header "Opening PostgreSQL shell"
    docker exec -it caba-postgres psql -U caba -d caba
}

function Open-RedisShell {
    Write-Header "Opening Redis shell"
    docker exec -it caba-redis redis-cli -a $env:REDIS_PASSWORD
}

function Run-Tests {
    Write-Header "Running Tests"

    Write-Host "`n=== Backend Tests ===" -ForegroundColor Cyan
    docker exec caba-php-fpm php artisan test --parallel

    Write-Host "`n=== Frontend Tests ===" -ForegroundColor Cyan
    docker exec caba-vite npm run test:coverage
}

function Run-Lint {
    Write-Header "Running Linting"

    Write-Host "`n=== Backend (Pint) ===" -ForegroundColor Cyan
    docker exec caba-php-fpm ./vendor/bin/pint --test

    Write-Host "`n=== Frontend (ESLint) ===" -ForegroundColor Cyan
    docker exec caba-vite npm run lint
}

function Run-Format {
    Write-Header "Formatting Code"

    Write-Host "`n=== Backend (Pint) ===" -ForegroundColor Cyan
    docker exec caba-php-fpm ./vendor/bin/pint

    Write-Host "`n=== Frontend (Prettier) ===" -ForegroundColor Cyan
    docker exec caba-vite npm run format
}

function Show-Help {
    Write-Host "Usage: .\dev.ps1 <command> [options]"
    Write-Host ""
    Write-Host "Commands:"
    Write-Host "  up           Start services (default)"
    Write-Host "  down         Stop services"
    Write-Host "  restart      Restart services"
    Write-Host "  rebuild      Rebuild and restart services"
    Write-Host "  logs         Show service logs"
    Write-Host "  status       Show service status and health"
    Write-Host "  shell        Open shell in service (default: php-fpm)"
    Write-Host "  db-shell     Open PostgreSQL shell"
    Write-Host "  redis-shell  Open Redis shell"
    Write-Host "  test         Run backend and frontend tests"
    Write-Host "  lint         Run linting (Pint + ESLint)"
    Write-Host "  format       Format code (Pint + Prettier)"
    Write-Host ""
    Write-Host "Options:"
    Write-Host "  -Services <names>   Specific services to target"
    Write-Host "  -Detach             Run in background (for up)"
    Write-Host "  -Build              Build images before starting"
    Write-Host "  -NoCache            Build without cache"
    Write-Host "  -Follow             Follow log output"
    Write-Host ""
    Write-Host "Examples:"
    Write-Host "  .\dev.ps1 up -Detach"
    Write-Host "  .\dev.ps1 logs -Follow -Services php-fpm"
    Write-Host "  .\dev.ps1 rebuild -Services php-fpm,vite -NoCache"
    Write-Host "  .\dev.ps1 shell -Services php-fpm"
}

# Main execution
try {
    Check-Prerequisites

    switch ($Command) {
        'up' { Start-Services -Services $Services -Detach:$Detach -Build:$Build -NoCache:$NoCache }
        'down' { Stop-Services -Services $Services }
        'restart' { Restart-Services -Services $Services }
        'rebuild' { Rebuild-Services -Services $Services -NoCache:$NoCache }
        'logs' { Show-Logs -Services $Services -Follow:$Follow }
        'status' { Show-Status }
        'shell' { Open-Shell -Service (if ($Services.Count -gt 0) { $Services[0] } else { 'php-fpm' }) }
        'db-shell' { Open-DBShell }
        'redis-shell' { Open-RedisShell }
        'test' { Run-Tests }
        'lint' { Run-Lint }
        'format' { Run-Format }
        default {
            Write-Error "Unknown command: $Command"
            Show-Help
            exit 1
        }
    }
} catch {
    Write-Error "Error: $_"
    exit 1
}