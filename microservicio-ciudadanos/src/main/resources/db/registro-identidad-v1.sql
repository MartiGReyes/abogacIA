-- Ejecutar en la base de ciudadanos antes de desplegar US01.
BEGIN;
ALTER TABLE public.ciudadano
    ALTER COLUMN nombre DROP NOT NULL,
    ALTER COLUMN apellido DROP NOT NULL,
    ALTER COLUMN fecha_nacimiento DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS genero varchar(255);
COMMIT;
