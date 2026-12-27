<#
.SYNOPSIS
    Cree .env et backend/.env a partir des modeles, avec des secrets aleatoires.
.DESCRIPTION
    A lancer une fois apres un clone. Un fichier existant n'est jamais modifie :
    si un seul des deux existe, le script s'arrete, car les mots de passe doivent etre identiques.
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$targets = @("$root\.env", "$root\backend\.env")
$existing = @($targets | Where-Object { Test-Path $_ })

if ($existing.Count -eq 2) { Write-Host '.env et backend/.env existent deja : rien a faire.'; exit 0 }
if ($existing.Count -eq 1) { throw "Seul $($existing[0]) existe. Completez l'autre a la main, avec les memes mots de passe." }

function New-RandomBytes([int]$count) {
    $bytes = New-Object byte[] $count
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return ,$bytes
}
function New-Password { [BitConverter]::ToString((New-RandomBytes 24)).Replace('-', '').ToLower() }

$secrets = @{
    DB_PASSWORD    = New-Password
    REDIS_PASSWORD = New-Password
    APP_KEY        = 'base64:' + [Convert]::ToBase64String((New-RandomBytes 32))
}

foreach ($target in $targets) {
    $text = [IO.File]::ReadAllText("$target.example")
    foreach ($name in $secrets.Keys) {
        $value = $secrets[$name]
        $text = [regex]::Replace($text, "(?m)^$name=\r?$", { "$name=$value" })
    }
    [IO.File]::WriteAllText($target, $text, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Cree : $target"
}
