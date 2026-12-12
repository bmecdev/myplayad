# Reporte de Pruebas — `<NNN-feature-slug>`

| Campo | Valor |
|---|---|
| **Fecha** | YYYY-MM-DD HH:mm (-05:00) |
| **Entorno** | Staging (`https://dev-portal.myplayad.com`) |
| **Rama / Commit** | `staging` (`<sha>`) |
| **Jira** | `SCRUM-X` |
| **Resultado Global** | ✅ X / X PASS (0 fallos) |

---

## 1. Resumen por Suite
| Suite | Comando | Pasados | Fallados | Estado |
|---|---|---:|---:|---|
| Unitarias | `cd portal && npm run test:unit` | 0 | 0 | ✅ PASS |
| Funcional API | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:api` | 0 | 0 | ✅ PASS |
| Funcional UI | `cd portal && BASE_URL=https://dev-portal.myplayad.com npm run test:functional:ui` | 0 | 0 | ✅ PASS |
| Backend cURL | `./.agents/skills/test-portal/scripts/run-portal-tests.sh --backend --target https://dev-portal.myplayad.com` | 0 | 0 | ✅ PASS |

---

## 2. Evidencia Caso por Caso
| TC | Jira | Tipo | Escenario | Evidencia | Tiempo | Estado |
|---|---|---|---|---|---:|---|
| `TC-01.1` | `SCRUM-X` | Happy Path | ... | `HTTP 200` | 100 ms | ✅ PASS |
