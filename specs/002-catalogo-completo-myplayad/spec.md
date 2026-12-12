# Especificación Maestra Completa — `002-catalogo-completo-myplayad`

> **Proyecto Jira:** [`SCRUM` — myplayad](https://bmecdev.atlassian.net/jira/software/projects/SCRUM/boards)  
> **Cobertura:** **6 Épicas** · **23 Historias de Usuario (`HU-01` .. `HU-23`)** · **170+ Test Cases** (Happy Path, Edge Cases, Negative Path)  
> **Referencias:** [Constitución](../../.specify/memory/constitution.md) · [Contexto del Proyecto](../../.specify/memory/project-context.md) · [Feature 001](../001-portal-planes-hub-facturacion-rbac/spec.md)

---

## 1. Mapa de Épicas en Jira (`SCRUM`)

| # | Épica Jira | Nombre | Historias | Estado en Jira |
|---|---|---|---|---|
| 1 | [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) | Portal: Planes por Hub, Facturación, Control de Acceso y Gestión Operativa | `HU-01` .. `HU-06` (`SCRUM-2`..`SCRUM-7`) | ✅ Finalizada |
| 2 | [`SCRUM-8`](https://bmecdev.atlassian.net/browse/SCRUM-8) | Portal: Videos, Programación, Grupos de Hubs, OTA y Administración | `HU-07` .. `HU-11` (`SCRUM-13`..`SCRUM-17`) | 📋 Tareas por hacer |
| 3 | [`SCRUM-9`](https://bmecdev.atlassian.net/browse/SCRUM-9) | Motor de Premios, Captación de Leads y Canje en Caja (Rewards) | `HU-12` .. `HU-13` (`SCRUM-18`..`SCRUM-19`) | 📋 Tareas por hacer |
| 4 | [`SCRUM-10`](https://bmecdev.atlassian.net/browse/SCRUM-10) | Hardware Hub/Kiosco: Reproductor, Rotación Wayland, Wi-Fi Cifrado y OverlayFS | `HU-14` .. `HU-17` (`SCRUM-20`..`SCRUM-23`) | 📋 Tareas por hacer |
| 5 | [`SCRUM-11`](https://bmecdev.atlassian.net/browse/SCRUM-11) | Minijuegos Arcade CRT, WebRTC P2P, Publicidad Pre-Juego y Multijugador 1-4P | `HU-18` .. `HU-21` (`SCRUM-24`..`SCRUM-27`) | 📋 Tareas por hacer |
| 6 | [`SCRUM-12`](https://bmecdev.atlassian.net/browse/SCRUM-12) | Infraestructura, CI/CD Staging→Main, Sitios Web y Documentación | `HU-22` .. `HU-23` (`SCRUM-28`..`SCRUM-29`) | 📋 Tareas por hacer |

---

## 2. Catálogo Completo de Historias de Usuario y Test Cases

### Épica 1 — Portal: Planes por Hub, Facturación y RBAC ([`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1))
*(Detalle y evidencia QA completa en [`specs/001-portal-planes-hub-facturacion-rbac/spec.md`](../001-portal-planes-hub-facturacion-rbac/spec.md))*
- **`HU-01` ([`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2)):** Control de acceso y bloqueo inmediato de clientes deshabilitados o vencidos — `TC-01.1`..`TC-01.10`, `TC-CR.1` (**Automatizado PASS**).
- **`HU-02` ([`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3)):** Restricción del Kiosco Virtual (`/demo`) solo para Super Admin — `TC-02.1`..`TC-02.5` (**Automatizado PASS**).
- **`HU-03` ([`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4)):** Planes por Hub Mensual/Anual y cambio programado — `TC-03.1`..`TC-03.10`, `TC-CR.4` (**Automatizado PASS**).
- **`HU-04` ([`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5)):** Facturación, prorrateo mensual (28–31 días), descuento anual y arriendo — `TC-04.1`..`TC-04.11`, `TC-CR.2` (**Automatizado PASS**).
- **`HU-05` ([`SCRUM-6`](https://bmecdev.atlassian.net/browse/SCRUM-6)):** Gestión de juegos multiplayer y cuotas de videos/juegos por Hub — `TC-05.1`..`TC-05.8` (**Automatizado PASS**).
- **`HU-06` ([`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7)):** Operación de Hubs/Kioscos, renombrado, energía MQTT y API pública — `TC-06.1`..`TC-06.8` (**Automatizado PASS**).

---

### Épica 2 — Portal: Videos, Programación, Grupos de Hubs, OTA y Administración ([`SCRUM-8`](https://bmecdev.atlassian.net/browse/SCRUM-8))

| HU | Jira | Alcance | Happy Path | Edge Cases | Negative Path |
|---|---|---|---|---|---|
| **HU-07** | [`SCRUM-13`](https://bmecdev.atlassian.net/browse/SCRUM-13) | Carga, asignación, cuotas por Hub y gestión de videos comerciales (`upload.ts`, `/api/videos`, `video-server.js`) | `TC-07.1` Subir MP4; `TC-07.2` Asignar a Hubs; `TC-07.3` Desasignar; `TC-07.4` Filtro `UNASSIGNED` y reasignar | `TC-07.5` Límite exacto `maxVideosPerScreen`; `TC-07.6` Eliminar video huérfano; `TC-07.7` Caracteres especiales en nombre | `TC-07.8` Exceso de cuota; `TC-07.9` `screenIds` inválido (`400`); `TC-07.10` Archivo inválido (`400`); `TC-07.11` Multi-tenant (`403`); `TC-07.12` Inexistente (`404`) |
| **HU-08** | [`SCRUM-14`](https://bmecdev.atlassian.net/browse/SCRUM-14) | Programación de juegos, horarios y premios por Hub (`/api/schedules`, `/api/screens/[id]/game`) | `TC-08.1` Juego inmediato + MQTT; `TC-08.2` Campaña futura con premio; `TC-08.3` Borrar schedule | `TC-08.4` `endDate: null`; `TC-08.5` Downgrade dispara `syncScreenGames()`; `TC-08.6` `allowRewards: false` | `TC-08.7` Juego no permitido (`403`); `TC-08.8` `endDate < startDate` (`400`); `TC-08.9` Hub ajeno (`403`); `TC-08.10` Schedule inexistente (`404`) |
| **HU-09** | [`SCRUM-15`](https://bmecdev.atlassian.net/browse/SCRUM-15) | Grupos de Hubs (`ScreenGroup`) y aplicación masiva (`/api/screen-groups`, `/apply`) | `TC-09.1` Crear grupo; `TC-09.2` Aplicar campaña masiva; `TC-09.3` Editar/borrar grupo sin borrar Hubs | `TC-09.4` Grupo con 0 Hubs; `TC-09.5` Hubs con cuotas heterogéneas | `TC-09.6` Hub/grupo ajeno (`403`); `TC-09.7` Nombre vacío (`400`); `TC-09.8` Grupo inexistente (`404`) |
| **HU-10** | [`SCRUM-16`](https://bmecdev.atlassian.net/browse/SCRUM-16) | Energía HDMI-CEC (manual/cron), identificación visual y OTA programado (`/power`, `/identify`, `/cron/*`, `/update*`) | `TC-10.1` `POWER_OFF`/`POWER_ON`; `TC-10.2` Banner `/identify`; `TC-10.3` OTA `PENDING→EXECUTED`; `TC-10.4` Cancelar OTA | `TC-10.5` `autoPowerEnabled: false`; `TC-10.6` Horario cruzando medianoche; `TC-10.7` OTA Staging apunta a `staging` | `TC-10.8` Acción inválida (`400`); `TC-10.9` `CLIENT` intenta `SYSTEM_ALL` (`403`); `TC-10.10` Fecha `scheduledAt` inválida (`400`) |
| **HU-11** | [`SCRUM-17`](https://bmecdev.atlassian.net/browse/SCRUM-17) | Administración de Clientes (`/users`) y Catálogo de Planes con Descuento Anual (`/plans`) | `TC-11.1` Crear cliente PBKDF2; `TC-11.2` Crear/editar plan con descuento; `TC-11.3` Deshabilitar/reactivar | `TC-11.4` `maxGames: null` (VIP); `TC-11.5` `planEndsAt` normalizado `23:59:59.999Z`; `TC-11.6` Descuento 0% y 100% | `TC-11.7` Activar cliente vencido (`400`); `TC-11.8` Username duplicado/vacío (`400`/`409`); `TC-11.9` `CLIENT` bloqueado (`403`); `TC-11.10` Slug duplicado (`400`/`409`) |

---

### Épica 3 — Motor de Premios, Captación de Leads y Canje en Caja ([`SCRUM-9`](https://bmecdev.atlassian.net/browse/SCRUM-9))

| HU | Jira | Alcance | Happy Path | Edge Cases | Negative Path |
|---|---|---|---|---|---|
| **HU-12** | [`SCRUM-18`](https://bmecdev.atlassian.net/browse/SCRUM-18) | Evaluación de premio en móvil (`common-reward.js`), captura de lead y código temporal (`POST /api/rewards/claim`) | `TC-12.1` Superar `rewardMinScore` → lead + código + timer; `TC-12.2` Reclamo individual en 1–4P | `TC-12.3` `score === rewardMinScore`; `TC-12.4` Timer en `00:00` marca expirado; `TC-12.5` Sin premio / `allowRewards: false` | `TC-12.6` `score < rewardMinScore` rechazado en backend; `TC-12.7` `termsAccepted: false` o campos vacíos (`400`); `TC-12.8` `screenId` inexistente (`404`) |
| **HU-13** | [`SCRUM-19`](https://bmecdev.atlassian.net/browse/SCRUM-19) | Panel `/rewards`, canje de códigos en caja (`POST /api/rewards/redeem`) y borrado (`DELETE /api/rewards/leads/[id]`) | `TC-13.1` Canjear `PENDING → REDEEMED`; `TC-13.2` Listar leads propios; `TC-13.3` Eliminar lead propio | `TC-13.4` Código con espacios/minúsculas; `TC-13.5` Auto-expiración `PENDING → EXPIRED` | `TC-13.6` Doble canje (`400`/`409`); `TC-13.7` Código vencido (`400`/`410`); `TC-13.8` Lead de otro comercio (`403`/`404`); `TC-13.9` Código inexistente (`404`) |

---

### Épica 4 — Hardware Hub/Kiosco: Reproductor, Rotación, Wi-Fi Cifrado y OverlayFS ([`SCRUM-10`](https://bmecdev.atlassian.net/browse/SCRUM-10))

| HU | Jira | Alcance | Happy Path | Edge Cases | Negative Path |
|---|---|---|---|---|---|
| **HU-14** | [`SCRUM-20`](https://bmecdev.atlassian.net/browse/SCRUM-20) | Reproductor dual adaptativo (`screen/server.js`, `main.js`) y heartbeat | `TC-14.1` Dual video+juego; `TC-14.2` Solo juego centrado (0 videos); `TC-14.3` Solo video centrado (0 juegos); `TC-14.4` Heartbeat actualiza `lastSeen` | `TC-14.5` Transición en vivo solo-juego → dual por MQTT; `TC-14.6` Caché local ante caída de red; `TC-14.7` URLs dinámicas Staging vs Prod | `TC-14.8` Video corrupto/404 omitido sin congelar; `TC-14.9` `screenId` inexistente sin crash |
| **HU-15** | [`SCRUM-21`](https://bmecdev.atlassian.net/browse/SCRUM-21) | Rotación remota en vivo Wayland (`rotate.sh` + `kanshi`) y HDMI-CEC (`power.sh`) | `TC-15.1` `PORTRAIT→LANDSCAPE` <3s; `TC-15.2` `LANDSCAPE→PORTRAIT`; `TC-15.3` `POWER_OFF`/`POWER_ON` CEC | `TC-15.4` Sin `wlr-randr` en RPi 5 Lite usa `kanshi`; `TC-15.5` Persistencia tras reinicio | `TC-15.6` Fallback si TV no soporta CEC; `TC-15.7` Orientación inválida normaliza a `PORTRAIT` |
| **HU-16** | [`SCRUM-22`](https://bmecdev.atlassian.net/browse/SCRUM-22) | Escaneo Wi-Fi por MQTT y llave cifrada AES-256-GCM (MQTT/USB + OverlayFS) | `TC-16.1` Escaneo `WIFI_SCAN` reporta SSIDs y señal; `TC-16.2` `APPLY_WIFI_KEY` por Ethernet + reconexión en frío sin cable; `TC-16.3` Llave USB `myplayad-wifi.key` | `TC-16.4` Auto-activa `nmcli radio wifi on` (espera 8s); `TC-16.5` Persistencia `/boot/firmware` + `myplayad-wifi-boot.service` con OverlayFS | `TC-16.6` Llave de otro `screenId` rechazada; `TC-16.7` Tag GCM inválido / clave errónea no rompe Ethernet; `TC-16.8` `CLIENT` en Hub ajeno (`403`) |
| **HU-17** | [`SCRUM-23`](https://bmecdev.atlassian.net/browse/SCRUM-23) | Imagen ligera `screen-lite/` (OverlayFS, ZRAM) y OTA por entorno | `TC-17.1` Arranque limpio tras corte eléctrico con OverlayFS; `TC-17.2` OTA Staging sincroniza `origin/staging` | `TC-17.3` ZRAM evita OOM en RPi 4; `TC-17.4` Ciclo `disable-readonly` → update → `enable-readonly` | `TC-17.5` Sin acceso a GitHub aborta sin corromper repo; `TC-17.6` Hub Staging no descarga `main` |

---

### Épica 5 — Minijuegos Arcade CRT, WebRTC P2P, Publicidad Pre-Juego y Multijugador ([`SCRUM-11`](https://bmecdev.atlassian.net/browse/SCRUM-11))

| HU | Jira | Alcance | Happy Path | Edge Cases | Negative Path |
|---|---|---|---|---|---|
| **HU-18** | [`SCRUM-24`](https://bmecdev.atlassian.net/browse/SCRUM-24) | WebRTC `playerId`, QR local, nickname obligatorio y hardening móvil (`server/server.js`, `control/`) | `TC-18.1` QR local + nickname + WebRTC 60fps en iOS/Android; `TC-18.2` Desconexión limpia | `TC-18.3` Cola `pendingCandidates`; `TC-18.4` Sin `maxRetransmits: 0`; `TC-18.5` Anti-zoom/selección protegiendo `<input>` | `TC-18.6` Nickname vacío o <2 chars deshabilitado; `TC-18.7` Sala inválida no congela en `"Enlazando..."` |
| **HU-19** | [`SCRUM-25`](https://bmecdev.atlassian.net/browse/SCRUM-25) | Publicidad pre-juego obligatoria (`#ad-video-overlay` + `#ad-waiting-screen`) | `TC-19.1` Anuncio + cuenta regresiva → `game_start` activa controles; `TC-19.2` `GAME_AD_START`/`END` evita mezcla de audio | `TC-19.3` Sin video (`!videoUrl`) nunca envía `ad_playing`; `TC-19.4` Fallback timeout 65s | `TC-19.5` `onerror` en video libera partida; `TC-19.6` Autoplay rechazado manejado sin bloqueo |
| **HU-20** | [`SCRUM-26`](https://bmecdev.atlassian.net/browse/SCRUM-26) | Multijugador simultáneo 1–4P (`snake`, `duckhunt`, `galaga`, `invaders`, `pacman`) | `TC-20.1` 1 jugador; `TC-20.2` 4 jugadores simultáneos con 4 colores neón; `TC-20.3` Podio + `reward.js` individual | `TC-20.4` Desconexión de P2 no detiene a P1/P3/P4; `TC-20.5` Countdown 15s inicia automático | `TC-20.6` 5.º jugador recibe `"Sala llena (4/4)"`; `TC-20.7` Bloqueo de entrada con partida en curso |
| **HU-21** | [`SCRUM-27`](https://bmecdev.atlassian.net/browse/SCRUM-27) | Catálogo de 13 minijuegos CRT, `autoScale()`, `game.json` y soporte 100% teclado | `TC-21.1` Inicio rápido local + flechas/WASD 60fps + audio + Game Over; `TC-21.2` `node -c` 0 errores; `TC-21.3` Consistencia `game.json` ↔ `gamesCatalog.ts` | `TC-21.4` `resize`/`RESCALE` en TV 16:9 y 9:16; `TC-21.5` `keyup` detiene movimiento sin inercia | `TC-21.6` `game.json` roto o slug duplicado falla validación; `TC-21.7` `AudioContext` suspended sin excepción |

---

### Épica 6 — Infraestructura, CI/CD, Sitios Web y Documentación ([`SCRUM-12`](https://bmecdev.atlassian.net/browse/SCRUM-12))

| HU | Jira | Alcance | Happy Path | Edge Cases | Negative Path |
|---|---|---|---|---|---|
| **HU-22** | [`SCRUM-28`](https://bmecdev.atlassian.net/browse/SCRUM-28) | CI/CD Staging/Prod (`deploy-staging.yml`, `deploy.yml`, `git-flow-gatekeeper.yml`) y protección `main` | `TC-22.1` Push `staging` despliega VPS Staging; `TC-22.2` PR `staging→main` pasa gatekeeper | `TC-22.3` `README.md` protegido no rompe `deploy.yml`; `TC-22.4` `paths-ignore` en docs | `TC-22.5` Push directo a `main` bloqueado (hook local + GitHub `enforce_admins`); `TC-22.6` PR desde rama ≠ `staging` falla con `exit 1` |
| **HU-23** | [`SCRUM-29`](https://bmecdev.atlassian.net/browse/SCRUM-29) | Sitios web (`myplayad.com`, `boteromechatronics.com`), manuales Word/videos y Spec Kit | `TC-23.1` 3 formatos correctos en web (Hub, Kiosco Mediano Wi-Fi, Kiosco Grande 4G LTE); `TC-23.2` `md_to_docx.py` 0 errores; `TC-23.3` Spec Kit y `AGENTS.md` versionados | `TC-23.4` 0 ocurrencias de `"kiosko"` (con `k`) o `"4G"` en Kiosco Mediano | `TC-23.5` 0 frases obsoletas (`"TVs o Hubs existentes"`, contratos semestrales) |
