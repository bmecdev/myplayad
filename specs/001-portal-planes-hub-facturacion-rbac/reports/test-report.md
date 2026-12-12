# Reporte de Pruebas — `001-portal-planes-hub-facturacion-rbac`

| Campo | Valor |
|---|---|
| **Fecha** | 2026-12-12 09:43 (-05:00) |
| **Entorno** | Staging (`https://dev-portal.myplayad.com`) |
| **Rama / Commit** | `staging` (`38bc36b` / `247857a`) |
| **Jira** | [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) .. [`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7) |
| **Resultado Global** | **✅ 102 / 102 PASS (0 fallos)** |

---

## 1. Resumen por Suite

| Suite | Comando | Pasados | Fallados | Estado |
|---|---|---:|---:|---|
| **Unitarias** | `cd portal && npm run test:unit` | 24 | 0 | ✅ PASS |
| **Backend cURL oficial** | `./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend --target https://dev-portal.myplayad.com` | 49 | 0 | ✅ PASS |
| **Funcional API (Jira)** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:api` | 22 | 0 | ✅ PASS |
| **Funcional UI (Playwright)** | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:ui` | 7 | 0 | ✅ PASS |
| **TOTAL** | | **102** | **0** | **✅ 100% PASS** |

---

## 2. Evidencia Detallada
El desglose completo caso por caso (tiempos en ms, códigos HTTP y URLs verificadas) se encuentra también en [docs/REPORTE_PRUEBAS_FUNCIONALES.md](../../../docs/REPORTE_PRUEBAS_FUNCIONALES.md):
- **API Funcional (`22/22 PASS`):** `TC-01.1`, `01.2`, `01.3`, `01.4`, `01.7`, `01.9`, `01.10`, `TC-CR.1`, `TC-CR.2`, `TC-CR.4`, `TC-03.1`, `03.3`, `03.4`, `03.5`, `03.7`, `03.8`, `03.9`, `03.10`, `TC-04.11`, `TC-06.1`, `06.5`, `06.7`.
- **UI Playwright (`7/7 PASS`):** `TC-02.1a`, `02.1b`, `02.2`, `02.4`, `TC-04.3a`, `04.3b`, `04.9`.
- **Unitarias (`24/24 PASS`):** `auth.test.ts` (6/6), `billing.test.ts` (14/14), `gamesCatalog.test.ts` (4/4) + `npx tsc --noEmit` (0 errores).
- **Backend cURL (`49/49 PASS`):** Autenticación (12), Planes (6), Hubs/MQTT (14), Videos (11), Kiosk Público CORS/Heartbeat (6).
