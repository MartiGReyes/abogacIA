<#
.SYNOPSIS
  Despliega abogacIA (sitio público + administración + 3 microservicios) en Azure Container Apps,
  con Azure Database for PostgreSQL Flexible Server y Azure Container Registry.

.DESCRIPTION
  Idempotente: crea lo que falta y actualiza lo existente. Las imágenes se compilan en Azure
  (az acr build), por lo que no hace falta Docker local para compilar.
  Requisitos: Azure CLI (az login hecho) y docker/azure/.env completo. Ver docs/AZURE.md.

.EXAMPLE
  ./scripts/azure/desplegar.ps1                 # todo: infraestructura, base, imágenes y apps
  ./scripts/azure/desplegar.ps1 -SoloAplicaciones # recompila imágenes y actualiza las apps
#>
param(
    [switch]$SoloAplicaciones,
    [switch]$OmitirBase
)
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$envFile = Join-Path $repo 'docker/azure/.env'
if (-not (Test-Path $envFile)) { throw "Falta $envFile. Copiá docker/azure/.env.example y completalo." }

# --- Configuración -------------------------------------------------------------------------
$cfg = @{}
foreach ($linea in Get-Content $envFile) {
    if ($linea -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') { $cfg[$Matches[1]] = $Matches[2].Trim("'`"") }
}
function Valor([string]$clave, [string]$porDefecto) { if ($cfg[$clave]) { return $cfg[$clave] } return $porDefecto }
function Requerir([string[]]$claves) {
    $faltan = $claves | Where-Object { -not $cfg[$_] }
    if ($faltan) { throw "Completá en docker/azure/.env: $($faltan -join ', ')" }
}
Requerir @('AZ_GRUPO','AZ_REGION','AZ_ACR','AZ_POSTGRES','DB_USERNAME','DB_PASSWORD','JWT_SECRET','INTERNAL_USERNAME','INTERNAL_PASSWORD','ADMIN_MAIL','ADMIN_PASSWORD_HASH')

$rg = $cfg.AZ_GRUPO; $region = $cfg.AZ_REGION; $acr = $cfg.AZ_ACR; $pg = $cfg.AZ_POSTGRES
$entorno = 'abogacia-env'
$tag = (git -C $repo rev-parse --short HEAD 2>$null); if (-not $tag) { $tag = Get-Date -Format 'yyyyMMddHHmm' }
if (git -C $repo status --porcelain 2>$null) { $tag = "$tag-local$(Get-Date -Format 'HHmm')" }

function Az { $salida = & az @args; if ($LASTEXITCODE -ne 0) { throw "Falló: az $($args -join ' ')" }; return $salida }
function Existe { & az @args --only-show-errors -o none 2>$null; return $LASTEXITCODE -eq 0 }
function Paso([string]$texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }

Paso 'Comprobando Azure CLI y suscripción'
Az account show --query '{suscripcion:name, usuario:user.name}' -o table
Az extension add --name containerapp --upgrade --only-show-errors | Out-Null
foreach ($p in 'Microsoft.App','Microsoft.OperationalInsights','Microsoft.ContainerRegistry','Microsoft.DBforPostgreSQL') {
    Az provider register --namespace $p --only-show-errors | Out-Null
}

# --- Infraestructura ---------------------------------------------------------------------------
if (-not $SoloAplicaciones) {
    Paso "Grupo de recursos $rg ($region)"
    Az group create -n $rg -l $region -o none

    Paso "Container Registry $acr"
    if (-not (Existe acr show -n $acr -g $rg)) { Az acr create -n $acr -g $rg --sku Basic --admin-enabled true -o none }

    Paso "PostgreSQL Flexible Server $pg (Burstable B1ms, PostgreSQL 17)"
    if (-not (Existe postgres flexible-server show -n $pg -g $rg)) {
        Az postgres flexible-server create -n $pg -g $rg -l $region --tier Burstable --sku-name Standard_B1ms `
            --storage-size 32 --version 17 --admin-user $cfg.DB_USERNAME --admin-password $cfg.DB_PASSWORD `
            --public-access 0.0.0.0 --yes -o none
    }
    foreach ($db in 'abogacia_ciudadanos','abogacia_abogados') {
        if (-not (Existe postgres flexible-server db show -g $rg -s $pg -d $db)) { Az postgres flexible-server db create -g $rg -s $pg -d $db -o none }
    }

    Paso "Entorno de Container Apps $entorno"
    if (-not (Existe containerapp env show -n $entorno -g $rg)) { Az containerapp env create -n $entorno -g $rg -l $region -o none }
}

$pgHost = Az postgres flexible-server show -n $pg -g $rg --query fullyQualifiedDomainName -o tsv
$dominio = Az containerapp env show -n $entorno -g $rg --query properties.defaultDomain -o tsv
$urlSitio = "https://abogacia-web.$dominio"
$urlAdmin = "https://abogacia-admin.$dominio"
$interno = { param($app) "https://$app.internal.$dominio" }

# --- Esquema de la base -------------------------------------------------------------------------
function Ejecutar-Sql([string]$base, [string]$archivo) {
    $conexion = "host=$pgHost port=5432 dbname=$base user=$($cfg.DB_USERNAME) sslmode=require"
    $env:PGPASSWORD = $cfg.DB_PASSWORD
    try {
        if (Get-Command psql -ErrorAction SilentlyContinue) {
            & psql $conexion -v ON_ERROR_STOP=1 -q -f (Join-Path $repo $archivo)
        } else {
            & docker run --rm -e PGPASSWORD -v "${repo}:/repo:ro" postgres:17 psql $conexion -v ON_ERROR_STOP=1 -q -f "/repo/$archivo"
        }
        if ($LASTEXITCODE -ne 0) { throw "Falló $archivo en $base" }
    } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
}
function Consultar-Sql([string]$base, [string]$sql) {
    $conexion = "host=$pgHost port=5432 dbname=$base user=$($cfg.DB_USERNAME) sslmode=require"
    $env:PGPASSWORD = $cfg.DB_PASSWORD
    try {
        if (Get-Command psql -ErrorAction SilentlyContinue) { return (& psql $conexion -tAc $sql) }
        return (& docker run --rm -e PGPASSWORD postgres:17 psql $conexion -tAc $sql)
    } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
}

if (-not $SoloAplicaciones -and -not $OmitirBase) {
    Paso 'Esquema de base de datos (solo crea lo que falta; conserva los datos)'
    $miIp = (Invoke-RestMethod -Uri 'https://api.ipify.org')
    Az postgres flexible-server firewall-rule create -g $rg -n $pg --rule-name despliegue-local --start-ip-address $miIp --end-ip-address $miIp -o none
    try {
        $esquemas = @(
            @{ base = 'abogacia_ciudadanos'; tabla = 'ciudadano'; inicial = 'docker/postgres/ciudadanos-base.sql'
               migraciones = @('microservicio-ciudadanos/src/main/resources/db/cambio-correo-us07.sql', 'microservicio-ciudadanos/src/main/resources/db/auditoria-cuenta-us35.sql') },
            @{ base = 'abogacia_abogados'; tabla = 'abogados_registrados'; inicial = 'docker/postgres/abogados-base.sql'
               migraciones = @('microservicio-abogados/src/main/resources/db/cambio-correo-us07.sql', 'microservicio-abogados/src/main/resources/db/auditoria-cuenta-us35.sql',
                               'microservicio-abogados/src/main/resources/db/esquema-extendido-v1.sql', 'microservicio-abogados/src/main/resources/db/solicitudes.sql',
                               'microservicio-abogados/src/main/resources/db/indicadores.sql', 'microservicio-abogados/src/main/resources/db/admin-matricula-moderacion.sql') }
        )
        foreach ($e in $esquemas) {
            $existe = Consultar-Sql $e.base "select to_regclass('public.$($e.tabla)') is not null"
            if ("$existe".Trim() -ne 't') { Write-Host "  $($e.base): esquema inicial"; Ejecutar-Sql $e.base $e.inicial }
            foreach ($m in $e.migraciones) { Write-Host "  $($e.base): $m"; Ejecutar-Sql $e.base $m }
        }
    } finally {
        Az postgres flexible-server firewall-rule delete -g $rg -n $pg --rule-name despliegue-local --yes -o none
    }
}

# --- Imágenes (compiladas en Azure) -------------------------------------------------------------
Paso "Compilando imágenes en $acr con la etiqueta $tag"
Push-Location $repo
try {
    foreach ($m in 'ciudadanos','abogados','autenticacion') {
        Az acr build -r $acr -t "abogacia-${m}:$tag" -f "microservicio-$m/Dockerfile" "microservicio-$m" --no-logs -o none
    }
    Az acr build -r $acr -t "abogacia-web:$tag" -f docker/azure/frontend.Dockerfile --build-arg "VITE_ADMIN_APP_URL=$urlAdmin" . --no-logs -o none
    Az acr build -r $acr -t "abogacia-admin:$tag" -f docker/azure/admin.Dockerfile --build-arg "VITE_PUBLIC_APP_URL=$urlSitio/" . --no-logs -o none
} finally { Pop-Location }

# --- Aplicaciones -------------------------------------------------------------------------------
$registro = "$acr.azurecr.io"
$acrClave = Az acr credential show -n $acr --query 'passwords[0].value' -o tsv

function Desplegar-App([string]$nombre, [string]$imagen, [int]$puerto, [string]$ingreso, [hashtable]$secretos, [hashtable]$variables, [string]$memoria = '1.0Gi', [string]$cpu = '0.5') {
    $sec = @($secretos.GetEnumerator() | Where-Object { $_.Value } | ForEach-Object { "$($_.Key)=$($_.Value)" })
    $vars = @($variables.GetEnumerator() | Where-Object { "$($_.Value)" -ne '' } | ForEach-Object { "$($_.Key)=$($_.Value)" })
    $vars += @($secretos.GetEnumerator() | Where-Object { $_.Value } | ForEach-Object { "$(($_.Key -replace '-', '_').ToUpper())=secretref:$($_.Key)" })
    $img = "$registro/${imagen}:$tag"
    if (Existe containerapp show -n $nombre -g $rg) {
        Write-Host "  actualizando $nombre"
        if ($sec.Count) { Az containerapp secret set -n $nombre -g $rg --secrets @sec -o none }
        Az containerapp update -n $nombre -g $rg --image $img --set-env-vars @vars -o none
    } else {
        Write-Host "  creando $nombre"
        $extra = @(); if ($sec.Count) { $extra += @('--secrets') + $sec }
        Az containerapp create -n $nombre -g $rg --environment $entorno --image $img `
            --registry-server $registro --registry-username $acr --registry-password $acrClave `
            --target-port $puerto --ingress $ingreso --min-replicas 1 --max-replicas 1 --cpu $cpu --memory $memoria `
            @extra --env-vars @vars -o none
    }
}

$seguro = @{
    SPRING_PROFILES_ACTIVE = 'arranque-seguro'; SPRING_JPA_HIBERNATE_DDL_AUTO = 'validate'; SPRING_SQL_INIT_MODE = 'never'
    ABOGACIA_FRONTEND_URL = $urlSitio; ABOGACIA_CORS_ORIGINS = $urlSitio; ABOGADOS_CORS_ORIGIN = $urlSitio
    INTERNAL_USERNAME = $cfg.INTERNAL_USERNAME; DB_USERNAME = $cfg.DB_USERNAME
    DIDIT_WORKFLOW_ID = $cfg.DIDIT_WORKFLOW_ID; DIDIT_PRIVACY_READY = (Valor 'DIDIT_PRIVACY_READY' 'false')
    DIDIT_NOTICE_VERSION = $cfg.DIDIT_NOTICE_VERSION; DIDIT_DATA_CONTROLLER = $cfg.DIDIT_DATA_CONTROLLER
    DIDIT_PRIVACY_CONTACT = $cfg.DIDIT_PRIVACY_CONTACT; DIDIT_RETENTION_NOTICE = $cfg.DIDIT_RETENTION_NOTICE
    DIDIT_DATA_LOCATION_NOTICE = $cfg.DIDIT_DATA_LOCATION_NOTICE; DIDIT_MODEL_USE_NOTICE = $cfg.DIDIT_MODEL_USE_NOTICE
    ABOGACIA_CORREO_ENABLED = (Valor 'ABOGACIA_CORREO_ENABLED' 'false'); SMTP_HOST = $cfg.SMTP_HOST; SMTP_PORT = $cfg.SMTP_PORT
    SMTP_USERNAME = $cfg.SMTP_USERNAME; SMTP_FROM = $cfg.SMTP_FROM; PADRON_IMPORTAR = 'false'
}
$secretosBack = @{ 'db-password' = $cfg.DB_PASSWORD; 'jwt-secret' = $cfg.JWT_SECRET; 'internal-password' = $cfg.INTERNAL_PASSWORD
                   'didit-api-key' = $cfg.DIDIT_API_KEY; 'smtp-password' = $cfg.SMTP_PASSWORD }

Paso 'Microservicios (ingreso interno: no son accesibles desde Internet)'
Desplegar-App 'abogacia-ciudadanos' 'abogacia-ciudadanos' 8080 'internal' $secretosBack ($seguro + @{
    DB_URL = "jdbc:postgresql://${pgHost}:5432/abogacia_ciudadanos?sslmode=require"
    DIDIT_CALLBACK_URL = "$urlSitio/verificar-identidad-ciudadano" })
Desplegar-App 'abogacia-abogados' 'abogacia-abogados' 8082 'internal' $secretosBack ($seguro + @{
    DB_URL = "jdbc:postgresql://${pgHost}:5432/abogacia_abogados?sslmode=require"
    DIDIT_CALLBACK_URL = "$urlSitio/registro-abogado" })
Desplegar-App 'abogacia-autenticacion' 'abogacia-autenticacion' 8081 'internal' `
    @{ 'jwt-secret' = $cfg.JWT_SECRET; 'internal-password' = $cfg.INTERNAL_PASSWORD; 'admin-password-hash' = $cfg.ADMIN_PASSWORD_HASH } `
    @{ INTERNAL_USERNAME = $cfg.INTERNAL_USERNAME; ADMIN_MAIL = $cfg.ADMIN_MAIL; ABOGACIA_CORS_ORIGINS = $urlSitio
       CIUDADANOS_URL = (& $interno 'abogacia-ciudadanos'); ABOGADOS_URL = (& $interno 'abogacia-abogados') } '0.5Gi' '0.25'

Paso 'Sitio público y administración (ingreso externo, HTTPS)'
$proxies = @{ AUTENTICACION_URL = (& $interno 'abogacia-autenticacion'); CIUDADANOS_URL = (& $interno 'abogacia-ciudadanos'); ABOGADOS_URL = (& $interno 'abogacia-abogados') }
$lexi = if ($cfg.LEXI_WEBHOOK_URL) { $cfg.LEXI_WEBHOOK_URL } else { 'http://127.0.0.1:9/sin-lexi' }
Desplegar-App 'abogacia-web' 'abogacia-web' 80 'external' @{} ($proxies + @{ LEXI_WEBHOOK_URL = $lexi }) '0.5Gi' '0.25'
Desplegar-App 'abogacia-admin' 'abogacia-admin' 80 'external' @{} $proxies '0.5Gi' '0.25'

Paso 'Listo'
Write-Host "Sitio público:   $urlSitio"
Write-Host "Administración:  $urlAdmin/admin/iniciar-sesion"
Write-Host "Logs:            az containerapp logs show -n abogacia-abogados -g $rg --follow"
