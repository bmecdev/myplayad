# Contexto del Proyecto — MyPlayAd

> Documento vivo de contexto de negocio, arquitectura, stack, entornos e integraciones de **MyPlayAd**. Se consulta al inicio de cada ciclo `/spec-kit` y `/code-review`.

---

## 1. Visión de Producto
**MyPlayAd** combina **cartelería digital publicitaria** con **minijuegos arcade retro controlados desde el celular vía WebRTC** (sin instalar apps). Los comercios instalan un **Hub MyPlayAd** (conectado a su TV existente) o un **Kiosco Mediano / Grande**, gestionan sus videos comerciales, juegos interactivos, premios y facturación desde el **Portal Web MyPlayAd**.

---

## 2. Arquitectura y Repositorio
| Componente | Carpeta | Stack | Responsabilidad |
|---|---|---|---|
| **Portal Web & APIs** | `portal/` | Next.js 16 (App Router), React 19, TypeScript, Prisma 7, PostgreSQL, MQTT | Gestión de Clientes, Hubs, Planes, Facturación, Videos, Juegos, Premios, Wi-Fi y Kiosco Virtual |
| **Servidor Signaling & Docker** | `server/` | Node.js, WebSockets, Docker Compose (Postgres, Mosquitto, Signaling, Videos, Portal) | Señalización WebRTC (`playerId`), broker MQTT, servidor de videos |
| **Reproductor Kiosco / Hub** | `screen/` y `screen-lite/` | Node.js, HTML5/CSS/JS, Raspberry Pi OS (`labwc` + `kanshi` + OverlayFS) | Reproducción dual video+juego, rotación Wayland, HDMI-CEC, Wi-Fi MQTT/USB |
| **Minijuegos Arcade** | `games/<slug>/` | HTML5 Canvas, WebRTC DataChannel, Web Audio API | 13+ juegos retro (5 de ellos multijugador 1–4P: `snake`, `duckhunt`, `galaga`, `invaders`, `pacman`) |
| **Sitios Web Corporativos** | `../html/myplayad.com` y `../html/boteromechatronics.com` | HTML/CSS/JS estático en Nginx VPS | Landing comercial unificada (Hub, Kiosco Mediano Wi-Fi, Kiosco Grande 4G LTE) |
| **Documentación & Specs** | `.specify/`, `specs/`, `docs/` | GitHub Spec Kit (Markdown) + Manuales `.docx` + Videos Playwright | Contexto vivo, especificaciones por feature, reportes QA y code reviews |

---

## 3. Entornos y URLs Oficiales
| Servicio | Staging (rama `staging`) | Producción (rama `main` — protegida) |
|---|---|---|
| **Portal Web** | `https://dev-portal.myplayad.com` | `https://portal.myplayad.com` |
| **Juegos / Pantalla** | `https://dev.myplayad.com/<slug>/` | `https://games.myplayad.com/<slug>/` |
| **Controlador Móvil** | `https://dev-controllers.myplayad.com/<slug>/` | `https://controllers.myplayad.com/<slug>/` |
| **Servidor de Videos** | `https://dev-videos.myplayad.com` | `https://videos.myplayad.com` |

- **VPS:** `31.97.43.72` (CI/CD automático vía `.github/workflows/deploy-staging.yml` para `staging` y `deploy.yml` para `main`).
- **Jira:** `https://bmecdev.atlassian.net` — Proyecto **`SCRUM`** (`myplayad`).

---

## 4. Modelo de Dominio Clave (Portal)
- **`User`:** `SUPER_ADMIN` | `CLIENT`, `isActive`, `planStartsAt`, `planEndsAt`, `billingCycle`.
- **`Plan`:** `name`, `slug`, `monthlyPrice`, `annualPrice`, `annualDiscountPercent` (0–100%), `maxVideosPerScreen`, `maxGames` (`null` = ilimitado), `allowRewards`.
- **`Screen` (Hub / Kiosco):** `name`, `userId`, `planId`, `planBillingCycle` (`MONTHLY` | `ANNUAL`), `pendingPlanId`, `pendingPlanBillingCycle`, `hardwareType` (`OWN` | `HUB` | `KIOSK_MEDIUM` | `KIOSK_LARGE`), `hardwareMonthlyPrice`, `orientation` (`PORTRAIT` | `LANDSCAPE`), `selectedGames`.

---

## 5. Suites de Pruebas Disponibles
- **Unitarias (`portal/tests/unit/*.test.ts`):** `cd portal && npm run test:unit` (Node v22 native test runner + `--experimental-strip-types`).
- **Funcionales API Jira (`portal/tests/functional/jira-api-functional.mjs`):** `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:api`.
- **Funcionales UI Playwright (`portal/tests/functional/jira-ui-functional.mjs`):** `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:ui`.
- **Backend cURL oficial:** `./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend --target https://dev-portal.myplayad.com`.
