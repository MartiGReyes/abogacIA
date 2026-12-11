# Panel de administración para el servidor de producción (misma VM y dominio que el sitio, ruta /admin).
# Caddy envía /admin y /admin-assets a este contenedor; las llamadas /api siguen por el gateway habitual.
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ARG VITE_PUBLIC_APP_URL=/
ENV VITE_AUTH_URL=/ VITE_ADMIN_CIUDADANOS_URL=/ VITE_ADMIN_ABOGADOS_URL=/ VITE_PUBLIC_APP_URL=${VITE_PUBLIC_APP_URL}
RUN npm run build:admin

FROM nginx:1.27-alpine
COPY docker/admin-produccion/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist-admin /usr/share/nginx/html
EXPOSE 80
