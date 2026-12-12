# Plan Técnico — `<NNN-feature-slug>`

> **Spec:** [spec.md](./spec.md)  
> **Rama de desarrollo:** `staging` (o `feat/<slug>` → `staging`)

---

## 1. Arquitectura y Diseño Técnico
Describir los cambios de arquitectura, flujo de datos y decisiones técnicas.

## 2. Cambios en Modelo de Datos (Prisma / BD)
- Modelos y campos nuevos o modificados.
- Compatibilidad hacia atrás y estrategia de migración/backfill.

## 3. Contratos de API y UI
| Ruta / Archivo | Tipo | Cambio |
|---|---|---|
| `portal/src/app/api/...` | API | ... |
| `portal/src/app/...` | UI | ... |

## 4. Estrategia de Pruebas
- **Unitarias:** archivos en `portal/tests/unit/*.test.ts`.
- **Funcionales Staging (API + Playwright):** archivos en `portal/tests/functional/`.
- **Validación de Constitución:** confirmar cumplimiento de RBAC, terminología Hub/Kiosco y rama `staging`.
