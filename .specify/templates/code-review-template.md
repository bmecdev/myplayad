# Code Review — `<NNN-feature-slug>`

| Campo | Valor |
|---|---|
| **Fecha** | YYYY-MM-DD |
| **Rama / Commit revisado** | `staging` (`<sha>`) |
| **Spec / Jira** | [spec.md](../spec.md) · `SCRUM-X` |
| **Reporte QA asociado** | [test-report.md](./test-report.md) |

---

## 1. Checklist de Cumplimiento Constitucional
- [ ] Desarrollado y probado exclusivamente en `staging` (sin tocar `main`)
- [ ] Cumple reglas de negocio (planes por Hub, mensual/anual, prorrateo 28–31 días, arriendo mensual)
- [ ] Terminología oficial correcta (`Hub`, `Kiosco Mediano`, `Kiosco Grande`, siempre `Kiosco` con `c`)
- [ ] RBAC y seguridad verificados (`401`/`403`, sin exposición de datos entre clientes)
- [ ] Pruebas unitarias (`npm run test:unit`) y `npx tsc --noEmit` con 0 errores
- [ ] Pruebas funcionales reales en Staging con 0 fallos

## 2. Aspectos Positivos
- ...

## 3. Hallazgos
| Severidad | Archivo y Línea | Hallazgo | Acción / Estado |
|---|---|---|---|
| **Crítica / Alta / Media / Baja** | `ruta:L1-L10` | ... | Pendiente / ✅ Resuelto |

## 4. Veredicto Final
> **VEREDICTO:** ✅ APROBADO | ⚠️ APROBADO CON OBSERVACIONES | ❌ REQUIERE CAMBIOS
>
> Justificación concisa y condiciones para promover a `main` mediante PR `staging -> main` (siempre con autorización del usuario).
