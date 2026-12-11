# Despliegue en Azure (cuenta institucional / Azure for Students)

Todo queda preparado para desplegar con un solo script: [scripts/azure/desplegar.ps1](../scripts/azure/desplegar.ps1).
No requiere Docker local para compilar: las imágenes se construyen en Azure (`az acr build`).

## Arquitectura

| Recurso | Servicio de Azure | Acceso |
| --- | --- | --- |
| Sitio público (`abogacia-web`) | Container App, Nginx + React | Externo, HTTPS |
| Administración (`abogacia-admin`) | Container App, Nginx + React (`admin.html`) | Externo, HTTPS, origen propio |
| `abogacia-ciudadanos`, `abogacia-abogados`, `abogacia-autenticacion` | Container Apps (Spring Boot) | **Interno**: solo desde el entorno |
| Bases `abogacia_ciudadanos` y `abogacia_abogados` | PostgreSQL Flexible Server (Burstable B1ms, PG 17) | Solo servicios de Azure; TLS obligatorio |
| Imágenes | Container Registry (Basic) | — |

Los dos frontends reenvían `/api/...` a los microservicios por su dirección interna
(`https://<app>.internal.<dominio>`), así que el navegador nunca habla directo con los backends.
El sitio público **no** expone `/api/admin/*`; esas rutas solo existen en la aplicación de administración.
La autorización sigue en cada backend (JWT firmado con `rol=ADMIN`).

Costo orientativo con el crédito de estudiante (USD 100): PostgreSQL B1ms ≈ USD 13/mes, ACR Basic ≈ USD 5/mes,
Container Apps dentro del cupo gratuito mensual con 1 réplica por app. Conviene **detener el PostgreSQL**
cuando no se usa: `az postgres flexible-server stop -g rg-abogacia -n <servidor>`.

## Pasos

1. **Instalar Azure CLI** (`winget install Microsoft.AzureCLI`) e iniciar sesión con el mail institucional:
   `az login`. Verificar la suscripción con `az account show`.
2. **Configurar**: copiar `docker/azure/.env.example` a `docker/azure/.env` (ignorado por git) y completar.
   - `JWT_SECRET`: `[Convert]::ToBase64String((1..32 | % { [byte](../Get-Random -Max 256) }))`
   - `ADMIN_PASSWORD_HASH`: hash BCrypt de la contraseña del administrador. Con Docker:
     `docker run --rm httpd:2.4-alpine htpasswd -nbBC 12 x 'LaContraseña' | ForEach-Object { $_.Split(':')[1] }`
     (si el hash empieza con `$2y$`, cambiarlo a `$2a$`).
   - `AZ_ACR` y `AZ_POSTGRES` deben ser nombres únicos en todo Azure.
3. **Desplegar**: `./scripts/azure/desplegar.ps1`. Al terminar muestra las URLs del sitio y del panel.
   El primer despliegue tarda ~15–20 minutos (servidor PostgreSQL + 5 imágenes).
4. **Actualizar después de cambios de código**: `./scripts/azure/desplegar.ps1 -SoloAplicaciones`
   (recompila las imágenes con la etiqueta del commit y actualiza las apps, sin tocar la base).

El script es idempotente: crea lo que falta y actualiza lo que existe. Para el esquema, crea las tablas
solo si la base está vacía y siempre aplica las migraciones idempotentes: US07, auditoría, tablas de solicitudes y valoraciones, revisión de matrículas y moderación.
Abre temporalmente el firewall del PostgreSQL a la IP local para eso y lo cierra al terminar.

## Datos y servicios opcionales

- **Migrar datos locales**: `docker compose exec postgres pg_dump -U postgres -d abogacia_abogados --data-only`
  y restaurar con `psql` contra el servidor de Azure (`sslmode=require`). Hacerlo antes de abrir el sitio.
- **Padrón**: no se monta el Excel. Cargarlo desde el panel → *Padrón profesional* (US38).
- **Didit**: completar `DIDIT_*`. Los callbacks se configuran solos con la URL pública
  (`/verificar-identidad-ciudadano` y `/registro-abogado`); registrar esa URL también en el panel de Didit.
- **Correo**: `ABOGACIA_CORREO_ENABLED=true` y datos SMTP (ver INTEGRACION-GMAIL-ABOGACIA.md).
- **Fotos de perfil de abogados**: se guardan como archivos (`abogacia.fotos.directorio`). En Azure requieren montar un volumen de Azure Files en `abogacia-abogados`. Sin ese volumen quedan deshabilitadas, que es el valor por defecto.
- **Lexi / n8n**: no se despliega por defecto. Si se publica n8n aparte, poner su webhook en `LEXI_WEBHOOK_URL`.

## Problemas frecuentes

- *"The subscription is not allowed to create resources in region"*: Azure for Students limita regiones
  por institución. Cambiar `AZ_REGION` (probar `eastus2`, `brazilsouth`, `centralus`) y reintentar.
- *Un backend reinicia en bucle*: revisar `az containerapp logs show -n abogacia-abogados -g rg-abogacia --follow`.
  Lo más común es una migración no aplicada (Hibernate valida el esquema al arrancar).
- *El login falla con 403 de CORS*: `ABOGACIA_CORS_ORIGINS` / `ABOGADOS_CORS_ORIGIN` deben coincidir con la URL
  pública exacta; el script las fija automáticamente con el dominio del entorno.
