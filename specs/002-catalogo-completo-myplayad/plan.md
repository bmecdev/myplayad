# Plan Técnico de Cobertura — `002-catalogo-completo-myplayad`

> **Spec:** [spec.md](./spec.md)

---

## 1. Mapa de Subsistemas a Código Fuente

| Épica | Subsistemas y Rutas Clave |
|---|---|
| **Épica 1 (`SCRUM-1`)** | `portal/src/lib/{auth.ts,authCrypto.ts,billing.ts,gamesCatalog.ts}`, `portal/src/app/{billing,demo,games,screens}/`, `portal/src/app/api/{auth,screens,plans}/` |
| **Épica 2 (`SCRUM-8`)** | `portal/src/pages/api/upload.ts`, `portal/src/app/{videos,users,plans}/`, `portal/src/app/api/{videos,schedules,screen-groups,users,cron,screens/update*}/`, `server/video-server.js` |
| **Épica 3 (`SCRUM-9`)** | `portal/src/app/rewards/`, `portal/src/app/api/rewards/{claim,redeem,leads}/`, `games/common-reward.js`, `games/*/control/reward.js` |
| **Épica 4 (`SCRUM-10`)** | `screen/{server.js,frontend/main.js,rotate.sh,power.sh,wifi-key-apply.js,usb-wifi-trigger.sh,update.sh}`, `screen-lite/{setup_lite.sh,setup_rpi4.sh,scripts/*,systemd/*}`, `portal/src/app/api/screens/[id]/{wifi-scan,wifi-key}/` |
| **Épica 5 (`SCRUM-11`)** | `server/server.js`, `games/{arkanoid,circus,cybercanyon,duckhunt,galaga,invaders,megaman,outrun,pacman,pinball,skyroads,snake,starwars}/{game,control,game.json}` |
| **Épica 6 (`SCRUM-12`)** | `.github/workflows/{deploy-staging.yml,deploy.yml,git-flow-gatekeeper.yml}`, `.specify/`, `specs/`, `.agents/skills/`, `docs/`, `../html/{myplayad.com,boteromechatronics.com}` |

## 2. Estrategia de Automatización Incremental por Prioridad
1. **Nivel 1 (Ya automatizado — 102/102 PASS en Staging):** Épica 1 (`SCRUM-1..7`).
2. **Nivel 2 (Siguiente sprint QA sugerido):** Automatizar pruebas funcionales API en Staging para **Épica 2** (Videos/Cuotas, Schedules, Screen Groups, Users/Plans) y **Épica 3** (Rewards Claim/Redeem/Expiración/Doble canje).
3. **Nivel 3 (Verificación de sintaxis e integridad):** Script automatizado de integridad para los 13 juegos (`node -c`, `game.json` ↔ `gamesCatalog.ts`, verificación de `preventZoomAndSelection` y `#ad-video-overlay`) y verificación de scripts bash/python en `screen/`.
