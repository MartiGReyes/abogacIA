\set ON_ERROR_STOP on
-- Panel de administración: revisión manual de matrículas (3.4.2.4) y moderación de valoraciones (3.4.2.6).
-- Idempotente: no borra ni modifica filas existentes. Aplicar después de auditoria-cuenta-us35.sql
-- y, si la base tiene solicitudes y valoraciones, después de db/solicitudes.sql.
BEGIN;
ALTER TABLE public.abogados_registrados
    ADD COLUMN IF NOT EXISTS revision_matricula varchar(20),
    ADD COLUMN IF NOT EXISTS revision_matricula_fecha timestamp(6) with time zone,
    ADD COLUMN IF NOT EXISTS revision_matricula_admin varchar(254),
    ADD COLUMN IF NOT EXISTS revision_matricula_motivo varchar(500);
DO $$ BEGIN
    IF to_regclass('public.valoracion_contacto') IS NOT NULL THEN
        ALTER TABLE public.valoracion_contacto
            ADD COLUMN IF NOT EXISTS oculta boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS moderada_en timestamptz,
            ADD COLUMN IF NOT EXISTS moderada_por varchar(254),
            ADD COLUMN IF NOT EXISTS motivo_moderacion varchar(500);
        CREATE INDEX IF NOT EXISTS ix_valoracion_oculta ON public.valoracion_contacto (oculta, creado_en);
    END IF;
END $$;
COMMIT;
