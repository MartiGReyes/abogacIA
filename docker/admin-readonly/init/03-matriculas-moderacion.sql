\set ON_ERROR_STOP on
-- EP06 (datos 100 % sintéticos): evidencia del padrón para revisar matrículas (3.4.2.4) y valoraciones
-- para moderar (3.4.2.6). Solo para volúmenes nuevos; no se conecta a ninguna base habitual.
DO $$ BEGIN
    IF current_database() <> 'ep06_test_control' OR current_user <> 'ep06_test_owner' THEN
        RAISE EXCEPTION 'Fixtures EP06 only for the isolated owner/control database';
    END IF;
END $$;

\connect ep06_abogados_test ep06_test_owner
BEGIN;
DO $$ BEGIN
    IF current_database() <> 'ep06_abogados_test' OR current_user <> 'ep06_test_owner' THEN
        RAISE EXCEPTION 'Wrong database/owner for EP06 lawyers';
    END IF;
    IF EXISTS (SELECT 1 FROM public.abogados_registrados WHERE mail NOT LIKE '%@ep06.example.com') THEN
        RAISE EXCEPTION 'Non-synthetic accounts found; fixtures not loaded';
    END IF;
END $$;

-- Evidencia coherente con el resultado guardado de cada cuenta ficticia (ver 01-schema-fixtures.sql):
-- VALIDADA: activo y mismo DNI; INACTIVA: inactivo; DNI_DISTINTO: otro DNI; INEXISTENTE: sin filas;
-- PENDIENTE_REVISION: registros contradictorios o incompletos, que un administrador debe resolver.
INSERT INTO public.padron_evidencia(matricula, dni, nombre_completo, estado, hoja, fila, version_archivo)
SELECT 'TEST-EP06-' || i, (91000000 + i)::text, upper('Ficticio ' || i), 'ACTIVO', 'EP06-SYNTHETIC', i, 'EP06-SYNTHETIC-V1'
FROM generate_series(2, 45) AS i WHERE i % 5 = 1
UNION ALL
SELECT 'TEST-EP06-' || i, (91000000 + i)::text, upper('Ficticio ' || i), 'INACTIVO', 'EP06-SYNTHETIC', i, 'EP06-SYNTHETIC-V1'
FROM generate_series(1, 45) AS i WHERE i % 5 = 2
UNION ALL
SELECT 'TEST-EP06-' || i, (93000000 + i)::text, upper('Ficticio ' || i), 'ACTIVO', 'EP06-SYNTHETIC', i, 'EP06-SYNTHETIC-V1'
FROM generate_series(1, 45) AS i WHERE i % 5 = 3
UNION ALL
-- Contradictorios: dos filas con nombres distintos para la misma matrícula.
SELECT 'TEST-EP06-' || i, (91000000 + i)::text, upper('Ficticio ' || i), 'ACTIVO', 'EP06-SYNTHETIC', i, 'EP06-SYNTHETIC-V1'
FROM generate_series(1, 45) AS i WHERE i % 10 = 4
UNION ALL
SELECT 'TEST-EP06-' || i, (91000000 + i)::text, upper('Ficticia ' || i || ' Homonimia'), 'ACTIVO', 'EP06-SYNTHETIC', 100 + i, 'EP06-SYNTHETIC-V1'
FROM generate_series(1, 45) AS i WHERE i % 10 = 4
UNION ALL
-- Incompletos: falta el estado en el padrón.
SELECT 'TEST-EP06-' || i, (91000000 + i)::text, upper('Ficticio ' || i), '', 'EP06-SYNTHETIC', i, 'EP06-SYNTHETIC-V1'
FROM generate_series(1, 45) AS i WHERE i % 10 = 9;

-- Contactos y valoraciones (mismo DDL que db/esquema-extendido-v1.sql, db/solicitudes.sql y
-- db/admin-matricula-moderacion.sql, reducido a lo que usa la administración).
CREATE TABLE public.contacto_whatsapp (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_ciudadano bigint NOT NULL,
    id_abogado bigint NOT NULL,
    abogado varchar(220) NOT NULL,
    especialidades varchar(500) NOT NULL DEFAULT '',
    nombre varchar(100) NOT NULL,
    telefono varchar(35) NOT NULL,
    resumen varchar(2000) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    estado varchar(16) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','EN_CURSO','FINALIZADA')),
    mensaje varchar(2000) NOT NULL DEFAULT '',
    actualizado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE public.valoracion_contacto (
    id_contacto bigint PRIMARY KEY REFERENCES public.contacto_whatsapp(id) ON DELETE CASCADE,
    puntuacion integer NOT NULL CHECK (puntuacion BETWEEN 1 AND 5),
    comentario varchar(1000) NOT NULL DEFAULT '',
    creado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    oculta boolean NOT NULL DEFAULT false,
    moderada_en timestamptz,
    moderada_por varchar(254),
    motivo_moderacion varchar(500)
);
CREATE INDEX ix_valoracion_oculta ON public.valoracion_contacto (oculta, creado_en);

INSERT INTO public.contacto_whatsapp (id_ciudadano, id_abogado, abogado, nombre, telefono, resumen, estado, creado_en, actualizado_en)
SELECT 1 + (i % 18), 1 + ((i * 7) % 45), 'Cuenta ficticia EP06', 'Ciudadano ficticio ' || (1 + (i % 18)),
    '+54 9 000 000-0000', 'Consulta sintética EP06 número ' || i, 'FINALIZADA',
    '2026-11-01 10:00:00+00'::timestamptz + (i || ' hours')::interval * 9,
    '2026-11-01 12:00:00+00'::timestamptz + (i || ' hours')::interval * 9
FROM generate_series(1, 24) AS i;

INSERT INTO public.valoracion_contacto (id_contacto, puntuacion, comentario, creado_en, actualizado_en)
SELECT c.id, t.puntuacion, t.comentario, c.actualizado_en + interval '1 day', c.actualizado_en + interval '1 day'
FROM public.contacto_whatsapp c JOIN (VALUES
    (1, 5, 'Excelente atención. Me explicó cada paso del trámite con mucha claridad.'),
    (2, 4, 'Muy buena predisposición, respondió rápido mis dudas.'),
    (3, 2, 'Tardó varios días en responder y tuve que insistir.'),
    (4, 5, 'Resolvió mi problema laboral en tiempo récord. Muy recomendable.'),
    (5, 1, 'Este abogado es un chanta, no lo recomiendo a nadie, una estafa total.'),
    (6, 4, 'Buen asesoramiento sobre la sucesión de mis padres.'),
    (7, 3, 'Correcto, aunque esperaba un poco más de seguimiento.'),
    (8, 5, 'Muy profesional y empática. Gracias por todo.'),
    (9, 1, 'Pésimo. Escribile al que atiende en la otra cuadra, ese sí sabe, no como este inútil.'),
    (10, 4, 'Me orientó bien sobre el reclamo al consumidor.'),
    (11, 5, ''),
    (12, 2, 'La primera consulta fue gratis pero después cobró de más sin avisar.'),
    (13, 5, 'Clarísimo con los plazos y los costos desde el principio.'),
    (14, 4, 'Recomendable para temas de familia.'),
    (15, 1, 'Promociono mis servicios de gestoría, mucho más baratos que este estudio. Buscanos en redes.'),
    (16, 5, 'Excelente profesional, atento y puntual.'),
    (17, 3, 'Bien, pero la comunicación por WhatsApp fue lenta.'),
    (18, 4, 'Muy buena experiencia general.')
) AS t(n, puntuacion, comentario) ON t.n = c.id;

GRANT SELECT ON public.contacto_whatsapp, public.valoracion_contacto TO ep06_abogados_reader;
GRANT UPDATE (oculta, moderada_en, moderada_por, motivo_moderacion) ON public.valoracion_contacto TO ep06_abogados_reader;
COMMIT;
