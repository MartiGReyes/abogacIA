-- Esquema reducido para AdminModeracionTest (H2). Mismas columnas que usan las consultas reales.
CREATE TABLE abogados_registrados (id_abogado bigint PRIMARY KEY, nombre varchar(255), apellido varchar(255));
CREATE TABLE contacto_whatsapp (
    id bigint PRIMARY KEY, id_abogado bigint NOT NULL, nombre varchar(100) NOT NULL, telefono varchar(35) NOT NULL);
CREATE TABLE valoracion_contacto (
    id_contacto bigint PRIMARY KEY REFERENCES contacto_whatsapp(id),
    puntuacion integer NOT NULL, comentario varchar(1000) NOT NULL DEFAULT '',
    creado_en timestamp with time zone NOT NULL, actualizado_en timestamp with time zone NOT NULL,
    oculta boolean NOT NULL DEFAULT false, moderada_en timestamp with time zone,
    moderada_por varchar(254), motivo_moderacion varchar(500));
INSERT INTO abogados_registrados VALUES (1, 'Paula', 'Ledesma');
INSERT INTO contacto_whatsapp VALUES (1, 1, 'Lucía', '3510000000'), (2, 1, 'Martín', '3510000000'), (3, 1, 'Sofía', '3510000000');
INSERT INTO valoracion_contacto (id_contacto, puntuacion, comentario, creado_en, actualizado_en) VALUES
    (1, 5, 'Excelente atención', TIMESTAMP WITH TIME ZONE '2026-11-03 10:00:00+00', TIMESTAMP WITH TIME ZONE '2026-11-03 10:00:00+00'),
    (2, 1, 'Una estafa total', TIMESTAMP WITH TIME ZONE '2026-11-02 10:00:00+00', TIMESTAMP WITH TIME ZONE '2026-11-02 10:00:00+00'),
    (3, 4, 'Muy buena', TIMESTAMP WITH TIME ZONE '2026-11-01 10:00:00+00', TIMESTAMP WITH TIME ZONE '2026-11-01 10:00:00+00');
