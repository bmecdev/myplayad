# Lista de Tareas — `002-catalogo-completo-myplayad`

> **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Inventario y Backlog Completo en Jira (`SCRUM`)
- [x] Auditar 100% del repositorio (`portal/`, `server/`, `screen/`, `screen-lite/`, `games/`, `.github/`, `docs/`).
- [x] Crear 5 nuevas Épicas (`SCRUM-8` .. `SCRUM-12`) complementando `SCRUM-1` (6 Épicas totales).
- [x] Crear 17 nuevas Historias de Usuario detalladas (`HU-07` .. `HU-23`, `SCRUM-13` .. `SCRUM-29`) con criterios de aceptación y Test Cases (Happy Path, Edge Cases, Negative Path).
- [x] Consolidar especificación maestra en `specs/002-catalogo-completo-myplayad/spec.md`, `plan.md` y `tasks.md`.

## Fase 2 — Automatización QA y Reportes de Toda la Plataforma
- [x] Suite funcional en Staging para Épica 2 (`SCRUM-13` .. `SCRUM-17`: Schedules, Screen Groups, Power/Identify/OTA, Users/Plans) — `portal/tests/functional/epics-2-3-functional.mjs`.
- [x] Suite funcional en Staging para Épica 3 (`SCRUM-18` .. `SCRUM-19`: Rewards Claim, Redeem, Aislamiento Multi-tenant y Anti-Doble Canje) + corrección de `screen.plan.allowRewards` en `rewards/claim`.
- [x] Auditoría estática e integridad de Épicas 4, 5 y 6 (`SCRUM-20` .. `SCRUM-29`: `screen/`, `screen-lite/`, 13 minijuegos, CI/CD, Spec Kit y manuales) — `portal/tests/functional/epics-4-5-6-audit.mjs`.
- [x] Generar reportes consolidados en [reports/test-report.md](./reports/test-report.md) (`144/144 PASS`) y [reports/code-review.md](./reports/code-review.md) (`✅ APROBADO`).
