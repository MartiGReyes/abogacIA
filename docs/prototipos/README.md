# Prototipos de interfaz · Administración (US33–US38)

Capturas de la aplicación real (entorno aislado EP06, datos 100 % ficticios), generadas con
[capturar.mjs](capturar.mjs). Se pueden regenerar tras cambios en la interfaz.

| US | Pantalla | Archivo |
| --- | --- | --- |
| US33 | Acceso exclusivo de administrador | [US33-0-acceso-administrador.png](US33-0-acceso-administrador.png) |
| US33 | Panel de control: totales y cuentas por estado | [US33-1-panel-de-control.png](US33-1-panel-de-control.png) |
| US33 | Panel de control en el celular | [US33-2-panel-movil.png](US33-2-panel-movil.png) |
| US34 | Listado de abogados con filtros | [US34-1-listado-abogados.png](US34-1-listado-abogados.png) |
| US34 | Búsqueda por número de matrícula | [US34-2-busqueda-por-matricula.png](US34-2-busqueda-por-matricula.png) |
| US34 | Ficha del abogado (sin datos sensibles) | [US34-3-ficha-del-abogado.png](US34-3-ficha-del-abogado.png) |
| US34 | Búsqueda sin resultados | [US34-4-sin-resultados.png](US34-4-sin-resultados.png) |
| US35 | Selección de la cuenta a suspender | [US35-1-seleccion-de-usuario.png](US35-1-seleccion-de-usuario.png) |
| US35 | Confirmación de suspensión | [US35-2-confirmacion-suspension.png](US35-2-confirmacion-suspension.png) |
| US35 | Suspensión realizada | [US35-3-suspension-exitosa.png](US35-3-suspension-exitosa.png) |
| US36 | Cuentas suspendidas | [US36-1-cuentas-suspendidas.png](US36-1-cuentas-suspendidas.png) |
| US36 | Historial: fecha y administrador responsable | [US36-2-historial-de-la-cuenta.png](US36-2-historial-de-la-cuenta.png) |
| US36 | Confirmación de rehabilitación | [US36-3-confirmacion-rehabilitacion.png](US36-3-confirmacion-rehabilitacion.png) |
| US36 | Rehabilitación realizada | [US36-4-rehabilitacion-exitosa.png](US36-4-rehabilitacion-exitosa.png) |
| US37 | Listado de verificaciones de identidad | [US37-1-listado-verificaciones.png](US37-1-listado-verificaciones.png) |
| US37 | Filtro por estado (pendientes) | [US37-2-filtro-pendientes.png](US37-2-filtro-pendientes.png) |
| US37 | Detalle de una verificación pendiente | [US37-3-detalle-verificacion-pendiente.png](US37-3-detalle-verificacion-pendiente.png) |
| US38 | Actualizar padrón profesional | [US38-1-actualizar-padron.png](US38-1-actualizar-padron.png) |

## Regenerar

1. Levantar EP06 (ver `docker/admin-readonly/README.md` desde la raíz):
   `docker compose --env-file docker/admin-readonly/.env -f docker-compose.admin-readonly.yml up -d --build`
2. Con la contraseña del administrador EP06:
   `$env:EP06_ADMIN_PASSWORD='...'; node docs/prototipos/capturar.mjs`

El script suspende y rehabilita una cuenta ficticia para capturar el flujo completo; cada ejecución agrega
esos movimientos al historial de esa cuenta.
