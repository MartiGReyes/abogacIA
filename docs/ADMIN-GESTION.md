# Administración: US33 a US38 y apartados 3.4.2.1 a 3.4.2.8

La aplicación principal agrega `/admin/usuarios` (ciudadanos y abogados) y `/admin/padron`. El listado de abogados también permite suspender y rehabilitar. Cada operación requiere confirmación y un JWT firmado con `rol=ADMIN`; ocultar botones no sustituye la autorización del backend.

## Suspender y rehabilitar

- `POST /api/admin/{ciudadanos|abogados}/{id}/suspender`
- `POST /api/admin/{ciudadanos|abogados}/{id}/rehabilitar`
- Cuerpo JSON: `{ "confirmacion": true }`.
- Respuesta: `{ "id": 7, "estadoCuenta": "SUSPENDIDO" }` (o el estado resultante).

Se pueden suspender cuentas REGISTRADO o PENDIENTE; repetir la suspensión es idempotente. Solo se rehabilita SUSPENDIDO. BAJA no se puede reactivar con estas operaciones. Los IDs y los estados se verifican bajo bloqueo de fila y transacción.

La rehabilitación devuelve REGISTRADO si se mantienen los requisitos; en caso contrario devuelve PENDIENTE. En abogados se revalida el padrón actual, sin aprobar manualmente identidad ni matrícula. La suspensión revoca el acceso temporal al registro, bloquea login y los endpoints privados aun con un JWT emitido antes de suspender, y evita reactivaciones por resultados tardíos de identidad. Las rutas públicas continúan siendo públicas. Un JWT anterior puede volver a servir tras la rehabilitación hasta su vencimiento.

SUSPENDIDO se crea en el catálogo `estado` al realizar la primera suspensión, serializando esa creación sobre la fila REGISTRADO.

**Registro de la operación:** cada suspensión o rehabilitación efectiva inserta una fila en `auditoria_cuenta` (por microservicio) con acción, estado anterior y resultante, fecha y administrador responsable (claim `correo` del JWT ADMIN, o su sujeto). Las filas solo se insertan. Repetir una suspensión ya aplicada no genera fila. Consulta: `GET /api/admin/{ciudadanos|abogados}/{id}/historial`. Migración para bases existentes: `scripts/dev/Aplicar-MigracionesAdmin.ps1` (ver DOCKER.md).

## Actualizar padrón

- `GET /api/admin/abogados/padron`: filas actuales, matrículas almacenadas (incluidas las históricas retiradas) y versiones SHA-256 del archivo.
- `POST /api/admin/abogados/padron`: multipart con `archivo` y `confirmacion=true`.
- Solo `.xlsx`, hasta 8 MiB y 30000 filas de evidencia, con las cinco hojas y el formato de Río Tercero que ya interpreta el importador. No es un importador genérico para otros colegios.

El archivo se interpreta completamente antes de escribir. La sustitución de `padron_evidencia` y la actualización de `padron` se realizan en una transacción con reversión ante errores. Las filas padre referenciadas se conservan y las matrículas ausentes del archivo quedan INACTIVO. Las evidencias del archivo anterior se reemplazan; esta versión no conserva sus archivos ni un historial de importaciones. Los contenidos ambiguos continúan requiriendo revisión según el validador existente.

La nueva evidencia se usa en registro, login, recomendaciones y rehabilitación de abogados. No reescribe masivamente las cuentas ni revoca por sí sola JWT de abogados con una sesión existente. La suspensión administrativa es una operación distinta.

Ante un timeout, consultar el estado antes de reintentar: el navegador no puede asegurar si el servidor llegó a confirmar la operación. No hay reintentos automáticos de escrituras.

## Entornos y despliegue

El entorno EP06 de `http://localhost:5180` incluye ahora las tres funciones y mantiene su login `admin.ep06@example.com` y contraseña existentes. Usa el nuevo perfil `admin-gestion-test`, con una guarda de arranque que exige sus bases y usuarios EP06, `ddl-auto=validate` y servicios externos deshabilitados. El perfil histórico `admin-readonly-test` sigue excluyendo los controladores de escritura; `abogados-dev` también los excluye.

El proxy aislado permite únicamente las consultas administrativas, los POST de suspensión/rehabilitación y la carga del padrón. No permite registro, perfiles personales, Didit, Lexi ni recomendaciones. El script `docker/admin-readonly/init/02-enable-gestion.sql` verifica propietario, base y cuentas sintéticas antes de habilitar permisos: UPDATE de cuentas, INSERT/UPDATE de estados y modificación del padrón de abogados. No concede DDL, creación/borrado de cuentas ni escritura de verificaciones. No modifica las bases del entorno principal ni sus credenciales.

Las pruebas nuevas utilizan repositorios simulados, JWT de prueba y Excel sintéticos en H2. No se necesitan importaciones reales ni suspender cuentas reales para validarlas. No hay migraciones de esquema.

## Panel, abogados y verificaciones (US33, US34, US37)

- **US33** `/admin`: tarjetas con ciudadanos y abogados registrados y cuentas activas, pendientes, suspendidas y dadas de baja (suma de ambos servicios), y distribución por estado de cada servicio. Si un servicio falla, el otro se sigue mostrando con un mensaje y un botón para reintentar.
- **US34** `/admin/abogados`: búsqueda por nombre, apellido o **número de matrícula**. Filtros por estado de cuenta, identidad y matrícula. Columnas de matrícula y especialidades. *Ver ficha* abre `GET /api/admin/abogados/{id}`, con datos profesionales sin DNI, correo, teléfono, credenciales ni datos biométricos, junto con el historial y las acciones.
- **US35/US36** `/admin/usuarios`: filtro por estado (`?estado=SUSPENDIDO` lista las suspendidas). Confirmación en un diálogo modal, mensaje de resultado e historial por cuenta. `GET /api/admin/ciudadanos` admite `estado`.
- **US37** `/admin/identidad`: `GET /api/admin/{ciudadanos|abogados}/verificaciones?q=&resultado=APROBADA|RECHAZADA|PENDIENTE`. Incluye cuentas con resultado o sesión de Didit. Sin resultado definitivo se informa como PENDIENTE. Es solo lectura y no expone URL, sesión, referencia ni documentos. *Ver detalle* reutiliza `/{id}/identidad`.

## Ciudadanos, matrículas, moderación y perfil (3.4.2.2, 3.4.2.4, 3.4.2.6, 3.4.2.7)

- **Ciudadanos** `/admin/ciudadanos`: listado con búsqueda y filtros por estado de cuenta e identidad (`GET /api/admin/ciudadanos?identidad=APROBADA|RECHAZADA|PENDIENTE|SIN_RESULTADO`). La ficha (`GET /api/admin/ciudadanos/{id}`) muestra estado, verificación e historial, con acciones de suspender/rehabilitar. No expone DNI, correo, teléfono, domicilio ni fecha de nacimiento.
- **Matrículas** `/admin/matriculas`: el padrón sigue validando automáticamente. El administrador solo resuelve los casos que el validador deja en `PENDIENTE_REVISION` (registros contradictorios, incompletos o de otro colegio).
  - `GET /api/admin/abogados/{id}/matricula`: datos de la matrícula, resultado automático, motivo de la revisión y registros del padrón. Del DNI solo informa si coincide con la cuenta.
  - `POST /api/admin/abogados/{id}/matricula` con `{confirmacion, decision: APROBAR|RECHAZAR, motivo}`: el motivo es obligatorio para rechazar.
  - La decisión se guarda en `abogados_registrados.revision_matricula*` y en `auditoria_cuenta` (`MATRICULA_APROBADA` / `MATRICULA_RECHAZADA`, con el motivo en `detalle`).
  - Se aplica en login, recomendaciones, contacto y rehabilitación mediante `ValidarMatricula#validar(AbogadoRegistrado)`, siempre que el padrón siga siendo ambiguo. Un resultado definitivo del padrón prevalece, y cambiar el número de matrícula descarta la revisión.
- **Moderación** `/admin/moderacion`: listado de valoraciones (`GET /api/admin/abogados/valoraciones?q=&estado=VISIBLE|OCULTA`), detalle y `POST …/valoraciones/{id}/ocultar` (motivo obligatorio) o `…/restaurar`. Una valoración oculta no se elimina, pero deja de mostrarse en el perfil público y no cuenta en el promedio ni en las estadísticas del abogado. Su autor la sigue viendo marcada como `moderada`.
- **Perfil y sesión** `/admin/perfil`: menú desplegable con *Mi perfil* y *Cerrar sesión*. El correo y la contraseña del administrador se configuran en el servidor (`ADMIN_MAIL`, `ADMIN_PASSWORD_HASH`) y no se editan desde el panel.

Migración de abogados: `db/admin-matricula-moderacion.sql`, después de `db/solicitudes.sql`. Para instalaciones nuevas, `db/esquema-extendido-v1.sql` crea las tablas de contactos que antes solo creaba `EsquemaExtendido` en desarrollo.
