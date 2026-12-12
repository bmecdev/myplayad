# Especificación — `003-infrasec-hardening`

> **Épica Jira:** [`SCRUM-12`](https://bmecdev.atlassian.net/browse/SCRUM-12) · **Historia:** `HU-24`  
> **Estrategia:** Despliegue Zero-Downtime en 2 Etapas (**2A** retrocompatible en `staging`, **2B** activación estricta tras actualizar Hubs físicos y promover a `main`).

## Etapa 2A (Este PR — `fix/infrasec-stage-2a` → `staging`)
1. Restringir publicación de PostgreSQL a `127.0.0.1:5432:5432` en `server/docker-compose.yml`.
2. Parametrizar `POSTGRES_PASSWORD`, `SESSION_SECRET`, `MQTT_USER`, `MQTT_PASS` y `VIDEO_UPLOAD_SECRET` en `docker-compose.yml`, `docker-compose.staging.yml`, `deploy.yml` y `deploy-staging.yml` cargando `.env` en el VPS.
3. Añadir soporte de `username`/`password` MQTT en `portal/src/lib/mqttPublisher.ts` y `screen/server.js`.
4. Activar `server_tokens off;` en `server/nginx/dev-portal.myplayad.com.conf` y `dev-videos.myplayad.com.conf`.
5. Provisionar `/opt/myplayad-staging/server/.env` con `SESSION_SECRET` aleatorio (256-bit) y credenciales MQTT listas para 2B.

## Etapa 2B (Tras promover 2A a `main` y confirmar Hubs físicos actualizados)
1. Aplicar `MQTT_USER`/`MQTT_PASS` en Hubs físicos (`hub-rpi5` y flota) bajo ciclo `disable-readonly` → config → `enable-readonly`.
2. Activar `allow_anonymous false` + `mosquitto_passwd` + ACL en Mosquitto y restringir `1883` a `127.0.0.1:1883:1883`.
3. Rotar `POSTGRES_PASSWORD` en `/opt/myplayad/server/.env` y `/opt/myplayad-staging/server/.env` + `ALTER USER postgres`.
