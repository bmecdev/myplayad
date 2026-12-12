# Especificación — `003-infrasec-hardening`

> **Épica Jira:** [`SCRUM-12`](https://bmecdev.atlassian.net/browse/SCRUM-12) · **Historia:** `HU-24`  
> **Estrategia:** Despliegue Zero-Downtime en 2 Etapas (**2A** retrocompatible en `staging`, **2B** activación estricta tras actualizar Hubs físicos y promover a `main`).

## Etapa 2A (Este PR — `fix/infrasec-stage-2a` → `staging`)
1. Restringir publicación de PostgreSQL a `127.0.0.1:5432:5432` en `server/docker-compose.yml`.
2. Parametrizar `POSTGRES_PASSWORD`, `SESSION_SECRET`, `MQTT_USER`, `MQTT_PASS` y `VIDEO_UPLOAD_SECRET` en `docker-compose.yml`, `docker-compose.staging.yml`, `deploy.yml` y `deploy-staging.yml` cargando `.env` en el VPS.
3. Añadir soporte de `username`/`password` MQTT en `portal/src/lib/mqttPublisher.ts` y `screen/server.js`.
4. Activar `server_tokens off;` en `server/nginx/dev-portal.myplayad.com.conf` y `dev-videos.myplayad.com.conf`.
5. Provisionar `/opt/myplayad-staging/server/.env` con `SESSION_SECRET` aleatorio (256-bit) y credenciales MQTT listas para 2B.

## Etapa 2B (Ejecutada — `fix/infrasec-stage-2b`)
1. Rotación de `POSTGRES_PASSWORD`, `SESSION_SECRET` y `VIDEO_UPLOAD_SECRET` en `/opt/myplayad/server/.env` (Producción) y `/opt/myplayad-staging/server/.env` (Staging) + `ALTER USER postgres`.
2. Activación global de `server_tokens off;` en `/etc/nginx/nginx.conf` (oculta versión de Nginx en todos los dominios).
3. Activación de `allow_anonymous false` + `/srv/mosquitto/passwd` (`chmod 0700`, UID `1883`) + `server/mosquitto/config/acl.conf` con privilegio mínimo (`myplayad_backend`, `myplayad_hub`, `myplayad_viewer`).
4. Restricción de puertos de Mosquitto a `127.0.0.1:1883:1883` y `127.0.0.1:9001:9001` en `server/docker-compose.yml` (acceso externo únicamente vía `wss://.../mqtt` con TLS + auth).
5. Endpoint autenticado `GET /api/mqtt/credentials` que entrega credenciales solo-lectura (`myplayad_viewer`) a sesiones válidas en `/screens`.
