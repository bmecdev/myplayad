# Changelog — MyPlayAd Platform

Todas las versiones de **Portal**, **Hubs (`screen/` & `screen-lite/`)**, **Server** y **Minijuegos (`games/`)** siguen **Semantic Versioning (`MAJOR.MINOR.PATCH`)** y se sincronizan desde [VERSIONS.json](./VERSIONS.json) usando `node scripts/bump-version.mjs`.

---
## [HUB 1.5.1] — 2026-12-19
- Actualización de versión.

## [PORTAL 1.7.1] — 2026-12-19
- Actualización de versión.

## [HUB 1.5.0] — 2026-12-19
- Actualización de versión.

## [PORTAL 1.7.0] — 2026-12-19
- Actualización de versión.

## [HUB 1.4.14] — 2026-12-19
- Actualización de versión.

## [PORTAL 1.6.0] — 2026-12-19
- Actualización de versión.

## [HUB 1.4.13] — 2026-12-19
- Actualización de versión.

## [HUB 1.4.12] — 2026-12-17
- Actualización de versión.

## [SERVER 1.0.2] — 2026-12-17
- Actualización de versión.

## [PORTAL 1.5.4] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.11] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.10] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.9] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.8] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.7] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.6] — 2026-12-17
- Actualización de versión.

## [PORTAL 1.5.3] — 2026-12-17
- Actualización de versión.

## [PORTAL 1.5.2] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.5] — 2026-12-17
- Actualización de versión.

## [PORTAL 1.5.1] — 2026-12-17
- Actualización de versión.

## [PORTAL 1.5.0] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.4] — 2026-12-17
- Actualización de versión.

## [HUB 1.4.3] — 2026-12-16
- Actualización de versión.

## [HUB 1.4.2] — 2026-12-16
- Actualización de versión.

## [HUB 1.4.1] — 2026-12-16
- Actualización de versión.

## [PORTAL 1.4.0] — 2026-12-16
- Actualización de versión.

## [HUB 1.4.0] — 2026-12-16
- Actualización de versión.

## [HUB 1.3.2] — 2026-12-14
- Actualización de versión.

## [HUB 1.3.1] — 2026-12-14
- Actualización de versión.

## [HUB 1.3.0] — 2026-12-14
- Actualización de versión.

## [HUB 1.2.2] — 2026-12-13
- Actualización de versión.

## [HUB 1.2.1] — 2026-12-13
- Actualización de versión.

## [HUB 1.2.0] — 2026-12-13
- Actualización de versión.

## [PORTAL 1.3.0] — 2026-12-13
- Actualización de versión.

## [HUB 1.1.3] — 2026-12-13
- Actualización de versión.

## [HUB 1.1.2] — 2026-12-13
- Actualización de versión.

## [HUB 1.1.1] — 2026-12-13
- Actualización de versión.

## [PORTAL 1.2.1] — 2026-12-13
- Actualización de versión.

## [PORTAL 1.2.0] — 2026-12-13
- Actualización de versión.

## [PORTAL 1.1.1] — 2026-12-13
- Actualización de versión.

## [HUB 1.1.0] — 2026-12-12
- Actualización de versión.

## [PORTAL 1.1.0] — 2026-12-12
- Actualización de versión.

## [HUB 1.0.1] — 2026-12-12
- Actualización de versión.

## [SERVER 1.0.1] — 2026-12-12
- Actualización de versión.

## [PORTAL 1.0.1] — 2026-12-12
- Actualización de versión.


## [Plataforma 1.0.0] — 2026-12-12 (Release Oficial Inicial)

### Portal Web (`portal` — `1.0.0`)
- **Planes por Hub y Facturación:** Planes independientes por Hub (`MONTHLY` / `ANNUAL`), descuento anual editable solo por Super Admin, prorrateo mensual Regla de 3 (28–31 días), arriendo mensual de equipos (`Hub`, `Kiosco Mediano`, `Kiosco Grande`) y vista `/billing` exclusiva para clientes.
- **RBAC y Seguridad (AppSec):** Bloqueo de clientes deshabilitados/vencidos (`403` en login, `401` inmediato en sesiones activas), Kiosco Virtual (`/demo`), `/users` y `/plans` restringidos a `SUPER_ADMIN`, cierre de IDOR en `/identify` y `DELETE /schedules/[id]`, cabeceras HTTP de seguridad (HSTS, `nosniff`, `SAMEORIGIN`, sin `X-Powered-By`), PBKDF2 v2 OWASP (210k iteraciones) y rate limiting.
- **QA & Spec Kit:** GitHub Spec Kit (`.specify/`, `specs/001..003`), Jira `SCRUM-1..30`, CI/CD con PR obligatorio + Auto-merge en `staging` y 163 pruebas automatizadas.

### Hubs / Kioscos (`hub` — `1.0.0`)
- **Reproductor adaptativo:** Layout dinámico video+juego, solo juego centrado (sin videos) y solo video centrado (sin juego).
- **Rotación Wayland en vivo (`rotate.sh`):** Soporte `kanshi`/`labwc` para Raspberry Pi 5 sin `wlr-randr`.
- **Wi-Fi cifrado AES-256-GCM:** Escaneo por MQTT (`WIFI_SCAN`), aplicación remota (`APPLY_WIFI_KEY`) y USB (`--file`), auto-activación de `wlan0` y persistencia en arranque en frío bajo OverlayFS read-only (`myplayad-wifi-boot.service`).
- **InfraSec:** Soporte retrocompatible de autenticación MQTT (`MQTT_USER`/`MQTT_PASS`).

### Servidor (`server` — `1.0.0`)
- **Hardening `video-server.js`:** Validación estricta de extensiones (`.mp4`, `.webm`, `.ogg`), tope de 250 MB (`HTTP 413`) y soporte `VIDEO_UPLOAD_SECRET`.
- **Docker / Nginx:** Postgres enlazado a `127.0.0.1:5432:5432`, secretos externalizados a `.env` y `server_tokens off;` en Nginx Staging.

### Minijuegos Arcade (`games/` — `1.0.0`)
- **Multijugador 1–4P (`1.0.0`):** `snake`, `duckhunt`, `galaga`, `invaders`, `pacman` — lobby QR compartido con cuenta regresiva 15s, 4 colores neón, HUD/podio individual y `reward.js` por jugador.
- **Arcade CRT Individual (`1.0.0`):** `arkanoid`, `circus`, `cybercanyon`, `megaman`, `outrun`, `pinball`, `skyroads`, `starwars` — QR local (`qrcode.min.js`), publicidad pre-juego obligatoria, hardening táctil anti-zoom y soporte 100% teclado.
