# Aplicación de administración para Azure Container Apps. Contexto de build: raíz del repositorio.
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ARG VITE_PUBLIC_APP_URL=""
ENV VITE_AUTH_URL=/ VITE_ADMIN_CIUDADANOS_URL=/ VITE_ADMIN_ABOGADOS_URL=/ VITE_PUBLIC_APP_URL=${VITE_PUBLIC_APP_URL}
RUN npm run build:admin

FROM nginx:1.27-alpine
COPY docker/azure/nginx-admin.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist-admin /usr/share/nginx/html
ENV NGINX_ENVSUBST_FILTER="^(AUTENTICACION_URL|CIUDADANOS_URL|ABOGADOS_URL)$" \
    AUTENTICACION_URL=http://abogacia-autenticacion CIUDADANOS_URL=http://abogacia-ciudadanos ABOGADOS_URL=http://abogacia-abogados
EXPOSE 80
