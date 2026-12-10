# Sitio público para Azure Container Apps. Contexto de build: raíz del repositorio.
# Las URLs de los backends se definen al desplegar (variables de entorno), no al compilar.
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ARG VITE_ADMIN_APP_URL=""
ENV VITE_AUTH_URL=/ VITE_ABOGADOS_URL=/ VITE_CIUDADANOS_URL=/ VITE_ADMIN_CIUDADANOS_URL=/ VITE_ADMIN_ABOGADOS_URL=/ \
    VITE_ADMIN_APP_URL=${VITE_ADMIN_APP_URL}
RUN npm run build

FROM nginx:1.27-alpine
COPY docker/azure/nginx-frontend.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Solo se sustituyen estas variables; $uri y las demás de nginx quedan intactas.
ENV NGINX_ENVSUBST_FILTER="^(AUTENTICACION_URL|CIUDADANOS_URL|ABOGADOS_URL|LEXI_WEBHOOK_URL)$" \
    AUTENTICACION_URL=http://abogacia-autenticacion CIUDADANOS_URL=http://abogacia-ciudadanos \
    ABOGADOS_URL=http://abogacia-abogados LEXI_WEBHOOK_URL=http://abogacia-n8n/webhook/orientacion-legal
EXPOSE 80
