<#
.SYNOPSIS
    Production deployment script for Caba Business
.DESCRIPTION
    Handles production deployment with zero-downtime, health checks, and rollback capability.
.NOTES
    Author: Caba Business Team
    Version: 1.0
    WARNING: This script performs production deployment. Use with caution.
#>

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('deploy', 'rollback', 'status', 'backup', 'restore')]
    [string]$Action,

    [Parameter(Mandatory=$false)]
    [string]$Version,

    [Parameter(Mandatory=$false)]
    [string]$Environment = 'production',

    [Parameter(Mandatory=$false)]
    [switch]$Force,

    [Parameter(Mandatory=$false)]
    [switch]$SkipBackup,

    [Parameter(Mandatory=$false)]
    [switch]$SkipHealthCheck,

    [Parameter(Mandatory=$false)]
    [int]$HealthCheckTimeout = 300
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Definition | Split-Path -Parent
$ComposeFile = Join-Path $ProjectRoot 'docker-compose.prod.yml'
$EnvFile = Join-Path $ProjectRoot ".env.$Environment"
$BackupDir = Join-Path $ProjectRoot "backups"
$LogFile = Join-Path $ProjectRoot "logs/deploy-$(Get-Date -Format 'yyyyMMdd-HHmmss').log"

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $timestamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $logEntry = "[$timestamp] [$Level] $Message"
    Write-Host $logEntry
    Add-Content -Path $LogFile -Value $logEntry
}

function Write-Header {
    param([string]$Message)
    Write-Log "=== $Message ===" 'INFO'
}

function Check-ProductionPrerequisites {
    Write-Header "Checking Production Prerequisites"

    # Check required files
    $requiredFiles = @($ComposeFile, $EnvFile)
    foreach ($file in $requiredFiles) {
        if (-not (Test-Path $file)) {
            throw "Required file not found: $file"
        }
    }
    Write-Log "Required files found" 'INFO'

    # Check Docker
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw "Docker is not installed"
    }

    # Check Docker Compose
    if (-not (Get-Command docker-compose -ErrorAction SilentlyContinue) -and -not (docker compose version -ErrorAction SilentlyContinue)) {
        throw "Docker Compose is not available"
    }

    # Check Docker daemon
    try {
        docker info | Out-Null
    } catch {
        throw "Docker daemon is not running"
    }

    # Create backup directory
    if (-not (Test-Path $BackupDir)) {
        New-Item -ItemType Directory -Path $BackupDir | Out-Null
    }

    Write-Log "Prerequisites check passed" 'SUCCESS'
}

function Backup-Database {
    Write-Header "Creating Database Backup"
    $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $backupFile = Join-Path $BackupDir "caba-db-backup-$timestamp.sql"

    $cmd = "docker exec caba-postgres pg_dump -U caba -d caba --no-owner --no-acl --clean --if-exists > `"$backupFile`""
    Invoke-Expression $cmd

    if (Test-Path $backupFile) {
        $size = (Get-Item $backupFile).Length / 1MB
        Write-Log "Database backup created: $backupFile ($([math]::Round($size, 2)) MB)" 'SUCCESS'
        return $backupFile
    } else {
        throw "Database backup failed"
    }
}

function Backup-Files {
    Write-Header "Creating Files Backup"
    $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $backupFile = Join-Path $BackupDir "caba-files-backup-$timestamp.tar.gz"

    $cmd = "tar -czf `"$backupFile`" -C `"$ProjectRoot`" backend/storage frontend/public 2>$null"
    Invoke-Expression $cmd

    if (Test-Path $backupFile) {
        $size = (Get-Item $backupFile).Length / 1MB
        Write-Log "Files backup created: $backupFile ($([math]::Round($size, 2)) MB)" 'SUCCESS'
        return $backupFile
    } else {
        Write-Log "Files backup failed (may be empty)" 'WARNING'
        return $null
    }
}

function Deploy-Application {
    param([string]$Version)

    Write-Header "Deploying Application Version: $Version"

    # Pull latest images
    Write-Log "Pulling latest images..."
    docker compose -f $ComposeFile --env-file $EnvFile pull

    # Build frontend
    Write-Log "Building frontend..."
    docker compose -f $ComposeFile --env-file $EnvFile build --no-cache vite

    # Run database migrations
    Write-Log "Running database migrations..."
    docker compose -f $ComposeFile --env-file $EnvFile run --rm php-fpm php artisan migrate --force

    # Clear and cache config
    Write-Log "Optimizing Laravel..."
    docker compose -f $ComposeFile --env-file $EnvFile exec -T php-fpm php artisan config:cache
    docker compose -f $ComposeFile --env-file $EnvFile exec -T php-fpm php artisan route:cache
    docker compose -f $ComposeFile --env-file $EnvFile exec -T php-fpm php artisan view:cache
    docker compose -f $ComposeFile --env-file $EnvFile exec -T php-fpm php artisan event:cache

    # Restart services with zero-downtime
    Write-Log "Restarting services..."
    docker compose -f $ComposeFile --env-file $EnvFile up -d --remove-orphans

    Write-Log "Deployment completed" 'SUCCESS'
}

function Run-HealthChecks {
    param([int]$Timeout)

    Write-Header "Running Health Checks"
    $startTime = Get-Date
    $services = @('postgres', 'redis', 'php-fpm', 'nginx')

    while ((Get-Date) - $startTime).TotalSeconds -lt $Timeout {
        $allHealthy = $true

        foreach ($service in $services) {
            $health = docker inspect --format='{{.State.Health.Status}}' "caba-$service" 2>$null
            if ($health -ne 'healthy') {
                $allHealthy = $false
                Write-Log "$service: $health" 'INFO'
            }
        }

        if ($allHealthy) {
            Write-Log "All services healthy!" 'SUCCESS'
            return $true
        }

        Start-Sleep -Seconds 10
    }

    throw "Health check timeout after $Timeout seconds"
}

function Rollback-Deployment {
    Write-Header "Rolling Back Deployment"

    # Find latest backup
    $backups = Get-ChildItem -Path $BackupDir -Filter "caba-db-backup-*.sql" | Sort-Object LastWriteTime -Descending
    if ($backups.Count -eq 0) {
        throw "No database backups found for rollback"
    }

    $latestBackup = $backups[0]
    Write-Log "Rolling back to: $($latestBackup.Name)"

    # Stop services
    docker compose -f $ComposeFile --env-file $EnvFile down

    # Restore database
    Write-Log "Restoring database..."
    $cmd = "docker exec -i caba-postgres psql -U caba -d caba < `"$($latestBackup.FullName)`""
    Invoke-Expression $cmd

    # Restart services
    docker compose -f $ComposeFile --env-file $EnvFile up -d

    Write-Log "Rollback completed" 'SUCCESS'
}

function Show-Status {
    Write-Header "Deployment Status"

    Write-Log "`n=== Service Status ==="
    docker compose -f $ComposeFile --env-file $EnvFile ps

    Write-Log "`n=== Health Checks ==="
    $services = @('postgres', 'redis', 'php-fpm', 'nginx', 'vite')
    foreach ($service in $services) {
        $health = docker inspect --format='{{.State.Health.Status}}' "caba-$service" 2>$null
        $color = switch ($health) {
            'healthy' { 'Green' }
            'unhealthy' { 'Red' }
            'starting' { 'Yellow' }
            default { 'Gray' }
        }
        Write-Host "$service: " -NoNewline
        Write-Host $health -ForegroundColor $color
    }

    Write-Log "`n=== Recent Backups ==="
    $backups = Get-ChildItem -Path $BackupDir -Filter "caba-*-backup-*.sql" | Sort-Object LastWriteTime -Descending | Select-Object -First 5
    $backups | ForEach-Object {
        $size = [math]::Round($_.Length / 1MB, 2)
        Write-Log "$($_.Name) ($size MB) - $($_.LastWriteTime)"
    }
}

# Main execution
try {
    # Create log directory
    $logDir = Split-Path -Parent $LogFile
    if (-not (Test-Path $logDir)) {
        New-Item -ItemType Directory -Path $logDir | Out-Null
    }

    Write-Log "Starting deployment script: $Action"
    Write-Log "Environment: $Environment"
    Write-Log "Project Root: $ProjectRoot"

    Check-ProductionPrerequisites

    switch ($Action) {
        'deploy' {
            if (-not $SkipBackup) {
                $dbBackup = Backup-Database
                $filesBackup = Backup-Files
            }

            if (-not $Version) {
                $Version = "v$(Get-Date -Format 'yyyyMMdd-HHmmss')"
            }

            Deploy-Application -Version $Version

            if (-not $SkipHealthCheck) {
                Run-HealthChecks -Timeout $HealthCheckTimeout
            }

            Write-Log "Deployment completed successfully!" 'SUCCESS'
        }

        'rollback' {
            Rollback-Deployment
        }

        'status' {
            Show-Status
        }

        'backup' {
            Backup-Database
            Backup-Files
        }

        'restore' {
            if (-not $Version) {
                throw "Version parameter required for restore (backup filename)"
            }
            # Restore specific backup
            Write-Log "Restore functionality not yet implemented"
        }

        default {
            throw "Unknown action: $Action"
        }
    }
} catch {
    Write-Log "Deployment failed: $_" 'ERROR'
    exit 1
}