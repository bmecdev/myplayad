---
name: code-review
description: Comando oficial de Code Review para MyPlayAd (/code-review). Audita cambios de código contra .specify/memory/constitution.md, specs/<NNN-slug>/spec.md, seguridad, RBAC, pruebas unitarias y funcionales en Staging, y emite un reporte formal en specs/<NNN-slug>/reports/code-review.md con Veredicto Final.
---

# Comando de Code Review — MyPlayAd (`/code-review`)

Usa este skill cuando el usuario ejecute `/code-review` o solicite una revisión de código con veredicto sobre cambios en el repositorio o sobre una feature en `specs/<NNN-slug>/`.

## Procedimiento de Auditoría

### 1. Contexto y Alcance
1. Leer `.specify/memory/constitution.md` y `.specify/memory/project-context.md`.
2. Identificar la feature en `specs/<NNN-slug>/` (o el diff de `git diff origin/main...HEAD` / últimos commits en `staging`).
3. Revisar `spec.md`, `plan.md` y `reports/test-report.md` de la feature.

### 2. Ejes Obligatorios de Revisión
Evaluar el código modificado en estos 6 ejes:
1. **Cumplimiento Constitucional y Git:** ¿Está en `staging` sin tocar `main`? ¿Respeta la terminología oficial (`Hub`, `Kiosco Mediano` Wi-Fi, `Kiosco Grande` 4G LTE, `Kiosco` con `c`)?
2. **Reglas de Negocio:** Planes por Hub, modalidad únicamente Mensual/Anual, prorrateo 28–31 días, arriendo estrictamente mensual, `OWN` con precio `0`.
3. **Seguridad y RBAC:** Validación de roles (`SUPER_ADMIN` vs `CLIENT`), aislamiento entre clientes (`403`), invalidación de sesiones deshabilitadas/vencidas (`401`/`403`), comparaciones seguras (`timingSafeEqual`), sin fugas de secretos ni stack traces.
4. **Contratos API y Validación:** Códigos HTTP correctos (`400`, `401`, `403`, `404`), campos completos en respuestas JSON y manejo limpio de errores.
5. **UI / UX:** Sin flashes de pantallas restringidas, estados de carga y manejo de errores.
6. **Calidad de Pruebas:** Cobertura de Happy Path, Edge Cases y Negative Path en unitarias (`npm run test:unit`), `npx tsc --noEmit` y funcionales reales en Staging (`https://dev-portal.myplayad.com`).

### 3. Clasificación de Hallazgos
Clasificar cada hallazgo con archivo y línea exacta:
- **Crítica:** Vulnerabilidad grave, pérdida de datos o ruptura total en producción. (Bloquea Staging y Main).
- **Alta:** Fallo de seguridad/RBAC o violación directa de regla de negocio. (Bloquea promoción a Main).
- **Media:** Inconsistencia de API/UX, falta de validación o edge case sin cubrir. (Resolver antes de Main).
- **Baja:** Mejora de mantenibilidad, deuda técnica o hardening no bloqueante.

### 4. Generación del Reporte y Veredicto Final
Guardar el reporte en `specs/<NNN-slug>/reports/code-review.md` siguiendo `.specify/templates/code-review-template.md` y emitir exactamente uno de estos veredictos:
- **✅ APROBADO:** 0 hallazgos Críticos/Altos/Medios abiertos y pruebas unitarias + funcionales en Staging 100% en verde. Listo para PR `staging -> main` cuando el usuario lo autorice.
- **⚠️ APROBADO CON OBSERVACIONES:** Funcional en Staging, pero requiere resolver hallazgos Altos/Medios antes de promover a `main`.
- **❌ REQUIERE CAMBIOS:** Existen hallazgos Críticos o fallos en pruebas; no aprobar ni desplegar hasta corregir.
