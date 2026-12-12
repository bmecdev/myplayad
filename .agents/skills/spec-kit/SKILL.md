---
name: spec-kit
description: Flujo oficial GitHub Spec Kit (Spec-Driven Development) para MyPlayAd (/spec-kit). Lee la constitución y el contexto de proyecto, crea Épica/HUs/Test Cases (Happy Path, Edge Cases, Negative Path) en Jira y specs/<NNN-slug>/, implementa con pruebas unitarias, sube a staging, ejecuta pruebas funcionales reales en Staging, genera reportes MD en reports/ y dispara /code-review.
---

# Flujo GitHub Spec Kit — MyPlayAd (`/spec-kit`)

Usa este skill siempre que el usuario ejecute `/spec-kit` o solicite diseñar, especificar, implementar y validar una nueva funcionalidad siguiendo Spec-Driven Development.

## Regla Inmutable
- **NUNCA** hacer push, merge ni despliegue a `main` sin autorización explícita del usuario.
- Todo cambio se trabaja, sube y valida primero en **`staging`** (`https://dev-portal.myplayad.com`).

## Procedimiento Obligatorio (7 Fases)

### Fase 1 — Cargar Constitución y Contexto Vivo
1. Leer `.specify/memory/constitution.md` y `.specify/memory/project-context.md`.
2. Revisar `specs/README.md` para asignar el siguiente número consecutivo `NNN` (`002`, `003`, ...).

### Fase 2 — Jira (HUs + Test Cases) y `specs/<NNN-slug>/spec.md`
1. Crear en Jira (`bmecdev.atlassian.net`, proyecto `SCRUM`) la Épica (si aplica) y las Historias de Usuario (`Historia`) con:
   - Formato `Como ... Quiero ... Para ...`
   - Criterios de aceptación verificables
   - **Test Cases completos**: **Happy Path**, **Edge Cases** (casos borde) y **Negative Path** (camino negativo).
2. Crear `specs/<NNN-slug>/spec.md` usando `.specify/templates/spec-template.md`, vinculando las claves de Jira.

### Fase 3 — Plan Técnico y Tareas (`plan.md` y `tasks.md`)
1. Crear `specs/<NNN-slug>/plan.md` (`.specify/templates/plan-template.md`) detallando cambios en Prisma, APIs, UI y estrategia QA.
2. Crear `specs/<NNN-slug>/tasks.md` (`.specify/templates/tasks-template.md`) con el checklist ordenado.

### Fase 4 — Implementación y Pruebas Unitarias
1. Crear una rama de trabajo desde `staging`: `git checkout -b feat/<slug>` (o `fix/<slug>` / `game/<slug>`).
2. Implementar los cambios cumpliendo `.specify/memory/constitution.md`.
3. Agregar o ampliar pruebas unitarias en `portal/tests/unit/*.test.ts` cubriendo Happy Path, Edge Cases y Negative Path.
4. Ejecutar `cd portal && npm run test:unit && npx tsc --noEmit && npm run test:functional:audit456` hasta obtener **0 errores**.

### Fase 5 — PR a `staging` (Auto-merge) y Pruebas Funcionales Reales
1. Hacer `git push origin feat/<slug>`, abrir PR hacia `staging` (`gh pr create --base staging`) y habilitar auto-merge (`gh pr merge --auto --merge`).
2. Esperar a que `QA Unitarias, TypeScript y Auditoría` pase en verde, se haga el merge a `staging` y `deploy-staging.yml` (incluyendo el job `Pruebas Funcionales en Staging`) termine en verde (`gh run watch`).
3. Verificar los resultados contra **`https://dev-portal.myplayad.com`** (API + Épicas 2&3 + Playwright UI + cURL backend).
4. Limpiar siempre datos temporales de prueba en `finally`.

### Fase 6 — Reporte de Pruebas y Code Review
1. Generar `specs/<NNN-slug>/reports/test-report.md` usando `.specify/templates/test-report-template.md` con la evidencia real (HTTP, URLs, tiempos, 0 fallos).
2. Ejecutar el flujo del skill **`/code-review`** (`.agents/skills/code-review/SKILL.md`) para generar `specs/<NNN-slug>/reports/code-review.md` con su **Veredicto Final**.
3. Si hay hallazgos Críticos o Altos, corregirlos en `staging` y re-ejecutar las pruebas antes de aprobar.

### Fase 7 — Actualizar Índice, Contexto y Jira
1. Registrar la nueva feature en `specs/README.md` y actualizar `.specify/memory/project-context.md` si cambió el dominio o la arquitectura.
2. Transicionar las historias verificadas en Jira a **`Finalizada`** con comentario QA.
3. Informar al usuario que todo está verificado en **Staging** y esperar su autorización explícita antes de abrir el PR `staging -> main`.
