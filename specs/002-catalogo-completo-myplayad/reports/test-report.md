# Reporte Global de Pruebas — `002-catalogo-completo-myplayad`

| Campo | Valor |
|---|---|
| **Fecha** | 2026-12-12 10:15 (-05:00) |
| **Entorno objetivo** | Staging (`https://dev-portal.myplayad.com`) + Auditoría de Repositorio Completo |
| **Rama** | `staging` |
| **Cobertura Jira** | **6 Épicas (`SCRUM-1`, `SCRUM-8..12`)** · **23 Historias (`SCRUM-2..7`, `SCRUM-13..29`)** |
| **Resultado Global** | **✅ 144 / 144 CASOS APROBADOS (0 FALLOS)** |

---

## 1. Resumen Consolidado de Todas las Suites

| Suite | Comando | Épicas Cubiertas | Pasados | Fallados | Estado |
|---|---|---|---:|---:|---|
| **Unitarias Portal** | `cd portal && npm run test:unit` | Épica 1 | 24 | 0 | ✅ PASS |
| **Backend cURL Oficial** | `./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend --target https://dev-portal.myplayad.com` | Épicas 1, 2 | 49 | 0 | ✅ PASS |
| **Funcional API (Épica 1)** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:api` | Épica 1 | 22 | 0 | ✅ PASS |
| **Funcional UI Playwright** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:ui` | Épica 1 | 7 | 0 | ✅ PASS |
| **Funcional API (Épicas 2 & 3)** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:epics23` | Épicas 2, 3 | 29 | 0 | ✅ PASS |
| **Auditoría Estática & Juegos** | `cd portal && npm run test:functional:audit456` | Épicas 4, 5, 6 | 13 | 0 | ✅ PASS |
| **TOTAL GLOBAL MYPLAYAD** | | **Épicas 1–6** | **144** | **0** | **✅ 100% PASS** |

---

## 2. Evidencia Ejecutada — Épicas 2 & 3 (`portal/tests/functional/epics-2-3-functional.mjs`)

| TC | Jira | Tipo | Escenario | Evidencia | Tiempo | Estado |
|---|---|---|---|---|---:|---|
| `TC-11.2` | `SCRUM-17` | Happy Path | `SUPER_ADMIN` crea plan con descuento anual 15% y `allowRewards=true` | `HTTP 201` | 132 ms | ✅ PASS |
| `TC-11.1` | `SCRUM-17` | Happy Path | `SUPER_ADMIN` crea cliente nuevo con vigencia válida | `HTTP 201` | 149 ms | ✅ PASS |
| `TC-11.8` | `SCRUM-17` | Negative Path | Crear usuario con campos obligatorios faltantes retorna 400 | `HTTP 400` | 119 ms | ✅ PASS |
| `TC-11.9` | `SCRUM-17` | Negative Path | `CLIENT` no puede crear planes (403) | `HTTP 403` | 112 ms | ✅ PASS |
| `TC-08.2` | `SCRUM-14` | Happy Path | Cliente programa juego activo con premio en Hub con `allowRewards=true` | `HTTP 201` | 195 ms | ✅ PASS |
| `TC-08.6` | `SCRUM-14` | Edge Case | Schedule en Hub con plan restringido/sin juego activado rechazado (403) | `HTTP 403` | 108 ms | ✅ PASS |
| `TC-08.9` | `SCRUM-14` | Negative Path | `CLIENT` no puede crear schedule en Hub de otro cliente (403) | `HTTP 403` | 110 ms | ✅ PASS |
| `TC-08.10` | `SCRUM-14` | Negative Path | Eliminar schedule inexistente retorna 404 | `HTTP 404` | 107 ms | ✅ PASS |
| `TC-09.7` | `SCRUM-15` | Negative Path | Crear grupo de Hubs sin nombre retorna 400 | `HTTP 400` | 108 ms | ✅ PASS |
| `TC-09.6` | `SCRUM-15` | Negative Path | `CLIENT` no puede incluir Hub de otro cliente en su grupo (403) | `HTTP 403` | 107 ms | ✅ PASS |
| `TC-09.1` | `SCRUM-15` | Happy Path | Cliente crea grupo de Hubs propio con 2 Hubs | `HTTP 201` | 153 ms | ✅ PASS |
| `TC-09.3` | `SCRUM-15` | Happy Path | Cliente elimina grupo propio sin afectar Hubs | `HTTP 200` | 118 ms | ✅ PASS |
| `TC-09.8` | `SCRUM-15` | Negative Path | Operación sobre grupo inexistente retorna 404 | `HTTP 404` | 107 ms | ✅ PASS |
| `TC-10.1` | `SCRUM-16` | Happy Path | Control de energía individual `POWER_OFF` en Hub propio | `HTTP 200` | 118 ms | ✅ PASS |
| `TC-10.8` | `SCRUM-16` | Negative Path | Acción de energía inválida retorna 400 | `HTTP 400` | 106 ms | ✅ PASS |
| `TC-10.2` | `SCRUM-16` | Happy Path | Comando `/identify` en Hub propio retorna 200 | `HTTP 200` | 100 ms | ✅ PASS |
| `TC-10.9` | `SCRUM-16` | Negative Path | `CLIENT` no puede programar OTA `SYSTEM_ALL` (403) | `HTTP 403` | 109 ms | ✅ PASS |
| `TC-10.10` | `SCRUM-16` | Negative Path | OTA programado en el pasado retorna 400 | `HTTP 400` | 110 ms | ✅ PASS |
| `TC-10.3` | `SCRUM-16` | Happy Path | Cliente programa OTA `SINGLE` futuro en estado `PENDING` | `HTTP 201` | 114 ms | ✅ PASS |
| `TC-10.4` | `SCRUM-16` | Happy Path | Cliente cancela OTA programado | `HTTP 200` | 114 ms | ✅ PASS |
| `TC-12.7` | `SCRUM-18` | Negative Path | Reclamo de premio sin aceptar términos retorna 400 | `HTTP 400` | 102 ms | ✅ PASS |
| `TC-12.6` | `SCRUM-18` | Negative Path | Reclamo con puntaje insuficiente (`499 < 500`) rechazado por backend (400) | `HTTP 400` | 104 ms | ✅ PASS |
| `TC-12.8` | `SCRUM-18` | Negative Path | Reclamo sobre `screenId` inexistente retorna 404 | `HTTP 404` | 100 ms | ✅ PASS |
| `TC-12.1` | `SCRUM-18` | Happy Path | Reclamo con puntaje exacto (`500 === 500`) genera código `WIN-XXXX` | `HTTP 200 / WIN-EKX7` | 115 ms | ✅ PASS |
| `TC-13.4` | `SCRUM-19` | Edge Case | Búsqueda de código con minúsculas y espacios resuelve `PENDING` | `HTTP 200` | 114 ms | ✅ PASS |
| `TC-13.8` | `SCRUM-19` | Negative Path | Otro comercio bloqueado al intentar canjear código ajeno (404 multi-tenant) | `HTTP 404` | 108 ms | ✅ PASS |
| `TC-13.1` | `SCRUM-19` | Happy Path | Cajero valida y canjea código `PENDING -> REDEEMED` | `HTTP 200` | 111 ms | ✅ PASS |
| `TC-13.6` | `SCRUM-19` | Negative Path | Doble canje del mismo código rechazado (400) | `HTTP 400` | 110 ms | ✅ PASS |
| `TC-13.9` | `SCRUM-19` | Negative Path | Código inexistente retorna 404 | `HTTP 404` | 108 ms | ✅ PASS |

---

## 3. Evidencia Ejecutada — Épicas 4, 5 & 6 (`portal/tests/functional/epics-4-5-6-audit.mjs`)
- **Épica 4 (`screen/` & `screen-lite/`):** 5/5 JS válidos (`node -c`), 7/7 scripts Bash válidos (`bash -n`), `set_rotation.py` válido (`py_compile`), soporte `kanshi` verificado, `nmcli ['radio','wifi','on']` + `--file` verificado.
- **Épica 5 (`games/` & `server/`):** **13/13 juegos** verificados — 52/52 JS válidos, 13/13 `game.json` válidos, 13/13 `qrcode.min.js`, 13/13 `preventZoomAndSelection`, 13/13 overlays de publicidad pre-juego (`#ad-video-overlay` + `#ad-waiting-screen`), 13/13 paridad con `gamesCatalog.ts` y 5 juegos multijugador 1–4P.
- **Épica 6 (CI/CD & Docs):** 7/7 archivos de workflows y GitHub Spec Kit presentes; 0 ocurrencias de `"kiosko"` (con `k`) en ambos manuales oficiales.
