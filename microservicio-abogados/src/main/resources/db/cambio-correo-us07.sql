BEGIN;
ALTER TABLE public.abogados_registrados
    ADD COLUMN IF NOT EXISTS correo_pendiente varchar(254),
    ADD COLUMN IF NOT EXISTS token_correo_pendiente varchar(255);
COMMIT;
