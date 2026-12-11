-- Tablas de contactos por WhatsApp, casos profesionales y autorización de WhatsApp.
-- Mismo DDL que EsquemaExtendido (que solo corre en desarrollo con ddl-auto=update). Idempotente.
-- Orden: este archivo, db/solicitudes.sql, db/indicadores.sql y db/admin-matricula-moderacion.sql.
BEGIN;
CREATE TABLE IF NOT EXISTS whatsapp_autorizacion (
    id_abogado bigint PRIMARY KEY REFERENCES abogados_registrados(id_abogado),
    permitido boolean NOT NULL DEFAULT false,
    actualizado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS contacto_whatsapp (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_ciudadano bigint NOT NULL,
    id_abogado bigint NOT NULL,
    abogado varchar(220) NOT NULL,
    especialidades varchar(500) NOT NULL DEFAULT '',
    nombre varchar(100) NOT NULL,
    telefono varchar(35) NOT NULL,
    resumen varchar(2000) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS ix_contacto_ciudadano ON contacto_whatsapp(id_ciudadano, creado_en);
CREATE INDEX IF NOT EXISTS ix_contacto_abogado ON contacto_whatsapp(id_abogado, creado_en);
CREATE TABLE IF NOT EXISTS caso_profesional (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_abogado bigint NOT NULL REFERENCES abogados_registrados(id_abogado),
    titulo varchar(120) NOT NULL,
    area varchar(100) NOT NULL,
    descripcion varchar(4000) NOT NULL DEFAULT '',
    situacion varchar(4000) NOT NULL DEFAULT '',
    intervencion varchar(4000) NOT NULL DEFAULT '',
    resultado varchar(4000) NOT NULL DEFAULT '',
    periodo varchar(100) NOT NULL DEFAULT '',
    imagenes text NOT NULL DEFAULT '',
    publicado boolean NOT NULL DEFAULT false,
    consentimiento boolean NOT NULL DEFAULT false,
    actualizado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS ix_caso_abogado ON caso_profesional(id_abogado, publicado);
COMMIT;
