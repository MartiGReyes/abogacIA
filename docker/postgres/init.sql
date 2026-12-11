\set ON_ERROR_STOP on
-- Se ejecuta solo la primera vez que se crea el volumen de PostgreSQL.
CREATE DATABASE abogacia_ciudadanos;
CREATE DATABASE abogacia_abogados;

\connect abogacia_ciudadanos
\ir /opt/abogacia-db/ciudadanos-base.sql
\ir /opt/abogacia-db/ciudadanos-us07.sql

\connect abogacia_abogados
\ir /opt/abogacia-db/abogados-base.sql
\ir /opt/abogacia-db/abogados-us07.sql
\ir /opt/abogacia-db/abogados-esquema-extendido.sql
\ir /opt/abogacia-db/abogados-solicitudes.sql
\ir /opt/abogacia-db/abogados-indicadores.sql
\ir /opt/abogacia-db/abogados-admin.sql
