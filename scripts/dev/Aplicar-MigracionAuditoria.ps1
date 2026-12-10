# US35/US36: crea la tabla auditoria_cuenta en las bases del docker-compose habitual (volumen existente).
# Idempotente: no borra ni modifica filas. Ejecutar una vez antes de reconstruir ciudadanos y abogados.
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
Push-Location $repo
try {
    docker compose up -d postgres | Out-Null
    foreach ($par in @(@('abogacia_ciudadanos', 'microservicio-ciudadanos'), @('abogacia_abogados', 'microservicio-abogados'))) {
        $archivo = Join-Path $repo "$($par[1])/src/main/resources/db/auditoria-cuenta-us35.sql"
        Get-Content -Raw $archivo | docker compose exec -T postgres sh -c "psql -q -U `"`$POSTGRES_USER`" -d $($par[0])"
        if ($LASTEXITCODE -ne 0) { throw "Falló la migración en $($par[0])" }
        Write-Host "auditoria_cuenta lista en $($par[0])"
    }
} finally { Pop-Location }
