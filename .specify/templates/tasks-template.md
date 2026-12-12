# Lista de Tareas — `<NNN-feature-slug>`

> **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Especificación y Jira
- [ ] Revisar `.specify/memory/constitution.md` y `project-context.md`
- [ ] Crear Épica e Historias de Usuario + Test Cases (Happy/Edge/Negative) en Jira (`SCRUM`)

## Fase 2 — Implementación y Pruebas Unitarias
- [ ] Implementar cambios de dominio / API / UI
- [ ] Escribir pruebas unitarias en `portal/tests/unit/`
- [ ] Ejecutar `cd portal && npm run test:unit && npx tsc --noEmit` (0 errores)

## Fase 3 — Despliegue y Pruebas Funcionales en Staging
- [ ] Hacer commit y push **únicamente a `staging`**
- [ ] Verificar éxito de `deploy-staging.yml`
- [ ] Ejecutar pruebas funcionales reales contra `https://dev-portal.myplayad.com`
- [ ] Generar reporte en `reports/test-report.md`

## Fase 4 — Code Review y Cierre Jira
- [ ] Ejecutar `/code-review` y generar `reports/code-review.md` con Veredicto Final
- [ ] Resolver hallazgos Críticos/Altos/Medios antes de aprobar
- [ ] Transicionar tareas en Jira a `Finalizada` con comentario QA
- [ ] *(Solo con autorización explícita del usuario)* Abrir PR `staging -> main`
