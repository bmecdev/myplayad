# Lista de Tareas — `001-portal-planes-hub-facturacion-rbac`

> **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Especificación y Jira
- [x] Crear Épica [`SCRUM-1`](https://bmecdev.atlassian.net/browse/SCRUM-1) e Historias [`SCRUM-2`](https://bmecdev.atlassian.net/browse/SCRUM-2) .. [`SCRUM-7`](https://bmecdev.atlassian.net/browse/SCRUM-7) con Happy Path, Edge Cases y Negative Path.

## Fase 2 — Implementación y Pruebas Unitarias
- [x] Extraer `portal/src/lib/authCrypto.ts` con `crypto.timingSafeEqual` y re-exportar en `portal/src/lib/auth.ts`.
- [x] Implementar pruebas unitarias (`24/24 PASS`) en `portal/tests/unit/*.test.ts` + `npx tsc --noEmit` (0 errores).

## Fase 3 — Despliegue y Pruebas Funcionales en Staging
- [x] Corregir hallazgos de Code Review (`planEndsAt` en sesión activa, `annualPrice`/`annualDiscountPercent` en `GET /api/screens/[id]`, guard sin flash en `/demo`, validación `400` en nombre vacío) y subir a `staging` (`38bc36b`, deploy `#71` exitoso).
- [x] Crear suites funcionales reusables (`portal/tests/functional/jira-api-functional.mjs` y `jira-ui-functional.mjs`, commit `247857a`).
- [x] Ejecutar `102/102` pruebas (24 unit + 49 backend cURL + 22 API funcional + 7 UI Playwright) en `https://dev-portal.myplayad.com` y generar [reports/test-report.md](./reports/test-report.md).

## Fase 4 — Code Review y Cierre Jira
- [x] Emitir [reports/code-review.md](./reports/code-review.md) con Veredicto Final **`✅ APROBADO`**.
- [x] Transicionar `SCRUM-1` .. `SCRUM-7` a **`Finalizada`** con comentario QA en Jira.
- [ ] *(Pendiente autorización explícita del usuario)* Abrir PR `staging -> main` para desplegar a Producción.
