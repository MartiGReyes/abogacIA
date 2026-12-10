BEGIN;
ALTER TABLE public.abogados_registrados
    ADD COLUMN IF NOT EXISTS localidad varchar(255),
    ADD COLUMN IF NOT EXISTS provincia_profesional varchar(100),
    ADD COLUMN IF NOT EXISTS mostrar_honorarios boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS primera_consulta_gratis boolean NOT NULL DEFAULT false;
COMMIT;
