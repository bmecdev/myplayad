# 🌐 MyPlayAd Server — Señalización WebRTC (1–4P), MQTT, TURN y Docker Compose

Esta carpeta contiene toda la infraestructura backend y de red en el VPS para **Producción** y **Staging**.

---

## 🧩 Servicios Incluidos

1. **Servidor de Señalización WebRTC (`server.js`):**
   - WebSockets para emparejamiento por código de sala (`roomId`) entre la pantalla (Host) y hasta **4 celulares simultáneos** (`maxPlayers: 4`).
   - Asigna `playerId` numérico único a cada controlador móvil y enruta `offer`, `answer`, `candidate`, `controller_connected` y `controller_disconnected`.
   - Dominio: `wss://signaling.myplayad.com`.
2. **Broker MQTT (Mosquitto):**
   - Comunicación en tiempo real entre el Portal y los Hubs (`screens/<id>/sync`, `screens/<id>/commands`, `screens/<id>/identify`, `screens/<id>/wifi_networks`, `screens/<id>/wifi_status`, `screens/<id>/orientation_status`).
   - Comandos soportados en `screens/<id>/commands`: `POWER_ON`, `POWER_OFF`, `REBOOT`, `SET_ORIENTATION`, `UPDATE_SOFTWARE`, `WIFI_SCAN`, `APPLY_WIFI_KEY`.
3. **Servidor de Videos (`video-server/`):**
   - Almacena el pool de spots MP4 (`/srv/videos/pool`) y sirve descargas/streaming para todos los Hubs (`https://videos.myplayad.com`).
4. **Servidor TURN/STUN (`turn/`):**
   - Coturn para atravesar NAT simétricos y redes 4G/5G corporativas en sesiones WebRTC. Ver [turn/README.md](file:///Users/gonza/mycodes/myPlayAd/server/turn/README.md).
5. **Orquestación Docker Compose:**
   - **Producción:** `docker-compose.yml` (PostgreSQL `myplayad`, Mosquitto, Portal, Videos, Signaling).
   - **Staging:** `docker-compose.staging.yml` (Base de datos aislada `myplayad_staging`, `portal-staging` en `dev-portal.myplayad.com`).

---

## 🚀 Despliegue
Los despliegues se ejecutan automáticamente vía GitHub Actions:
- Push a `staging` / `game/**` → `.github/workflows/deploy-staging.yml` (`/opt/myplayad-staging`, `/var/www/myplayad-staging`)
- Merge a `main` → `.github/workflows/deploy.yml` (`/opt/myplayad`, `/var/www/myplayad`)
