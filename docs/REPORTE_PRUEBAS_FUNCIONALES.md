# Reporte de Pruebas Funcionales y Unitarias — Portal MyPlayAd

| Campo | Valor |
|---|---|
| **Fecha de ejecución** | 2026-12-12 09:43 (-05:00) |
| **Entorno objetivo** | Staging (`https://dev-portal.myplayad.com`) |
| **Rama / Commit base** | `staging` (`38bc36b`) |
| **Proyecto Jira** | [`SCRUM` — myplayad](https://bmecdev.atlassian.net/browse/SCRUM-1) (`SCRUM-1` .. `SCRUM-7`) |
| **Resultado Global** | **✅ 102 / 102 CASOS APROBADOS (0 FALLOS)** |

---

## 1. Resumen Ejecutivo por Suite

| Suite | Script / Comando | Pasados | Fallados | Estado |
|---|---|---:|---:|---|
| **Pruebas Unitarias (Node Test Runner)** | `cd portal && npm run test:unit` | 24 | 0 | ✅ PASS |
| **Pruebas Funcionales Backend (cURL)** | `./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend --target https://dev-portal.myplayad.com` | 49 | 0 | ✅ PASS |
| **Pruebas Funcionales API (Historias Jira)** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:api` | 22 | 0 | ✅ PASS |
| **Pruebas Funcionales UI (Playwright)** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:ui` | 7 | 0 | ✅ PASS |
| **TOTAL** | | **102** | **0** | **✅ 100% PASS** |

---

## 2. Detalle — Pruebas Funcionales API (`portal/tests/functional/jira-api-functional.mjs`)

| TC | Jira | Tipo | Caso de Prueba | Evidencia | Tiempo | Estado |
|---|---|---|---|---|---:|---|
| `TC-01.2` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Happy Path | Login `SUPER_ADMIN` | `HTTP 200` | 336 ms | ✅ PASS |
| `TC-01.9` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Negative Path | Login con credenciales vacías retorna 400 | `HTTP 400` | 266 ms | ✅ PASS |
| `TC-01.10` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Negative Path | Endpoint `/api/screens` sin sesión retorna 401 | `HTTP 401` | 95 ms | ✅ PASS |
| `TC-CR.4` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Negative Path | Crear Hub con nombre vacío retorna 400 | `HTTP 400` | 133 ms | ✅ PASS |
| `TC-01.4` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Edge Case | Cliente con suscripción vencida bloqueado en login (403) | `HTTP 403` | 102 ms | ✅ PASS |
| `TC-01.1` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Happy Path | Login de `CLIENT` activo retorna 200 | `HTTP 200` | 100 ms | ✅ PASS |
| `TC-01.3` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Edge Case | Revocación en caliente de sesión activa al deshabilitar cliente (401) | `HTTP 401` | 101 ms | ✅ PASS |
| `TC-01.7` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Negative Path | Login de cliente deshabilitado retorna 403 | `HTTP 403` | 105 ms | ✅ PASS |
| `TC-CR.1` | [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) | Edge Case | Sesión activa invalidada inmediatamente si `planEndsAt` venció (401) | `HTTP 401` | 93 ms | ✅ PASS |
| `TC-03.7` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Negative Path | `CLIENT` no puede crear Hubs (403) | `HTTP 403` | 98 ms | ✅ PASS |
| `TC-03.1` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Happy Path | Crear Hub con `planBillingCycle: "ANNUAL"` | `HTTP 201 / ANNUAL` | 112 ms | ✅ PASS |
| `TC-04.11` | [`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5) | Negative Path | Hardware `OWN` fuerza `hardwareMonthlyPrice=0` | `price=0` | 0 ms | ✅ PASS |
| `TC-06.5` | [`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7) | Edge Case | Orientación `HORIZONTAL` normaliza a `LANDSCAPE` | `orientation=LANDSCAPE` | 0 ms | ✅ PASS |
| `TC-CR.2` | [`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5) | Happy Path | `GET /api/screens/[id]` expone `annualPrice` y `annualDiscountPercent` | `HTTP 200` | 100 ms | ✅ PASS |
| `TC-03.5` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Edge Case | Ciclo inválido `SEMIANNUAL` normaliza a `MONTHLY` | `HTTP 200 / MONTHLY` | 108 ms | ✅ PASS |
| `TC-03.3` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Happy Path | Cliente programa cambio de plan y modalidad `ANNUAL` | `HTTP 200` | 118 ms | ✅ PASS |
| `TC-03.4` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Edge Case | Cliente cancela cambio pendiente enviando plan+ciclo actual | `HTTP 200` | 100 ms | ✅ PASS |
| `TC-03.9` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Negative Path | Plan inexistente en `plan-change` retorna 404 | `HTTP 404` | 100 ms | ✅ PASS |
| `TC-03.10` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Negative Path | Hub inexistente en `plan-change` retorna 404 | `HTTP 404` | 98 ms | ✅ PASS |
| `TC-06.1` | [`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7) | Happy Path | Cliente renombra su propio Hub | `HTTP 200` | 104 ms | ✅ PASS |
| `TC-03.8` | [`SCRUM-4`](https://bmecdev.atlassian.net/browse/SCRUM-4) | Negative Path | Otro cliente bloqueado (403) en `plan-change` de Hub ajeno | `HTTP 403` | 94 ms | ✅ PASS |
| `TC-06.7` | [`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7) | Negative Path | Otro cliente bloqueado (403) al renombrar Hub ajeno | `HTTP 403` | 126 ms | ✅ PASS |

*(Todos los usuarios y Hubs temporales creados durante la prueba fueron eliminados en el bloque `finally`.)*

---

## 3. Detalle — Pruebas Funcionales UI Playwright (`portal/tests/functional/jira-ui-functional.mjs`)

| TC | Jira | Tipo | Caso de Prueba | Evidencia | Tiempo | Estado |
|---|---|---|---|---|---:|---|
| `TC-02.4` | [`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3) | Negative Path | Sidebar `CLIENT` oculta Kiosco Virtual | Enlace ausente | 2820 ms | ✅ PASS |
| `TC-04.3a` | [`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5) | Happy Path | Sidebar `CLIENT` muestra Mi Facturación | Enlace visible | 0 ms | ✅ PASS |
| `TC-02.2` | [`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3) | Edge Case | Acceso directo `CLIENT` a `/demo?screenId=test` redirige a `/` | URL final: `https://dev-portal.myplayad.com/` | 3412 ms | ✅ PASS |
| `TC-04.3b` | [`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5) | Happy Path | Página `/billing` renderiza desglose de facturación para `CLIENT` | Vista cargada | 2135 ms | ✅ PASS |
| `TC-02.1a` | [`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3) | Happy Path | Sidebar `SUPER_ADMIN` muestra Kiosco Virtual | Enlace visible | 3071 ms | ✅ PASS |
| `TC-04.9` | [`SCRUM-5`](https://bmecdev.atlassian.net/browse/SCRUM-5) | Negative Path | Sidebar `SUPER_ADMIN` oculta Mi Facturación | Enlace ausente | 0 ms | ✅ PASS |
| `TC-02.1b` | [`SCRUM-3`](https://bmecdev.atlassian.net/browse/SCRUM-3) | Happy Path | `SUPER_ADMIN` accede y opera `/demo` | URL final: `https://dev-portal.myplayad.com/demo` | 3422 ms | ✅ PASS |

---

## 4. Detalle — Suite Oficial Backend cURL (`/test-portal --backend`)

| Módulo | Aserciones Pasadas | Falladas | Estado |
|---|---:|---:|---|
| `01 - Autenticación y Sesiones` | 12 | 0 | ✅ PASS |
| `02 - Planes y Cuotas` | 6 | 0 | ✅ PASS |
| `03 - Pantallas y Control Remoto (MQTT)` | 14 | 0 | ✅ PASS |
| `04 - Videos y Asignaciones` | 11 | 0 | ✅ PASS |
| `05 - Endpoints Públicos Kiosk (CORS + Heartbeat)` | 6 | 0 | ✅ PASS |
| **Subtotal Backend cURL** | **49** | **0** | **✅ PASS** |

---

## 5. Cómo Re-ejecutar Todas las Pruebas

```bash
# 1. Pruebas unitarias (local, ~90 ms)
cd portal && npm run test:unit

# 2. Pruebas funcionales API + UI contra Staging
cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional

# 3. Suite oficial Backend cURL contra Staging
./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend --target https://dev-portal.myplayad.com
```
