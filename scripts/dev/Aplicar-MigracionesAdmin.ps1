# Panel de administración: aplica las migraciones a las bases del docker-compose habitual (volumen existente).
#   - auditoria_cuenta (US35/US36) en ciudadanos y abogados.
#   - Tablas de solicitudes y valoraciones (si faltan), revisión manual de matrículas y moderación (abogados).
# Idempotente: no borra ni modifica filas existentes. Ejecutar una vez antes de reconstruir ciudadanos y abogados.
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$migraciones = @(
    @('abogacia_ciudadanos', 'microservicio-ciudadanos/src/main/resources/db/auditoria-cuenta-us35.sql'),
    @('abogacia_abogados', 'microservicio-abogados/src/main/resources/db/auditoria-cuenta-us35.sql'),
    @('abogacia_abogados', 'microservicio-abogados/src/main/resources/db/esquema-extendido-v1.sql'),
    @('abogacia_abogados', 'microservicio-abogados/src/main/resources/db/solicitudes.sql'),
    @('abogacia_abogados', 'microservicio-abogados/src/main/resources/db/indicadores.sql'),
    @('abogacia_abogados', 'microservicio-abogados/src/main/resources/db/admin-matricula-moderacion.sql')
)
Push-Location $repo
try {
    docker compose up -d postgres | Out-Null
    foreach ($m in $migraciones) {
        $base = $m[0]; $archivo = Join-Path $repo $m[1]
        Get-Content -Raw -Encoding UTF8 $archivo | docker compose exec -T postgres sh -c "psql -q -v ON_ERROR_STOP=1 -U `"`$POSTGRES_USER`" -d $base"
        if ($LASTEXITCODE -ne 0) { throw "Falló $($m[1]) en $base" }
        Write-Host "OK  $base  <-  $($m[1])"
    }
} finally { Pop-Location }
